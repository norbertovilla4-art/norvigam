 import { useState } from 'react';

import * as SecureStore from 'expo-secure-store';

import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';

export type DestinoElegido = {
  latitud: number;
  longitud: number;
  direccion: string;
};

type Props = {
  ubicacion: {
    latitud: number;
    longitud: number;
  } | null;

  onSeleccionarDestino: (
    destino: DestinoElegido
  ) => void;

  onEditar: () => void;
};

type RespuestaBusqueda = {
  success: boolean;
  resultados: DestinoElegido[];
  message?: string;
};

const API_URL = 'https://norvigam.onrender.com/api';

export default function BuscadorDestino({
  ubicacion,
  onSeleccionarDestino,
  onEditar,
}: Props) {
  const [texto, setTexto] = useState('');

  const [resultados, setResultados] = useState<
    DestinoElegido[]
  >([]);

  const [buscando, setBuscando] = useState(false);

  const [error, setError] = useState('');

  const [mensaje, setMensaje] = useState('');

  async function buscarDestinos() {
    const consulta = texto.trim();

    if (consulta.length < 3) {
      setError('Escribe al menos tres caracteres.');
      return;
    }

    try {
      setBuscando(true);
      setError('');
      setMensaje('');
      setResultados([]);

      const token = await SecureStore.getItemAsync(
        'tura_passenger_token'
      );

      if (!token) {
        throw new Error(
          'Debes iniciar sesión para buscar destinos.'
        );
      }

      const parametros = new URLSearchParams({
        q: consulta,
      });

      const respuesta = await fetch(
        `${API_URL}/busqueda/destinos?${parametros.toString()}`,
        {
          method: 'GET',
          headers: {
            Accept: 'application/json',
            Authorization: `Bearer ${token}`,
          },
        }
      );

      const datos =
        await respuesta.json() as RespuestaBusqueda;

      if (!respuesta.ok || !datos.success) {
        throw new Error(
          datos.message ||
          `Error del servidor: ${respuesta.status}`
        );
      }

      setResultados(datos.resultados || []);

      if (!datos.resultados?.length) {
        setError(
          'No encontramos ese lugar en Buenaventura. Prueba con otro nombre o dirección.'
        );
      }

    } catch (e) {
      console.log('Error buscando destino:', e);

      setError(
        e instanceof Error
          ? e.message
          : 'No fue posible buscar el destino.'
      );

    } finally {
      setBuscando(false);
    }
  }

  function elegirDestino(
    destino: DestinoElegido
  ) {
    onSeleccionarDestino(destino);

    setTexto(destino.direccion);

    setResultados([]);

    setError('');

    setMensaje(
      'Destino seleccionado. Ahora calcula la ruta.'
    );
  }

  return (
    <View style={styles.contenedor}>

      <Text style={styles.titulo}>
        ¿A dónde vamos?
      </Text>

      <TextInput
        style={styles.input}
        value={texto}
        onChangeText={(valor) => {
          setTexto(valor);

          setResultados([]);
          setError('');
          setMensaje('');

          onEditar();
        }}
        placeholder="Escribe el nombre del lugar o dirección..."
        placeholderTextColor="#8994A5"
        autoCapitalize="words"
        returnKeyType="search"
        onSubmitEditing={() => {
          void buscarDestinos();
        }}
      />

      <TouchableOpacity
        style={[
          styles.boton,
          (buscando || texto.trim().length < 3) &&
            styles.botonDeshabilitado,
        ]}
        onPress={() => {
          void buscarDestinos();
        }}
        disabled={
          buscando || texto.trim().length < 3
        }
      >
        {buscando ? (
          <ActivityIndicator color="#FFFFFF" />
        ) : (
          <Text style={styles.textoBoton}>
            BUSCAR DESTINO
          </Text>
        )}
      </TouchableOpacity>

      {error !== '' && (
        <Text style={styles.error}>
          {error}
        </Text>
      )}

      {mensaje !== '' && (
        <Text style={styles.mensaje}>
          {mensaje}
        </Text>
      )}

      {resultados.length > 0 && (
        <View style={styles.lista}>
          <Text style={styles.subtitulo}>
            Selecciona el destino correcto:
          </Text>

          <ScrollView
            nestedScrollEnabled
            style={styles.resultados}
          >
            {resultados.map((item, indice) => (
              <TouchableOpacity
                key={`${item.latitud}-${item.longitud}-${indice}`}
                style={styles.resultado}
                onPress={() => elegirDestino(item)}
              >
                <Text style={styles.nombreLugar}>
                  📍 {item.direccion}
                </Text>
              </TouchableOpacity>
            ))}
          </ScrollView>
        </View>
      )}

      <Text style={styles.creditos}>
        Datos de búsqueda © OpenStreetMap contributors
      </Text>

    </View>
  );
}

const styles = StyleSheet.create({
  contenedor: {
    backgroundColor: '#FFFFFF',
    padding: 12,
    marginHorizontal: 12,
    marginBottom: 8,
    borderRadius: 14,
  },

  titulo: {
    fontSize: 17,
    fontWeight: 'bold',
    color: '#172B4D',
    marginBottom: 8,
  },

  input: {
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 12,
    fontSize: 15,
    color: '#172B4D',
    backgroundColor: '#F8FAFC',
  },

  boton: {
    backgroundColor: '#0877D1',
    padding: 13,
    borderRadius: 10,
    alignItems: 'center',
    marginTop: 9,
  },

  botonDeshabilitado: {
    opacity: 0.55,
  },

  textoBoton: {
    color: '#FFFFFF',
    fontWeight: 'bold',
  },

  lista: {
    marginTop: 12,
  },

  subtitulo: {
    color: '#172B4D',
    fontWeight: 'bold',
    marginBottom: 5,
  },

  resultados: {
    maxHeight: 190,
  },

  resultado: {
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
  },

  nombreLugar: {
    fontSize: 14,
    color: '#26364B',
  },

  error: {
    color: '#C62828',
    marginTop: 8,
    fontSize: 13,
  },

  mensaje: {
    color: '#16834B',
    marginTop: 8,
    fontSize: 13,
  },

  creditos: {
    fontSize: 10,
    color: '#8994A5',
    marginTop: 10,
    textAlign: 'center',
  },
});