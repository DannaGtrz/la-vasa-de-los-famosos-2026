import fs from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { DatabaseSync } from "node:sqlite";

const OFFICIAL_PARTICIPANTS = [
  {
    name: "Blanca la de las Nieves",
    subtitle: "Actitud, Brillo y Flow Verde-Dorado",
    bio: "Con su icónico moño rojo, polo verde sin mangas, falda amarilla y tenis negros.",
    photoUrl: "/characters/blanca-la-de-las-nieves.png",
    sortOrder: 1,
  },
  {
    name: "Yerikendi",
    subtitle: "Glamour Plateado e Impacto Total",
    bio: "Cabello largo blanco plateado, vestido negro/morado brillante, pulseras rojas y tenis blancos.",
    photoUrl: "/characters/yerikendi.png",
    sortOrder: 2,
  },
  {
    name: "La Chapulina",
    subtitle: "La Reina Enmascarada de Oro",
    bio: "Cabello rubio con corona, antifaz negro, corsé, capa negra y botas doradas.",
    photoUrl: "/characters/la-chapulina.png",
    sortOrder: 3,
  },
  {
    name: "El Monkey",
    subtitle: "El Jefe del Estilo y Pasión Águila",
    bio: "Gorra negra hacia atrás, lentes oscuros, barba, traje gris y playera amarilla del América.",
    photoUrl: "/characters/el-monkey.png",
    sortOrder: 4,
  },
];

