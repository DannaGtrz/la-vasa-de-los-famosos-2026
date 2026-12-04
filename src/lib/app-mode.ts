import path from "node:path";

export function isDemoMode(): boolean {
  return process.env.VASADA_MODE === "demo";
}

export function getActiveDbFileName(): string {
  if (process.env.VASADA_DB_PATH) {
    return path.basename(process.env.VASADA_DB_PATH);
  }
  return isDemoMode() ? "vasada-demo.db" : "vasada.db";
}
