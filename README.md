# Mood

Check-in emocional por ciudad: elegí cómo estás, aportá al mapa y explorá el pulso de otras ciudades. El diario privado sigue disponible como complemento; sus notas nunca alimentan el mapa.

## Flujo

- `/`: Hoy: check-in por ciudad, coincidencias, marcador y misiones.
- `/pulse`: Pulso: mix de emociones de los últimos siete días, ritmo de participación y colección de logros.
- `/circles`: círculo por invitación y mosaicos diarios.
- `/city`: Ciudad: mapa interactivo, comparación de ciudades y misión exploradora.
- `/journal`: diario privado y momentos de hoy.
- `/history`: últimos siete días e historial paginado con filtro por emoción.
- `/settings`: clave de recuperación, recordatorio de calendario, exportación y borrado de cuenta.
- `/s/<token>`: emoción compartida sin identidad, fecha ni nota. Enlace revocable.
- `/privacy`: almacenamiento, privacidad y recuperación.

El rediseño adapta el ZIP `stitch_app_redesign_engaging_sexy.zip`: Epilogue y Manrope alojadas localmente (licencias en `public/fonts/`), superficies claras, acentos violeta/verde y navegación inferior móvil. El tono invita a hacer check-in, explorar, conectar y volver por logros. Las notas privadas son complementarias. No se incorporan las cifras de ejemplo, biometría, IA, supuestos vecinos ni promesas de cifrado/local-only del mockup. El avance de ciudad seguida y el pasaporte se conservan en servidor. Los puntos anteriores quedan archivados.

La mecánica principal vuelve a ser el check-in por ciudad. Las APIs antiguas de Global Pulse siguen desactivadas (410); los nuevos check-ins usan `/api/checkins` y una tabla separada. No se ejecutan los crons antiguos ni se carga OneSignal. El recordatorio es un evento de calendario que el usuario importa y administra.

Cada franja local (00–08, 08–16, 16–24) admite un check-in actualizable. Una restricción única y una función transaccional evitan duplicados concurrentes. La semana suma una pieza por día distinto; repetir franjas no da XP. El puntaje previo queda archivado. Los logros nuevos cuentan días, nunca emociones “positivas” ni horarios. Retirar check-ins actualiza piezas y progreso.

El mapa cuenta solo el último check-in de cada persona en las últimas 24 horas y lo compara con las 24 horas anteriores. Solo devuelve ciudad, emoción, período y conteo: nunca identidad ni nota. La interfaz advierte cuando hay pocas voces. El mapa usa geometría local de Natural Earth (dominio público), sin SDK externo ni token de Mapbox. Fuente: https://github.com/nvkelso/natural-earth-vector/blob/master/geojson/ne_110m_land.geojson

## Instalación local

Node.js 22.22+ y Docker Compose. La instalación usa PostgreSQL y PostgREST aislados, compatibles con el SDK de Supabase. También puede usarse un proyecto Supabase existente configurando `NEXT_PUBLIC_SUPABASE_URL` y `SUPABASE_SERVICE_ROLE_KEY` en lugar de `SUPABASE_REST_URL`.

```bash
npm ci
node scripts/setup-local.mjs
docker compose --env-file .env.deploy up -d db rest
npm run dev -- --hostname 127.0.0.1 --port 3483
```

El script crea `.env.local` y `.env.deploy` con secretos aleatorios, permisos 0600 y sin imprimirlos. No sobrescribe archivos existentes. Nunca subirlos a Git. PostgREST solo escucha en `127.0.0.1:35483`; PostgreSQL no expone un puerto del host.

En un volumen nuevo, `deploy/init-db.sh` aplica las migraciones en orden. En un volumen existente NO vuelve a ejecutarlas: aplicar solo las pendientes con `psql -v ON_ERROR_STOP=1 --single-transaction`, hacer backup antes y notificar `NOTIFY pgrst, 'reload schema'` después.

## Producción

