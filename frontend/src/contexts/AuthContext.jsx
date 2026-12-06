import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { authAPI, CLAVE_SUCURSAL, CLAVE_TOKEN } from '../services/api';

const AuthContext = createContext(null);

// Sesión del usuario y sucursal activa. La sucursal activa se manda en X-Sucursal en cada
// petición (api.js); el servidor decide si el usuario puede usarla.
export function AuthProvider({ children }) {
  const [usuario, setUsuario] = useState(null);
  const [cargando, setCargando] = useState(Boolean(localStorage.getItem(CLAVE_TOKEN)));
  const [sucursalActiva, setSucursalActivaState] = useState(localStorage.getItem(CLAVE_SUCURSAL));

  const elegirSucursal = useCallback(id => {
    if (id) localStorage.setItem(CLAVE_SUCURSAL, id);
    else localStorage.removeItem(CLAVE_SUCURSAL);
    setSucursalActivaState(id || null);
  }, []);

  // Si la sucursal guardada ya no es del usuario, toma la primera disponible
  const aplicarPerfil = useCallback(
    perfil => {
      setUsuario(perfil);
      const guardada = localStorage.getItem(CLAVE_SUCURSAL);
      const valida = perfil.sucursales.some(s => s.id === guardada);
      // Por defecto, la primera tienda (en el almacén no hay ventas que mostrar)
      const porDefecto = perfil.sucursales.find(s => s.tipo === 'tienda') || perfil.sucursales[0];
      elegirSucursal(valida ? guardada : porDefecto?.id || null);
    },
    [elegirSucursal]
  );

  useEffect(() => {
    if (!localStorage.getItem(CLAVE_TOKEN)) return;
    authAPI
      .perfil()
      .then(res => aplicarPerfil(res.data.datos))
      .catch(() => localStorage.removeItem(CLAVE_TOKEN))
      .finally(() => setCargando(false));
  }, [aplicarPerfil]);

  // La sesión se guarda una vez por navegador: si en otra pestaña se entra con otro usuario o se sale,
  // esta pestaña se recarga (si no, seguiría mostrando al usuario anterior mientras opera con el nuevo).
  // Si otra pestaña cambia de sucursal, esta también la cambia (las peticiones ya usan la nueva).
  useEffect(() => {
    const alCambiar = e => {
      if (e.key === CLAVE_TOKEN && e.newValue !== e.oldValue) window.location.reload();
      else if (e.key === CLAVE_SUCURSAL) setSucursalActivaState(e.newValue);
    };
    window.addEventListener('storage', alCambiar);
    return () => window.removeEventListener('storage', alCambiar);
  }, []);

  const iniciarSesion = useCallback(
    async (nombreUsuario, password) => {
      const res = await authAPI.login({ usuario: nombreUsuario, password });
      localStorage.setItem(CLAVE_TOKEN, res.data.datos.token);
      aplicarPerfil(res.data.datos.usuario);
    },
    [aplicarPerfil]
  );

  const cerrarSesion = useCallback(() => {
    localStorage.removeItem(CLAVE_TOKEN);
    setUsuario(null);
  }, []);

  // Tras cambiar la contraseña el servidor devuelve un token nuevo (los anteriores ya no sirven)
  const reemplazarToken = useCallback(token => localStorage.setItem(CLAVE_TOKEN, token), []);

  const puede = useCallback(permiso => Boolean(usuario?.permisos.includes(permiso)), [usuario]);

  // Tras crear o desactivar sucursales: vuelve a pedir el perfil para actualizar el selector
  const recargarPerfil = useCallback(async () => {
    const res = await authAPI.perfil();
    aplicarPerfil(res.data.datos);
  }, [aplicarPerfil]);

  const valor = useMemo(
    () => ({ usuario, cargando, sucursalActiva, elegirSucursal, iniciarSesion, cerrarSesion, reemplazarToken, puede, recargarPerfil }),
    [usuario, cargando, sucursalActiva, elegirSucursal, iniciarSesion, cerrarSesion, reemplazarToken, puede, recargarPerfil]
  );

  return <AuthContext.Provider value={valor}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const contexto = useContext(AuthContext);
  if (!contexto) throw new Error('useAuth debe usarse dentro de <AuthProvider>');
  return contexto;
}
