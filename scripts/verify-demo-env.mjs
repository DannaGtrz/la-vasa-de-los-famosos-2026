import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const DATA_DIR = path.resolve(process.cwd(), "data");
const DEMO_DB = "vasada-demo-test.db";
const REAL_DB = "vasada-real-check.db";

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

async function waitForServer(baseUrl, timeoutMs = 30_000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(`${baseUrl}/api/public/poll`);
      if (res.ok) return;
    } catch {
      // keep waiting
    }
    await sleep(300);
  }
  throw new Error(`El servidor en ${baseUrl} no respondió a tiempo.`);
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

function cleanupDb(dbName) {
  for (const suffix of ["", "-wal", "-shm"]) {
    const f = path.join(DATA_DIR, `${dbName}${suffix}`);
    if (fs.existsSync(f)) {
      try {
        fs.unlinkSync(f);
      } catch {
        // ignore
      }
    }
  }
}

async function testDemoMode() {
  const port = 3198;
  const baseUrl = `http://127.0.0.1:${port}`;
  const server = spawn(
    process.execPath,
    [path.resolve("node_modules/next/dist/bin/next"), "start", "-p", String(port)],
    {
      cwd: process.cwd(),
      env: {
        ...process.env,
        VASADA_MODE: "demo",
        VASADA_DB_PATH: DEMO_DB,
        ADMIN_USERNAME: "produccion_prueba",
        ADMIN_PASSWORD: "Prueba2026!",
        ADMIN_DISPLAY_NAME: "Producción (Modo Pruebas)",
      },
      stdio: ["ignore", "pipe", "pipe"],
    }
  );

  let logs = "";
  server.stdout.on("data", (d) => (logs += d.toString()));
  server.stderr.on("data", (d) => (logs += d.toString()));

  try {
    await waitForServer(baseUrl);

    // 1. Protección de rutas admin sin sesión
    const unauthApi = await fetch(`${baseUrl}/api/admin/polls`);
    assert.equal(unauthApi.status, 401);
    const unauthPage = await fetch(`${baseUrl}/admin`, { redirect: "manual" });
    assert.equal(unauthPage.status, 307);
    assert.ok(unauthPage.headers.get("location")?.includes("/admin/login"));
    console.log("✓ [1/10] Rutas administrativas protegidas sin sesión");

    // 2. Login con credenciales de prueba
    const loginRes = await fetch(`${baseUrl}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        username: "produccion_prueba",
        password: "Prueba2026!",
      }),
    });
    assert.equal(loginRes.status, 200);
    const adminCookie = extractSetCookieValue(loginRes, "vasada_admin_session");
    assert.ok(adminCookie);
    console.log("✓ [2/10] Login Producción pruebas válido");

    // 3. 6 candidatos [DEMO] y 1 encuesta [DEMO] en DRAFT
    const candsJson = await (
      await fetch(`${baseUrl}/api/admin/candidates`, {
        headers: { Cookie: adminCookie },
      })
    ).json();
    assert.equal(candsJson.candidates.length, 6);
    assert.ok(candsJson.candidates.every((c) => c.name.startsWith("[DEMO]")));

    const pollsJson = await (
      await fetch(`${baseUrl}/api/admin/polls`, {
        headers: { Cookie: adminCookie },
      })
    ).json();
    assert.equal(pollsJson.polls.length, 1);
    const demoPoll = pollsJson.polls[0];
    assert.ok(demoPoll.title.startsWith("[DEMO]"));
    assert.equal(demoPoll.status, "DRAFT");
    console.log("✓ [3/10] Sembrado automático de 6 candidatos y encuesta [DEMO]");

    // 4. Público en estado DRAFT + bloqueo de voto
    const pubDraft = await (await fetch(`${baseUrl}/api/public/poll`)).json();
    assert.equal(pubDraft.status, "DRAFT");

    const draftVote = await fetch(`${baseUrl}/api/public/vote`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        pollId: demoPoll.id,
        candidateId: candsJson.candidates[0].id,
        deviceFingerprint: "demo-test-device-001",
      }),
    });
    assert.equal(draftVote.status, 409);
    console.log("✓ [4/10] Vista pública muestra estado no disponible en DRAFT");

    // 5. Activar encuesta -> público activo sin resultados
    const actRes = await fetch(
      `${baseUrl}/api/admin/polls/${demoPoll.id}/status`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json", Cookie: adminCookie },
        body: JSON.stringify({ action: "activate" }),
      }
    );
    assert.equal(actRes.status, 200);

    const pubActiveText = await (
      await fetch(`${baseUrl}/api/public/poll`)
    ).text();
    const pubActive = JSON.parse(pubActiveText);
    assert.equal(pubActive.status, "ACTIVE");
    assert.ok(!pubActiveText.includes('"votes"'));
    console.log("✓ [5/10] Encuesta activada para público sin exponer resultados");

    // 6. QR automático usa IP LAN si se accede vía localhost
    const qrRes = await fetch(`${baseUrl}/api/admin/qr`, {
      headers: {
        Cookie: adminCookie,
        Host: `localhost:${port}`,
      },
    });
    assert.equal(qrRes.status, 200);
    const qrJson = await qrRes.json();
    assert.ok(
      !qrJson.voteUrl.includes("localhost") &&
        qrJson.voteUrl.endsWith(`:${port}/votar`),
      `QR debe apuntar a IP LAN, obtenido: ${qrJson.voteUrl}`
    );
    assert.ok(qrJson.dataUrl.startsWith("data:image/png;base64,"));
    console.log("✓ [6/10] Código QR dinámico apunta a IP LAN:", qrJson.voteUrl);

    // 7. Voto público -> conteo en Producción -> anti-duplicado
    const vote1 = await fetch(`${baseUrl}/api/public/vote`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        pollId: demoPoll.id,
        candidateId: candsJson.candidates[0].id,
        deviceFingerprint: "demo-phone-fp-123456",
      }),
    });
    assert.equal(vote1.status, 201);

    const voteDup = await fetch(`${baseUrl}/api/public/vote`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        pollId: demoPoll.id,
        candidateId: candsJson.candidates[1].id,
        deviceFingerprint: "demo-phone-fp-123456",
      }),
    });
    assert.equal(voteDup.status, 409);

    const resAfterVote = await (
      await fetch(`${baseUrl}/api/admin/polls/${demoPoll.id}/results`, {
        headers: { Cookie: adminCookie },
      })
    ).json();
    assert.equal(resAfterVote.ranking.totalVotes, 1);
    console.log("✓ [7/10] Voto registrado, reflejado en Producción y duplicado bloqueado");

    // 8. Cerrar votación -> público CLOSED, resultados en Producción
    const closeRes = await fetch(
      `${baseUrl}/api/admin/polls/${demoPoll.id}/status`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json", Cookie: adminCookie },
        body: JSON.stringify({ action: "close" }),
      }
    );
    assert.equal(closeRes.status, 200);
    const pubClosed = await (await fetch(`${baseUrl}/api/public/poll`)).json();
    assert.equal(pubClosed.status, "CLOSED");
    console.log("✓ [8/10] Cierre de votación sincronizado en público y Producción");

    // 9. Restablecer entorno de pruebas vía API
    const resetDemoRes = await fetch(`${baseUrl}/api/admin/demo/reset`, {
      method: "POST",
      headers: { Cookie: adminCookie },
    });
    assert.equal(resetDemoRes.status, 200);

    const pollsAfterReset = await (
      await fetch(`${baseUrl}/api/admin/polls`, {
        headers: { Cookie: adminCookie },
      })
    ).json();
    assert.equal(pollsAfterReset.polls[0].status, "DRAFT");
    assert.equal(pollsAfterReset.polls[0].totalVotes, 0);
    console.log("✓ [9/10] Restablecimiento limpio de datos de prueba");
  } catch (err) {
    console.error("Fallo en testDemoMode:\n", logs);
    throw err;
  } finally {
    server.kill("SIGTERM");
    await sleep(500);
    cleanupDb(DEMO_DB);
  }
}

async function testRealModeIsolation() {
  const port = 3197;
  const baseUrl = `http://127.0.0.1:${port}`;
  const server = spawn(
    process.execPath,
    [path.resolve("node_modules/next/dist/bin/next"), "start", "-p", String(port)],
    {
      cwd: process.cwd(),
      env: {
        ...process.env,
        VASADA_MODE: "production",
        VASADA_DB_PATH: REAL_DB,
        ADMIN_USERNAME: "produccion",
        ADMIN_PASSWORD: "Vasada2026!",
      },
      stdio: ["ignore", "pipe", "pipe"],
    }
  );

  let logs = "";
  server.stdout.on("data", (d) => (logs += d.toString()));
  server.stderr.on("data", (d) => (logs += d.toString()));

  try {
    await waitForServer(baseUrl);

    const loginRes = await fetch(`${baseUrl}/api/auth/login`, {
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

    const candsJson = await (
      await fetch(`${baseUrl}/api/admin/candidates`, {
        headers: { Cookie: adminCookie },
      })
    ).json();
    const pollsJson = await (
      await fetch(`${baseUrl}/api/admin/polls`, {
        headers: { Cookie: adminCookie },
      })
    ).json();
    assert.equal(candsJson.candidates.length, 0);
    assert.equal(pollsJson.polls.length, 0);

    const blockedReset = await fetch(`${baseUrl}/api/admin/demo/reset`, {
      method: "POST",
      headers: { Cookie: adminCookie },
    });
    assert.equal(blockedReset.status, 403);
    console.log("✓ [10/10] Aislamiento real: 0 datos demo y reset bloqueado (403)");
  } catch (err) {
    console.error("Fallo en testRealModeIsolation:\n", logs);
    throw err;
  } finally {
    server.kill("SIGTERM");
    await sleep(500);
    cleanupDb(REAL_DB);
  }
}

async function main() {
  await testDemoMode();
  await testRealModeIsolation();
  console.log("\nTODAS LAS 10 VERIFICACIONES DE MODO PRUEBAS Y AISLAMIENTO PASARON.");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