function loadIntoSqlite(dbPath) {
  if (!fs.existsSync(dbPath)) {
    console.log("Saltando (no existe):", dbPath);
    return;
  }

  const db = new DatabaseSync(dbPath);
  const now = new Date().toISOString();

  try {
    db.exec("PRAGMA busy_timeout = 10000; PRAGMA foreign_keys = ON;");
    db.exec("BEGIN IMMEDIATE");

    // 1. Upsert the 4 official participants without creating duplicates
    const officialIds = [];
    for (const p of OFFICIAL_PARTICIPANTS) {
      const existing = db
        .prepare("SELECT id FROM candidates WHERE LOWER(name) = LOWER(?) LIMIT 1")
        .get(p.name);

      if (existing) {
        db.prepare(
          `UPDATE candidates
           SET name = ?, subtitle = ?, bio = ?, photo_url = ?, sort_order = ?, is_active = 1, is_archived = 0, updated_at = ?
           WHERE id = ?`
        ).run(
          p.name,
          p.subtitle,
          p.bio,
          p.photoUrl,
          p.sortOrder,
          now,
          existing.id
        );
        officialIds.push(existing.id);
      } else {
        const id = randomUUID();
        db.prepare(
          `INSERT INTO candidates (id, name, subtitle, bio, photo_url, sort_order, is_active, is_archived, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, 1, 0, ?, ?)`
        ).run(
          id,
          p.name,
          p.subtitle,
          p.bio,
          p.photoUrl,
          p.sortOrder,
          now,
          now
        );
        officialIds.push(id);
      }
    }

    // 2. Archive legacy [DEMO] placeholder candidates that have 0 votes (never touch votes or real records)
    const demoPlaceholders = db
      .prepare("SELECT id, name FROM candidates WHERE name LIKE '[DEMO]%'")
      .all();
    for (const dp of demoPlaceholders) {
      const vCount = db
        .prepare("SELECT COUNT(*) as c FROM votes WHERE candidate_id = ?")
        .get(dp.id).c;
      if (vCount === 0) {
        db.prepare(
          "UPDATE candidates SET is_active = 0, is_archived = 1, updated_at = ? WHERE id = ?"
        ).run(now, dp.id);
      }
    }

    // 3. Identify active or current poll (never reset or delete votes)
    let poll =
      db
        .prepare(
          "SELECT id, title, status, is_current FROM polls WHERE status = 'ACTIVE' ORDER BY is_current DESC, updated_at DESC LIMIT 1"
        )
        .get() ||
      db
        .prepare("SELECT id, title, status, is_current FROM polls WHERE is_current = 1 LIMIT 1")
        .get();

    if (!poll) {
      const pollId = randomUUID();
      db.prepare("UPDATE polls SET is_current = 0 WHERE is_current = 1").run();
      db.prepare(
        `INSERT INTO polls (
           id, title, description, finalists_count, max_votes_per_guest, require_guest_code,
           results_revealed, revealed_at, status, is_current, reset_version, opened_at, closed_at, created_at, updated_at
         ) VALUES (?, ?, ?, 4, 1, 0, 0, NULL, 'ACTIVE', 1, '1', ?, NULL, ?, ?)`
      ).run(
        pollId,
        "Votación Oficial — LA VASA DE LOS FAMOSOS 2026",
        "¡Elige a tu estrella favorita entre Blanca la de las Nieves, Yerikendi, La Chapulina y El Monkey!",
        now,
        now,
        now
      );
      poll = { id: pollId, title: "Votación Oficial — LA VASA DE LOS FAMOSOS 2026" };
    } else {
      // Ensure the identified poll is ACTIVE, current on QR, and cleanly titled if it was the old [DEMO] title
      const nextTitle = poll.title.startsWith("[DEMO]")
        ? "Votación Oficial — LA VASA DE LOS FAMOSOS 2026"
        : poll.title;
      db.prepare("UPDATE polls SET is_current = 0 WHERE is_current = 1 AND id != ?").run(
        poll.id
      );
      db.prepare(
        `UPDATE polls
         SET title = ?,
             description = '¡Elige a tu estrella favorita entre Blanca la de las Nieves, Yerikendi, La Chapulina y El Monkey!',
             finalists_count = 4,
             status = 'ACTIVE',
             is_current = 1,
             opened_at = COALESCE(opened_at, ?),
             closed_at = NULL,
             updated_at = ?
         WHERE id = ?`
      ).run(nextTitle, now, now, poll.id);
    }

    // 4. Link strictly the 4 official participants to poll_candidates (keeping any other candidate ONLY if it already has votes)
    const currentLinks = db
      .prepare("SELECT candidate_id FROM poll_candidates WHERE poll_id = ?")
      .all(poll.id);

    for (const link of currentLinks) {
      if (!officialIds.includes(link.candidate_id)) {
        const hasVotes = db
          .prepare(
            "SELECT COUNT(*) as c FROM votes WHERE poll_id = ? AND candidate_id = ?"
          )
          .get(poll.id, link.candidate_id).c;
        if (hasVotes === 0) {
          db.prepare(
            "DELETE FROM poll_candidates WHERE poll_id = ? AND candidate_id = ?"
          ).run(poll.id, link.candidate_id);
        }
      }
    }

    officialIds.forEach((cid, idx) => {
      db.prepare(
        `INSERT INTO poll_candidates (poll_id, candidate_id, display_order)
         VALUES (?, ?, ?)
         ON CONFLICT(poll_id, candidate_id) DO UPDATE SET display_order = excluded.display_order`
      ).run(poll.id, cid, idx + 1);
    });

    db.exec("COMMIT");
    db.exec("PRAGMA wal_checkpoint(TRUNCATE);");

    const linked = db
      .prepare(
        `SELECT c.name, c.photo_url, c.is_active, pc.display_order
         FROM poll_candidates pc
         INNER JOIN candidates c ON c.id = pc.candidate_id
         WHERE pc.poll_id = ?
         ORDER BY pc.display_order ASC`
      )
      .all(poll.id);

    console.log(`\n✓ Cargados en ${path.basename(dbPath)} (Encuesta: ${poll.id}, status=ACTIVE):`);
    for (const row of linked) {
      console.log(`   ${row.display_order}. ${row.name} -> ${row.photo_url} (activo=${row.is_active})`);
    }
  } catch (err) {
    try {
      db.exec("ROLLBACK");
    } catch {
      // ignore
    }
    throw err;
  } finally {
    db.close();
  }
}

loadIntoSqlite(path.resolve(process.cwd(), "data", "vasada.db"));
loadIntoSqlite(path.resolve(process.cwd(), "data", "vasada-demo.db"));
