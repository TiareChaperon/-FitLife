import { useEffect, useState } from 'react';
import {
  apiFetch,
  cerrarSesion,
  getUsuarioGuardado,
  guardarSesion,
} from './api';
import './App.css';

export default function App() {
  const [usuario, setUsuario] = useState(getUsuarioGuardado());
  const [modoRegistro, setModoRegistro] = useState(false);
  const [formAuth, setFormAuth] = useState({
    username: '',
    password: '',
    email: '',
    first_name: '',
    last_name: '',
    telefono: '',
  });

  const [mensaje, setMensaje] = useState(null);
  const [tabActiva, setTabActiva] = useState('operacion');

  // Estados Cliente
  const [perfilData, setPerfilData] = useState(null);
  const [clases, setClases] = useState([]);
  const [reservas, setReservas] = useState([]);
  const [listasEspera, setListasEspera] = useState([]);

  // Estados Personal (Admin / Recepción)
  const [qrInput, setQrInput] = useState('FITLIFE-');
  const [movimientoQR, setMovimientoQR] = useState('ENTRADA');
  const [resultadoQR, setResultadoQR] = useState(null);
  const [aforo, setAforo] = useState({ total_personas_dentro: 0, porcentaje_ocupacion: 0, personas_dentro: [] });
  const [planes, setPlanes] = useState([]);
  const [membresias, setMembresias] = useState([]);
  const [clientes, setClientes] = useState([]);

  // Formularios CRUD Personal
  const [planForm, setPlanForm] = useState({ id: null, nombre: '', descripcion: '', precio: '', duracion_dias: 30 });
  const [claseForm, setClaseForm] = useState({
    id: null,
    nombre: '',
    descripcion: '',
    instructor: '',
    fecha_hora: '',
    capacidad: 10,
    estado: 'PROGRAMADA',
  });
  const [membresiaForm, setMembresiaForm] = useState({
    cliente: '',
    plan: '',
    fecha_inicio: new Date().toISOString().split('T')[0],
    fecha_termino: '',
    estado: 'ACTIVA',
  });
  const [pagoForm, setPagoForm] = useState({ membresia: '', monto: '', metodo: 'TARJETA' });

  const esPersonal = usuario && (usuario.rol === 'ADMIN' || usuario.rol === 'RECEPCIONISTA');

  useEffect(() => {
    if (!usuario) return;

    cargarDatosIniciales();

    if (esPersonal) {
      const intervalo = setInterval(() => {
        cargarAforo();
      }, 10000);
      return () => clearInterval(intervalo);
    }
  }, [usuario]);

  async function cargarDatosIniciales() {
    if (esPersonal) {
      await Promise.all([
        cargarAforo(),
        cargarPlanes(),
        cargarMembresias(),
        cargarClientes(),
        cargarClases(),
        cargarReservas(),
        cargarListasEspera(),
      ]);
    } else {
      await Promise.all([cargarPerfil(), cargarClases(), cargarReservas(), cargarListasEspera()]);
    }
  }

  async function cargarPerfil() {
    const res = await apiFetch('/auth/perfil/');
    if (res.ok) setPerfilData(res.data);
  }

  async function cargarClases() {
    const res = await apiFetch('/clases/');
    if (res.ok) setClases(res.data);
  }

  async function cargarReservas() {
    const res = await apiFetch('/reservas/');
    if (res.ok) setReservas(res.data);
  }

  async function cargarListasEspera() {
    const res = await apiFetch('/lista-espera/');
    if (res.ok) setListasEspera(res.data);
  }

  async function cargarAforo() {
    const res = await apiFetch('/dashboard/aforo/');
    if (res.ok) setAforo(res.data);
  }

  async function cargarPlanes() {
    const res = await apiFetch('/planes/');
    if (res.ok) setPlanes(res.data);
  }

  async function cargarMembresias() {
    const res = await apiFetch('/membresias/');
    if (res.ok) setMembresias(res.data);
  }

  async function cargarClientes() {
    const res = await apiFetch('/clientes/');
    if (res.ok) setClientes(res.data);
  }

  // --- AUTENTICACIÓN JWT ---
  async function handleAuthSubmit(e) {
    e.preventDefault();
    setMensaje(null);

    if (modoRegistro) {
      const res = await apiFetch('/auth/registro/', {
        method: 'POST',
        body: JSON.stringify(formAuth),
      });
      if (res.ok) {
        setMensaje({ tipo: 'ok', texto: 'Cuenta creada. Ahora inicia sesión con tus credenciales.' });
        setModoRegistro(false);
      } else {
        setMensaje({ tipo: 'error', texto: JSON.stringify(res.data) });
      }
      return;
    }

    const res = await apiFetch('/auth/login/', {
      method: 'POST',
      body: JSON.stringify({ username: formAuth.username, password: formAuth.password }),
    });

    if (res.ok) {
      guardarSesion(res.data);
      setUsuario(res.data.usuario);
    } else {
      setMensaje({ tipo: 'error', texto: res.data?.detail || 'Credenciales inválidas.' });
    }
  }

  function handleLogout() {
    cerrarSesion();
    setUsuario(null);
    setPerfilData(null);
    setResultadoQR(null);
    setFormAuth({
      username: '',
      password: '',
      email: '',
      first_name: '',
      last_name: '',
      telefono: '',
    });
  }

  // --- ACCIONES CLIENTE ---
  async function handleReservar(claseId) {
    setMensaje(null);
    const res = await apiFetch(`/clases/${claseId}/reservar/`, { method: 'POST' });
    if (res.ok) {
      setMensaje({ tipo: 'ok', texto: res.data.mensaje });
      cargarClases();
      cargarReservas();
    } else {
      setMensaje({ tipo: 'error', texto: res.data?.error || 'No se pudo reservar.' });
    }
  }

  async function handleListaEspera(claseId) {
    setMensaje(null);
    const res = await apiFetch(`/clases/${claseId}/lista-espera/`, { method: 'POST' });
    if (res.ok) {
      setMensaje({ tipo: 'ok', texto: res.data.mensaje });
      cargarClases();
      cargarListasEspera();
    } else {
      setMensaje({ tipo: 'error', texto: res.data?.error || 'No se pudo ingresar a lista de espera.' });
    }
  }

  async function handleCancelarReserva(reservaId) {
    setMensaje(null);
    const res = await apiFetch(`/reservas/${reservaId}/cancelar/`, { method: 'POST' });
    if (res.ok) {
      setMensaje({ tipo: 'ok', texto: res.data.mensaje });
      cargarClases();
      cargarReservas();
      cargarListasEspera();
    } else {
      setMensaje({ tipo: 'error', texto: res.data?.error || 'No se pudo cancelar.' });
    }
  }

  // --- ACCIONES PERSONAL ---
  async function handleValidarQR(e) {
    e.preventDefault();
    const res = await apiFetch('/acceso/validar-qr/', {
      method: 'POST',
      body: JSON.stringify({ codigo_qr: qrInput, movimiento: movimientoQR }),
    });
    setResultadoQR(res.data);
    if (res.ok) {
      cargarAforo();
    }
  }

  async function handleGuardarPlan(e) {
    e.preventDefault();
    setMensaje(null);
    const esEdicion = Boolean(planForm.id);
    const endpoint = esEdicion ? `/planes/${planForm.id}/` : '/planes/';
    const method = esEdicion ? 'PUT' : 'POST';

    const res = await apiFetch(endpoint, {
      method,
      body: JSON.stringify({
        nombre: planForm.nombre,
        descripcion: planForm.descripcion,
        precio: planForm.precio,
        duracion_dias: Number(planForm.duracion_dias),
        activo: true,
      }),
    });

    if (res.ok) {
      setMensaje({ tipo: 'ok', texto: esEdicion ? 'Plan actualizado.' : 'Plan creado en RDS.' });
      setPlanForm({ id: null, nombre: '', descripcion: '', precio: '', duracion_dias: 30 });
      cargarPlanes();
    } else {
      setMensaje({ tipo: 'error', texto: JSON.stringify(res.data) });
    }
  }

  async function handleEliminarPlan(id) {
    const res = await apiFetch(`/planes/${id}/`, { method: 'DELETE' });
    if (res.ok) {
      setMensaje({ tipo: 'ok', texto: 'Plan eliminado.' });
      cargarPlanes();
    } else {
      setMensaje({ tipo: 'error', texto: res.data?.error || 'No se pudo eliminar el plan.' });
    }
  }

  async function handleGuardarClase(e) {
    e.preventDefault();
    setMensaje(null);
    const esEdicion = Boolean(claseForm.id);
    const endpoint = esEdicion ? `/clases/${claseForm.id}/` : '/clases/';
    const method = esEdicion ? 'PUT' : 'POST';

    const res = await apiFetch(endpoint, {
      method,
      body: JSON.stringify({
        nombre: claseForm.nombre,
        descripcion: claseForm.descripcion,
        instructor: claseForm.instructor,
        fecha_hora: claseForm.fecha_hora,
        capacidad: Number(claseForm.capacidad),
        estado: claseForm.estado,
      }),
    });

    if (res.ok) {
      setMensaje({ tipo: 'ok', texto: esEdicion ? 'Clase actualizada.' : 'Clase grupal creada en RDS.' });
      setClaseForm({
        id: null,
        nombre: '',
        descripcion: '',
        instructor: '',
        fecha_hora: '',
        capacidad: 10,
        estado: 'PROGRAMADA',
      });
      cargarClases();
    } else {
      setMensaje({ tipo: 'error', texto: JSON.stringify(res.data) });
    }
  }

  async function handleEliminarClase(id) {
    const res = await apiFetch(`/clases/${id}/`, { method: 'DELETE' });
    if (res.ok) {
      setMensaje({ tipo: 'ok', texto: 'Clase eliminada.' });
      cargarClases();
    } else {
      setMensaje({ tipo: 'error', texto: res.data?.error || 'No se pudo eliminar la clase.' });
    }
  }

  async function handleCrearMembresia(e) {
    e.preventDefault();
    const res = await apiFetch('/membresias/', {
      method: 'POST',
      body: JSON.stringify(membresiaForm),
    });
    if (res.ok) {
      setMensaje({ tipo: 'ok', texto: 'Membresía asignada correctamente.' });
      cargarMembresias();
    } else {
      setMensaje({ tipo: 'error', texto: JSON.stringify(res.data) });
    }
  }

  async function handleCambiarEstadoMembresia(membresia, nuevoEstado) {
    const res = await apiFetch(`/membresias/${membresia.id}/`, {
      method: 'PATCH',
      body: JSON.stringify({ estado: nuevoEstado }),
    });
    if (res.ok) {
      setMensaje({ tipo: 'ok', texto: `Membresía actualizada a ${nuevoEstado}.` });
      cargarMembresias();
    }
  }

  async function handleRegistrarPago(e) {
    e.preventDefault();
    const res = await apiFetch('/pagos/', {
      method: 'POST',
      body: JSON.stringify({ ...pagoForm, estado: 'PAGADO' }),
    });
    if (res.ok) {
      setMensaje({ tipo: 'ok', texto: 'Pago registrado en RDS.' });
      setPagoForm({ membresia: '', monto: '', metodo: 'TARJETA' });
    } else {
      setMensaje({ tipo: 'error', texto: JSON.stringify(res.data) });
    }
  }

  // --- PANTALLA DE LOGIN / REGISTRO ---
  if (!usuario) {
    return (
      <div className="container auth-box">
        <h1>FitLife API Platform</h1>
        <p className="subtitle">Control de Acceso QR, Membresías y Reservas (JWT)</p>

        {mensaje && <div className={`alert ${mensaje.tipo}`}>{mensaje.texto}</div>}

        <form onSubmit={handleAuthSubmit} className="card" autoComplete="off">
          <h2>{modoRegistro ? 'Registro de Cliente' : 'Iniciar Sesión'}</h2>
          <input
            type="text"
            name="fitlife_user"
            placeholder="Usuario"
            autoComplete="off"
            required
            value={formAuth.username}
            onChange={(e) => setFormAuth({ ...formAuth, username: e.target.value })}
          />
          <input
            type="password"
            name="fitlife_pass"
            placeholder="Contraseña (mín. 8 caracteres)"
            autoComplete="new-password"
            required
            value={formAuth.password}
            onChange={(e) => setFormAuth({ ...formAuth, password: e.target.value })}
          />
          {modoRegistro && (
            <>
              <input
                type="email"
                placeholder="Correo electrónico"
                required
                value={formAuth.email}
                onChange={(e) => setFormAuth({ ...formAuth, email: e.target.value })}
              />
              <input
                type="text"
                placeholder="Nombre"
                value={formAuth.first_name}
                onChange={(e) => setFormAuth({ ...formAuth, first_name: e.target.value })}
              />
              <input
                type="text"
                placeholder="Teléfono"
                value={formAuth.telefono}
                onChange={(e) => setFormAuth({ ...formAuth, telefono: e.target.value })}
              />
            </>
          )}
          <button type="submit" className="btn-primary">
            {modoRegistro ? 'Registrarme' : 'Entrar con JWT'}
          </button>
          <button
            type="button"
            className="btn-link"
            onClick={() => setModoRegistro(!modoRegistro)}
          >
            {modoRegistro ? '¿Ya tienes cuenta? Inicia sesión' : '¿Nuevo cliente? Regístrate aquí'}
          </button>
        </form>
      </div>
    );
  }

  // --- PANEL PRINCIPAL AUTENTICADO ---
  return (
    <div className="container">
      <header className="topbar">
        <div>
          <strong>FitLife</strong> · Usuario: <span>{usuario.username}</span> ({usuario.rol})
        </div>
        <button onClick={handleLogout} className="btn-danger">Cerrar Sesión</button>
      </header>

      {mensaje && <div className={`alert ${mensaje.tipo}`}>{mensaje.texto}</div>}

      {/* VISTA PERSONAL (ADMIN / RECEPCIONISTA) */}
      {esPersonal ? (
        <>
          <nav className="tabs">
            <button className={tabActiva === 'operacion' ? 'active' : ''} onClick={() => setTabActiva('operacion')}>
              Control QR y Aforo
            </button>
            <button className={tabActiva === 'planes' ? 'active' : ''} onClick={() => setTabActiva('planes')}>
              Planes (CRUD)
            </button>
            <button className={tabActiva === 'membresias' ? 'active' : ''} onClick={() => setTabActiva('membresias')}>
              Membresías y Pagos
            </button>
            <button className={tabActiva === 'clases' ? 'active' : ''} onClick={() => setTabActiva('clases')}>
              Clases Grupales
            </button>
          </nav>

          {tabActiva === 'operacion' && (
            <div className="grid-2">
              <div className="card">
                <h2>Validación de Acceso QR</h2>
                <form onSubmit={handleValidarQR}>
                  <label>Código QR del Cliente:</label>
                  <input
                    type="text"
                    value={qrInput}
                    onChange={(e) => setQrInput(e.target.value)}
                    placeholder="Ej: FITLIFE-2"
                    required
                  />
                  <label>Movimiento:</label>
                  <select value={movimientoQR} onChange={(e) => setMovimientoQR(e.target.value)}>
                    <option value="ENTRADA">ENTRADA</option>
                    <option value="SALIDA">SALIDA</option>
                  </select>
                  <button type="submit" className="btn-primary">Validar QR</button>
                </form>

                {resultadoQR && (
                  <div className={`alert ${resultadoQR.permitido ? 'ok' : 'error'}`} style={{ marginTop: '1rem' }}>
                    <strong>{resultadoQR.permitido ? 'PERMITIDO' : 'DENEGADO'}</strong>: {resultadoQR.mensaje}
                  </div>
                )}
              </div>

              <div className="card">
                <h2>Dashboard de Aforo en Tiempo Real</h2>
                <div className="kpi">
                  {aforo.total_personas_dentro} / 100 personas ({aforo.porcentaje_ocupacion}%)
                </div>
                <button onClick={cargarAforo} className="btn-secondary">Actualizar Aforo</button>
                <ul>
                  {aforo.personas_dentro.map((p) => (
                    <li key={p.acceso_id}>
                      <strong>{p.username}</strong> ({p.codigo_qr}) — Ingreso: {new Date(p.hora_entrada).toLocaleTimeString()}
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          )}

          {tabActiva === 'planes' && (
            <div className="grid-2">
              <div className="card">
                <h2>{planForm.id ? 'Editar Plan' : 'Nuevo Plan'}</h2>
                <form onSubmit={handleGuardarPlan}>
                  <input
                    type="text"
                    placeholder="Nombre del plan"
                    required
                    value={planForm.nombre}
                    onChange={(e) => setPlanForm({ ...planForm, nombre: e.target.value })}
                  />
                  <input
                    type="text"
                    placeholder="Descripción"
                    value={planForm.descripcion}
                    onChange={(e) => setPlanForm({ ...planForm, descripcion: e.target.value })}
                  />
                  <input
                    type="number"
                    placeholder="Precio (CLP)"
                    required
                    value={planForm.precio}
                    onChange={(e) => setPlanForm({ ...planForm, precio: e.target.value })}
                  />
                  <input
                    type="number"
                    placeholder="Duración en días"
                    required
                    value={planForm.duracion_dias}
                    onChange={(e) => setPlanForm({ ...planForm, duracion_dias: e.target.value })}
                  />
                  <button type="submit" className="btn-primary">
                    {planForm.id ? 'Actualizar Plan' : 'Guardar Plan'}
                  </button>
                </form>
              </div>

              <div className="card">
                <h2>Planes Activos</h2>
                <table>
                  <thead>
                    <tr>
                      <th>Nombre</th>
                      <th>Precio</th>
                      <th>Días</th>
                      <th>Acciones</th>
                    </tr>
                  </thead>
                  <tbody>
                    {planes.map((p) => (
                      <tr key={p.id}>
                        <td>{p.nombre}</td>
                        <td>${p.precio}</td>
                        <td>{p.duracion_dias}</td>
                        <td>
                          <button onClick={() => setPlanForm(p)} className="btn-small">Editar</button>
                          <button onClick={() => handleEliminarPlan(p.id)} className="btn-small danger">Eliminar</button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {tabActiva === 'membresias' && (
            <div className="grid-2">
              <div className="card">
                <h2>Asignar Membresía y Registrar Pago</h2>
                <form onSubmit={handleCrearMembresia}>
                  <select
                    required
                    value={membresiaForm.cliente}
                    onChange={(e) => setMembresiaForm({ ...membresiaForm, cliente: e.target.value })}
                  >
                    <option value="">Selecciona Cliente...</option>
                    {clientes.map((c) => (
                      <option key={c.id} value={c.id}>{c.username} ({c.codigo_qr})</option>
                    ))}
                  </select>
                  <select
                    required
                    value={membresiaForm.plan}
                    onChange={(e) => setMembresiaForm({ ...membresiaForm, plan: e.target.value })}
                  >
                    <option value="">Selecciona Plan...</option>
                    {planes.map((p) => (
                      <option key={p.id} value={p.id}>{p.nombre} (${p.precio})</option>
                    ))}
                  </select>
                  <label>Inicio:</label>
                  <input
                    type="date"
                    required
                    value={membresiaForm.fecha_inicio}
                    onChange={(e) => setMembresiaForm({ ...membresiaForm, fecha_inicio: e.target.value })}
                  />
                  <label>Término:</label>
                  <input
                    type="date"
                    required
                    value={membresiaForm.fecha_termino}
                    onChange={(e) => setMembresiaForm({ ...membresiaForm, fecha_termino: e.target.value })}
                  />
                  <button type="submit" className="btn-primary">Crear Membresía</button>
                </form>

                <hr />
                <h3>Registrar Pago</h3>
                <form onSubmit={handleRegistrarPago}>
                  <select
                    required
                    value={pagoForm.membresia}
                    onChange={(e) => setPagoForm({ ...pagoForm, membresia: e.target.value })}
                  >
                    <option value="">Selecciona Membresía...</option>
                    {membresias.map((m) => (
                      <option key={m.id} value={m.id}>#{m.id} - {m.cliente_username} ({m.plan_nombre})</option>
                    ))}
                  </select>
                  <input
                    type="number"
                    placeholder="Monto pagado"
                    required
                    value={pagoForm.monto}
                    onChange={(e) => setPagoForm({ ...pagoForm, monto: e.target.value })}
                  />
                  <select
                    value={pagoForm.metodo}
                    onChange={(e) => setPagoForm({ ...pagoForm, metodo: e.target.value })}
                  >
                    <option value="TARJETA">Tarjeta</option>
                    <option value="TRANSFERENCIA">Transferencia</option>
                    <option value="EFECTIVO">Efectivo</option>
                  </select>
                  <button type="submit" className="btn-primary">Confirmar Pago</button>
                </form>
              </div>

              <div className="card">
                <h2>Membresías Registradas</h2>
                <table>
                  <thead>
                    <tr>
                      <th>Cliente</th>
                      <th>Plan</th>
                      <th>Estado</th>
                      <th>Cambiar</th>
                    </tr>
                  </thead>
                  <tbody>
                    {membresias.map((m) => (
                      <tr key={m.id}>
                        <td>{m.cliente_username}</td>
                        <td>{m.plan_nombre}</td>
                        <td><strong>{m.estado}</strong></td>
                        <td>
                          <button onClick={() => handleCambiarEstadoMembresia(m, 'ACTIVA')} className="btn-small">Activar</button>
                          <button onClick={() => handleCambiarEstadoMembresia(m, 'CONGELADA')} className="btn-small">Congelar</button>
                          <button onClick={() => handleCambiarEstadoMembresia(m, 'VENCIDA')} className="btn-small danger">Vencer</button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {tabActiva === 'clases' && (
            <div className="grid-2">
              <div className="card">
                <h2>{claseForm.id ? 'Editar Clase Grupal' : 'Nueva Clase Grupal'}</h2>
                <form onSubmit={handleGuardarClase}>
                  <input
                    type="text"
                    placeholder="Nombre (ej. Spinning, Yoga)"
                    required
                    value={claseForm.nombre}
                    onChange={(e) => setClaseForm({ ...claseForm, nombre: e.target.value })}
                  />
                  <input
                    type="text"
                    placeholder="Descripción"
                    value={claseForm.descripcion}
                    onChange={(e) => setClaseForm({ ...claseForm, descripcion: e.target.value })}
                  />
                  <input
                    type="text"
                    placeholder="Instructor"
                    required
                    value={claseForm.instructor}
                    onChange={(e) => setClaseForm({ ...claseForm, instructor: e.target.value })}
                  />
                  <label>Fecha y Hora:</label>
                  <input
                    type="datetime-local"
                    required
                    value={claseForm.fecha_hora}
                    onChange={(e) => setClaseForm({ ...claseForm, fecha_hora: e.target.value })}
                  />
                  <label>Capacidad (Cupos):</label>
                  <input
                    type="number"
                    min="1"
                    required
                    value={claseForm.capacidad}
                    onChange={(e) => setClaseForm({ ...claseForm, capacidad: e.target.value })}
                  />
                  <select
                    value={claseForm.estado}
                    onChange={(e) => setClaseForm({ ...claseForm, estado: e.target.value })}
                  >
                    <option value="PROGRAMADA">PROGRAMADA</option>
                    <option value="CANCELADA">CANCELADA</option>
                    <option value="FINALIZADA">FINALIZADA</option>
                  </select>
                  <button type="submit" className="btn-primary">
                    {claseForm.id ? 'Actualizar Clase' : 'Crear Clase'}
                  </button>
                </form>
              </div>

              <div className="card">
                <h2>Clases, Cupos y Lista de Espera</h2>
                <table>
                  <thead>
                    <tr>
                      <th>Clase / Instructor</th>
                      <th>Fecha</th>
                      <th>Cupos</th>
                      <th>Espera</th>
                      <th>Acciones</th>
                    </tr>
                  </thead>
                  <tbody>
                    {clases.map((c) => (
                      <tr key={c.id}>
                        <td><strong>{c.nombre}</strong><br /><small>{c.instructor}</small></td>
                        <td>{new Date(c.fecha_hora).toLocaleString()}</td>
                        <td>{c.cupos_ocupados ?? 0} / {c.capacidad}</td>
                        <td>{c.en_espera_count ?? 0}</td>
                        <td>
                          <button
                            onClick={() =>
                              setClaseForm({
                                id: c.id,
                                nombre: c.nombre,
                                descripcion: c.descripcion || '',
                                instructor: c.instructor,
                                fecha_hora: c.fecha_hora ? c.fecha_hora.slice(0, 16) : '',
                                capacidad: c.capacidad,
                                estado: c.estado,
                              })
                            }
                            className="btn-small"
                          >
                            Editar
                          </button>
                          <button onClick={() => handleEliminarClase(c.id)} className="btn-small danger">
                            Eliminar
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>

                <hr />
                <h3>Reservas Confirmadas ({reservas.filter((r) => r.estado === 'CONFIRMADA').length})</h3>
                <ul>
                  {reservas
                    .filter((r) => r.estado === 'CONFIRMADA')
                    .map((r) => (
                      <li key={r.id}>
                        <strong>{r.cliente_username || `Cliente #${r.cliente}`}</strong> → {r.clase_nombre}{' '}
                        <button onClick={() => handleCancelarReserva(r.id)} className="btn-small danger">
                          Cancelar (Liberar Cupo)
                        </button>
                      </li>
                    ))}
                </ul>

                {listasEspera.filter((l) => l.estado === 'ESPERANDO').length > 0 && (
                  <>
                    <h3>Lista de Espera Activa</h3>
                    <ul>
                      {listasEspera
                        .filter((l) => l.estado === 'ESPERANDO')
                        .map((l) => (
                          <li key={l.id}>
                            Posición #{l.posicion}: <strong>{l.cliente_username || `Cliente #${l.cliente}`}</strong> — {l.clase_nombre}
                          </li>
                        ))}
                    </ul>
                  </>
                )}
              </div>
            </div>
          )}
        </>
      ) : (
        /* VISTA CLIENTE */
        <div className="grid-2">
          <div className="card">
            <h2>Mi Credencial y Membresía</h2>
            <p><strong>Código QR de Acceso:</strong> <code>{usuario.codigo_qr}</code></p>
            {perfilData?.membresia_actual ? (
              <div>
                <p><strong>Plan:</strong> {perfilData.membresia_actual.plan_nombre}</p>
                <p><strong>Estado:</strong> {perfilData.membresia_actual.estado}</p>
                <p><strong>Vigencia:</strong> {perfilData.membresia_actual.fecha_inicio} al {perfilData.membresia_actual.fecha_termino}</p>
              </div>
            ) : (
              <p>No tienes una membresía asignada aún.</p>
            )}

            <h3>Mis Reservas Confirmadas</h3>
            <ul>
              {reservas.filter((r) => r.estado === 'CONFIRMADA').map((r) => (
                <li key={r.id}>
                  {r.clase_nombre} ({new Date(r.clase_fecha_hora).toLocaleString()}){' '}
                  <button onClick={() => handleCancelarReserva(r.id)} className="btn-small danger">Cancelar</button>
                </li>
              ))}
            </ul>

            {listasEspera.filter((l) => l.estado === 'ESPERANDO').length > 0 && (
              <>
                <h3>En Lista de Espera</h3>
                <ul>
                  {listasEspera.filter((l) => l.estado === 'ESPERANDO').map((l) => (
                    <li key={l.id}>{l.clase_nombre} — Posición #{l.posicion}</li>
                  ))}
                </ul>
              </>
            )}
          </div>

          <div className="card">
            <h2>Clases Grupales Disponibles</h2>
            {clases.map((c) => (
              <div key={c.id} className="clase-item">
                <div>
                  <strong>{c.nombre}</strong> — Prof. {c.instructor}<br />
                  <small>{new Date(c.fecha_hora).toLocaleString()} | Cupos: {c.cupos_ocupados}/{c.capacidad} | En espera: {c.en_espera_count}</small>
                </div>
                <div>
                  {c.cupos_disponibles > 0 ? (
                    <button onClick={() => handleReservar(c.id)} className="btn-primary">Reservar</button>
                  ) : (
                    <button onClick={() => handleListaEspera(c.id)} className="btn-secondary">Lista de Espera</button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
