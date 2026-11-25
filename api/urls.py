from django.urls import path, include
from rest_framework.routers import DefaultRouter
from rest_framework_simplejwt.views import TokenRefreshView

from .views import (
    FitLifeLoginView,
    RegistroClienteView,
    PerfilActualView,
    PlanViewSet,
    MembresiaViewSet,
    PagoViewSet,
    ClaseViewSet,
    ReservaViewSet,
    ListaEsperaViewSet,
    ControlAccesoQRView,
    HistorialAccesosView,
    DashboardAforoView,
    ListaClientesView,
)

router = DefaultRouter()
router.register(r'planes', PlanViewSet, basename='api-planes')
router.register(r'membresias', MembresiaViewSet, basename='api-membresias')
router.register(r'pagos', PagoViewSet, basename='api-pagos')
router.register(r'clases', ClaseViewSet, basename='api-clases')
router.register(r'reservas', ReservaViewSet, basename='api-reservas')
router.register(r'lista-espera', ListaEsperaViewSet, basename='api-lista-espera')
router.register(r'accesos', HistorialAccesosView, basename='api-accesos')

urlpatterns = [
    # Autenticación JWT y Registro
    path('auth/login/', FitLifeLoginView.as_view(), name='api_login'),
    path('auth/refresh/', TokenRefreshView.as_view(), name='api_token_refresh'),
    path('auth/registro/', RegistroClienteView.as_view(), name='api_registro'),
    path('auth/perfil/', PerfilActualView.as_view(), name='api_perfil'),

    # Operación FitLife (QR y Aforo en tiempo real)
    path('acceso/validar-qr/', ControlAccesoQRView.as_view(), name='api_validar_qr'),
    path('dashboard/aforo/', DashboardAforoView.as_view(), name='api_dashboard_aforo'),
    path('clientes/', ListaClientesView.as_view(), name='api_clientes'),

    # Endpoints CRUD RESTful
    path('', include(router.urls)),
]