URL pública: https://mood.diegodella.ar. Configurar `NEXT_PUBLIC_APP_URL` antes del build.

```bash
npm run build
docker compose --env-file .env.deploy up -d --build app backup
curl --fail http://127.0.0.1:3483/api/health
```

El Dockerfile de producción copia el build standalone ya verificado, sin reinstalar dependencias en la Raspberry Pi. `deploy/Dockerfile.runtime.dockerignore` excluye secretos y fuentes de la imagen. El proceso corre como usuario `node`, sin capacidades Linux adicionales. Los servicios reinician automáticamente al reiniciar Docker.

Configurar un túnel HTTPS dedicado hacia `http://127.0.0.1:3483`. La configuración del túnel y credenciales locales se guardan fuera de Git; no modificar túneles de otros proyectos.

Esta instalación usa el túnel dedicado `mood`, con configuración y credenciales en `.runtime/`. Para iniciarlo: `docker compose --env-file .env.deploy --profile public up -d tunnel`.

## Datos, recuperación y seguridad

- Identidad: cookie HttpOnly firmada `__Host-mood_session` en producción, restringida al host y con vencimiento validado en servidor. Se preservan sesiones antiguas válidas. Nunca se acepta un UUID del cliente como autenticación. El cliente distingue límites de solicitudes, sesión no conservada y fallos de conexión, y permite reintentar sin recargar.
- Diario: tabla `journal_entries`, RLS activado, acceso exclusivo del servidor. Todas las operaciones filtran por el usuario de la sesión.
- Guardado: emoción y nota en una inserción; ID idempotente para reintentar sin duplicar ni sobrescribir.
- Resumen: agregación de toda la semana en la zona horaria del usuario, independiente de la paginación del historial.
- Compartir: token aleatorio de 192 bits. La página pública selecciona solo `mood`, nunca la fila completa. Borrar el registro o desactivar el enlace revoca el acceso.
- Recuperación: clave aleatoria de 256 bits; solo se almacena SHA-256. Rotar invalida la clave anterior, pero no las sesiones existentes. Sin sesión ni clave no hay recuperación garantizada.
- Límites de solicitudes: contadores atómicos en PostgreSQL, con fallo cerrado si no está disponible. Respuestas personales sin caché.
- No hay cifrado de extremo a extremo. El operador de la infraestructura puede acceder a los datos.

La migración 018 se retiró porque asignaba ubicaciones aleatorias a TODOS los registros. Si ya se ejecutó en otra instalación, restaurar las ubicaciones desde un backup verificado: no pueden reconstruirse automáticamente. Las migraciones 003, 009 y 010 incluyen correcciones necesarias para instalaciones nuevas.

## Backups y operación

`backup` genera un `pg_dump` diario en `backups/`, con permisos privados y retención máxima aproximada de 7 días. Están en el mismo equipo: no protegen frente a pérdida física del disco. La copia externa requiere un destino independiente.

```bash
docker compose --env-file .env.deploy logs --tail 30 app backup
docker compose --env-file .env.deploy exec db pg_isready -U mood_owner -d mood
```

Probar una restauración en una base vacía con `pg_restore --exit-on-error --no-owner`. No restaurar sobre producción sin backup y plan de reversión. `/api/health` verifica la conexión a la tabla del diario y responde 503 ante fallos.

Las métricas iniciales se obtienen como agregados SQL sobre fechas y cuentas con registros, sin copiar notas ni emociones a servicios de analytics. Ver `deploy/metrics.sql`.

## Validación

```bash
npm test
npx tsc --noEmit
npm run lint
npm run build
SMOKE_BASE_URL=http://127.0.0.1:3483 node scripts/smoke-journal.mjs
SMOKE_BASE_URL=http://127.0.0.1:3483 node scripts/browser-smoke.mjs
SMOKE_BASE_URL=http://127.0.0.1:3483 node scripts/smoke-checkins.mjs
SMOKE_BASE_URL=http://127.0.0.1:3483 node scripts/browser-checkins.mjs
```

