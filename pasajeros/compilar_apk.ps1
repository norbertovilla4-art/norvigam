$ErrorActionPreference = 'Stop'

Write-Host '=== TURA MOVIL PASAJEROS: PREPARAR APK ===' -ForegroundColor Cyan

if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
  throw 'Node.js no está instalado. Instala Node.js y vuelve a ejecutar este archivo.'
}
if (-not (Get-Command npm -ErrorAction SilentlyContinue)) {
  throw 'npm no está disponible en PATH.'
}

Write-Host '[1/4] Instalando dependencias...' -ForegroundColor Yellow
npm ci
if ($LASTEXITCODE -ne 0) { throw 'Falló npm ci.' }

Write-Host '[2/4] Revisando configuración Expo...' -ForegroundColor Yellow
npx expo-doctor
if ($LASTEXITCODE -ne 0) { throw 'Expo Doctor reportó errores. Corrígelos antes de compilar.' }

Write-Host '[3/4] Revisando TypeScript...' -ForegroundColor Yellow
npx tsc --noEmit
if ($LASTEXITCODE -ne 0) { throw 'Falló la comprobación TypeScript.' }

Write-Host '[4/4] Comprobando sesión EAS...' -ForegroundColor Yellow
npx eas-cli@latest whoami
if ($LASTEXITCODE -ne 0) {
  Write-Host 'Inicia sesión en Expo:' -ForegroundColor Yellow
  npx eas-cli@latest login
  if ($LASTEXITCODE -ne 0) { throw 'No se pudo iniciar sesión en Expo.' }
}

Write-Host 'Iniciando compilación APK en EAS...' -ForegroundColor Green
npx eas-cli@latest build --platform android --profile preview
if ($LASTEXITCODE -ne 0) { throw 'EAS no pudo iniciar o completar la compilación.' }
