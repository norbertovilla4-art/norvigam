 
import * as SecureStore from 'expo-secure-store';
import { api } from './api';

export async function iniciarSesionConductor(
  telefono: string,
  password: string
) {
  try {
    const respuesta = await api.post('/auth/login', {
      telefono: telefono.trim(),
      password: password.trim(),
    });

    const datos = respuesta.data;

    if (!datos.success || datos.usuario?.rol !== 'conductor') {
      throw new Error(
        'La respuesta no contiene una cuenta válida de conductor.'
      );
    }

    if (!datos.token) {
      throw new Error('El servidor no devolvió el token de acceso.');
    }

    await SecureStore.setItemAsync(
      'tura_driver_token',
      datos.token
    );

    await SecureStore.setItemAsync(
      'tura_driver_user',
      JSON.stringify(datos.usuario)
    );

    return datos.usuario;

  } catch (error: any) {
    if (error.response) {
      throw new Error(
        `Error del servidor (${error.response.status}): ${
          error.response.data?.message || 'Solicitud rechazada'
        }`
      );
    }

    if (error.request) {
      throw new Error(
        'No se recibió respuesta del servidor. Comprueba la conexión a Internet.'
      );
    }

    throw error;
  }
}

export async function cerrarSesionConductor() {
  await SecureStore.deleteItemAsync('tura_driver_token');
  await SecureStore.deleteItemAsync('tura_driver_user');
}

export async function obtenerSesionConductor() {
  const token = await SecureStore.getItemAsync('tura_driver_token');
  const usuario = await SecureStore.getItemAsync('tura_driver_user');

  if (!token || !usuario) {
    return null;
  }

  return JSON.parse(usuario);
}
export async function registrarConductor(datos: {
  nombre: string;
  apellido: string;
  telefono: string;
  correo: string;
  password: string;
}) {
  const respuesta = await api.post('/auth/register', {
    nombre: datos.nombre,
    apellido: datos.apellido,
    telefono: datos.telefono,
    correo: datos.correo || null,
    password: datos.password,
    rol: 'conductor',
  });

  return respuesta.data;
}
