 import MapaOSM from '@/components/MapaOSM';
import BuscadorDestino from '@/components/BuscadorDestino';

import {
  solicitarViaje,
  obtenerMiViajePasajero,
} from '@/services/auth.service';

import { obtenerUbicacionActual } from '@/services/location.service';

import {
  obtenerConductoresCercanos,
  obtenerUbicacionConductor,
} from '@/services/ubicaciones.service';

import type {
  ConductorCercano,
  UbicacionConductor,
} from '@/services/ubicaciones.service';

import { useEffect, useState } from 'react';

import {
  ActivityIndicator,
  Alert,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';

type Punto = {
  latitud: number;
  longitud: number;
  direccion: string;
};

type TipoVehiculo = 'Moto' | 'Carro' | 'Taxi';

type CoordenadaRuta = {
  latitude: number;
  longitude: number;
};

const ESTADOS_ACTIVOS = [
  'solicitado',
  'aceptado',
  'en_camino',
  'en_curso',
];

const TARIFAS: Record<
  TipoVehiculo,
  {
    base: number;
    kilometro: number;
    minuto: number;
    minimo: number;
  }
> = {
  Moto: {
    base: 2500,
    kilometro: 1200,
    minuto: 180,
    minimo: 4500,
  },

  Carro: {
    base: 4000,
    kilometro: 1800,
    minuto: 250,
    minimo: 7000,
  },

  Taxi: {
    base: 4000,
    kilometro: 1800,
    minuto: 250,
    minimo: 7000,
  },
};

export default function SolicitarScreen() {
  const [ubicacion, setUbicacion] =
    useState<Punto | null>(null);

  const [destino, setDestino] =
    useState<Punto | null>(null);

  const [coordenadasRuta, setCoordenadasRuta] =
    useState<CoordenadaRuta[]>([]);

  const [distanciaKm, setDistanciaKm] =
    useState<number | null>(null);

  const [duracionMinutos, setDuracionMinutos] =
    useState<number | null>(null);

  const [calculandoRuta, setCalculandoRuta] =
    useState(false);

  const [vehiculo, setVehiculo] =
    useState<TipoVehiculo>('Moto');

  const [cargando, setCargando] =
    useState(false);

  const [solicitandoViaje, setSolicitandoViaje] =
    useState(false);

  const [viajeId, setViajeId] =
    useState<string | null>(null);

  const [estadoViaje, setEstadoViaje] =
    useState<string | null>(null);

  const [tarifaServidor, setTarifaServidor] =
    useState<number | null>(null);

  const [ubicacionConductor, setUbicacionConductor] =
    useState<UbicacionConductor | null>(null);

  const [conductoresCercanos, setConductoresCercanos] =
    useState<ConductorCercano[]>([]);

  // ------------------------------------------------
  // ESTADO REAL DEL VIAJE
  // ------------------------------------------------

  const estadoActual = (estadoViaje ?? '').toLowerCase();

  const viajeEnCurso =
    Boolean(viajeId) &&
    ESTADOS_ACTIVOS.includes(estadoActual);

  // ------------------------------------------------
  // CÁLCULO DE TARIFA ESTIMADA
  // ------------------------------------------------

  const tarifaSeleccionada = TARIFAS[vehiculo];

  const precioEstimado =
    distanciaKm !== null && duracionMinutos !== null
      ? Math.max(
          tarifaSeleccionada.minimo,
          Math.round(
            tarifaSeleccionada.base +
              distanciaKm * tarifaSeleccionada.kilometro +
              Math.ceil(duracionMinutos) *
                tarifaSeleccionada.minuto
          )
        )
      : null;

  const precioMostrar =
    tarifaServidor ?? precioEstimado;

  // ------------------------------------------------
  // LIMPIAR RUTA Y TARIFA
  // ------------------------------------------------

  function limpiarRuta() {
    setCoordenadasRuta([]);
    setDistanciaKm(null);
    setDuracionMinutos(null);
    setTarifaServidor(null);
  }

  // ------------------------------------------------
  // CONSULTAR CONDUCTORES CERCANOS
  // ------------------------------------------------

  useEffect(() => {
    if (!ubicacion) {
      setConductoresCercanos([]);
      return;
    }

    let activo = true;

    async function consultarConductores() {
      try {
        const respuesta = await obtenerConductoresCercanos(
          ubicacion!.latitud,
          ubicacion!.longitud,
          10
        );

        if (activo) {
          setConductoresCercanos(
            respuesta.conductores ?? []
          );
        }
      } catch (error) {
        console.log(
          'Error consultando conductores cercanos:',
          error
        );
      }
    }

    void consultarConductores();

    const intervalo = setInterval(() => {
      void consultarConductores();
    }, 15000);

    return () => {
      activo = false;
      clearInterval(intervalo);
    };
  }, [ubicacion]);

  // ------------------------------------------------
  // SINCRONIZAR VIAJE CON EL SERVIDOR
  // IMPORTANTE: IGNORAR VIAJES COMPLETADOS O CANCELADOS
  // ------------------------------------------------

  useEffect(() => {
    let activo = true;
    let consultando = false;

    async function consultarEstadoViaje() {
      if (consultando) return;

      consultando = true;

      try {
        const respuesta = await obtenerMiViajePasajero();

        if (!activo || !respuesta.success) return;

        const viaje = respuesta.viaje;

        if (!viaje) {
          setViajeId(null);
          setEstadoViaje(null);
          setTarifaServidor(null);
          return;
        }

        const estado = String(viaje.estado ?? '')
          .toLowerCase();

        if (ESTADOS_ACTIVOS.includes(estado)) {
          setViajeId(String(viaje.id));
          setEstadoViaje(estado);

          const tarifa = Number(viaje.tarifa);

          if (Number.isFinite(tarifa) && tarifa > 0) {
            setTarifaServidor(tarifa);
          }
        } else {
          // Un viaje terminado no debe bloquear CALCULAR RUTA.
          setViajeId(null);
          setEstadoViaje(estado || null);
          setTarifaServidor(null);
          setUbicacionConductor(null);
        }
      } catch (error) {
        console.log(
          'Error sincronizando viaje:',
          error
        );
      } finally {
        consultando = false;
      }
    }

    void consultarEstadoViaje();

    const intervalo = setInterval(() => {
      void consultarEstadoViaje();
    }, 5000);

    return () => {
      activo = false;
      clearInterval(intervalo);
    };
  }, []);

  // ------------------------------------------------
  // SEGUIMIENTO GPS DEL CONDUCTOR
  // ------------------------------------------------

  useEffect(() => {
    if (
      !viajeId ||
      !['aceptado', 'en_camino', 'en_curso'].includes(
        estadoActual
      )
    ) {
      setUbicacionConductor(null);
      return;
    }

    let activo = true;

    async function consultarGPS() {
      try {
        const respuesta =
          await obtenerUbicacionConductor(viajeId!);

        if (
          activo &&
          respuesta.success &&
          respuesta.ubicacion
        ) {
          setUbicacionConductor(
            respuesta.ubicacion
          );
        }
      } catch (error) {
        console.log(
          'Error consultando GPS del conductor:',
          error
        );
      }
    }

    void consultarGPS();

    const intervalo = setInterval(() => {
      void consultarGPS();
    }, 5000);

    return () => {
      activo = false;
      clearInterval(intervalo);
    };
  }, [viajeId, estadoActual]);

  // ------------------------------------------------
  // OBTENER UBICACIÓN DEL PASAJERO
  // ------------------------------------------------

  async function localizarPasajero() {
    try {
      setCargando(true);

      const resultado = await obtenerUbicacionActual();

      setUbicacion(resultado);

      limpiarRuta();
    } catch (error) {
      Alert.alert(
        'Ubicación no disponible',
        error instanceof Error
          ? error.message
          : 'No se pudo obtener la ubicación GPS.'
      );
    } finally {
      setCargando(false);
    }
  }

  // ------------------------------------------------
  // SELECCIONAR DESTINO EN MAPA O BUSCADOR
  // ------------------------------------------------

  function seleccionarDestino(
    latitud: number,
    longitud: number,
    direccion?: string
  ) {
    if (viajeEnCurso) {
      Alert.alert(
        'Viaje en proceso',
        'No puedes cambiar el destino mientras tienes un viaje activo.'
      );
      return;
    }

    setDestino({
      latitud,
      longitud,
      direccion:
        direccion ||
        `${latitud.toFixed(6)}, ${longitud.toFixed(6)}`,
    });

    limpiarRuta();
  }

  // ------------------------------------------------
  // CALCULAR RUTA CON OSRM
  // ------------------------------------------------

  async function calcularRuta() {
    if (viajeEnCurso) {
      Alert.alert(
        'Viaje activo',
        'Finaliza o cancela el viaje actual antes de solicitar otra ruta.'
      );
      return;
    }

    if (!ubicacion) {
      Alert.alert(
        'Falta ubicación',
        'Primero presiona OBTENER MI UBICACIÓN.'
      );
      return;
    }

    if (!destino) {
      Alert.alert(
        'Falta destino',
        'Selecciona un destino usando el buscador o tocando el mapa.'
      );
      return;
    }

    const coordenadas = [
      ubicacion.latitud,
      ubicacion.longitud,
      destino.latitud,
      destino.longitud,
    ];

    if (
      coordenadas.some(
        (valor) => !Number.isFinite(valor)
      )
    ) {
      Alert.alert(
        'Coordenadas inválidas',
        'Verifica la ubicación de recogida y el destino.'
      );
      return;
    }

    if (
      ubicacion.latitud === destino.latitud &&
      ubicacion.longitud === destino.longitud
    ) {
      Alert.alert(
        'Destino incorrecto',
        'El destino no puede ser igual al punto de recogida.'
      );
      return;
    }

    let temporizador: ReturnType<typeof setTimeout> | undefined;

    const controlador = new AbortController();

    try {
      setCalculandoRuta(true);

      limpiarRuta();

      const url =
        'https://router.project-osrm.org/route/v1/driving/' +
        `${ubicacion.longitud},${ubicacion.latitud};` +
        `${destino.longitud},${destino.latitud}` +
        '?overview=full&geometries=geojson';

      temporizador = setTimeout(() => {
        controlador.abort();
      }, 15000);

      const respuesta = await fetch(url, {
        method: 'GET',
        headers: {
          Accept: 'application/json',
        },
        signal: controlador.signal,
      });

      const datos = await respuesta.json();

      if (!respuesta.ok) {
        throw new Error(
          `Error del servicio de rutas: HTTP ${respuesta.status}`
        );
      }

      if (
        datos.code !== 'Ok' ||
        !Array.isArray(datos.routes) ||
        datos.routes.length === 0
      ) {
        throw new Error(
          'No se encontró una ruta entre los dos puntos.'
        );
      }

      const ruta = datos.routes[0];

      const distancia = Number(ruta.distance);
      const duracion = Number(ruta.duration);

      if (
        !Number.isFinite(distancia) ||
        !Number.isFinite(duracion) ||
        distancia <= 0 ||
        duracion <= 0
      ) {
        throw new Error(
          'El servicio devolvió una ruta inválida.'
        );
      }

      if (
        !ruta.geometry ||
        !Array.isArray(ruta.geometry.coordinates) ||
        ruta.geometry.coordinates.length === 0
      ) {
        throw new Error(
          'No se recibió la geometría de la ruta.'
        );
      }

      const puntos: CoordenadaRuta[] =
        ruta.geometry.coordinates.map(
          (coordenada: [number, number]) => ({
            latitude: Number(coordenada[1]),
            longitude: Number(coordenada[0]),
          })
        );

      setCoordenadasRuta(puntos);

      setDistanciaKm(
        Number((distancia / 1000).toFixed(2))
      );

      setDuracionMinutos(
        Math.ceil(duracion / 60)
      );

      Alert.alert(
        'Ruta calculada',
        `Distancia: ${(distancia / 1000).toFixed(2)} km\nTiempo estimado: ${Math.ceil(duracion / 60)} minutos.`
      );
    } catch (error) {
      const mensaje =
        error instanceof Error
          ? error.name === 'AbortError'
            ? 'El servicio de rutas tardó demasiado en responder. Intenta nuevamente.'
            : error.message
          : 'No se pudo calcular la ruta.';

      Alert.alert(
        'Error al calcular la ruta',
        mensaje
      );
    } finally {
      if (temporizador) {
        clearTimeout(temporizador);
      }

      setCalculandoRuta(false);
    }
  }

  // ------------------------------------------------
  // CONFIRMAR Y REGISTRAR VIAJE
  // ------------------------------------------------

  async function confirmarViaje() {
    if (viajeEnCurso) {
      Alert.alert(
        'Viaje activo',
        'Ya tienes un viaje en proceso.'
      );
      return;
    }

    if (
      !ubicacion ||
      !destino ||
      distanciaKm === null ||
      duracionMinutos === null ||
      precioEstimado === null
    ) {
      Alert.alert(
        'Datos incompletos',
        'Primero obtén tu ubicación, selecciona el destino y calcula la ruta.'
      );
      return;
    }

    try {
      setSolicitandoViaje(true);

      const respuesta = await solicitarViaje({
        origen_latitud: ubicacion.latitud,
        origen_longitud: ubicacion.longitud,
        destino_latitud: destino.latitud,
        destino_longitud: destino.longitud,
        tipo_vehiculo: vehiculo,
        distancia_km: Number(distanciaKm.toFixed(2)),
        duracion_minutos: Math.ceil(duracionMinutos),
        tarifa: precioEstimado,
      });

      const nuevoViaje = respuesta?.viaje;

      if (
        nuevoViaje?.id === undefined ||
        nuevoViaje?.id === null
      ) {
        throw new Error(
          'El servidor no devolvió el identificador del viaje.'
        );
      }

      setViajeId(String(nuevoViaje.id));

      setEstadoViaje(
        String(nuevoViaje.estado ?? 'solicitado').toLowerCase()
      );

      const tarifaConfirmada = Number(nuevoViaje.tarifa);

      if (
        Number.isFinite(tarifaConfirmada) &&
        tarifaConfirmada > 0
      ) {
        setTarifaServidor(tarifaConfirmada);
      }

      Alert.alert(
        '¡Viaje solicitado!',
        `Tu solicitud fue registrada correctamente.\n\nTarifa confirmada: $${Number.isFinite(tarifaConfirmada) && tarifaConfirmada > 0
          ? tarifaConfirmada.toLocaleString('es-CO')
          : precioEstimado.toLocaleString('es-CO')} COP`
      );
    } catch (error) {
      Alert.alert(
        'Error al solicitar el viaje',
        error instanceof Error
          ? error.message
          : 'No se pudo registrar el viaje.'
      );
    } finally {
      setSolicitandoViaje(false);
    }
  }

  // ------------------------------------------------
  // INTERFAZ
  // ------------------------------------------------

  return (
    <View style={styles.container}>

      <Text style={styles.titulo}>
        TURA MÓVIL
      </Text>

      <Text style={styles.instruccion}>
        Solicita tu transporte en Buenaventura
      </Text>

      {/* MAPA OPENSTREETMAP */}

      <View style={styles.mapaContainer}>
        <MapaOSM
          ubicacion={ubicacion}
          destino={destino}
          conductor={
            ubicacionConductor
              ? {
                  latitud: ubicacionConductor.latitud,
                  longitud: ubicacionConductor.longitud,
                  direccion: 'Ubicación del conductor',
                }
              : null
          }
          conductoresCercanos={conductoresCercanos}
          ruta={coordenadasRuta}
          onSeleccionarDestino={seleccionarDestino}
        />
      </View>

      <ScrollView
        style={styles.panelScroll}
        contentContainerStyle={styles.panelScrollContent}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.panel}>

          {/* BUSCADOR DE DESTINO */}

          <Text style={styles.subtitulo}>
            ¿A dónde quieres ir?
          </Text>

          <BuscadorDestino
            ubicacion={ubicacion}
            onSeleccionarDestino={(seleccionado) => {
              seleccionarDestino(
                seleccionado.latitud,
                seleccionado.longitud,
                seleccionado.direccion
              );
            }}
            onEditar={limpiarRuta}
          />

          {/* VEHÍCULO */}

          <Text style={styles.subtitulo}>
            Selecciona tu vehículo
          </Text>

          <View style={styles.vehiculos}>
            {(['Moto', 'Carro', 'Taxi'] as const).map(
              (tipo) => (
                <TouchableOpacity
                  key={tipo}
                  style={[
                    styles.vehiculoBoton,
                    vehiculo === tipo &&
                      styles.vehiculoSeleccionado,
                    viajeEnCurso &&
                      styles.botonDeshabilitado,
                  ]}
                  onPress={() => {
                    if (viajeEnCurso) return;

                    setVehiculo(tipo);
                  }}
                  disabled={viajeEnCurso}
                  accessibilityRole="button"
                  accessibilityState={{
                    selected: vehiculo === tipo,
                    disabled: viajeEnCurso,
                  }}
                >
                  <Text
                    style={[
                      styles.vehiculoTexto,
                      vehiculo === tipo &&
                        styles.vehiculoTextoSeleccionado,
                    ]}
                  >
                    {tipo === 'Moto'
                      ? '🏍️'
                      : tipo === 'Carro'
                        ? '🚗'
                        : '🚕'}

                    {'\n'}

                    {tipo}
                  </Text>
                </TouchableOpacity>
              )
            )}
          </View>

          {/* UBICACIÓN */}

          <Text style={styles.subtitulo}>
            Punto de recogida
          </Text>

          <Text style={styles.direccion}>
            {ubicacion?.direccion ||
              'Obtén primero tu ubicación GPS'}
          </Text>

          <Text style={styles.subtitulo}>
            Destino seleccionado
          </Text>

          <Text style={styles.direccion}>
            {destino?.direccion ||
              'Busca una dirección o selecciona el mapa'}
          </Text>

          {/* CONDUCTORES CERCANOS */}

          <Text style={styles.disponibles}>
            {conductoresCercanos.length} conductor(es)
            disponible(s) en un radio aproximado de 10 km.
          </Text>

          {/* OBTENER GPS */}

          <TouchableOpacity
            style={[
              styles.boton,
              cargando && styles.botonDeshabilitado,
            ]}
            onPress={localizarPasajero}
            disabled={cargando || viajeEnCurso}
          >
            {cargando ? (
              <ActivityIndicator color="#FFFFFF" />
            ) : (
              <Text style={styles.botonTexto}>
                OBTENER MI UBICACIÓN
              </Text>
            )}
          </TouchableOpacity>

          {/* CALCULAR RUTA */}

          <TouchableOpacity
            style={[
              styles.botonRuta,
              (calculandoRuta || viajeEnCurso) &&
                styles.botonDeshabilitado,
            ]}
            onPress={calcularRuta}
            disabled={calculandoRuta || viajeEnCurso}
            accessibilityRole="button"
            accessibilityState={{
              disabled: calculandoRuta || viajeEnCurso,
            }}
          >
            {calculandoRuta ? (
              <ActivityIndicator color="#FFFFFF" />
            ) : (
              <Text style={styles.botonTexto}>
                {viajeEnCurso
                  ? 'VIAJE EN PROCESO'
                  : 'CALCULAR RUTA'}
              </Text>
            )}
          </TouchableOpacity>

          {/* RESULTADO DE LA RUTA */}

          {distanciaKm !== null &&
            duracionMinutos !== null && (
              <View style={styles.resultadoRuta}>
                <Text style={styles.resultadoTexto}>
                  Distancia: {distanciaKm.toFixed(2)} km
                </Text>

                <Text style={styles.resultadoTexto}>
                  Tiempo estimado: {Math.ceil(
                    duracionMinutos
                  )} minutos
                </Text>
              </View>
            )}

          {/* TARIFA */}

          {precioMostrar !== null && (
            <View style={styles.precioContainer}>
              <Text style={styles.precioTitulo}>
                {tarifaServidor !== null
                  ? 'TARIFA CONFIRMADA'
                  : `TARIFA ESTIMADA - ${vehiculo.toUpperCase()}`}
              </Text>

              <Text style={styles.precioValor}>
                ${precioMostrar.toLocaleString('es-CO')} COP
              </Text>

              <Text style={styles.precioNota}>
                {tarifaServidor !== null
                  ? 'Valor registrado por el servidor'
                  : 'Valor aproximado del servicio'}
              </Text>
            </View>
          )}

          {/* CONFIRMAR VIAJE */}

          {precioEstimado !== null &&
            !viajeEnCurso && (
              <TouchableOpacity
                style={[
                  styles.boton,
                  solicitandoViaje &&
                    styles.botonDeshabilitado,
                ]}
                onPress={confirmarViaje}
                disabled={solicitandoViaje}
              >
                {solicitandoViaje ? (
                  <ActivityIndicator color="#FFFFFF" />
                ) : (
                  <Text style={styles.botonTexto}>
                    CONFIRMAR VIAJE
                  </Text>
                )}
              </TouchableOpacity>
            )}

          {/* SEGUIMIENTO DEL VIAJE */}

          {viajeEnCurso && (
            <View style={styles.estadoViaje}>
              <Text style={styles.subtitulo}>
                ESTADO DE TU VIAJE
              </Text>

              <Text style={styles.estadoTexto}>
                {estadoActual === 'solicitado' &&
                  'Buscando conductor...'}

                {estadoActual === 'aceptado' &&
                  '¡Un conductor aceptó tu viaje!'}

                {estadoActual === 'en_camino' &&
                  'El conductor se dirige a recogerte.'}

                {estadoActual === 'en_curso' &&
                  '¡Tu viaje está en curso!'}
              </Text>

              <Text style={styles.seguimiento}>
                Seguimiento GPS actualizado automáticamente.
              </Text>
            </View>
          )}

          <Text style={styles.nota}>
            Tura Móvil · Buenaventura, Colombia
          </Text>

        </View>
      </ScrollView>
    </View>
  );
}

