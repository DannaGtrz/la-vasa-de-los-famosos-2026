import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const PORT = 3199;
const BASE_URL = `http://127.0.0.1:${PORT}`;
const TEST_DB_NAME = "test-verify.db";
const DATA_DIR = path.resolve(process.cwd(), "data");
const UPLOADS_DIR = path.join(DATA_DIR, "uploads");

// Minimal valid 1x1 PNG buffer
const TINY_PNG = Buffer.from(
  "89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000a49444154789c63000100000500010d0a2db40000000049454e44ae426082",
  "hex"
);

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

async function waitForServer(timeoutMs = 30_000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(`${BASE_URL}/api/public/poll`);
      if (res.ok) return;
    } catch {
      // keep polling
    }
    await sleep(350);
  }
  throw new Error("El servidor de pruebas no respondió a tiempo.");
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

async function main() {
  const uploadedFiles = [];
  const server = spawn(
    process.execPath,
    [path.resolve("node_modules/next/dist/bin/next"), "start", "-p", String(PORT)],
    {
      cwd: process.cwd(),
      env: {
        ...process.env,
        VASADA_DB_PATH: TEST_DB_NAME,
        ADMIN_USERNAME: "produccion",
        ADMIN_PASSWORD: "Vasada2026!",
      },
      stdio: ["ignore", "pipe", "pipe"],
    }
  );

  let serverLogs = "";
  server.stdout.on("data", (d) => (serverLogs += d.toString()));
  server.stderr.on("data", (d) => (serverLogs += d.toString()));

  try {
    await waitForServer();
    console.log("✓ Servidor de pruebas arriba en", BASE_URL);

    // 1. Seguridad de roles: endpoints admin sin cookie deben responder 401
    for (const ep of [
      "/api/admin/candidates",
      "/api/admin/polls",
      "/api/admin/history",
    ]) {
      const r = await fetch(`${BASE_URL}${ep}`);
      assert.equal(r.status, 401, `${ep} sin cookie debe devolver 401`);
    }
    console.log("✓ [1/10] Protección 401 en endpoints administrativos");

    // 2. Login inválido y válido
    const badLogin = await fetch(`${BASE_URL}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username: "produccion", password: "wrong" }),
    });
    assert.equal(badLogin.status, 401, "Login inválido debe devolver 401");

    const goodLogin = await fetch(`${BASE_URL}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username: "produccion", password: "Vasada2026!" }),
    });
    assert.equal(goodLogin.status, 200, "Login válido debe devolver 200");
    const adminCookie = extractSetCookieValue(goodLogin, "vasada_admin_session");
    assert.ok(adminCookie, "Debe emitir cookie vasada_admin_session");
    console.log("✓ [2/10] Autenticación Producción (inválida y válida)");

    // 3. Upload PNG válido, rechazo de archivo falso, creación de 6 candidatos
    const fakeForm = new FormData();
    fakeForm.append(
      "file",
      new Blob(["not-an-image"], { type: "image/png" }),
      "fake.png"
    );
    const badUpload = await fetch(`${BASE_URL}/api/admin/upload`, {
      method: "POST",
      headers: { Cookie: adminCookie },
      body: fakeForm,
    });
    assert.equal(badUpload.status, 400, "Archivo falso debe ser rechazado (400)");

    const realForm = new FormData();
    realForm.append("file", new Blob([TINY_PNG], { type: "image/png" }), "ok.png");
    const goodUpload = await fetch(`${BASE_URL}/api/admin/upload`, {
      method: "POST",
      headers: { Cookie: adminCookie },
      body: realForm,
    });
    assert.equal(goodUpload.status, 200, "PNG válido debe subirse (200)");
    const uploadJson = await goodUpload.json();
    assert.ok(uploadJson.url.startsWith("/api/uploads/"));
    uploadedFiles.push(uploadJson.filename);

    const imgGet = await fetch(`${BASE_URL}${uploadJson.url}`);
    assert.equal(imgGet.status, 200, "GET de imagen subida debe responder 200");

    const candidateIds = [];
    for (let i = 1; i <= 6; i++) {
      const cRes = await fetch(`${BASE_URL}/api/admin/candidates`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Cookie: adminCookie,
        },
        body: JSON.stringify({
          name: `Famoso ${i}`,
          subtitle: `Categoría ${i}`,
          bio: `Bio ${i}`,
          photoUrl: uploadJson.url,
          sortOrder: i,
        }),
      });
      assert.equal(cRes.status, 201);
      const cJson = await cRes.json();
      candidateIds.push(cJson.candidate.id);
    }
    console.log("✓ [3/10] Uploads validados y 6 candidatos creados");

    // 4. Ciclo de vida de encuesta
    const pollRes = await fetch(`${BASE_URL}/api/admin/polls`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Cookie: adminCookie,
      },
      body: JSON.stringify({
        title: "Final Gala 2026",
        description: "Elige a los 4 finalistas",
        finalistsCount: 4,
        candidateIds,
        setAsCurrent: true,
      }),
    });
    assert.equal(pollRes.status, 201);
    const pollId = (await pollRes.json()).poll.id;

    // DRAFT rechaza voto
    const draftVote = await fetch(`${BASE_URL}/api/public/vote`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        pollId,
        candidateId: candidateIds[0],
        deviceFingerprint: "fp-draft-check-12345",
      }),
    });
    assert.equal(draftVote.status, 409, "DRAFT debe rechazar voto con 409");

    // Activar -> permite votar
    await fetch(`${BASE_URL}/api/admin/polls/${pollId}/status`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: adminCookie },
      body: JSON.stringify({ action: "activate" }),
    });

    // Pausar -> rechaza voto
    await fetch(`${BASE_URL}/api/admin/polls/${pollId}/status`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: adminCookie },
      body: JSON.stringify({ action: "pause" }),
    });
    const pausedVote = await fetch(`${BASE_URL}/api/public/vote`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        pollId,
        candidateId: candidateIds[0],
        deviceFingerprint: "fp-paused-check-12345",
      }),
    });
    assert.equal(pausedVote.status, 409, "PAUSED debe rechazar voto con 409");

    // Reanudar -> permite votar
    await fetch(`${BASE_URL}/api/admin/polls/${pollId}/status`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: adminCookie },
      body: JSON.stringify({ action: "resume" }),
    });
    console.log("✓ [4/10] Ciclo de vida de encuesta (DRAFT/ACTIVE/PAUSED/RESUME)");

    // 5. Privacidad pública
    const pubPollRes = await fetch(`${BASE_URL}/api/public/poll`);
    assert.equal(pubPollRes.status, 200);
    const pubText = await pubPollRes.text();
    for (const forbidden of ['"votes"', '"totalVotes"', '"percentage"', '"results"']) {
      assert.ok(
        !pubText.includes(forbidden),
        `GET /api/public/poll no debe exponer ${forbidden}`
      );
    }
    console.log("✓ [5/10] Privacidad pública garantizada (cero conteos expuestos)");

    // 6. Concurrencia real: 50 votos simultáneos distribuidos [15, 12, 10, 6, 6, 1]
    const distribution = [15, 12, 10, 6, 6, 1];
    const votePlan = [];
    distribution.forEach((count, idx) => {
      for (let j = 0; j < count; j++) {
        votePlan.push({
          candidateId: candidateIds[idx],
          fp: `concurrent-fp-${idx}-${j}-${Date.now()}`,
        });
      }
    });
    assert.equal(votePlan.length, 50);

    const voteResponses = await Promise.all(
      votePlan.map((item) =>
        fetch(`${BASE_URL}/api/public/vote`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            pollId,
            candidateId: item.candidateId,
            deviceFingerprint: item.fp,
          }),
        })
      )
    );

    const firstVoteCookie = extractSetCookieValue(
      voteResponses[0],
      "vasada_voter_token"
    );
    for (const vr of voteResponses) {
      assert.equal(vr.status, 201, "Todos los 50 votos concurrentes deben dar 201");
    }

    const resAfter50 = await fetch(
      `${BASE_URL}/api/admin/polls/${pollId}/results`,
      { headers: { Cookie: adminCookie } }
    );
    const resultsJson = await resAfter50.json();
    assert.equal(
      resultsJson.ranking.totalVotes,
      50,
      "Total de votos concurrentes debe ser exactamente 50"
    );
    console.log("✓ [6/10] Concurrencia real: 50/50 votos simultáneos contabilizados");

    // 7. Anti-duplicado (cookie y fingerprint)
    assert.ok(firstVoteCookie, "El primer voto debe emitir cookie de votante");
    const dupByCookie = await fetch(`${BASE_URL}/api/public/vote`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Cookie: firstVoteCookie,
      },
      body: JSON.stringify({
        pollId,
        candidateId: candidateIds[1],
        deviceFingerprint: "different-fp-but-same-cookie",
      }),
    });
    assert.equal(dupByCookie.status, 409);
    assert.equal((await dupByCookie.json()).code, "ALREADY_VOTED");

    const dupByFp = await fetch(`${BASE_URL}/api/public/vote`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        pollId,
        candidateId: candidateIds[1],
        deviceFingerprint: votePlan[0].fp,
      }),
    });
    assert.equal(dupByFp.status, 409);
    assert.equal((await dupByFp.json()).code, "ALREADY_VOTED");
    console.log("✓ [7/10] Bloqueo anti-duplicados por cookie y por huella");

    // 8. Empate en 4.° lugar y creación automática de ronda de desempate
    const { ranking } = resultsJson;
    assert.equal(ranking.hasTieAtCutoff, true);
    assert.equal(ranking.confirmedFinalists.length, 3);
    assert.equal(ranking.tiedAtCutoff.length, 2);
    assert.equal(ranking.slotsRemainingForTie, 1);

    const tieRes = await fetch(
      `${BASE_URL}/api/admin/polls/${pollId}/tiebreaker`,
      {
        method: "POST",
        headers: { Cookie: adminCookie },
      }
    );
    assert.equal(tieRes.status, 201);
    const tiePoll = (await tieRes.json()).poll;
    assert.equal(tiePoll.finalistsCount, 1);
    assert.equal(tiePoll.candidateIds.length, 2);
    console.log("✓ [8/10] Detección de empate en 4.° lugar y ronda de desempate");

    // 9. Descarga QR PNG
    const qrRes = await fetch(`${BASE_URL}/api/admin/qr?download=1`, {
      headers: { Cookie: adminCookie },
    });
    assert.equal(qrRes.status, 200);
    assert.equal(qrRes.headers.get("content-type"), "image/png");
    const qrBuf = Buffer.from(await qrRes.arrayBuffer());
    assert.deepEqual(
      Array.from(qrBuf.subarray(0, 4)),
      [0x89, 0x50, 0x4e, 0x47],
      "Debe tener firma binaria PNG"
    );
    console.log("✓ [9/10] Código QR PNG descargable verificado");

    // 10. Reinicio con doble confirmación y registro en historial
    const badReset = await fetch(`${BASE_URL}/api/admin/polls/${pollId}/reset`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: adminCookie },
      body: JSON.stringify({ confirmation: "no" }),
    });
    assert.equal(badReset.status, 400);

    const goodReset = await fetch(`${BASE_URL}/api/admin/polls/${pollId}/reset`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: adminCookie },
      body: JSON.stringify({ confirmation: "REINICIAR" }),
    });
    assert.equal(goodReset.status, 200);

    const afterResetResults = await (
      await fetch(`${BASE_URL}/api/admin/polls/${pollId}/results`, {
        headers: { Cookie: adminCookie },
      })
    ).json();
    assert.equal(afterResetResults.ranking.totalVotes, 0);

    const historyJson = await (
      await fetch(`${BASE_URL}/api/admin/history`, {
        headers: { Cookie: adminCookie },
      })
    ).json();
    assert.ok(historyJson.resets.length >= 1, "Debe registrar el reinicio en historial");
    console.log("✓ [10/10] Reinicio con confirmación y auditoría en historial");

    console.log("\nTODAS LAS 10 VERIFICACIONES AUTOMATIZADAS PASARON.");
  } catch (err) {
    console.error("Error en verificación:", err);
    console.error("Logs del servidor:\n", serverLogs);
    process.exitCode = 1;
  } finally {
    server.kill("SIGTERM");
    await sleep(600);
    for (const suffix of ["", "-wal", "-shm"]) {
      const f = path.join(DATA_DIR, `${TEST_DB_NAME}${suffix}`);
      if (fs.existsSync(f)) {
        try {
          fs.unlinkSync(f);
        } catch {
          // ignore
        }
      }
    }
    for (const fname of uploadedFiles) {
      const f = path.join(UPLOADS_DIR, fname);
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

main();
