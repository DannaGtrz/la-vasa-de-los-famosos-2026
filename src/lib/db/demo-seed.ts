import { randomUUID } from "node:crypto";
import type { DbAdapter } from "@/lib/db/adapter";
import { getActiveDbFileName, isDemoMode } from "@/lib/app-mode";

const DEMO_CANDIDATES = [
  {
    name: "[DEMO] Valeria Montes",
    subtitle: "La Estrella de la Alfombra",
    bio: "Participante de demostración para validar votaciones antes del evento.",
    photoUrl: "/demo/demo-1.svg",
    sortOrder: 1,
  },
  {
    name: "[DEMO] Mateo Salgado",
    subtitle: "El Alma de la Fiesta",
    bio: "Participante de demostración para validar votaciones antes del evento.",
    photoUrl: "/demo/demo-2.svg",
    sortOrder: 2,
  },
  {
    name: "[DEMO] Camila Roldán",
    subtitle: "Reina del Carisma",
    bio: "Participante de demostración para validar votaciones antes del evento.",
    photoUrl: "/demo/demo-3.svg",
    sortOrder: 3,
  },
  {
    name: "[DEMO] Diego Villalobos",
    subtitle: "El Favorito del Público",
    bio: "Participante de demostración para validar votaciones antes del evento.",
    photoUrl: "/demo/demo-4.svg",
    sortOrder: 4,
  },
  {
    name: "[DEMO] Renata Esquivel",
    subtitle: "Brillo de la Noche",
    bio: "Participante de demostración para validar votaciones antes del evento.",
    photoUrl: "/demo/demo-5.svg",
    sortOrder: 5,
  },
  {
    name: "[DEMO] Sebastián Cruz",
    subtitle: "Ícono de Gala",
    bio: "Participante de demostración para validar votaciones antes del evento.",
    photoUrl: "/demo/demo-6.svg",
    sortOrder: 6,
  },
];

export async function seedDemoDatabase(
  adapter: DbAdapter,
  options: { forceReset?: boolean } = {}
): Promise<{
  seeded: boolean;
  candidatesCount: number;
  guestsCount: number;
  pollId: string | null;
}> {
  if (!isDemoMode()) {
    throw new Error(
      "Operación bloqueada: seedDemoDatabase solo puede ejecutarse en modo pruebas (VASADA_MODE=demo)."
    );
  }

  if (adapter.dialect === "sqlite") {
    const dbFile = getActiveDbFileName().toLowerCase();
    if (!dbFile.includes("demo")) {
      throw new Error(
        `Operación bloqueada: la base de datos activa (${dbFile}) no corresponde a un archivo de demostración.`
      );
    }
  }

  const now = new Date().toISOString();
  const forceReset = Boolean(options.forceReset);

  if (!forceReset) {
    const existingCount = await adapter.queryOne<{ total: number | string }>(
      "SELECT COUNT(*) as total FROM candidates"
    );
    const total = Number(existingCount?.total ?? 0);
    if (total > 0) {
      return {
        seeded: false,
        candidatesCount: total,
        guestsCount: 0,
        pollId: null,
      };
    }
  }

  const pollId = randomUUID();

  return adapter.transaction(async (tx) => {
    if (forceReset) {
      await tx.execute("DELETE FROM archived_votes");
      await tx.execute("DELETE FROM votes");
      await tx.execute("DELETE FROM guests");
      await tx.execute("DELETE FROM poll_resets_log");
      await tx.execute("DELETE FROM poll_candidates");
      await tx.execute("DELETE FROM polls");
      await tx.execute("DELETE FROM candidates");
    }

    const candidateIds: string[] = [];
    for (const c of DEMO_CANDIDATES) {
      const cid = randomUUID();
      candidateIds.push(cid);
      await tx.execute(
        `INSERT INTO candidates (id, name, subtitle, bio, photo_url, sort_order, is_active, is_archived, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, 1, 0, ?, ?)`,
        [cid, c.name, c.subtitle, c.bio, c.photoUrl, c.sortOrder, now, now]
      );
    }

    await tx.execute(
      `INSERT INTO polls (
         id, title, description, finalists_count, max_votes_per_guest, require_guest_code,
         results_revealed, status, is_current, reset_version, created_at, updated_at
       ) VALUES (?, ?, ?, 4, 1, 0, 0, 'DRAFT', 1, '1', ?, ?)`,
      [
        pollId,
        "[DEMO] Gala de Prueba — Selección de los 4 Finalistas 2026",
        "Encuesta de demostración para probar el flujo completo desde celular y Producción.",
        now,
        now,
      ]
    );

    for (let idx = 0; idx < candidateIds.length; idx++) {
      await tx.execute(
        "INSERT INTO poll_candidates (poll_id, candidate_id, display_order) VALUES (?, ?, ?)",
        [pollId, candidateIds[idx], idx]
      );
    }

    // Seed 20 sample guest codes clearly labeled for demo testing
    const demoGuestsCount = 20;
    for (let i = 1; i <= demoGuestsCount; i++) {
      const code = `DEMO-${String(i).padStart(4, "0")}`;
      await tx.execute(
        `INSERT INTO guests (id, code, guest_name, table_label, poll_id, status, created_at)
         VALUES (?, ?, ?, ?, NULL, 'ACTIVE', ?)`,
        [
          randomUUID(),
          code,
          `Invitado Prueba ${i}`,
          `Mesa ${Math.ceil(i / 5)}`,
          now,
        ]
      );
    }

    return {
      seeded: true,
      candidatesCount: candidateIds.length,
      guestsCount: demoGuestsCount,
      pollId,
    };
  });
}
