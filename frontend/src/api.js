const API_URL = import.meta.env.VITE_API_URL || 'http://127.0.0.1:8000/api';

export function getToken() {
  return localStorage.getItem('fitlife_access');
}

export function getUsuarioGuardado() {
  const raw = localStorage.getItem('fitlife_usuario');
  return raw ? JSON.parse(raw) : null;
}

export function guardarSesion(data) {
  localStorage.setItem('fitlife_access', data.access);
  localStorage.setItem('fitlife_refresh', data.refresh);
  localStorage.setItem('fitlife_usuario', JSON.stringify(data.usuario));
}

export function cerrarSesion() {
  localStorage.removeItem('fitlife_access');
  localStorage.removeItem('fitlife_refresh');
  localStorage.removeItem('fitlife_usuario');
}

export async function apiFetch(endpoint, options = {}) {
  const token = getToken();
  const headers = {
    'Content-Type': 'application/json',
    ...(options.headers || {}),
  };

  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  const response = await fetch(`${API_URL}${endpoint}`, {
    ...options,
    headers,
  });

  if (response.status === 204) {
    return { ok: true, status: 204, data: null };
  }

  let data = null;
  try {
    data = await response.json();
  } catch {
    data = null;
  }

  return { ok: response.ok, status: response.status, data };
}
