from django.contrib.auth.models import User
from django.db import transaction
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import viewsets, status, permissions
from rest_framework.decorators import action
from rest_framework.response import Response
from rest_framework.views import APIView
from rest_framework_simplejwt.views import TokenObtainPairView

from membresias.models import Plan, Membresia, Pago
from clases.models import Clase, Reserva, ListaEspera
from accesos.models import Acceso
from accesos.servicios import validar_acceso_qr
from dashboard.servicios import obtener_aforo_actual

from .permisos import EsPersonalFitLife, EsClienteFitLife
from .serializers import (
    FitLifeTokenObtainPairSerializer,
    UsuarioResumenSerializer,
    RegistroClienteSerializer,
    PlanSerializer,
    MembresiaSerializer,
    PagoSerializer,
    ClaseSerializer,
    ReservaSerializer,
    ListaEsperaSerializer,
    ValidacionQRInputSerializer,
    AccesoSerializer,
)


class FitLifeLoginView(TokenObtainPairView):
    serializer_class = FitLifeTokenObtainPairSerializer


class RegistroClienteView(APIView):
    permission_classes = [permissions.AllowAny]

    def post(self, request):
        serializer = RegistroClienteSerializer(data=request.data)
        if serializer.is_valid():
            user = serializer.save()
            return Response(
                {
                    "mensaje": "Cliente registrado exitosamente.",
                    "usuario": UsuarioResumenSerializer(user).data
                },
                status=status.HTTP_201_CREATED
            )
        return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)


class PerfilActualView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        membresia = (
            Membresia.objects
            .filter(cliente=request.user)
            .select_related('plan')
            .order_by('-fecha_inicio', '-id')
            .first()
        )
        return Response({
            "usuario": UsuarioResumenSerializer(request.user).data,
            "membresia_actual": MembresiaSerializer(membresia).data if membresia else None
        }, status=status.HTTP_200_OK)


class PlanViewSet(viewsets.ModelViewSet):
    queryset = Plan.objects.all().order_by('nombre')
    serializer_class = PlanSerializer

    def get_permissions(self):
        if self.action in ['list', 'retrieve']:
            return [permissions.IsAuthenticated()]
        return [EsPersonalFitLife()]

    def destroy(self, request, *args, **kwargs):
        plan = self.get_object()
        if plan.membresias.exists():
            return Response(
                {"error": "No puedes eliminar este plan porque tiene membresías asociadas."},
                status=status.HTTP_400_BAD_REQUEST
            )
        return super().destroy(request, *args, **kwargs)


class MembresiaViewSet(viewsets.ModelViewSet):
    serializer_class = MembresiaSerializer

    def get_queryset(self):
        user = self.request.user
        qs = Membresia.objects.select_related('cliente', 'plan').order_by('-fecha_inicio', '-id')
        if user.is_staff or (hasattr(user, 'perfil') and user.perfil.rol in ('ADMIN', 'RECEPCIONISTA')):
            return qs
        return qs.filter(cliente=user)

    def get_permissions(self):
        if self.action in ['list', 'retrieve']:
            return [permissions.IsAuthenticated()]
        return [EsPersonalFitLife()]


class PagoViewSet(viewsets.ModelViewSet):
    serializer_class = PagoSerializer

    def get_queryset(self):
        user = self.request.user
        qs = Pago.objects.select_related('membresia__cliente', 'membresia__plan').order_by('-fecha')
        if user.is_staff or (hasattr(user, 'perfil') and user.perfil.rol in ('ADMIN', 'RECEPCIONISTA')):
            return qs
        return qs.filter(membresia__cliente=user)

    def get_permissions(self):
        if self.action in ['list', 'retrieve']:
            return [permissions.IsAuthenticated()]
        return [EsPersonalFitLife()]


