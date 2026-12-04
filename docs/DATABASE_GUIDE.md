# Guía de Base de Datos, Arquitectura, Respaldo y Despliegue — LA VASA DE LOS FAMOSOS 2026

## 1. Análisis de Arquitectura y Compatibilidad con Netlify

### Motor Dual Real (Sin Simulación ni `localStorage`)
La aplicación implementa un adaptador relacional unificado (`src/lib/db/adapter.ts`) conectado directamente a todas las rutas de API del backend (`/api/*`). Selecciona automáticamente el motor según las variables de entorno:

| Escenario de Despliegue | Motor Activado | Activación | Persistencia entre Despliegues |
| :--- | :--- | :--- | :--- |
| **Netlify / Nube Serverless** | **PostgreSQL administrado** (`pg.Pool`, hasta 20 conexiones) | Definir `DATABASE_URL=postgresql://...` (Neon / Netlify DB / Supabase / Railway) | **Total** (BD externa persistente independiente de funciones efímeras) |
| **Laptop de Producción (Wi-Fi del salón) o VPS con disco persistente** | **SQLite en modo WAL endurecido** (`node:sqlite`, `synchronous=FULL`, `busy_timeout=10000`) | Sin `DATABASE_URL` (usa `data/vasada.db` en modo real o `data/vasada-demo.db` en modo pruebas) | **Total** en el volumen/disco local (fuera de `.next/`) |

### Limitaciones de Netlify y Cómo Quedaron Resueltas
1. **Sistema de archivos efímero en Netlify Functions:** Un archivo SQLite local dentro de la carpeta del proyecto **no** sobrevive a reinicios de contenedores serverless ni se comparte entre instancias paralelas en Netlify.
   - **Solución implementada:** Soporte nativo para **PostgreSQL** mediante `pg` (`src/lib/db/adapter.ts`) + migraciones dedicadas (`migrations/postgres/001_robust_schema.sql`). En Netlify solo debes configurar `DATABASE_URL` (por ejemplo, creando una base gratuita/administrada en **Neon PostgreSQL / Netlify DB** o **Supabase**).
2. **Almacenamiento de fotografías en Netlify:** Las imágenes cargadas localmente en `data/uploads/` funcionan en servidor local/VPS; en despliegues serverless como Netlify se recomienda utilizar URLs HTTPS de almacenamiento persistente (Cloudinary / S3 / Supabase Storage) en el campo de fotografía del candidato.
3. **Actualización en tiempo real bajo alta carga:** El stream SSE (`/api/admin/stream`) agrupa actualizaciones en ventanas de `250 ms` para evitar consultas redundantes a la base de datos durante ráfagas de cientos de votos simultáneos.

---

## 2. Diagrama Entidad-Relación (ERD)

```mermaid
erDiagram
    admins ||--o{ audit_logs : "registra"
    admins ||--o{ poll_resets_log : "ejecuta"

    candidates ||--o{ poll_candidates : "participa en"
    polls ||--o{ poll_candidates : "incluye"

    polls ||--o{ guests : "opcionalmente asigna"
    polls ||--o{ votes : "recibe"
    candidates ||--o{ votes : "obtiene"
    guests ||--o| votes : "emite (1 voto unico)"

    poll_resets_log ||--o{ archived_votes : "preserva"
    polls ||--o{ archived_votes : "historico de"

    admins {
        TEXT id PK
        TEXT username UK
        TEXT password_hash
        TEXT display_name
        TEXT role
        INTEGER is_active
        TEXT last_login_at
        TEXT created_at
    }

    candidates {
        TEXT id PK
        TEXT name
        TEXT subtitle
        TEXT bio
        TEXT photo_url
        INTEGER sort_order
        INTEGER is_active
        INTEGER is_archived
        TEXT created_at
        TEXT updated_at
    }

    polls {
        TEXT id PK
        TEXT title
        TEXT description
        INTEGER finalists_count
        INTEGER max_votes_per_guest
        INTEGER require_guest_code
        INTEGER results_revealed
        TEXT revealed_at
        TEXT status
        INTEGER is_current
        TEXT reset_version
        TEXT opened_at
        TEXT closed_at
        TEXT created_at
        TEXT updated_at
    }

    poll_candidates {
        TEXT poll_id PK,FK
        TEXT candidate_id PK,FK
        INTEGER display_order
    }

    guests {
        TEXT id PK
        TEXT code UK
        TEXT guest_name
        TEXT table_label
        TEXT poll_id FK
        TEXT status
        TEXT vote_id
        TEXT created_at
        TEXT used_at
    }

    votes {
        TEXT id PK
        TEXT poll_id FK
        TEXT candidate_id FK
        TEXT guest_id FK
        TEXT voter_cookie_hash
        TEXT device_fingerprint_hash
        TEXT dedup_key
        TEXT ip_hash
        TEXT user_agent_short
        TEXT created_at
    }

    poll_resets_log {
        TEXT id PK
        TEXT poll_id
        TEXT poll_title
        INTEGER previous_total_votes
        TEXT snapshot_json
        TEXT reset_by_admin_id
        TEXT reset_by_name
        TEXT reset_at
    }

    archived_votes {
        TEXT id PK
        TEXT reset_log_id FK
        TEXT original_vote_id
        TEXT poll_id
        TEXT candidate_id
        TEXT guest_id
        TEXT voter_cookie_hash
        TEXT device_fingerprint_hash
        TEXT original_created_at
        TEXT archived_at
    }

    audit_logs {
        TEXT id PK
        TEXT admin_id FK
        TEXT actor_username
        TEXT actor_name
        TEXT action
        TEXT entity_type
        TEXT entity_id
        TEXT details_json
        TEXT created_at
    }

    app_settings {
        TEXT key PK
        TEXT value
        TEXT updated_at
    }
```