// ------------------------------------------------
// ESTILOS
// ------------------------------------------------

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F2F5F9',
  },

  titulo: {
    fontSize: 23,
    fontWeight: 'bold',
    color: '#0877D1',
    padding: 12,
    textAlign: 'center',
  },

  instruccion: {
    textAlign: 'center',
    color: '#687386',
    marginHorizontal: 14,
    marginBottom: 8,
  },

  mapaContainer: {
    height: 270,
    overflow: 'hidden',
    marginHorizontal: 12,
    borderRadius: 16,
    backgroundColor: '#E5EAF0',
  },

  panelScroll: {
    flex: 1,
  },

  panelScrollContent: {
    paddingBottom: 25,
  },

  panel: {
    backgroundColor: '#FFFFFF',
    padding: 16,
    marginTop: 12,
    marginHorizontal: 12,
    borderRadius: 18,
  },

  subtitulo: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#172B4D',
    marginTop: 12,
  },

  vehiculos: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginVertical: 12,
    gap: 10,
  },

  vehiculoBoton: {
    flex: 1,
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#D5DCE5',
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
  },

  vehiculoSeleccionado: {
    backgroundColor: '#0877D1',
    borderColor: '#0877D1',
  },

  vehiculoTexto: {
    color: '#172B4D',
    fontSize: 15,
    fontWeight: 'bold',
    textAlign: 'center',
    lineHeight: 25,
  },

  vehiculoTextoSeleccionado: {
    color: '#FFFFFF',
  },

  direccion: {
    fontSize: 13,
    color: '#687386',
    marginVertical: 8,
  },

  disponibles: {
    fontSize: 12,
    color: '#16834B',
    marginVertical: 8,
  },

  boton: {
    backgroundColor: '#0877D1',
    padding: 15,
    borderRadius: 10,
    alignItems: 'center',
    marginTop: 10,
  },

  botonDeshabilitado: {
    opacity: 0.55,
  },

  botonRuta: {
    backgroundColor: '#16A05D',
    padding: 15,
    borderRadius: 10,
    alignItems: 'center',
    marginTop: 10,
  },

  botonTexto: {
    color: '#FFFFFF',
    fontWeight: 'bold',
    textAlign: 'center',
  },

  resultadoRuta: {
    backgroundColor: '#EAF3FC',
    padding: 12,
    borderRadius: 10,
    marginTop: 10,
  },

  resultadoTexto: {
    color: '#172B4D',
    fontSize: 15,
    fontWeight: 'bold',
    marginVertical: 3,
  },

  precioContainer: {
    backgroundColor: '#E5F7EC',
    borderWidth: 1,
    borderColor: '#16A05D',
    padding: 14,
    borderRadius: 12,
    marginTop: 12,
    alignItems: 'center',
  },

  precioTitulo: {
    color: '#176B3A',
    fontSize: 13,
    fontWeight: 'bold',
  },

  precioValor: {
    color: '#087A3E',
    fontSize: 26,
    fontWeight: 'bold',
    marginVertical: 6,
  },

  precioNota: {
    color: '#687386',
    fontSize: 12,
  },

  estadoViaje: {
    backgroundColor: '#EAF3FC',
    borderRadius: 12,
    padding: 14,
    marginTop: 12,
  },

  estadoTexto: {
    color: '#0877D1',
    fontWeight: 'bold',
    fontSize: 15,
    marginTop: 8,
  },

  seguimiento: {
    color: '#0877D1',
    fontSize: 12,
    marginTop: 12,
    textAlign: 'center',
  },

  nota: {
    color: '#8994A5',
    textAlign: 'center',
    marginTop: 15,
  },
});