class ClaseViewSet(viewsets.ModelViewSet):
    queryset = Clase.objects.all().order_by('fecha_hora')
    serializer_class = ClaseSerializer

    def get_permissions(self):
        if self.action in ['list', 'retrieve']:
            return [permissions.IsAuthenticated()]
        if self.action in ['reservar', 'lista_espera']:
            return [EsClienteFitLife()]
        return [EsPersonalFitLife()]

    @action(detail=True, methods=['post'], url_path='reservar')
    def reservar(self, request, pk=None):
        with transaction.atomic():
            clase = get_object_or_404(Clase.objects.select_for_update(), pk=pk)

            if clase.estado != 'PROGRAMADA' or clase.fecha_hora <= timezone.now():
                return Response(
                    {"error": "Esta clase no está disponible para reservas."},
                    status=status.HTTP_400_BAD_REQUEST
                )

            reserva = Reserva.objects.filter(cliente=request.user, clase=clase).first()
            if reserva and reserva.estado == 'CONFIRMADA':
                return Response(
                    {"error": "Ya tienes una reserva confirmada para esta clase."},
                    status=status.HTTP_400_BAD_REQUEST
                )

            ocupados = Reserva.objects.filter(clase=clase, estado='CONFIRMADA').count()
            if ocupados >= clase.capacidad:
                return Response(
                    {
                        "error": "La clase alcanzó su capacidad máxima. Puedes inscribirte en lista de espera.",
                        "requiere_lista_espera": True
                    },
                    status=status.HTTP_400_BAD_REQUEST
                )

            if ListaEspera.objects.filter(clase=clase, estado='ESPERANDO').exists():
                return Response(
                    {
                        "error": "Este cupo tiene prioridad para personas en lista de espera.",
                        "requiere_lista_espera": True
                    },
                    status=status.HTTP_400_BAD_REQUEST
                )

            if reserva:
                reserva.estado = 'CONFIRMADA'
                reserva.full_clean()
                reserva.save(update_fields=['estado'])
            else:
                reserva = Reserva(cliente=request.user, clase=clase, estado='CONFIRMADA')
                reserva.full_clean()
                reserva.save()

            return Response(
                {
                    "mensaje": "Reserva confirmada exitosamente.",
                    "reserva": ReservaSerializer(reserva).data
                },
                status=status.HTTP_201_CREATED
            )

    @action(detail=True, methods=['post'], url_path='lista-espera')
    def lista_espera(self, request, pk=None):
        with transaction.atomic():
            clase = get_object_or_404(Clase.objects.select_for_update(), pk=pk)

            if clase.estado != 'PROGRAMADA' or clase.fecha_hora <= timezone.now():
                return Response(
                    {"error": "Esta clase no está disponible."},
                    status=status.HTTP_400_BAD_REQUEST
                )

            if Reserva.objects.filter(cliente=request.user, clase=clase, estado='CONFIRMADA').exists():
                return Response(
                    {"error": "Ya tienes una reserva confirmada en esta clase."},
                    status=status.HTTP_400_BAD_REQUEST
                )

            if ListaEspera.objects.filter(cliente=request.user, clase=clase, estado='ESPERANDO').exists():
                return Response(
                    {"error": "Ya te encuentras en la lista de espera de esta clase."},
                    status=status.HTTP_400_BAD_REQUEST
                )

            ocupados = Reserva.objects.filter(clase=clase, estado='CONFIRMADA').count()
            if ocupados < clase.capacidad:
                return Response(
                    {"error": "Aún hay cupos disponibles; puedes reservar directamente."},
                    status=status.HTTP_400_BAD_REQUEST
                )

            ultima_pos = (
                ListaEspera.objects.filter(clase=clase, estado='ESPERANDO')
                .order_by('-posicion')
                .values_list('posicion', flat=True)
                .first()
            ) or 0

            espera = ListaEspera.objects.create(
                cliente=request.user,
                clase=clase,
                posicion=ultima_pos + 1,
                estado='ESPERANDO'
            )

            return Response(
                {
                    "mensaje": f"Ingresaste a la lista de espera en la posición {espera.posicion}.",
                    "lista_espera": ListaEsperaSerializer(espera).data
                },
                status=status.HTTP_201_CREATED
            )


