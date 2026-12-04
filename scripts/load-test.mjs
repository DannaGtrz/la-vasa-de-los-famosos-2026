import assert from "node:assert/strict";
import { spawn, execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";

const PORT = 3196;
const BASE_URL = `http://127.0.0.1:${PORT}`;
const LOAD_DB = "load-test.db";
const DATA_DIR = path.resolve(process.cwd(), "data");
const BACKUPS_DIR = path.resolve(process.cwd(), "backups");

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

function statsFromLatencies(latenciesMs, totalElapsedMs) {
  const sorted = [...latenciesMs].sort((a, b) => a - b);
  const sum = sorted.reduce((acc, v) => acc + v, 0);
  const pct = (p) =>
    sorted[Math.min(sorted.length - 1, Math.floor((p / 100) * sorted.length))] ??
    0;
  return {
    count: sorted.length,
    totalMs: Number(totalElapsedMs.toFixed(1)),
    rps: Number(((sorted.length / Math.max(totalElapsedMs, 1)) * 1000).toFixed(1)),
    minMs: Number((sorted[0] ?? 0).toFixed(1)),
    avgMs: Number((sum / Math.max(sorted.length, 1)).toFixed(1)),
    p50Ms: Number(pct(50).toFixed(1)),
    p95Ms: Number(pct(95).toFixed(1)),
    maxMs: Number((sorted[sorted.length - 1] ?? 0).toFixed(1)),
  };
}

function extractSetCookieValue(res, cookieName) {
  const raw = res.headers.getSetCookie
    ? res.headers.getSetCookie()
    : [res.headers.get("set-cookie") || ""];
  for (const header of raw) {
    const match = header.match(new RegExp(`${cookieName}=([^;]+)`));
    if (match) return `${cookieName}=${match[1]}`;
  }
  return null;
}

async function waitForServer(timeoutMs = 30_000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(`${BASE_URL}/api/health`);
      if (res.ok) return await res.json();
    } catch {
      // wait
    }
    await sleep(300);
  }
  throw new Error("Servidor de pruebas de carga no respondió a tiempo.");
}

function startServer() {
  const proc = spawn(
    process.execPath,
    [path.resolve("node_modules/next/dist/bin/next"), "start", "-p", String(PORT)],
    {
      cwd: process.cwd(),
      env: {
        ...process.env,
        VASADA_MODE: "production",
        VASADA_DB_PATH: LOAD_DB,
        ADMIN_USERNAME: "produccion",
        ADMIN_PASSWORD: "Vasada2026!",
      },
      stdio: ["ignore", "pipe", "pipe"],
    }
  );
  let logs = "";
  proc.stdout.on("data", (d) => (logs += d.toString()));
  proc.stderr.on("data", (d) => (logs += d.toString()));
  return { proc, getLogs: () => logs };
}

async function runPool(items, concurrency, worker) {
  const results = new Array(items.length);
  let cursor = 0;
  async function next() {
    while (true) {
      const idx = cursor++;
      if (idx >= items.length) return;
      results[idx] = await worker(items[idx], idx);
    }
  }
  const workers = Array.from(
    { length: Math.min(concurrency, items.length) },
    () => next()
  );
  await Promise.all(workers);
  return results;
}

function cleanupFiles(createdBackups) {
  for (const suffix of ["", "-wal", "-shm"]) {
    const f = path.join(DATA_DIR, `${LOAD_DB}${suffix}`);
    if (fs.existsSync(f)) {
      try {
        fs.unlinkSync(f);
      } catch {
        // ignore
      }
    }
  }
  const restoredFile = path.join(DATA_DIR, "load-test-restored.db");
  for (const suffix of ["", "-wal", "-shm"]) {
    const f = `${restoredFile}${suffix}`;
    if (fs.existsSync(f)) {
      try {
        fs.unlinkSync(f);
      } catch {
        // ignore
      }
    }
  }
  for (const b of createdBackups) {
    for (const suffix of ["", ".json"]) {
      const f = `${b}${suffix}`;
      if (fs.existsSync(f)) {
        try {
          fs.unlinkSync(f);
        } catch {
          // ignore
        }
      }
    }
  }
}

