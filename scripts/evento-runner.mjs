import { spawn } from "node:child_process";
import os from "node:os";
import path from "node:path";

const port = process.env.PORT || "3020";

function getLanIps() {
  const nets = os.networkInterfaces();
  const ips = [];
  for (const list of Object.values(nets)) {
    if (!list) continue;
    for (const info of list) {
      if (info.family === "IPv4" && !info.internal) {
        ips.push(info.address);
      }
    }
  }
  return Array.from(new Set(ips));
}

const primaryLan = getLanIps()[0] || "TU_IP_LOCAL";

console.log("\n==============================================================");
console.log("  LA VASA DE LOS FAMOSOS 2026 — MODO EVENTO REAL");
console.log("==============================================================");
console.log("  Base de datos real    : data/vasada.db");
console.log("  Rol Producción (PC)   : http://localhost:" + port + "/admin/login");
console.log("  Rol Público (Celular) : http://" + primaryLan + ":" + port + "/votar");
console.log("==============================================================\n");

const nextBin = path.resolve("node_modules/next/dist/bin/next");

const child = spawn(
  process.execPath,
  [nextBin, "start", "-H", "0.0.0.0", "-p", String(port)],
  {
    cwd: process.cwd(),
    stdio: "inherit",
    env: {
      ...process.env,
      VASADA_MODE: "production",
      VASADA_DB_PATH: "vasada.db",
    },
  }
);

child.on("exit", (code) => {
  process.exit(code ?? 0);
});
