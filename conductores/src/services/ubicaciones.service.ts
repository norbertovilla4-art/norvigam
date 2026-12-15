
import { api } from './api';

export interface UbicacionGPS {
  latitud: number;
  longitud: number;
  precision_metros?: number;
}

export async function actualizarUbicacion(
  ubicacion: UbicacionGPS
) {
  const respuesta = await api.post(
    '/ubicaciones/actualizar',
    ubicacion
  );

  return respuesta.data;
}
export async function registrarConductor(datos: {
  nombre: string;
  apellido: string;
  telefono: string;
  correo: string;
  password: string;
}) {
  const respuesta = await api.post('/auth/register', {
    ...datos,
    rol: 'conductor',
  });

  return respuesta.data;
}