async function main() {
  const createdBackups = [];
  const report = {
    executedAt: new Date().toISOString(),
    nodeVersion: process.version,
    scenarios: {},
  };

  cleanupFiles([]);

  let srv = startServer();
  try {
    const health = await waitForServer();
    assert.equal(health.ok, true);
    report.dialect = health.dialect;
    report.migrationsApplied = health.migrationsApplied;
    console.log(
      `✓ Servidor arriba (${health.dialect}, ${health.migrationsApplied} migraciones, ${health.latencyMs}ms)`
    );

    // Login Production
    const loginRes = await fetch(`${BASE_URL}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        username: "produccion",
        password: "Vasada2026!",
      }),
    });
    assert.equal(loginRes.status, 200);
    const adminCookie = extractSetCookieValue(loginRes, "vasada_admin_session");
    assert.ok(adminCookie);

    // Create 6 candidates
    const candidateIds = [];
    for (let i = 1; i <= 6; i++) {
      const cRes = await fetch(`${BASE_URL}/api/admin/candidates`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Cookie: adminCookie },
        body: JSON.stringify({
          name: `Participante Carga ${i}`,
          subtitle: `Categoría ${i}`,
          bio: `Candidato prueba de carga ${i}`,
          photoUrl: `/demo/demo-${i}.svg`,
          sortOrder: i,
        }),
      });
      assert.equal(cRes.status, 201);
      candidateIds.push((await cRes.json()).candidate.id);
    }

    // Helper to create & activate a poll
    async function createAndActivatePoll(title, requireGuestCode) {
      const pRes = await fetch(`${BASE_URL}/api/admin/polls`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Cookie: adminCookie },
        body: JSON.stringify({
          title,
          description: "Prueba de carga automatizada",
          finalistsCount: 4,
          requireGuestCode,
          candidateIds,
          setAsCurrent: true,
        }),
      });
      assert.equal(pRes.status, 201);
      const pollId = (await pRes.json()).poll.id;

      const actRes = await fetch(`${BASE_URL}/api/admin/polls/${pollId}/status`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Cookie: adminCookie },
        body: JSON.stringify({ action: "activate" }),
      });
      assert.equal(actRes.status, 200);
      return pollId;
    }

    // Helper to generate guest codes
    async function genCodes(count, prefix) {
      const gRes = await fetch(`${BASE_URL}/api/admin/guests`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Cookie: adminCookie },
        body: JSON.stringify({ count, prefix }),
      });
      assert.equal(gRes.status, 201);
      const json = await gRes.json();
      assert.equal(json.count, count);
      return json.created.map((g) => g.code);
    }

    // =========================================================================
    // ESCENARIO 1: 200 votos simultáneos (modo QR abierto, concurrencia 40)
    // =========================================================================
    const poll200Id = await createAndActivatePoll("Prueba Carga 200 Votos", false);
    const items200 = Array.from({ length: 200 }, (_, i) => ({
      candidateId: candidateIds[i % candidateIds.length],
      fp: `load200-device-${i}-${Date.now()}`,
    }));

    const t0_200 = performance.now();
    const res200 = await runPool(items200, 40, async (item) => {
      const s = performance.now();
      const r = await fetch(`${BASE_URL}/api/public/vote`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          pollId: poll200Id,
          candidateId: item.candidateId,
          deviceFingerprint: item.fp,
        }),
      });
      return { status: r.status, ms: performance.now() - s };
    });
    const elapsed200 = performance.now() - t0_200;
    const ok200 = res200.filter((r) => r.status === 201).length;
    const err200 = res200.length - ok200;
    assert.equal(ok200, 200, `Esperados 200 exitosos, obtenidos ${ok200}`);

    const verify200 = await (
      await fetch(`${BASE_URL}/api/admin/polls/${poll200Id}/results`, {
        headers: { Cookie: adminCookie },
      })
    ).json();
    assert.equal(verify200.ranking.totalVotes, 200);
    report.scenarios.votes200 = {
      ...statsFromLatencies(res200.map((r) => r.ms), elapsed200),
      concurrency: 40,
      succeeded: ok200,
      failed: err200,
      dbExactTotal: verify200.ranking.totalVotes,
    };
    console.log("✓ [Escenario 1] 200 votos:", report.scenarios.votes200);

    // =========================================================================
    // ESCENARIO 2: 500 votos simultáneos con códigos de invitado (concurrencia 50)
    // =========================================================================
    const poll500Id = await createAndActivatePoll("Prueba Carga 500 Votos", true);
    const codes500 = await genCodes(500, "L500");

    const t0_500 = performance.now();
    const res500 = await runPool(codes500, 50, async (code, i) => {
      const s = performance.now();
      const r = await fetch(`${BASE_URL}/api/public/vote`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          pollId: poll500Id,
          candidateId: candidateIds[i % candidateIds.length],
          deviceFingerprint: `load500-fp-${i}`,
          guestCode: code,
        }),
      });
      return { status: r.status, ms: performance.now() - s };
    });
    const elapsed500 = performance.now() - t0_500;
    const ok500 = res500.filter((r) => r.status === 201).length;
    assert.equal(ok500, 500, `Esperados 500 exitosos, obtenidos ${ok500}`);

    const verify500 = await (
      await fetch(`${BASE_URL}/api/admin/polls/${poll500Id}/results`, {
        headers: { Cookie: adminCookie },
      })
    ).json();
    assert.equal(verify500.ranking.totalVotes, 500);
    report.scenarios.votes500 = {
      ...statsFromLatencies(res500.map((r) => r.ms), elapsed500),
      concurrency: 50,
      succeeded: ok500,
      failed: res500.length - ok500,
      dbExactTotal: verify500.ranking.totalVotes,
    };
    console.log("✓ [Escenario 2] 500 votos:", report.scenarios.votes500);

    // =========================================================================
    // ESCENARIO 3, 4 y 8: 1,000 votos simultáneos (concurrencia 60) +
    // consultas de resultados en paralelo mientras ingresan votos
    // =========================================================================
    const poll1000Id = await createAndActivatePoll("Prueba Carga 1000 Votos", true);
    const codes1000 = await genCodes(1000, "L1000");

    let stopPollingReads = false;
    const liveReadLatencies = [];
    const liveReadSnapshots = [];
    let liveReadErrors = 0;

    const readerTask = (async () => {
      while (!stopPollingReads) {
        const rs = performance.now();
        try {
          const rr = await fetch(
            `${BASE_URL}/api/admin/polls/${poll1000Id}/results`,
            { headers: { Cookie: adminCookie } }
          );
          if (rr.status === 200) {
            const j = await rr.json();
            liveReadLatencies.push(performance.now() - rs);
            liveReadSnapshots.push(j.ranking.totalVotes);
          } else {
            liveReadErrors++;
          }
        } catch {
          liveReadErrors++;
        }
        await sleep(30);
      }
    })();

    const t0_1000 = performance.now();
    const res1000 = await runPool(codes1000, 60, async (code, i) => {
      const s = performance.now();
      const r = await fetch(`${BASE_URL}/api/public/vote`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          pollId: poll1000Id,
          candidateId: candidateIds[i % candidateIds.length],
          deviceFingerprint: `load1000-fp-${i}`,
          guestCode: code,
        }),
      });
      return { status: r.status, ms: performance.now() - s };
    });
    const elapsed1000 = performance.now() - t0_1000;
    stopPollingReads = true;
    await readerTask;

    const ok1000 = res1000.filter((r) => r.status === 201).length;
    assert.equal(ok1000, 1000, `Esperados 1000 exitosos, obtenidos ${ok1000}`);
    assert.equal(liveReadErrors, 0, "Lecturas en vivo no deben fallar");

    // Verify monotonicity of live read counts
    for (let k = 1; k < liveReadSnapshots.length; k++) {
      assert.ok(
        liveReadSnapshots[k] >= liveReadSnapshots[k - 1],
        "Los resultados en vivo deben ser monotónicamente crecientes"
      );
    }

    const verify1000 = await (
      await fetch(`${BASE_URL}/api/admin/polls/${poll1000Id}/results`, {
        headers: { Cookie: adminCookie },
      })
    ).json();
    assert.equal(verify1000.ranking.totalVotes, 1000);
    const sumByCandidates = verify1000.ranking.ranked.reduce(
      (acc, c) => acc + c.votes,
      0
    );
    assert.equal(sumByCandidates, 1000);

    report.scenarios.votes1000 = {
      ...statsFromLatencies(res1000.map((r) => r.ms), elapsed1000),
      concurrency: 60,
      succeeded: ok1000,
      failed: res1000.length - ok1000,
      dbExactTotal: verify1000.ranking.totalVotes,
      sumByCandidates,
    };
    report.scenarios.concurrentReadsDuringLoad = {
      ...statsFromLatencies(liveReadLatencies, elapsed1000),
      errors: liveReadErrors,
      samplesObserved: liveReadSnapshots.length,
      minObservedVotes: liveReadSnapshots[0] ?? 0,
      maxObservedVotes: liveReadSnapshots[liveReadSnapshots.length - 1] ?? 0,
    };
    console.log("✓ [Escenario 3 & 4] 1,000 votos:", report.scenarios.votes1000);
    console.log(
      "✓ [Escenario 8] Lecturas concurrentes:",
      report.scenarios.concurrentReadsDuringLoad
    );

    // =========================================================================
    // ESCENARIO 5: 10 peticiones simultáneas con el MISMO código de invitado
    // =========================================================================
    const [raceCode] = await genCodes(1, "RACE");
    const t0_race = performance.now();
    const raceRes = await Promise.all(
      Array.from({ length: 10 }, (_, idx) =>
        fetch(`${BASE_URL}/api/public/vote`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            pollId: poll1000Id,
            candidateId: candidateIds[idx % candidateIds.length],
            deviceFingerprint: `race-device-${idx}`,
            guestCode: raceCode,
          }),
        }).then(async (r) => ({ status: r.status, body: await r.json() }))
      )
    );
    const raceElapsed = performance.now() - t0_race;
    const raceAccepted = raceRes.filter((r) => r.status === 201).length;
    const raceRejected = raceRes.filter((r) => r.status === 409).length;
    assert.equal(raceAccepted, 1, "Solo 1 de 10 solicitudes simultáneas con el mismo código debe ganar");
    assert.equal(raceRejected, 9, "Las otras 9 deben ser rechazadas con 409");
    report.scenarios.duplicateGuestCodeRace = {
      parallelAttempts: 10,
      accepted: raceAccepted,
      rejected409: raceRejected,
      totalMs: Number(raceElapsed.toFixed(1)),
    };
    console.log(
      "✓ [Escenario 5] Ataque de código duplicado simultáneo:",
      report.scenarios.duplicateGuestCodeRace
    );

    // =========================================================================
    // ESCENARIO 6: Votar cuando la encuesta está PAUSED
    // =========================================================================
    const [extraCode] = await genCodes(1, "STATE");
    await fetch(`${BASE_URL}/api/admin/polls/${poll1000Id}/status`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: adminCookie },
      body: JSON.stringify({ action: "pause" }),
    });
    const pausedAttempt = await fetch(`${BASE_URL}/api/public/vote`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        pollId: poll1000Id,
        candidateId: candidateIds[0],
        deviceFingerprint: "paused-fp-check",
        guestCode: extraCode,
      }),
    });
    assert.equal(pausedAttempt.status, 409);
    report.scenarios.voteWhilePaused = {
      httpStatus: pausedAttempt.status,
      code: (await pausedAttempt.json()).code,
    };
    console.log("✓ [Escenario 6] Bloqueo en pausa:", report.scenarios.voteWhilePaused);

    // =========================================================================
    // ESCENARIO 7: Votar después de cerrar la encuesta (CLOSED)
    // =========================================================================
    await fetch(`${BASE_URL}/api/admin/polls/${poll1000Id}/status`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: adminCookie },
      body: JSON.stringify({ action: "close" }),
    });
    const closedAttempt = await fetch(`${BASE_URL}/api/public/vote`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        pollId: poll1000Id,
        candidateId: candidateIds[0],
        deviceFingerprint: "closed-fp-check",
        guestCode: extraCode,
      }),
    });
    assert.equal(closedAttempt.status, 409);
    report.scenarios.voteAfterClosed = {
      httpStatus: closedAttempt.status,
      code: (await closedAttempt.json()).code,
    };
    console.log("✓ [Escenario 7] Bloqueo tras cierre:", report.scenarios.voteAfterClosed);

    // =========================================================================
    // REINICIO NO DESTRUCTIVO (archiva los 1,001 votos en archived_votes)
    // =========================================================================
    const resetRes = await fetch(
      `${BASE_URL}/api/admin/polls/${poll1000Id}/reset`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json", Cookie: adminCookie },
        body: JSON.stringify({ confirmation: "REINICIAR" }),
      }
    );
    assert.equal(resetRes.status, 200);
    const resetJson = await resetRes.json();
    assert.equal(resetJson.previousTotalVotes, 1001);
    assert.equal(resetJson.archivedVotesCount, 1001);
    report.scenarios.nonDestructiveReset = {
      previousTotalVotes: resetJson.previousTotalVotes,
      archivedVotesPreserved: resetJson.archivedVotesCount,
    };
    console.log(
      "✓ [Integridad] Reinicio no destructivo:",
      report.scenarios.nonDestructiveReset
    );

    // =========================================================================
    // RESPALDO EN CALIENTE + VERIFICACIÓN DE RESTAURACIÓN
    // =========================================================================
    const backupOut = execFileSync(
      process.execPath,
      [path.resolve("scripts/db-backup.mjs")],
      {
        env: { ...process.env, VASADA_DB_PATH: LOAD_DB },
        encoding: "utf8",
      }
    );
    const matchBackup = backupOut.match(/backups\/([^\s]+)/);
    assert.ok(matchBackup, "Debe crear archivo de respaldo");
    const backupRel = `backups/${matchBackup[1]}`;
    createdBackups.push(path.resolve(process.cwd(), backupRel));

    execFileSync(
      process.execPath,
      [path.resolve("scripts/db-restore.mjs"), backupRel],
      {
        env: { ...process.env, VASADA_DB_PATH: "load-test-restored.db" },
        encoding: "utf8",
      }
    );

    const restoredDb = new DatabaseSync(
      path.join(DATA_DIR, "load-test-restored.db"),
      { readOnly: true }
    );
    const restoredActiveVotes = restoredDb
      .prepare("SELECT COUNT(*) as c FROM votes")
      .get().c;
    const restoredArchivedVotes = restoredDb
      .prepare("SELECT COUNT(*) as c FROM archived_votes")
      .get().c;
    const restoredGuests = restoredDb
      .prepare("SELECT COUNT(*) as c FROM guests")
      .get().c;
    restoredDb.close();

    assert.equal(restoredActiveVotes, 700); // 200 + 500
    assert.equal(restoredArchivedVotes, 1001);
    assert.equal(restoredGuests, 1502); // 500 + 1000 + 1 + 1
    report.scenarios.backupAndRestore = {
      backupFile: backupRel,
      restoredActiveVotes,
      restoredArchivedVotes,
      restoredGuests,
      verified: true,
    };
    console.log("✓ [Respaldo/Restauración]:", report.scenarios.backupAndRestore);

    // =========================================================================
    // PERSISTENCIA TRAS REINICIO COMPLETO DEL SERVIDOR
    // =========================================================================
    srv.proc.kill("SIGTERM");
    await sleep(700);
    srv = startServer();
    await waitForServer();

    const afterRestart500 = await (
      await fetch(`${BASE_URL}/api/admin/polls/${poll500Id}/results`, {
        headers: { Cookie: adminCookie },
      })
    ).json();
    const afterRestartHist = await (
      await fetch(`${BASE_URL}/api/admin/history`, {
        headers: { Cookie: adminCookie },
      })
    ).json();

    assert.equal(afterRestart500.ranking.totalVotes, 500);
    assert.equal(afterRestartHist.totalArchivedVotes, 1001);
    assert.ok(afterRestartHist.auditPagination.total >= 5);
    report.scenarios.persistenceAcrossRestart = {
      poll500VotesAfterRestart: afterRestart500.ranking.totalVotes,
      archivedVotesAfterRestart: afterRestartHist.totalArchivedVotes,
      auditEventsAfterRestart: afterRestartHist.auditPagination.total,
      verified: true,
    };
    console.log(
      "✓ [Persistencia tras reinicio]:",
      report.scenarios.persistenceAcrossRestart
    );

    console.log("\n=== RESUMEN JSON COMPLETO ===");
    console.log(JSON.stringify(report, null, 2));
  } catch (err) {
    console.error("FALLO EN PRUEBAS DE CARGA:", err);
    console.error("Logs servidor:\n", srv.getLogs());
    process.exitCode = 1;
  } finally {
    srv.proc.kill("SIGTERM");
    await sleep(700);
    cleanupFiles(createdBackups);
    // Clean any pre-restore safety snapshot of load-test-restored.db if created
    if (fs.existsSync(BACKUPS_DIR)) {
      for (const f of fs.readdirSync(BACKUPS_DIR)) {
        if (f.includes("load-test")) {
          try {
            fs.unlinkSync(path.join(BACKUPS_DIR, f));
          } catch {
            // ignore
          }
        }
      }
    }
  }
}

main();