class ReservaViewSet(viewsets.ReadOnlyModelViewSet):
    serializer_class = ReservaSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        user = self.request.user
        qs = Reserva.objects.select_related('cliente', 'clase').order_by('clase__fecha_hora')
        if user.is_staff or (hasattr(user, 'perfil') and user.perfil.rol in ('ADMIN', 'RECEPCIONISTA')):
            return qs
        return qs.filter(cliente=user)

    @action(detail=True, methods=['post'], url_path='cancelar')
    def cancelar(self, request, pk=None):
        with transaction.atomic():
            reserva = get_object_or_404(
                Reserva.objects.select_for_update(),
                pk=pk,
                cliente=request.user
            )
            clase = Clase.objects.select_for_update().get(pk=reserva.clase_id)

            if clase.estado != 'PROGRAMADA' or clase.fecha_hora <= timezone.now():
                return Response(
                    {"error": "No puedes cancelar una clase que ya comenzó o finalizó."},
                    status=status.HTTP_400_BAD_REQUEST
                )

            if reserva.estado != 'CONFIRMADA':
                return Response(
                    {"error": "Esta reserva ya se encuentra cancelada."},
                    status=status.HTTP_400_BAD_REQUEST
                )

            # Al guardar estado='CANCELADA', el método save() de Reserva dispara asignar_cupo_lista_espera()
            reserva.estado = 'CANCELADA'
            reserva.save(update_fields=['estado'])

        return Response(
            {"mensaje": "Reserva cancelada y cupo reasignado automáticamente si había lista de espera."},
            status=status.HTTP_200_OK
        )


class ListaEsperaViewSet(viewsets.ReadOnlyModelViewSet):
    serializer_class = ListaEsperaSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        user = self.request.user
        qs = ListaEspera.objects.select_related('cliente', 'clase').order_by('posicion')
        if user.is_staff or (hasattr(user, 'perfil') and user.perfil.rol in ('ADMIN', 'RECEPCIONISTA')):
            return qs
        return qs.filter(cliente=user)


class ControlAccesoQRView(APIView):
    permission_classes = [EsPersonalFitLife]

    def post(self, request):
        serializer = ValidacionQRInputSerializer(data=request.data)
        if not serializer.is_valid():
            return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)

        codigo = serializer.validated_data['codigo_qr']
        movimiento = serializer.validated_data['movimiento']
        resultado = validar_acceso_qr(codigo, movimiento)

        codigo_http = status.HTTP_200_OK if resultado['permitido'] else status.HTTP_403_FORBIDDEN
        return Response(resultado, status=codigo_http)


class HistorialAccesosView(viewsets.ReadOnlyModelViewSet):
    queryset = Acceso.objects.select_related('cliente').order_by('-fecha_hora')
    serializer_class = AccesoSerializer
    permission_classes = [EsPersonalFitLife]


class DashboardAforoView(APIView):
    permission_classes = [EsPersonalFitLife]

    def get(self, request):
        aforo = obtener_aforo_actual()
        personas_data = [
            {
                "acceso_id": item.id,
                "cliente_id": item.cliente.id,
                "username": item.cliente.username,
                "codigo_qr": item.codigo_qr,
                "hora_entrada": item.fecha_hora,
            }
            for item in aforo['personas']
        ]
        return Response(
            {
                "total_personas_dentro": aforo['total'],
                "capacidad_maxima_gimnasio": 100,
                "porcentaje_ocupacion": round((aforo['total'] / 100) * 100, 1),
                "personas_dentro": personas_data,
            },
            status=status.HTTP_200_OK
        )


class ListaClientesView(APIView):
    permission_classes = [EsPersonalFitLife]

    def get(self, request):
        clientes = User.objects.filter(is_staff=False).select_related('perfil').order_by('username')
        return Response(UsuarioResumenSerializer(clientes, many=True).data, status=status.HTTP_200_OK)
