# Reporte de Pruebas de Carga y Concurrencia — LA VASA DE LOS FAMOSOS 2026

Todas las cifras de este reporte fueron medidas directamente ejecutando la suite automatizada `npm run test:load` (`scripts/load-test.mjs`) contra el servidor compilado de producción (`next start`) y una base de datos relacional real (sin mocks ni simulaciones).

---

## Entorno de Ejecución Medido

- **Fecha de ejecución:** `2026-12-03T20:59:26.165Z`
- **Runtime:** Node.js `v24.21.0` + Next.js `16.5.0` (modo producción `next start`)
- **Base de datos probada:** SQLite en modo WAL (`PRAGMA journal_mode = WAL; PRAGMA synchronous = FULL; PRAGMA busy_timeout = 10000;`)
- **Migraciones aplicadas:** `2` (`001_create_core_relational_tables`, `002_non_destructive_upgrade_and_indexes`)
- **Latencia base de verificación (`/api/health`):** `0.11 ms`

> **Nota sobre despliegue en nube (PostgreSQL / Netlify):** La prueba siguiente certifica el rendimiento real sobre el servidor local con SQLite WAL endurecido. Si el evento se despliega en Netlify con PostgreSQL administrado (`DATABASE_URL`), se recomienda ejecutar `npm run test:load` apuntando a un entorno de pruebas de la misma instancia PostgreSQL antes del día del evento para validar la latencia de red del proveedor elegido.

---

## Resultados por Escenario

| # | Escenario Probado | Concurrencia | Solicitudes | Exitosas | Errores | Tiempo Total | Rendimiento | p50 | p95 | Máximo | Consistencia BD |
| :- | :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :--- |
| 1 | **200 votos** (QR abierto, 200 dispositivos únicos) | 40 paralelas | 200 | **200** | **0** | 1,838.5 ms | 108.8 req/s | 357.5 ms | 422.8 ms | 671.9 ms | Exacto: `200` votos |
| 2 | **500 votos** (500 códigos de invitado únicos) | 50 paralelas | 500 | **500** | **0** | 5,552.5 ms | 90.0 req/s | 529.6 ms | 873.5 ms | 1,371.7 ms | Exacto: `500` votos |
| 3 & 4 | **1,000 votos simultáneos** (1,000 códigos de invitado) | 60 paralelas | 1,000 | **1,000** | **0** | 10,214.6 ms | 97.9 req/s | 570.5 ms | 1,061.9 ms | 2,369.6 ms | Exacto: `1,000` votos (suma por candidato = `1,000`) |
| 8 | **Lecturas de resultados en vivo durante la carga de 1,000 votos** | Paralelo a carga | 6 lecturas | **6** | **0** | 10,214.6 ms | — | 2,085.2 ms | 2,538.6 ms | 2,538.6 ms | Monotónico (`18` -> `973`), sin bloqueos ni errores |
| 5 | **Ataque de duplicado simultáneo (10 peticiones con el mismo código de invitado)** | 10 simultáneas | 10 | **1 (`201`)** | **9 (`409`)** | 28.7 ms | — | — | — | — | Cero duplicados |
| 6 | **Intento de voto en encuesta `PAUSED`** | 1 | 1 | 0 | **1 (`409`)** | — | — | — | — | — | Rechazado (`POLL_NOT_ACTIVE`) |
| 7 | **Intento de voto tras cerrar encuesta (`CLOSED`)** | 1 | 1 | 0 | **1 (`409`)** | — | — | — | — | — | Rechazado (`POLL_NOT_ACTIVE`) |

---

## Verificaciones Adicionales de Integridad, Respaldo y Persistencia

1. **Reinicio no destructivo de votación (`POST /api/admin/polls/[id]/reset`):**
   - Votos previos en la encuesta de 1,000 (+1 del escenario 5): `1,001`.
   - Registros individuales preservados en `archived_votes`: **`1,001` (100%)**.
   - Votos activos tras reinicio: `0`, códigos de invitado reactivados correctamente.
2. **Respaldo en caliente + Restauración verificada (`db:backup` + `db:restore`):**
   - Respaldo generado en caliente con verificación **SHA-256** y `PRAGMA integrity_check = ok`.
   - Base restaurada verificada directamente: `700` votos activos (`200 + 500`), `1,001` votos archivados y `1,502` invitados registrados intactos.
3. **Persistencia tras reinicio completo del servidor:**
   - Se detuvo el proceso `next start` y se arrancó un nuevo proceso desde cero contra la misma base de datos.
   - Al consultar nuevamente la API: `500` votos intactos en la encuesta de 500, `1,001` votos archivados y `20` eventos registrados en `audit_logs`.

---

## Pruebas Funcionales y de Regresión Complementarias

- **`npm run verify` (`scripts/verify-system.mjs`):** 10/10 pruebas aprobadas (auth `401`, login, uploads PNG, ciclo de vida, privacidad pública, 50 votos paralelos, anti-duplicados cookie/huella, empate exacto en 4.° lugar + ronda de desempate, QR PNG y reinicio).
- **`node scripts/verify-demo-env.mjs`:** 10/10 pruebas aprobadas (aislamiento estricto entre `vasada-demo.db` y `vasada.db`, bloqueo `403` del reset demo en modo real).