La prueba de navegador requiere Playwright y Chromium; admite `PLAYWRIGHT_MODULE` (ruta de módulo) y `CHROMIUM_PATH`. Guarda capturas en `artifacts/`. Los smoke tests crean cuentas temporales y las eliminan al terminar.


## Círculos y juego semanal (2026-10)

La migración `023_mood_circles.sql` separa destinos del check-in: mapa público, círculo, o ambos. Los clientes anteriores que mandan `consent: true` siguen publicando solo al mapa. La ciudad es opcional para aportes exclusivos del círculo. Los agregados públicos filtran `public_map` en SQL.

Un círculo por cuenta, hasta doce miembros, invitación aleatoria revocable (solo hash en base), cierre a medianoche en la zona fija del creador. La consulta calcula la ronda con hora del servidor; no requiere cron. Los últimos siete mosaicos se muestran únicamente a miembros actuales y solo desde tres aportantes. No se exponen moods ajenos antes del cierre, identidades ni orden de llegada. Esto reduce exposición, pero no garantiza anonimato en grupos pequeños.

Salir elimina contribuciones grupales; cerrar o borrar al creador elimina el círculo. Los registros personales se conservan. Retirar un registro elimina sus contribuciones vinculadas; una mezcla que queda con menos de tres aportantes se oculta. Un cambio de mood no reescribe una ronda anterior cerrada. El historial en Pulso permite retirar aportes anteriores.

La semana empieza el lunes en la zona del usuario. Varias franjas suman un solo día al objetivo de tres días semanales. El avance de ciudad seguida se guarda en servidor; se completa al consultar otra vez en un día posterior. El logro antiguo de tres franjas se conserva solo para quienes ya lo habían obtenido al migrar.

### Activación y rollback

Aplicar primero la migración con respaldo y publicar después. `mood_features` contiene la bandera `circles`, inicialmente desactivada. Activación: `UPDATE mood_features SET enabled=true WHERE name='circles';`. Desactivación: mismo comando con `false`; no borra datos y bloquea nuevas operaciones grupales. Usar esta bandera como rollback funcional; evitar volver a imágenes que no entiendan registros sin ciudad. La imagen anterior y el dump previo se conservan para recuperación operativa, no para restaurar automáticamente sobre aportes nuevos.

### Verificación y medición

- `npm test`, `npm run typecheck`, `npm run build`.
- `scripts/circles-db-test.sql`: transacción con rollback en base aislada, umbral, privacidad, horarios/DST, retiro y cierre.
- `scripts/circles-concurrency-test.sh`: exclusivamente en `mood_circles_test`, trece ingresos concurrentes, máximo doce miembros.
- `node scripts/smoke-circles.mjs`: API con cuentas efímeras y limpieza final; `SMOKE_BASE_URL` selecciona servidor.
- `node scripts/browser-circles.mjs`: creación, invitación, tres aportantes y check-in privado en Chromium, capturas móvil/escritorio. La visualización de una ronda cerrada usa respuesta simulada; las reglas reales de revelación se prueban por SQL con reloj controlado.
- `scripts/circles-metrics.sql`: agregados de activación y retorno; D7 toma como cohorte el primer check-in observado dentro de la ventana de eventos, no el alta histórica. Interpretar cohortes pequeñas sin atribuir causalidad.

Eventos mínimos deduplicados por cuenta/evento/día; no contienen emociones, ciudad ni notas. La limpieza diaria y cada inserción eliminan eventos de más de treinta días. Exportación incluye únicamente datos propios. No hay push, chat ni ranking de emociones.

La migración `024_archive_participation_points.sql` congela el puntaje anterior. Los nuevos check-ins no suman XP: el progreso nuevo son piezas por día y el objetivo semanal. Aplicar 023 y 024 antes de servir la nueva aplicación.
