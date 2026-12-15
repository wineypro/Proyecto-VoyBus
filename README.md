# VoyBus

Aplicación móvil de transporte público de Antofagasta (curso Desarrollo de Soluciones Móviles 2026-20, UCN).
El proyecto cubre todos los módulos funcionales del ERS: **cuentas** (ACC), **red de transporte** (RED-01, RED-02 y RED-03), **viaje y solicitud de parada** (VIA-01 a VIA-03), **conductor, turnos y vehículos** (VEH-01 a VEH-03), **administración de la red y operación** (ADM-01 a ADM-04) y **notificaciones y avisos** (NTF-01 a NTF-03).

* Tablero de tareas: [Trello - VoyBus](https://trello.com/invite/b/6ac16544cd0f0bce0bbc9d44/ATTI6af3813f45548a2ffc39b85fcf105f8eFE8344E6/voybus-tablero)
* Integrantes:
  * Israel Bolados (ACC-01, 02, 03, 04, 06, ADM-01 a ADM-04, mejoras visuales de mapas)
  * Adriano Soca (ACC-05, 07, RED-01, 02, 03, VIA-01 a VIA-03, VEH-01 a VEH-03, NTF-01 a NTF-03)

## Estructura

| Carpeta | Contenido |
| ----- | ----- |
| `backend/` | API REST en Node.js + Express 5, Sequelize + SQLite, migraciones Umzug, validación con Zod |
| `frontendmobile/` | App móvil con Expo (SDK 58) y Expo Router |
| `docs/` | Arquitectura, base de datos, casos de uso, diagrama de clases y riesgos |

## Requisitos

* Node.js 20 o superior y npm
* Expo Go en el celular (Android o iOS), con el celular y el computador en la **misma red WiFi**
* Conexión a internet en el celular: el mapa (OpenStreetMap) y el trazado por calles se descargan en línea

## 1. Backend

```bash
cd backend
npm install
cp .env.example .env        # en Windows: copy .env.example .env
npm run db:reset            # crea la base de datos y carga los datos de demostración
npm run dev                 # queda escuchando en http://localhost:3000
```

El archivo `.env` **no se sube a Git**. Sus variables:

| Variable | Uso |
| ----- | ----- |
| `PORT` | Puerto del servidor (3000 por defecto) |
| `DB_PATH` | Ruta del archivo SQLite |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `MAIL_FROM` | Envío de correos (opcional) |

**Correos.** Si `SMTP_USER` y `SMTP_PASS` quedan vacíos, los correos se **simulan**: el código de verificación se imprime en la consola del backend y se devuelve en la respuesta. Para enviar correos reales con Gmail se usa una *contraseña de aplicación* de 16 caracteres (no la contraseña normal de la cuenta). Algunos antivirus bloquean la conexión SMTP: si el envío falla con `self-signed certificate`, hay que desactivar su protección de correo.

### Scripts disponibles en `backend/`

| Comando | Uso |
| ----- | ----- |
| `npm run dev` | Levanta el servidor con recarga automática en `http://localhost:3000` |
| `npm run db:migrate` | Ejecuta migraciones pendientes |
| `npm run db:seed` | Carga los datos de demostración sin borrar cuentas existentes |
| `npm run db:reset` | Borra la BD, corre todas las migraciones y carga el seed inicial |
| `npm run db:seed:vehicles` | Carga los vehículos demo en servicio para pruebas de mapa y viaje |
| `npm run sim:vehicles` | Ejecuta el simulador de movimiento de buses en tiempo real |

## 2. App móvil

```bash
cd frontendmobile
npm install
cp .env.example .env        # en Windows: copy .env.example .env
```

Edita `.env` y pon la **IP de tu computador en la red WiFi** (en el celular `localhost` no sirve):

```
EXPO_PUBLIC_API_URL=http://192.168.1.50:3000
```

Luego:

```bash
npx expo start -c
```

Escanea el QR con Expo Go. Si la app no conecta, revisa que el backend esté corriendo, que la IP sea la correcta y que el firewall permita el puerto 3000. También se puede probar en el navegador con `npm run web` (o presionando `w` en la terminal de Expo).

## Datos de demostración

Los datos cargados por el seed son **ficticios**: 3 líneas (L1, L2, L3), 10 paraderos, 6 recorridos, vehículos demo y turnos de prueba. Los nombres de lugares existen en Antofagasta, pero las coordenadas son aproximadas y los recorridos y horarios son inventados; **no representan el servicio real**.

Cuentas de demostración (contraseña para todas: `VoyBus123!`):

| Rol | Correo | Detalle |
| ----- | ----- | ----- |
| Pasajero | `demo@voybus.cl` | Acceso completo de pasajero |
| Administrador | `admin@voybus.cl` | Panel de administración (`ADM-01` a `ADM-04`) |
| Conductor 1 | `conductor1@voybus.cl` | Código `COND-01`, turno asignado hoy en `BUS-01` (`L1`) |
| Conductor 2 | `conductor2@voybus.cl` | Código `COND-02` |

## Qué incluye

**Cuentas (ACC)**

* ACC-01 Registro con correo, verificación por código de 6 dígitos y términos de privacidad; al terminar se ofrece activar la verificación en dos pasos.
* ACC-02 Inicio de sesión con bloqueo temporal tras 5 intentos fallidos, código de la app autenticadora cuando el 2FA está activo, redirección por rol y acceso como invitado a líneas y paraderos.
* ACC-03 Cierre de sesión con confirmación.
* ACC-04 Recuperación de contraseña por código enviado al correo y cambio de contraseña con la sesión abierta (cierra las demás sesiones).
* ACC-05 Perfil (nombre, alias, foto, cambio de correo con verificación) y favoritos de líneas y paraderos.
* ACC-06 Preferencias: tema claro, oscuro o del sistema, y preferencia de notificaciones.
* ACC-07 Historial personal con filtros por fecha y línea conectado a solicitudes reales de parada.
* Verificación en dos pasos (TOTP RFC 6238) compatible con Google Authenticator, Microsoft Authenticator y Authy, con QR de configuración.

**Red de transporte (RED)**

* RED-01 Listado y búsqueda de líneas, sentidos, días y horarios, recorrido sobre un mapa real y paraderos en orden. Las suspendidas muestran aviso y las desactivadas no aparecen.
* RED-02 Listado y búsqueda de paraderos, mapa, líneas que pasan por cada uno y favoritos.
* RED-03 Visualización de vehículos en circulación en vivo sobre el mapa con filtro por línea.

**Viaje y solicitud de parada (VIA)**

* VIA-01 Vinculación con un vehículo mediante escaneo QR o código manual (registrado o invitado).
* VIA-02 Selección de paradero futuro y envío de solicitud digital de parada.
* VIA-03 Seguimiento automático de la solicitud (`Enviada`, `Próxima`, `Cerrada`) con motivo de cierre y aviso de ubicación atrasada.

**Conductor, turnos y vehículos (VEH)**

* VEH-01 Consulta de asignación, inicio/término de viaje con envío de GPS en tiempo real y aviso de ubicación atrasada.
* VEH-02 Recepción automática (visual y sonora) de alertas de parada agrupadas por paradero y ordenadas por recorrido, descartando paraderos superados.
* VEH-03 Gestión de turnos (inicio/cierre con estado del vehículo, detección de atrasos y términos anticipados según tolerancia), cambio de estado operativo, reporte de incidencias y justificación.

**Administración de la red y operación (ADM)**

* ADM-01 Gestión de líneas, recorridos y paraderos.
* ADM-02 Gestión de conductores y vehículos.
* ADM-03 Gestión de turnos, asignaciones y tolerancia de atraso.
* ADM-04 Monitoreo en vivo de la operación sobre el mapa.

**Notificaciones y avisos (NTF)**

* NTF-01 Avisos al pasajero (registrado o invitado): paradero próximo, viaje finalizado antes de destino, incidencias en el recorrido y líneas favoritas suspendidas (sin duplicados).
* NTF-02 Avisos al conductor: proximidad de inicio de turno, cambios en la asignación, pérdida de GPS, cambios de estado del vehículo e incidencias.
* NTF-03 Avisos al administrador: turnos sin iniciar fuera de tolerancia, nuevas incidencias, vehículos fuera de servicio y viajes con actualización GPS atrasada, con acceso directo al registro relacionado.

## Limitaciones conocidas

* **Registro e inicio de sesión con teléfono, Google o Apple**: no implementados (requieren servicios externos de pago o cuentas de desarrollador).
* **Recuperación de contraseña**: usa un código enviado al correo en lugar de un enlace temporal.
* **Idioma**: solo español.
* **2FA**: no hay códigos de recuperación; si se pierde el celular con la autenticadora, la cuenta no se puede recuperar por la app.
* **Eliminación de cuenta**: no implementada.
* **Términos de privacidad**: texto de ejemplo con fines académicos, sin revisión legal.
* **Mapa**: requiere internet. El trazado por calles usa el servicio público de demostración de OSRM; si no responde, se dibuja una línea recta entre paraderos.
* Las contraseñas de las cuentas de demostración están en el seed solo para pruebas locales.

## Flujo de trabajo

Ramas: `main` ← `dev` ← `IsraelBolados` / `AdrianoSoca`. Los cambios entran a `dev` mediante pull request con merge commit, y `dev` pasa a `main` al cerrar la entrega. Los commits siguen el formato `feat:`, `fix:`, `docs:`, `refactor:`, `chore:`.