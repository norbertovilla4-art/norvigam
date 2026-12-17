 import { useEffect, useMemo, useRef, useState } from 'react';
import * as ExpoLocation from 'expo-location';
import {
  ActivityIndicator,
  Alert,
  Linking,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import WebView, { type WebViewMessageEvent } from 'react-native-webview';

import { api } from '../../services/api';
import { actualizarUbicacion } from '../../services/ubicaciones.service';
import {
  cambiarEstadoViaje,
  type SolicitudViaje,
} from '../../services/viajes.service';

type Coordenada = {
  latitude: number;
  longitude: number;
};

type UbicacionGPS = {
  latitud: number;
  longitud: number;
};

function convertirCoordenada(latitud: unknown, longitud: unknown): Coordenada | null {
  const lat = Number(latitud);
  const lon = Number(longitud);

  if (
    !Number.isFinite(lat) ||
    !Number.isFinite(lon) ||
    lat < -90 ||
    lat > 90 ||
    lon < -180 ||
    lon > 180
  ) {
    return null;
  }

  return { latitude: lat, longitude: lon };
}

function crearMapaHTML(origen: Coordenada | null, destino: Coordenada | null): string {
  // La configuración se serializa como JSON para insertar coordenadas numéricas seguras.
  const configuracion = JSON.stringify({ origen, destino });

  return `<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no" />
  <title>Mapa Tura Móvil</title>
  <link
    rel="stylesheet"
    href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css"
    integrity="sha256-p4NxAoJBhIIN+hmNHrzRCf9tD/miZyoHS5obTRR9BMY="
    crossorigin=""
  />
  <style>
    html, body, #map {
      width: 100%;
      height: 100%;
      margin: 0;
      padding: 0;
      background: #e9eef3;
      overflow: hidden;
    }
    .leaflet-control-attribution { font-size: 9px; }
    .conductor-icon {
      width: 20px;
      height: 20px;
      border: 3px solid #ffffff;
      border-radius: 50%;
      background: #0877d1;
      box-shadow: 0 1px 6px rgba(0,0,0,.45);
    }
  </style>
</head>
<body>
  <div id="map"></div>
  <script
    src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"
    integrity="sha256-20nQCchB9co0qIjJZRGuk2/Z9VM+kNiyxNV1lvTlZBo="
    crossorigin=""
  ></script>
  <script>
    (function () {
      const config = ${configuracion};
      const puntoInicial = config.origen || config.destino || { latitude: 3.88, longitude: -77.02 };
      const mapa = L.map('map', { zoomControl: true }).setView(
        [puntoInicial.latitude, puntoInicial.longitude], 14
      );

      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        maxZoom: 19,
        attribution: '&copy; OpenStreetMap'
      }).addTo(mapa);

      const puntos = [];
      if (config.origen) {
        const origen = [config.origen.latitude, config.origen.longitude];
        L.marker(origen).addTo(mapa).bindPopup('Recogida del pasajero');
        puntos.push(origen);
      }
      if (config.destino) {
        const destino = [config.destino.latitude, config.destino.longitude];
        L.marker(destino).addTo(mapa).bindPopup('Destino del viaje');
        puntos.push(destino);
      }
      if (puntos.length === 2) {
        L.polyline(puntos, {
          color: '#0877d1',
          weight: 5,
          opacity: 0.85,
          dashArray: '8 7'
        }).addTo(mapa);
        const iguales = puntos[0][0] === puntos[1][0] && puntos[0][1] === puntos[1][1];
        if (iguales) {
          mapa.setView(puntos[0], 16);
        } else {
          mapa.fitBounds(puntos, { padding: [28, 28], maxZoom: 16 });
        }
      } else if (puntos.length === 1) {
        mapa.setView(puntos[0], 16);
      }

      let marcadorConductor = null;
      window.actualizarConductor = function (latitud, longitud) {
        const lat = Number(latitud);
        const lon = Number(longitud);
        if (!Number.isFinite(lat) || !Number.isFinite(lon)) return;
        const posicion = [lat, lon];
        if (!marcadorConductor) {
          const icono = L.divIcon({
            className: '',
            html: '<div class="conductor-icon"></div>',
            iconSize: [26, 26],
            iconAnchor: [13, 13]
          });
          marcadorConductor = L.marker(posicion, { icon: icono, zIndexOffset: 1000 })
            .addTo(mapa)
            .bindPopup('Ubicación del conductor');
        } else {
          marcadorConductor.setLatLng(posicion);
        }
      };

      mapa.whenReady(function () {
        setTimeout(function () {
          mapa.invalidateSize();
          if (window.ReactNativeWebView) {
            window.ReactNativeWebView.postMessage('MAPA_LISTO');
          }
        }, 250);
      });
    })();
  </script>
</body>
</html>`;
}

export default function ViajeActivoScreen() {
  const [viaje, setViaje] = useState<SolicitudViaje | null>(null);
  const [cargando, setCargando] = useState(true);
  const [procesando, setProcesando] = useState(false);
  const mapaRef = useRef<WebView<{}> | null>(null);
  const mapaListoRef = useRef(false);
  const ultimaUbicacionRef = useRef<UbicacionGPS | null>(null);

  const origen = useMemo(
    () => convertirCoordenada(viaje?.origen_latitud, viaje?.origen_longitud),
    [viaje?.origen_latitud, viaje?.origen_longitud]
  );
  const destino = useMemo(
    () => convertirCoordenada(viaje?.destino_latitud, viaje?.destino_longitud),
    [viaje?.destino_latitud, viaje?.destino_longitud]
  );
  const mapaHTML = useMemo(
    () => crearMapaHTML(origen, destino),
    [origen, destino]
  );

  async function cargarViajeActivo() {
    try {
      const respuesta = await api.get('/viajes/mi-viaje-activo');
      setViaje(respuesta.data.viaje || null);
    } catch (error: any) {
      Alert.alert(
        'Error',
        error.response?.data?.message ||
          'No se pudo consultar el viaje activo.'
      );
    } finally {
      setCargando(false);
    }
  }

  useEffect(() => {
    cargarViajeActivo();
  }, []);

  function actualizarMarcadorEnMapa(ubicacion: UbicacionGPS) {
    ultimaUbicacionRef.current = ubicacion;

    if (mapaListoRef.current) {
      const script = `window.actualizarConductor && window.actualizarConductor(${ubicacion.latitud}, ${ubicacion.longitud}); true;`;
      mapaRef.current?.injectJavaScript(script);
    }
  }

  function manejarMensajeMapa(event: WebViewMessageEvent) {
    if (event.nativeEvent.data === 'MAPA_LISTO') {
      mapaListoRef.current = true;
      const ultimaUbicacion = ultimaUbicacionRef.current;
      if (ultimaUbicacion) {
        const script = `window.actualizarConductor && window.actualizarConductor(${ultimaUbicacion.latitud}, ${ultimaUbicacion.longitud}); true;`;
        mapaRef.current?.injectJavaScript(script);
      }
    }
  }

  useEffect(() => {
    if (
      !viaje ||
      !['aceptado', 'en_camino', 'en_curso'].includes(viaje.estado || '')
    ) {
      return;
    }

    let suscripcion: ExpoLocation.LocationSubscription | null = null;
    let cancelado = false;

    async function iniciarSeguimientoGPS() {
      try {
        const permiso = await ExpoLocation.requestForegroundPermissionsAsync();
        console.log('GPS: permiso de ubicación:', permiso.status);

        if (permiso.status !== 'granted') {
          if (!cancelado) {
            Alert.alert(
              'Permiso GPS',
              'Debes permitir el acceso a la ubicación para compartir tu recorrido.'
            );
          }
          return;
        }

        const posicion = await ExpoLocation.getCurrentPositionAsync({
          accuracy: ExpoLocation.Accuracy.Balanced,
        });

        if (cancelado) return;

        const ubicacionInicial = {
          latitud: posicion.coords.latitude,
          longitud: posicion.coords.longitude,
        };
        actualizarMarcadorEnMapa(ubicacionInicial);

        console.log('GPS: enviando primera ubicación');
        await actualizarUbicacion({
          latitud: posicion.coords.latitude,
          longitud: posicion.coords.longitude,
          precision_metros: posicion.coords.accuracy ?? undefined,
        });

        if (cancelado) return;

        suscripcion = await ExpoLocation.watchPositionAsync(
          {
            accuracy: ExpoLocation.Accuracy.Balanced,
            timeInterval: 5000,
            distanceInterval: 5,
          },
          async (nuevaPosicion: ExpoLocation.LocationObject) => {
            const nuevaUbicacion = {
              latitud: nuevaPosicion.coords.latitude,
              longitud: nuevaPosicion.coords.longitude,
            };
            actualizarMarcadorEnMapa(nuevaUbicacion);

            try {
              await actualizarUbicacion({
                latitud: nuevaPosicion.coords.latitude,
                longitud: nuevaPosicion.coords.longitude,
                precision_metros: nuevaPosicion.coords.accuracy ?? undefined,
              });
            } catch (error) {
              console.warn('Error enviando ubicación GPS:', error);
            }
          }
        );

        if (cancelado) {
          suscripcion.remove();
          suscripcion = null;
        }
      } catch (error) {
        console.warn('Error iniciando seguimiento GPS:', error);
      }
    }

    iniciarSeguimientoGPS();

    return () => {
      cancelado = true;
      suscripcion?.remove();
    };
  }, [viaje?.id, viaje?.estado]);

  async function abrirNavegacion(coordenadaDestino: Coordenada | null) {
    if (!coordenadaDestino) {
      Alert.alert('Ubicación no disponible', 'El viaje no tiene coordenadas válidas para navegar.');
      return;
    }

    const ubicacionActual = ultimaUbicacionRef.current;
    let url: string;

    if (ubicacionActual) {
      const ruta = `${ubicacionActual.latitud},${ubicacionActual.longitud};${coordenadaDestino.latitude},${coordenadaDestino.longitude}`;
      url = `https://www.openstreetmap.org/directions?engine=fossgis_osrm_car&route=${encodeURIComponent(ruta)}`;
    } else {
      url = `https://www.openstreetmap.org/?mlat=${coordenadaDestino.latitude}&mlon=${coordenadaDestino.longitude}#map=16/${coordenadaDestino.latitude}/${coordenadaDestino.longitude}`;
    }

    try {
      await Linking.openURL(url);
    } catch {
      Alert.alert('Error', 'No se pudo abrir el mapa de navegación.');
    }
  }

  async function avanzarEstado() {
    if (!viaje || procesando) return;

    const siguienteEstado:
      | 'en_camino'
      | 'en_curso'
      | 'completado'
      | null =
      viaje.estado === 'aceptado'
        ? 'en_camino'
        : viaje.estado === 'en_camino'
          ? 'en_curso'
          : viaje.estado === 'en_curso'
            ? 'completado'
            : null;

    if (!siguienteEstado) return;

    try {
      setProcesando(true);

      const respuesta = await cambiarEstadoViaje(viaje.id, siguienteEstado);
      setViaje(respuesta.viaje || null);

      if (siguienteEstado === 'completado') {
        Alert.alert(
          'Viaje completado',
          'El servicio terminó correctamente.',
          [{ text: 'Aceptar', onPress: () => setViaje(null) }]
        );
      } else {
        Alert.alert('Tura Móvil', 'Estado del viaje actualizado.');
      }
    } catch (error: any) {
      Alert.alert(
        'Error',
        error.response?.data?.message ||
          'No se pudo actualizar el viaje.'
      );
    } finally {
      setProcesando(false);
    }
  }

  if (cargando) {
    return (
      <View style={styles.centrado}>
        <ActivityIndicator size="large" color="#0877D1" />
        <Text>Consultando viaje activo...</Text>
      </View>
    );
  }

  if (!viaje) {
    return (
      <View style={styles.centrado}>
        <Text style={styles.titulo}>No tienes un viaje activo</Text>
        <Text style={styles.descripcion}>
          Cuando aceptes una solicitud, aparecerá aquí.
        </Text>
      </View>
    );
  }

  const estados: Record<string, string> = {
    aceptado: 'VIAJE ACEPTADO',
    en_camino: 'CONDUCTOR EN CAMINO',
    en_curso: 'PASAJERO A BORDO',
    completado: 'VIAJE COMPLETADO',
  };

  const botones: Record<string, string> = {
    aceptado: 'INICIAR CAMINO AL PASAJERO',
    en_camino: 'CONFIRMAR PASAJERO RECOGIDO',
    en_curso: 'FINALIZAR VIAJE',
  };

  return (
    <ScrollView
      style={styles.contenedor}
      contentContainerStyle={styles.contenido}
      showsVerticalScrollIndicator={false}
    >
      <Text style={styles.titulo}>Viaje activo</Text>

      <View style={styles.tarjeta}>
        <Text style={styles.estado}>{estados[viaje.estado || ''] || 'VIAJE ACTIVO'}</Text>

        <Text style={styles.etiqueta}>TIPO DE VEHÍCULO</Text>
        <Text style={styles.valor}>{viaje.tipo_vehiculo}</Text>

        <Text style={styles.etiqueta}>ORIGEN</Text>
        <Text style={styles.valor}>
          {origen
            ? `${origen.latitude.toFixed(5)}, ${origen.longitude.toFixed(5)}`
            : 'Coordenadas no disponibles'}
        </Text>

        <Text style={styles.etiqueta}>DESTINO</Text>
        <Text style={styles.valor}>
          {destino
            ? `${destino.latitude.toFixed(5)}, ${destino.longitude.toFixed(5)}`
            : 'Coordenadas no disponibles'}
        </Text>

        <Text style={styles.etiqueta}>TARIFA</Text>
        <Text style={styles.tarifa}>
          ${Number(viaje.tarifa).toLocaleString('es-CO')} COP
        </Text>
      </View>

      <View style={styles.mapaContenedor}>
        <Text style={styles.tituloMapa}>RECORRIDO DEL VIAJE</Text>
        <WebView<{}>
          ref={mapaRef}
          style={styles.mapa}
          source={{ html: mapaHTML }}
          originWhitelist={['*']}
          javaScriptEnabled
          domStorageEnabled
          scrollEnabled={false}
          onLoadStart={() => {
            mapaListoRef.current = false;
          }}
          onLoadEnd={() => {
            console.log('Mapa OpenStreetMap: documento cargado');
          }}
          onMessage={manejarMensajeMapa}
        />
        <Text style={styles.notaMapa}>
          La línea muestra el trayecto directo entre origen y destino. El punto azul indica la ubicación GPS del conductor.
        </Text>
      </View>

      {(viaje.estado === 'aceptado' || viaje.estado === 'en_camino') && (
        <TouchableOpacity
          style={styles.botonNavegacion}
          onPress={() => abrirNavegacion(origen)}
        >
          <Text style={styles.textoBotonNavegacion}>
            NAVEGAR HACIA EL PASAJERO
          </Text>
        </TouchableOpacity>
      )}

      {viaje.estado === 'en_curso' && (
        <TouchableOpacity
          style={styles.botonNavegacion}
          onPress={() => abrirNavegacion(destino)}
        >
          <Text style={styles.textoBotonNavegacion}>NAVEGAR AL DESTINO</Text>
        </TouchableOpacity>
      )}

      {viaje.estado !== 'completado' && (
        <TouchableOpacity
          style={[styles.boton, procesando && styles.botonDesactivado]}
          disabled={procesando}
          onPress={avanzarEstado}
        >
          {procesando ? (
            <ActivityIndicator color="#FFFFFF" />
          ) : (
            <Text style={styles.textoBoton}>
              {botones[viaje.estado || ''] || 'CONTINUAR'}
            </Text>
          )}
        </TouchableOpacity>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  contenedor: {
    flex: 1,
    backgroundColor: '#F2F5F9',
  },
  contenido: {
    padding: 18,
    paddingTop: 55,
    paddingBottom: 35,
  },
  centrado: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#F2F5F9',
    padding: 20,
  },
  titulo: {
    fontSize: 25,
    fontWeight: 'bold',
    color: '#172B4D',
    marginBottom: 20,
  },
  descripcion: {
    color: '#687386',
    textAlign: 'center',
    marginTop: 10,
  },
  tarjeta: {
    backgroundColor: '#FFFFFF',
    borderRadius: 15,
    padding: 20,
    elevation: 3,
  },
  estado: {
    color: '#0877D1',
    fontWeight: 'bold',
    fontSize: 19,
    marginBottom: 20,
  },
  etiqueta: {
    color: '#687386',
    fontSize: 12,
    fontWeight: 'bold',
    marginTop: 14,
  },
  valor: {
    color: '#172B4D',
    fontSize: 16,
    marginTop: 5,
  },
  tarifa: {
    color: '#16834A',
    fontSize: 25,
    fontWeight: 'bold',
    marginTop: 5,
  },
  boton: {
    backgroundColor: '#0877D1',
    padding: 17,
    borderRadius: 12,
    alignItems: 'center',
    marginTop: 22,
  },
  botonDesactivado: {
    opacity: 0.6,
  },
  textoBoton: {
    color: '#FFFFFF',
    fontWeight: 'bold',
    textAlign: 'center',
  },
  mapaContenedor: {
    backgroundColor: '#FFFFFF',
    borderRadius: 15,
    padding: 12,
    marginTop: 18,
    elevation: 3,
  },
  tituloMapa: {
    color: '#172B4D',
    fontSize: 14,
    fontWeight: 'bold',
    marginBottom: 10,
  },
  mapa: {
    width: '100%',
    height: 250,
    borderRadius: 12,
    backgroundColor: '#E9EEF3',
  },
  notaMapa: {
    color: '#687386',
    fontSize: 11,
    marginTop: 8,
    lineHeight: 16,
  },
  botonNavegacion: {
    backgroundColor: '#16834A',
    padding: 16,
    borderRadius: 12,
    alignItems: 'center',
    marginTop: 15,
  },
  textoBotonNavegacion: {
    color: '#FFFFFF',
    fontWeight: 'bold',
    textAlign: 'center',
  },
});