### Restricciones Clave de Integridad y Rendimiento
- **Unicidad de códigos de invitado:** `UNIQUE INDEX idx_guests_code_unique ON guests(code)`.
- **Cero votos duplicados por invitado y votación:**
  - `UNIQUE INDEX idx_votes_poll_guest_unique ON votes(poll_id, guest_id) WHERE guest_id IS NOT NULL`
  - `UNIQUE INDEX idx_votes_poll_dedup_unique ON votes(poll_id, dedup_key)`
- **Cero votos duplicados en modo QR abierto (sin código):**
  - `UNIQUE INDEX idx_votes_poll_cookie_open ON votes(poll_id, voter_cookie_hash) WHERE guest_id IS NULL`
  - `UNIQUE INDEX idx_votes_poll_fp_open ON votes(poll_id, device_fingerprint_hash) WHERE guest_id IS NULL`
- **Índices de consulta rápida:** `(poll_id, candidate_id)`, `(poll_id, created_at DESC)`, `(status, created_at DESC)` en `guests`, `(created_at DESC)` en `audit_logs`, `(is_active, is_archived, sort_order)` en `candidates`.
- **Operaciones atómicas:** cada voto se valida y registra dentro de una transacción (`BEGIN IMMEDIATE` serializada en SQLite; `BEGIN` + `SELECT ... FOR UPDATE` en PostgreSQL) con reintentos exponenciales controlados (`src/lib/db/retry.ts`).

---

## 3. Variables de Entorno

Copia `.env.example` a `.env.local` (en local) o configúralas en el panel de **Environment Variables** de Netlify (nunca expuestas con prefijo `NEXT_PUBLIC_`):

```env
# Credenciales de Producción
ADMIN_USERNAME=produccion
ADMIN_PASSWORD=CambiaEstaClaveSegura2026!
ADMIN_DISPLAY_NAME=Equipo de Producción
AUTH_SECRET=clave-secreta-aleatoria-de-al-menos-64-caracteres

# Solo necesario para Netlify / nube (PostgreSQL administrado: Neon, Netlify DB, Supabase)
DATABASE_URL=postgresql://usuario:password@host.neon.tech/vasa2026?sslmode=require
DATABASE_SSL=true
DATABASE_POOL_MAX=20

# Límites de protección contra sobrecarga (ajustables para Wi-Fi compartido)
RATE_LIMIT_VOTE_IP_PER_MIN=2500
RATE_LIMIT_VOTE_DEVICE_PER_MIN=15
```

---

## 4. Migraciones y Administración de la Base de Datos

Las migraciones se aplican automáticamente al arrancar la aplicación (`src/lib/db/migrations.ts`) y quedan registradas en `schema_migrations`. También pueden ejecutarse manualmente en cualquier momento:

```powershell
# Aplicar migraciones manualmente (SQLite o PostgreSQL según DATABASE_URL)
npm run db:migrate

# Consultar estado, motor activo, conteo exacto de todas las tablas y respaldos
npm run db:status

# Verificar salud del backend + latencia de BD vía HTTP
# GET /api/health
```

Archivos SQL auditables de referencia:
- `migrations/sqlite/001_robust_schema.sql`
- `migrations/postgres/001_robust_schema.sql`

---

## 5. Estrategia de Copias de Seguridad y Recuperación

### A. Protección al Reiniciar Votaciones desde Producción
Cuando Producción reinicia una votación (`POST /api/admin/polls/[id]/reset` con confirmación `REINICIAR`), **nunca se pierde el historial**:
1. Cada voto individual se copia a `archived_votes` enlazado a su registro de `poll_resets_log`.
2. Se guarda el resumen completo de posiciones/porcentajes en `poll_resets_log`.
3. Se registra el evento `POLL_RESET` en `audit_logs`.
4. Se reactivan los códigos de invitados usados en esa ronda para permitir volver a votar limpiamente.

### B. Crear un Respaldo en Caliente (Online Hot Backup)
Puede ejecutarse **sin detener el evento ni bloquear votos**:
- **Desde el Panel de Producción (`/admin`):** botón verde **"Respaldar BD"**.
- **Desde terminal:**
  ```powershell
  npm run db:backup
  ```
  - En **SQLite**, ejecuta `VACUUM INTO 'backups/<archivo>.db'` (copia atómica consistente) y genera un archivo `.json` con firma **SHA-256**.
  - En **PostgreSQL**, ejecuta una transacción `READ ONLY` consistente y genera un snapshot `.backup.json` con su firma `.sha256`.

### C. Procedimiento de Restauración (SQLite)
1. Detén temporalmente el servidor de la aplicación.
2. Ejecuta el script de restauración indicando el respaldo deseado:
   ```powershell
   npm run db:restore -- backups/vasada-backup-YYYY-MM-DD_HH-MM-SS.db
   ```
   El script valida automáticamente el **SHA-256**, corre `PRAGMA integrity_check`, genera un respaldo preventivo automático de la BD actual antes de sobrescribir y restaura la copia íntegra.
3. Inicia nuevamente el servidor (`npm run evento` o `npm start`) y verifica con `npm run db:status`.

### D. Persistencia tras Actualizar o Desplegar la Aplicación
- En **despliegue local/VPS**, `data/vasada.db` vive fuera de `.next/`, por lo que ejecutar `npm run build` y reiniciar el servidor conserva el 100% de los datos.
- En **Netlify con PostgreSQL (`DATABASE_URL`)**, los datos viven en la base de datos administrada (Neon/Supabase), completamente desacoplados del ciclo de despliegues de Netlify.
