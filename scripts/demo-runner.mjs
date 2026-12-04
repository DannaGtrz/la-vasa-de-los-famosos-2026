import { spawn } from "node:child_process";
import os from "node:os";
import path from "node:path";

const isDev = process.argv.includes("--dev");
const port = process.env.PORT || "3010";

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

const lanIps = getLanIps();
const primaryLan = lanIps[0] || "TU_IP_LOCAL";

console.log("\n==============================================================");
console.log("  LA VASA DE LOS FAMOSOS 2026 — ENTORNO DE PRUEBAS (DEMO)");
console.log("==============================================================");
console.log("  Base de datos aislada : data/vasada-demo.db");
console.log("  Rol Producción (PC)   : http://localhost:" + port + "/admin/login");
console.log("  Usuario de prueba     : produccion_prueba");
console.log("  Contraseña de prueba  : Prueba2026!");
console.log("  Rol Público (PC)      : http://localhost:" + port + "/votar");
console.log("  Rol Público (Celular) : http://" + primaryLan + ":" + port + "/votar");
console.log("==============================================================\n");

const nextBin = path.resolve("node_modules/next/dist/bin/next");
const subcommand = isDev ? "dev" : "start";

const child = spawn(
  process.execPath,
  [nextBin, subcommand, "-H", "0.0.0.0", "-p", String(port)],
  {
    cwd: process.cwd(),
    stdio: "inherit",
    env: {
      ...process.env,
      VASADA_MODE: "demo",
      VASADA_DB_PATH: "vasada-demo.db",
      ADMIN_USERNAME: process.env.ADMIN_USERNAME || "produccion_prueba",
      ADMIN_PASSWORD: process.env.ADMIN_PASSWORD || "Prueba2026!",
      ADMIN_DISPLAY_NAME:
        process.env.ADMIN_DISPLAY_NAME || "Producción (Modo Pruebas)",
    },
  }
);

child.on("exit", (code) => {
  process.exit(code ?? 0);
});
