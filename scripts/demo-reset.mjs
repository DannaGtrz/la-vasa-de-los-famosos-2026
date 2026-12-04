import fs from "node:fs";
import path from "node:path";

const dataDir = path.resolve(process.cwd(), "data");
const demoFiles = [
  "vasada-demo.db",
  "vasada-demo.db-wal",
  "vasada-demo.db-shm",
];

let removed = 0;
for (const file of demoFiles) {
  const fullPath = path.join(dataDir, file);
  if (fs.existsSync(fullPath)) {
    fs.unlinkSync(fullPath);
    removed++;
    console.log("Eliminado:", fullPath);
  }
}

if (removed === 0) {
  console.log("La base de datos de pruebas ya estaba limpia.");
} else {
  console.log(
    "Base de datos de pruebas reiniciada. Al iniciar 'npm run demo' se regenerarán los datos [DEMO] limpios."
  );
}
console.log("La base de datos real (data/vasada.db) permanece intacta.");
