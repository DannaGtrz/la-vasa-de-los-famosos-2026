"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  LayoutDashboard,
  Users,
  ClipboardList,
  QrCode,
  History,
  LogOut,
  Menu,
  X,
  ExternalLink,
  FlaskConical,
  RotateCcw,
  Ticket,
} from "lucide-react";
import { GalaBackdrop } from "@/components/gala/GalaBackdrop";
import { OfficialLogo } from "@/components/gala/OfficialLogo";

const NAV_ITEMS = [
  { href: "/admin", label: "Panel en Vivo", icon: LayoutDashboard },
  { href: "/admin/candidatos", label: "Participantes", icon: Users },
  { href: "/admin/encuestas", label: "Encuestas", icon: ClipboardList },
  { href: "/admin/invitados", label: "Invitados / Tarjetas", icon: Ticket },
  { href: "/admin/qr", label: "Proyección QR", icon: QrCode },
  { href: "/admin/historial", label: "Historial", icon: History },
];

export function AdminShell({
  adminName,
  isDemoMode = false,
  children,
}: {
  adminName: string;
  isDemoMode?: boolean;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const [resettingDemo, setResettingDemo] = useState(false);

  const isPresentationMode = pathname.startsWith("/admin/resultados/");

  async function handleLogout() {
    setLoggingOut(true);
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/admin/login");
    router.refresh();
  }

  async function handleResetDemo() {
    if (
      !window.confirm(
        "¿Restablecer los datos de prueba? Se reiniciarán los votos y la encuesta volverá a su estado inicial de demostración sin afectar la base de datos real."
      )
    ) {
      return;
    }
    setResettingDemo(true);
    try {
      const res = await fetch("/api/admin/demo/reset", { method: "POST" });
      if (res.ok) {
        window.location.reload();
      }
    } finally {
      setResettingDemo(false);
    }
  }

  if (isPresentationMode) {
    return (
      <div className="relative min-h-screen">
        <GalaBackdrop intensity="dramatic" />
        {children}
      </div>
    );
  }

  return (
    <div className="relative min-h-screen lg:flex">
      <GalaBackdrop intensity="subtle" />

      {/* Mobile Header */}
      <header className="sticky top-0 z-30 flex items-center justify-between border-b border-cyan-400/20 bg-[#050C24]/92 px-4 py-2.5 backdrop-blur-md lg:hidden">
        <div className="flex items-center gap-2.5">
          <OfficialLogo size="xs" />
          <span className="rounded-full border border-cyan-400/30 bg-cyan-400/10 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-cyan-200">
            Producción
          </span>
        </div>
        <button
          type="button"
          onClick={() => setMobileOpen((v) => !v)}
          className="rounded-xl border border-cyan-400/25 bg-blue-950/70 p-2 text-cyan-100"
          aria-label="Abrir menú"
        >
          {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </header>

      {/* Mobile Drawer Overlay */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/75 backdrop-blur-sm lg:hidden"
          onClick={() => setMobileOpen(false)}
        />
      )}

      {/* Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 flex w-72 flex-col border-r border-cyan-400/20 bg-[#050C26]/95 px-4 py-6 backdrop-blur-xl transition-transform duration-200 lg:static lg:translate-x-0 ${
          mobileOpen ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <div className="mb-7 flex flex-col items-center border-b border-cyan-400/15 pb-5 text-center">
          <OfficialLogo size="sm" />
          <p className="font-display mt-2 text-[11px] font-extrabold uppercase tracking-[0.2em] text-cyan-200">
            LA VASA DE LOS FAMOSOS 2026
          </p>
          <p className="mt-0.5 truncate text-xs text-sky-300/75">{adminName}</p>
        </div>

        <nav className="flex-1 space-y-1.5">
          {NAV_ITEMS.map((item) => {
            const isActive =
              item.href === "/admin"
                ? pathname === "/admin"
                : pathname.startsWith(item.href);
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setMobileOpen(false)}
                className={`flex items-center gap-3 rounded-xl px-3.5 py-3 text-sm font-bold transition ${
                  isActive
                    ? "bg-gradient-to-r from-cyan-400/25 via-blue-600/25 to-blue-900/10 text-white ring-1 ring-cyan-300/45 shadow-[0_0_20px_rgba(0,229,255,0.18)]"
                    : "text-sky-200/70 hover:bg-blue-950/60 hover:text-white"
                }`}
              >
                <Icon
                  className={`h-4 w-4 ${
                    isActive ? "text-cyan-300" : "text-sky-400/60"
                  }`}
                />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="mt-6 space-y-2 border-t border-cyan-400/15 pt-4">
          <Link
            href="/votar"
            target="_blank"
            className="flex items-center justify-between rounded-xl border border-cyan-400/25 bg-blue-950/60 px-3.5 py-2.5 text-xs font-semibold text-sky-100 transition hover:border-cyan-300/60 hover:text-cyan-200"
          >
            <span>Ver pantalla del público</span>
            <ExternalLink className="h-3.5 w-3.5 text-cyan-300" />
          </Link>

          <button
            type="button"
            disabled={loggingOut}
            onClick={handleLogout}
            className="flex w-full cursor-pointer items-center gap-2.5 rounded-xl px-3.5 py-2.5 text-left text-xs font-semibold text-rose-300/90 transition hover:bg-rose-950/40 hover:text-rose-200 disabled:opacity-50"
          >
            <LogOut className="h-4 w-4" />
            <span>{loggingOut ? "Cerrando sesión..." : "Cerrar sesión"}</span>
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <main className="min-w-0 flex-1 px-4 py-6 sm:px-6 lg:px-10 lg:py-8">
        <div className="mx-auto max-w-6xl">
          {isDemoMode && (
            <div className="mb-6 flex flex-col gap-3 rounded-2xl border border-cyan-400/40 bg-gradient-to-r from-cyan-500/15 via-blue-900/45 to-fuchsia-600/15 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-2.5 text-xs text-sky-100 sm:text-sm">
                <FlaskConical className="h-4 w-4 shrink-0 text-cyan-300" />
                <span>
                  <strong className="text-cyan-300">MODO PRUEBAS ACTIVO</strong>{" "}
                  • Base de datos aislada (
                  <code className="text-cyan-200">vasada-demo.db</code>) — Los
                  datos reales del evento están protegidos.
                </span>
              </div>
              <button
                type="button"
                disabled={resettingDemo}
                onClick={handleResetDemo}
                className="inline-flex shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-cyan-300/45 bg-cyan-400/15 px-3.5 py-2 text-xs font-bold text-cyan-100 transition hover:bg-cyan-400/25 disabled:opacity-50"
              >
                <RotateCcw
                  className={`h-3.5 w-3.5 ${resettingDemo ? "animate-spin" : ""}`}
                />
                <span>
                  {resettingDemo
                    ? "Restableciendo..."
                    : "Restablecer datos de prueba"}
                </span>
              </button>
            </div>
          )}
          {children}
        </div>
      </main>
    </div>
  );
}
