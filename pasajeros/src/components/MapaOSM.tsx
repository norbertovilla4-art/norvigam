 
import { useEffect, useRef, useState } from 'react';
import { StyleSheet } from 'react-native';
import WebView from 'react-native-webview';
import type { ConductorCercano } from '@/services/ubicaciones.service';

type Punto = {
  latitud: number;
  longitud: number;
  direccion: string;
};

type Coordenada = {
  latitude: number;
  longitude: number;
};

type Props = {
  ubicacion: Punto | null;
  destino: Punto | null;
  conductor: Punto | null;
  conductoresCercanos: ConductorCercano[];
  ruta: Coordenada[];
  onSeleccionarDestino: (latitud: number, longitud: number) => void;
};

const HTML_MAPA = `
<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<link rel="stylesheet"
 href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css"/>
<style>
html, body, #map {
  width: 100%;
  height: 100%;
  margin: 0;
  padding: 0;
}
.marcador-vehiculo {
  font-size: 25px;
  text-align: center;
  line-height: 32px;
  background: white;
  border: 2px solid #0877D1;
  border-radius: 50%;
  width: 36px;
  height: 36px;
  box-shadow: 0 2px 5px #555;
}
</style>
</head>
<body>
<div id="map"></div>
<script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script>
<script>
const map = L.map('map').setView([3.8801, -77.0312], 14);

L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
  maxZoom: 19,
  attribution: '&copy; OpenStreetMap contributors'
}).addTo(map);

let marcadorOrigen = null;
let marcadorDestino = null;
let marcadorConductor = null;
let lineaRuta = null;
let marcadoresCercanos = [];
let ultimaUbicacion = null;

map.on('click', function(e) {
  window.ReactNativeWebView.postMessage(JSON.stringify({
    type: 'destination',
    latitude: e.latlng.lat,
    longitude: e.latlng.lng
  }));
});

function iconoVehiculo(tipo) {
  let emoji = '🚗';

  if (tipo === 'Moto') emoji = '🏍️';
  if (tipo === 'Taxi') emoji = '🚕';

  return L.divIcon({
    className: '',
    html: '<div class="marcador-vehiculo">' + emoji + '</div>',
    iconSize: [36, 36],
    iconAnchor: [18, 18]
  });
}

window.actualizarMapa = function(datos) {
  if (marcadorOrigen) map.removeLayer(marcadorOrigen);
  if (marcadorDestino) map.removeLayer(marcadorDestino);
  if (marcadorConductor) map.removeLayer(marcadorConductor);
  if (lineaRuta) map.removeLayer(lineaRuta);

  marcadoresCercanos.forEach(m => map.removeLayer(m));
  marcadoresCercanos = [];

  if (datos.ubicacion) {
    const p = datos.ubicacion;

    marcadorOrigen = L.circleMarker(
      [p.latitud, p.longitud],
      { radius: 9, color: 'blue', fillColor: '#0877D1', fillOpacity: 1 }
    ).addTo(map).bindPopup('Punto de recogida');

    const nuevaUbicacion = p.latitud + ',' + p.longitud;

    if (ultimaUbicacion !== nuevaUbicacion) {
      map.setView([p.latitud, p.longitud], 15);
      ultimaUbicacion = nuevaUbicacion;
    }
  }

  if (datos.destino) {
    const p = datos.destino;
    marcadorDestino = L.marker(
      [p.latitud, p.longitud]
    ).addTo(map).bindPopup('Destino seleccionado');
  }

  if (datos.conductor) {
    const p = datos.conductor;
    marcadorConductor = L.circleMarker(
      [p.latitud, p.longitud],
      { radius: 10, color: 'green', fillColor: '#16A05D', fillOpacity: 1 }
    ).addTo(map).bindPopup('Tu conductor asignado');
  }

  if (datos.conductoresCercanos) {
    datos.conductoresCercanos.forEach(c => {
      if (
        typeof c.latitud !== 'number' ||
        typeof c.longitud !== 'number'
      ) return;

      const marcador = L.marker(
        [c.latitud, c.longitud],
        { icon: iconoVehiculo(c.tipo_vehiculo) }
      ).addTo(map);

      marcador.bindPopup(
        '<b>' + c.tipo_vehiculo + '</b><br>' +
        (c.marca || '') + ' ' + (c.modelo || '') +
        '<br>Distancia: ' + c.distancia_km + ' km'
      );

      marcadoresCercanos.push(marcador);
    });
  }

  if (datos.ruta && datos.ruta.length > 0) {
    lineaRuta = L.polyline(
      datos.ruta.map(p => [p.latitude, p.longitude]),
      {
        color: '#0877D1',
        weight: 5
      }
    ).addTo(map);
  }
};
</script>
</body>
</html>
`;

export default function MapaOSM({
  ubicacion,
  destino,
  conductor,
  conductoresCercanos,
  ruta,
  onSeleccionarDestino
}: Props) {
  const webViewRef = useRef<any>(null);
  const [listo, setListo] = useState(false);

  useEffect(() => {
    if (!listo) return;

    const datos = JSON.stringify({
      ubicacion,
      destino,
      conductor,
      conductoresCercanos,
      ruta
    }).replace(/</g, '\\u003c');

    webViewRef.current?.injectJavaScript(
      `if (window.actualizarMapa) { window.actualizarMapa(${datos}); } true;`
    );
  }, [
    listo,
    ubicacion,
    destino,
    conductor,
    conductoresCercanos,
    ruta
  ]);

  return (
    <WebView
      ref={webViewRef}
      style={styles.mapa}
      source={{ html: HTML_MAPA }}
      javaScriptEnabled
      domStorageEnabled
      originWhitelist={['*']}
      onLoadStart={() => {
        console.log('MAPA: iniciando carga');
      }}
      onLoadEnd={() => {
        console.log('MAPA: terminó la carga');
        setListo(true);
      }}
      onError={(event: any) => {
        console.log('MAPA ERROR:', event.nativeEvent);
      }}
      onHttpError={(event: any) => {
        console.log('MAPA HTTP ERROR:', event.nativeEvent);
      }}
      onMessage={(event: { nativeEvent: { data: string } }) => {
        try {
          const mensaje = JSON.parse(event.nativeEvent.data);

          if (mensaje.type === 'destination') {
            onSeleccionarDestino(
              mensaje.latitude,
              mensaje.longitude
            );
          }
        } catch (error) {
          console.log('Error recibiendo evento del mapa:', error);
        }
      }}
    />
  );
}

const styles = StyleSheet.create({
  mapa: {
    flex: 1
  }
});
