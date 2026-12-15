import * as Location from 'expo-location';

export interface UbicacionPasajero {
  latitud: number;
  longitud: number;
  direccion: string;
}

export async function obtenerUbicacionActual(): Promise<UbicacionPasajero> {
  const permiso = await Location.requestForegroundPermissionsAsync();
  if (permiso.status !== 'granted') {
    throw new Error('Debes permitir el acceso a tu ubicación.');
  }

  const posicion = await Location.getCurrentPositionAsync({
    accuracy: Location.Accuracy.High,
  });
  const latitud = posicion.coords.latitude;
  const longitud = posicion.coords.longitude;

  // La dirección es complementaria: si el servicio de geocodificación falla,
  // conservamos las coordenadas GPS para que el pasajero pueda continuar.
  let direccion = 'Ubicación actual';
  try {
    const direcciones = await Location.reverseGeocodeAsync({
      latitude: latitud,
      longitude: longitud,
    });
    const lugar = direcciones[0];
    if (lugar) {
      direccion = [
        lugar.street,
        lugar.streetNumber,
        lugar.district,
        lugar.city,
      ].filter(Boolean).join(', ') || direccion;
    }
  } catch (error) {
    console.log('No se pudo resolver la dirección GPS:', error);
  }

  return { latitud, longitud, direccion };
}
