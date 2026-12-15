 
import * as SecureStore from 'expo-secure-store';

const API_URL = 'https://norvigam.onrender.com/api';

export interface UbicacionConductor {
  latitud: number;
  longitud: number;
  precision_metros?: number;
  actualizado_en?: string;
}

export interface ConductorCercano {
  conductor_id: string;
  latitud: number;
  longitud: number;
  ultima_actualizacion: string;
  tipo_vehiculo: 'Moto' | 'Carro' | 'Taxi' | string;
  marca: string;
  modelo: string;
  distancia_km: number;
}

async function obtenerTokenPasajero() {
  const token = await SecureStore.getItemAsync(
    'tura_passenger_token'
  );

  if (!token) {
    throw new Error('Debes iniciar sesión.');
  }

  return token;
}

export async function obtenerUbicacionConductor(viajeId: string) {
  const token = await obtenerTokenPasajero();

  const respuesta = await fetch(
    `${API_URL}/ubicaciones/viaje/${encodeURIComponent(viajeId)}`,
    {
      method: 'GET',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
    }
  );

  const datos = await respuesta.json();

  if (!respuesta.ok || !datos.success) {
    throw new Error(
      datos.message || 'No se pudo consultar la ubicación del conductor.'
    );
  }

  return datos as {
    success: boolean;
    ubicacion: UbicacionConductor | null;
  };
}

export async function obtenerConductoresCercanos(
  latitud: number,
  longitud: number,
  radioKm = 10
) {
  const token = await obtenerTokenPasajero();

  const parametros = new URLSearchParams({
    latitud: String(latitud),
    longitud: String(longitud),
    radio_km: String(radioKm),
  });

  const respuesta = await fetch(
    `${API_URL}/conductores/cercanos?${parametros.toString()}`,
    {
      method: 'GET',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
    }
  );

  const datos = await respuesta.json();

  if (!respuesta.ok || !datos.success) {
    throw new Error(
      datos.message || 'No se pudieron consultar los conductores cercanos.'
    );
  }

  return datos as {
    success: boolean;
    total: number;
    conductores: ConductorCercano[];
  };
}
