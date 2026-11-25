from rest_framework.permissions import BasePermission


class EsPersonalFitLife(BasePermission):
    """
    Permite acceso solo a usuarios autenticados con rol ADMIN o RECEPCIONISTA (o staff).
    """
    message = "Acceso restringido exclusivamente al personal administrativo o de recepción."

    def has_permission(self, request, view):
        user = request.user
        if not user or not user.is_authenticated or not user.is_active:
            return False
        if user.is_staff or user.is_superuser:
            return True
        perfil = getattr(user, 'perfil', None)
        return perfil is not None and perfil.rol in ('ADMIN', 'RECEPCIONISTA')


class EsClienteFitLife(BasePermission):
    """
    Permite acceso solo a usuarios autenticados con rol CLIENTE.
    """
    message = "Esta operación es exclusiva para clientes registrados."

    def has_permission(self, request, view):
        user = request.user
        if not user or not user.is_authenticated or not user.is_active:
            return False
        perfil = getattr(user, 'perfil', None)
        return perfil is not None and perfil.rol == 'CLIENTE'
