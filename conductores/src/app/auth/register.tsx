
import { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  Alert,
  ActivityIndicator,
  ScrollView,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';

import { router } from 'expo-router';
import { registrarConductor } from '../../services/auth.service';

export default function RegisterScreen() {
  const [nombre, setNombre] = useState('');
  const [apellido, setApellido] = useState('');
  const [telefono, setTelefono] = useState('');
  const [correo, setCorreo] = useState('');
  const [password, setPassword] = useState('');
  const [confirmar, setConfirmar] = useState('');
  const [cargando, setCargando] = useState(false);

  async function registrar() {
    if (
      !nombre.trim() ||
      !telefono.trim() ||
      !password ||
      !confirmar
    ) {
      Alert.alert('Datos incompletos', 'Completa los campos obligatorios.');
      return;
    }

    if (password.length < 8) {
      Alert.alert(
        'Contraseña inválida',
        'La contraseña debe tener mínimo 8 caracteres.'
      );
      return;
    }

    if (password !== confirmar) {
      Alert.alert('Error', 'Las contraseñas no coinciden.');
      return;
    }

    if (correo.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(correo.trim())) {
      Alert.alert('Correo inválido', 'Verifica el correo electrónico.');
      return;
    }

    try {
      setCargando(true);

      await registrarConductor({
        nombre: nombre.trim(),
        apellido: apellido.trim(),
        telefono: telefono.trim(),
        correo: correo.trim(),
        password,
      });

      Alert.alert(
        'Registro exitoso',
        'Tu cuenta de conductor fue creada. Ahora puedes iniciar sesión.',
        [
          {
            text: 'Continuar',
            onPress: () => router.replace('/auth/login'),
          },
        ]
      );
    } catch (error: any) {
      const mensaje =
        error.response?.data?.message ||
        error.message ||
        'No fue posible registrar la cuenta.';

      Alert.alert('Error de registro', mensaje);
    } finally {
      setCargando(false);
    }
  }

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView
        contentContainerStyle={styles.scroll}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.card}>
          <Text style={styles.logo}>TURA MÓVIL</Text>
          <Text style={styles.subtitulo}>Registro de conductores</Text>

          <Text style={styles.label}>Nombre *</Text>
          <TextInput
            style={styles.input}
            placeholder="Tu nombre"
            value={nombre}
            onChangeText={setNombre}
            autoCapitalize="words"
          />

          <Text style={styles.label}>Apellido</Text>
          <TextInput
            style={styles.input}
            placeholder="Tus apellidos"
            value={apellido}
            onChangeText={setApellido}
            autoCapitalize="words"
          />

          <Text style={styles.label}>Número de teléfono *</Text>
          <TextInput
            style={styles.input}
            placeholder="3000000000"
            keyboardType="phone-pad"
            value={telefono}
            onChangeText={setTelefono}
          />

          <Text style={styles.label}>Correo electrónico</Text>
          <TextInput
            style={styles.input}
            placeholder="correo@ejemplo.com"
            keyboardType="email-address"
            autoCapitalize="none"
            value={correo}
            onChangeText={setCorreo}
          />

          <Text style={styles.label}>Contraseña *</Text>
          <TextInput
            style={styles.input}
            placeholder="Mínimo 8 caracteres"
            secureTextEntry
            value={password}
            onChangeText={setPassword}
          />

          <Text style={styles.label}>Confirmar contraseña *</Text>
          <TextInput
            style={styles.input}
            placeholder="Repite tu contraseña"
            secureTextEntry
            value={confirmar}
            onChangeText={setConfirmar}
          />

          <TouchableOpacity
            style={styles.boton}
            onPress={registrar}
            disabled={cargando}
          >
            {cargando ? (
              <ActivityIndicator color="#FFFFFF" />
            ) : (
              <Text style={styles.botonTexto}>CREAR CUENTA</Text>
            )}
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.volver}
            onPress={() => router.replace('/auth/login')}
          >
            <Text style={styles.volverTexto}>
              Ya tengo una cuenta. Iniciar sesión
            </Text>
          </TouchableOpacity>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F2F5F9',
  },
  scroll: {
    flexGrow: 1,
    justifyContent: 'center',
    padding: 20,
  },
  card: {
    backgroundColor: '#FFFFFF',
    padding: 24,
    borderRadius: 16,
  },
  logo: {
    color: '#0877D1',
    fontSize: 28,
    fontWeight: 'bold',
    textAlign: 'center',
  },
  subtitulo: {
    color: '#687386',
    fontSize: 16,
    textAlign: 'center',
    marginTop: 8,
    marginBottom: 25,
  },
  label: {
    color: '#172B4D',
    fontWeight: 'bold',
    marginBottom: 7,
  },
  input: {
    borderWidth: 1,
    borderColor: '#D5DCE5',
    borderRadius: 9,
    padding: 13,
    marginBottom: 16,
    fontSize: 16,
    color: '#172B4D',
  },
  boton: {
    backgroundColor: '#0877D1',
    padding: 16,
    borderRadius: 10,
    alignItems: 'center',
    marginTop: 8,
  },
  botonTexto: {
    color: '#FFFFFF',
    fontWeight: 'bold',
    fontSize: 16,
  },
  volver: {
    marginTop: 22,
    alignItems: 'center',
  },
  volverTexto: {
    color: '#0877D1',
    fontWeight: '600',
  },
});
