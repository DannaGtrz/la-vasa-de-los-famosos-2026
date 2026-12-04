"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { motion } from "framer-motion";
import {
  Lock,
  ShieldCheck,
  User,
  Loader2,
  Sparkles,
  FlaskConical,
} from "lucide-react";
import { GalaBackdrop } from "@/components/gala/GalaBackdrop";
import { BrandHeader } from "@/components/gala/BrandHeader";

export default function AdminLoginPage() {
  const router = useRouter();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [isDemo, setIsDemo] = useState(false);

  useEffect(() => {
    fetch("/api/auth/mode", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.isDemoMode) setIsDemo(true);
      })
      .catch(() => {});
  }, []);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, password }),
      });
      const data = await res.json();

      if (!res.ok) {
        setError(data.error || "Credenciales inválidas.");
        setLoading(false);
        return;
      }

      router.push("/admin");
      router.refresh();
    } catch {
      setError("Error de conexión con el servidor.");
      setLoading(false);
    }
  }

  return (
    <main className="relative flex min-h-screen flex-col items-center justify-center px-4 py-12">
      <GalaBackdrop intensity="normal" />

      <motion.div
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.45 }}
        className="w-full max-w-md"
      >
        <div className="mb-7">
          <BrandHeader compact subtitle="Acceso Exclusivo • Producción" />
          {isDemo && (
            <div className="mt-4 flex items-center justify-center gap-2 rounded-full border border-cyan-400/40 bg-cyan-400/15 px-4 py-1.5 text-xs font-semibold text-cyan-100">
              <FlaskConical className="h-3.5 w-3.5 text-cyan-300" />
              <span>Entorno de Pruebas (Ensayo aislado)</span>
            </div>
          )}
        </div>

        <div className="vasa-card rounded-3xl p-6 sm:p-8">
          <div className="mb-6 flex items-center gap-3 border-b border-cyan-400/20 pb-4">
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-cyan-400/15 text-cyan-300 ring-1 ring-cyan-300/40">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div>
              <h2 className="font-display text-xl font-black text-white">
                Panel de Producción
              </h2>
              <p className="text-xs text-sky-200/75">
                Control total de votaciones, QR y premiación
              </p>
            </div>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label
                htmlFor="username"
                className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-sky-200"
              >
                Usuario
              </label>
              <div className="relative">
                <User className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-sky-400/60" />
                <input
                  id="username"
                  type="text"
                  autoComplete="username"
                  required
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="produccion"
                  className="w-full rounded-xl border border-cyan-400/30 bg-[#04091E]/85 py-3 pl-10 pr-4 text-sm text-white placeholder-sky-300/40 outline-none transition focus:border-cyan-300 focus:ring-2 focus:ring-cyan-400/25"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="password"
                className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-sky-200"
              >
                Contraseña
              </label>
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-sky-400/60" />
                <input
                  id="password"
                  type="password"
                  autoComplete="current-password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full rounded-xl border border-cyan-400/30 bg-[#04091E]/85 py-3 pl-10 pr-4 text-sm text-white placeholder-sky-300/40 outline-none transition focus:border-cyan-300 focus:ring-2 focus:ring-cyan-400/25"
                />
              </div>
            </div>

            {error && (
              <div
                role="alert"
                className="rounded-xl border border-rose-400/50 bg-rose-950/60 px-4 py-3 text-sm text-rose-100"
              >
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="vasa-primary-btn mt-2 flex min-h-[48px] w-full cursor-pointer items-center justify-center gap-2 rounded-xl px-5 py-3 text-sm font-extrabold tracking-wide transition disabled:cursor-not-allowed disabled:opacity-60"
            >
              {loading ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Verificando acceso...</span>
                </>
              ) : (
                <>
                  <Sparkles className="h-4 w-4" />
                  <span>Ingresar a Producción</span>
                </>
              )}
            </button>
          </form>
        </div>

        <p className="mt-6 text-center text-xs text-sky-300/60">
          Acceso restringido al equipo organizador de LA VASA DE LOS FAMOS 2026.
        </p>
      </motion.div>
    </main>
  );
}
