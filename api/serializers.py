from django.contrib.auth.models import User
from django.utils import timezone
from rest_framework import serializers
from rest_framework_simplejwt.serializers import TokenObtainPairSerializer

from accounts.models import PerfilUsuario
from membresias.models import Plan, Membresia, Pago
from accesos.models import Acceso
from clases.models import Clase, Reserva, ListaEspera


class FitLifeTokenObtainPairSerializer(TokenObtainPairSerializer):
    """
    Extiende el token JWT para incluir datos básicos del usuario y su rol en la respuesta JSON.
    """
    def validate(self, attrs):
        data = super().validate(attrs)
        perfil = getattr(self.user, 'perfil', None)
        data['usuario'] = {
            'id': self.user.id,
            'username': self.user.username,
            'email': self.user.email,
            'rol': perfil.rol if perfil else ('ADMIN' if self.user.is_staff else 'CLIENTE'),
            'codigo_qr': perfil.codigo_qr if perfil else f"FITLIFE-{self.user.id}",
        }
        return data


class UsuarioResumenSerializer(serializers.ModelSerializer):
    rol = serializers.CharField(source='perfil.rol', read_only=True)
    codigo_qr = serializers.CharField(source='perfil.codigo_qr', read_only=True)

    class Meta:
        model = User
        fields = ['id', 'username', 'first_name', 'last_name', 'email', 'rol', 'codigo_qr']


class RegistroClienteSerializer(serializers.ModelSerializer):
    password = serializers.CharField(write_only=True, min_length=8)
    telefono = serializers.CharField(write_only=True, required=False, allow_blank=True)

    class Meta:
        model = User
        fields = ['id', 'username', 'email', 'first_name', 'last_name', 'password', 'telefono']

    def create(self, validated_data):
        telefono = validated_data.pop('telefono', '')
        password = validated_data.pop('password')
        # create_user utiliza automáticamente el hasher seguro (PBKDF2/Argon2) de Django
        user = User.objects.create_user(password=password, **validated_data)
        PerfilUsuario.objects.create(
            usuario=user,
            telefono=telefono,
            rol='CLIENTE',
            codigo_qr=f"FITLIFE-{user.id}"
        )
        return user


class PlanSerializer(serializers.ModelSerializer):
    class Meta:
        model = Plan
        fields = ['id', 'nombre', 'descripcion', 'precio', 'duracion_dias', 'activo']

    def validate_precio(self, value):
        if value <= 0:
            raise serializers.ValidationError("El precio debe ser mayor que cero.")
        return value

    def validate_duracion_dias(self, value):
        if value <= 0:
            raise serializers.ValidationError("La duración debe ser mayor que cero días.")
        return value


class MembresiaSerializer(serializers.ModelSerializer):
    cliente_username = serializers.CharField(source='cliente.username', read_only=True)
    plan_nombre = serializers.CharField(source='plan.nombre', read_only=True)

    class Meta:
        model = Membresia
        fields = [
            'id', 'cliente', 'cliente_username',
            'plan', 'plan_nombre',
            'fecha_inicio', 'fecha_termino', 'estado'
        ]

    def validate(self, attrs):
        fecha_inicio = attrs.get('fecha_inicio', getattr(self.instance, 'fecha_inicio', None))
        fecha_termino = attrs.get('fecha_termino', getattr(self.instance, 'fecha_termino', None))
        if fecha_inicio and fecha_termino and fecha_termino < fecha_inicio:
            raise serializers.ValidationError({
                'fecha_termino': 'La fecha de término no puede ser anterior a la fecha de inicio.'
            })
        return attrs


class PagoSerializer(serializers.ModelSerializer):
    cliente_username = serializers.CharField(source='membresia.cliente.username', read_only=True)
    plan_nombre = serializers.CharField(source='membresia.plan.nombre', read_only=True)

    class Meta:
        model = Pago
        fields = [
            'id', 'membresia', 'cliente_username', 'plan_nombre',
            'monto', 'fecha', 'metodo', 'estado'
        ]
        read_only_fields = ['fecha']

    def validate_monto(self, value):
        if value <= 0:
            raise serializers.ValidationError("El monto del pago debe ser mayor que cero.")
        return value


class ClaseSerializer(serializers.ModelSerializer):
    cupos_ocupados = serializers.SerializerMethodField()
    cupos_disponibles = serializers.SerializerMethodField()
    en_espera_count = serializers.SerializerMethodField()

    class Meta:
        model = Clase
        fields = [
            'id', 'nombre', 'descripcion', 'instructor',
            'fecha_hora', 'capacidad', 'estado',
            'cupos_ocupados', 'cupos_disponibles', 'en_espera_count'
        ]

    def get_cupos_ocupados(self, obj):
        return obj.reservas.filter(estado='CONFIRMADA').count()

    def get_cupos_disponibles(self, obj):
        ocupados = obj.reservas.filter(estado='CONFIRMADA').count()
        return max(0, obj.capacidad - ocupados)

    def get_en_espera_count(self, obj):
        return obj.lista_espera.filter(estado='ESPERANDO').count()


class ReservaSerializer(serializers.ModelSerializer):
    cliente_username = serializers.CharField(source='cliente.username', read_only=True)
    clase_nombre = serializers.CharField(source='clase.nombre', read_only=True)
    clase_fecha_hora = serializers.DateTimeField(source='clase.fecha_hora', read_only=True)

    class Meta:
        model = Reserva
        fields = [
            'id', 'cliente', 'cliente_username',
            'clase', 'clase_nombre', 'clase_fecha_hora',
            'fecha_reserva', 'estado'
        ]
        read_only_fields = ['cliente', 'fecha_reserva', 'estado']


class ListaEsperaSerializer(serializers.ModelSerializer):
    cliente_username = serializers.CharField(source='cliente.username', read_only=True)
    clase_nombre = serializers.CharField(source='clase.nombre', read_only=True)

    class Meta:
        model = ListaEspera
        fields = [
            'id', 'cliente', 'cliente_username',
            'clase', 'clase_nombre',
            'posicion', 'fecha_ingreso', 'estado'
        ]
        read_only_fields = ['cliente', 'posicion', 'fecha_ingreso', 'estado']


class ValidacionQRInputSerializer(serializers.Serializer):
    codigo_qr = serializers.CharField(max_length=100)
    movimiento = serializers.ChoiceField(choices=['ENTRADA', 'SALIDA'], default='ENTRADA')


class AccesoSerializer(serializers.ModelSerializer):
    cliente_username = serializers.CharField(source='cliente.username', read_only=True)

    class Meta:
        model = Acceso
        fields = [
            'id', 'cliente', 'cliente_username',
            'tipo_movimiento', 'codigo_qr',
            'fecha_hora', 'resultado', 'motivo'
        ]
