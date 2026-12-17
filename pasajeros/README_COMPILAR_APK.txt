TURA MOVIL PASAJEROS - PROYECTO CORREGIDO
========================================

Contenido
---------
Aplicación Android con Expo SDK 58, React Native 0.88.1 y Expo Router.
Identificador Android: com.turamovil.pasajeros
Backend configurado: https://norvigam.onrender.com/api

Cambios principales
-------------------
- Se completó la pantalla de solicitud de viajes.
- Se conectó la consulta de conductores cercanos al mapa (actualización cada 15 s).
- Se conserva el seguimiento GPS del conductor cada 5 s cuando hay un viaje.
- Se corrigió la navegación desde Inicio hacia Solicitar viaje.
- Se agregó el layout del grupo de autenticación para registrar rutas de login/registro.
- La ubicación GPS ya no se pierde si falla la geocodificación inversa de la dirección.
- Se limpia la sesión si se intenta entrar con una cuenta que no sea de pasajero.
- Se conserva el perfil EAS preview configurado para generar APK.

Compilar APK en Windows 11
--------------------------
1. Extrae la carpeta pasajeros en tu computador.
2. Abre PowerShell dentro de esa carpeta.
3. Ejecuta:

   npm ci
   npx expo-doctor
   npx tsc --noEmit
   npx eas-cli@latest whoami

4. Si EAS no muestra tu cuenta, inicia sesión:

   npx eas-cli@latest login

5. Genera el APK instalable:

   npx eas-cli@latest build --platform android --profile preview

El perfil preview ya tiene distribution=internal y android.buildType=apk.
Cuando EAS termine, mostrará el enlace del APK para descargarlo e instalarlo.

Importante
----------
La compilación APK requiere autenticar la cuenta Expo propietaria del proyecto y
que EAS ejecute la compilación en la nube. Este paquete contiene el código fuente
corregido y la configuración; no contiene un APK compilado.

No se modificó el backend ni se cambiaron las versiones declaradas del proyecto.
