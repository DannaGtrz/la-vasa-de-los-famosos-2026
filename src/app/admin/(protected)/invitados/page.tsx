"use client";

import { useEffect, useState, useCallback } from "react";
import {
  Ticket,
  Plus,
  Download,
  Search,
  Copy,
  Check,
  Ban,
  RotateCcw,
  Loader2,
  ChevronLeft,
  ChevronRight,
  Users,
  Printer,
} from "lucide-react";
import type {
  Guest,
  GuestStatsSummary,
  GuestStatus,
  PaginationMeta,
} from "@/lib/types";
import { OfficialLogo } from "@/components/gala/OfficialLogo";

export default function AdminGuestsPage() {
  const [guests, setGuests] = useState<Guest[]>([]);
  const [stats, setStats] = useState<GuestStatsSummary>({
    total: 0,
    active: 0,
    used: 0,
    revoked: 0,
  });
  const [pagination, setPagination] = useState<PaginationMeta>({
    page: 1,
    pageSize: 50,
    total: 0,
    totalPages: 1,
  });
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState<GuestStatus | "ALL">("ALL");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);

  // Batch generation form
  const [count, setCount] = useState(50);
  const [prefix, setPrefix] = useState("VASA");
  const [tableLabel, setTableLabel] = useState("");
  const [namesText, setNamesText] = useState("");
  const [generating, setGenerating] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [voteBaseUrl, setVoteBaseUrl] = useState<string>("");
  const [showCardsView, setShowCardsView] = useState(false);

  const loadGuests = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({
        page: String(page),
        pageSize: "50",
        status: statusFilter,
      });
      if (search.trim()) qs.set("search", search.trim());

      const res = await fetch(`/api/admin/guests?${qs.toString()}`, {
        cache: "no-store",
      });
      if (res.ok) {
        const json = await res.json();
        setGuests(json.guests ?? []);
        setStats(json.stats ?? { total: 0, active: 0, used: 0, revoked: 0 });
        setPagination(
          json.pagination ?? { page: 1, pageSize: 50, total: 0, totalPages: 1 }
        );
      }
    } finally {
      setLoading(false);
    }
  }, [page, statusFilter, search]);

  useEffect(() => {
    loadGuests();
  }, [loadGuests]);

  useEffect(() => {
    fetch("/api/admin/settings", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.voteUrl) setVoteBaseUrl(d.voteUrl);
      })
      .catch(() => {});
  }, []);

  async function handleGenerate(e: React.FormEvent) {
    e.preventDefault();
    setGenerating(true);
    setFeedback(null);
    try {
      const guestNames = namesText
        .split(/\r?\n/)
        .map((s) => s.trim())
        .filter(Boolean);
      const effectiveCount =
        guestNames.length > 0 ? guestNames.length : Number(count) || 10;

      const res = await fetch("/api/admin/guests", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          count: effectiveCount,
          prefix: prefix.trim() || "VASA",
          tableLabel: tableLabel.trim(),
          guestNames: guestNames.length > 0 ? guestNames : undefined,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setFeedback(json.error || "No se pudieron generar los códigos.");
        return;
      }

      setNamesText("");
      setFeedback(`Se generaron ${json.count} códigos únicos de invitados.`);
      setPage(1);
      await loadGuests();
    } finally {
      setGenerating(false);
    }
  }

  async function handleToggleStatus(g: Guest) {
    const nextStatus = g.status === "REVOKED" ? "ACTIVE" : "REVOKED";
    const res = await fetch(`/api/admin/guests/${g.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: nextStatus }),
    });
    if (res.ok) {
      await loadGuests();
    } else {
      const err = await res.json();
      setFeedback(err.error || "No se pudo actualizar el estado.");
    }
  }

  async function copyPersonalUrl(g: Guest) {
    const base = voteBaseUrl || `${window.location.origin}/votar`;
    const url = `${base}?codigo=${encodeURIComponent(g.code)}`;
    await navigator.clipboard.writeText(url);
    setCopiedId(g.id);
    setTimeout(() => setCopiedId(null), 1800);
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold gala-gold-text sm:text-3xl">
            Invitados y Códigos Únicos
          </h1>
          <p className="mt-1 text-sm text-zinc-400">
            Genera códigos personales de invitado para tarjetas de mesa y
            garantiza 1 voto único por asistente en la base de datos.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setShowCardsView((v) => !v)}
            className="inline-flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-cyan-300/40 bg-cyan-400/15 px-4 py-2.5 text-xs font-bold text-cyan-100 transition hover:bg-cyan-400/25"
          >
            <Printer className="h-4 w-4" />
            <span>
              {showCardsView
                ? "Ver Tabla de Códigos"
                : "Vista Tarjetas con Logo"}
            </span>
          </button>
          <a
            href={`/api/admin/guests/export?status=${statusFilter}`}
            className="vasa-primary-btn inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-xs font-bold"
          >
            <Download className="h-4 w-4" />
            <span>Exportar CSV (Excel)</span>
          </a>
        </div>
      </div>

      {/* Stats Summary */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="gala-card rounded-2xl p-4">
          <p className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
            Total Generados
          </p>
          <p className="font-display mt-1 text-3xl font-extrabold text-amber-100">
            {stats.total}
          </p>
        </div>
        <div className="gala-card rounded-2xl p-4">
          <p className="text-xs font-semibold uppercase tracking-wider text-emerald-300/90">
            Disponibles
          </p>
          <p className="font-display mt-1 text-3xl font-extrabold text-emerald-300">
            {stats.active}
          </p>
        </div>
        <div className="gala-card rounded-2xl p-4">
          <p className="text-xs font-semibold uppercase tracking-wider text-amber-300/90">
            Utilizados (Votaron)
          </p>
          <p className="font-display mt-1 text-3xl font-extrabold text-amber-300">
            {stats.used}
          </p>
        </div>
        <div className="gala-card rounded-2xl p-4">
          <p className="text-xs font-semibold uppercase tracking-wider text-red-300/90">
            Revocados
          </p>
          <p className="font-display mt-1 text-3xl font-extrabold text-red-300">
            {stats.revoked}
          </p>
        </div>
      </div>

      {feedback && (
        <div className="flex items-center justify-between rounded-2xl border border-amber-400/35 bg-amber-500/10 px-4 py-3 text-sm text-amber-100">
          <span>{feedback}</span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="text-xs font-bold text-amber-300 underline"
          >
            Ocultar
          </button>
        </div>
      )}

      {/* Batch Generator */}
      <form onSubmit={handleGenerate} className="gala-card rounded-3xl p-5 sm:p-6">
        <div className="mb-4 flex items-center gap-2.5">
          <Ticket className="h-5 w-5 text-amber-300" />
          <h2 className="font-display text-lg font-bold text-amber-50">
            Generar Lote de Códigos de Invitado
          </h2>
        </div>

        <div className="grid gap-4 sm:grid-cols-4">
          <div>
            <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-zinc-300">
              Cantidad (sin límite de 200)
            </label>
            <input
              type="number"
              min={1}
              max={2000}
              value={count}
              onChange={(e) => setCount(Number(e.target.value))}
              className="w-full rounded-xl border border-zinc-700 bg-zinc-950/80 px-3.5 py-2.5 text-sm text-zinc-100 outline-none focus:border-amber-400"
            />
            <div className="mt-2 flex flex-wrap gap-1.5">
              {[25, 100, 250, 500].map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setCount(preset)}
                  className="cursor-pointer rounded-lg border border-zinc-700 bg-zinc-900 px-2 py-0.5 text-[11px] font-semibold text-zinc-300 hover:border-amber-400/50 hover:text-amber-200"
                >
                  +{preset}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-zinc-300">
              Prefijo
            </label>
            <input
              type="text"
              value={prefix}
              onChange={(e) => setPrefix(e.target.value.toUpperCase())}
              placeholder="VASA"
              className="w-full rounded-xl border border-zinc-700 bg-zinc-950/80 px-3.5 py-2.5 font-mono text-sm text-zinc-100 outline-none focus:border-amber-400"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-zinc-300">
              Mesa / Zona (opcional)
            </label>
            <input
              type="text"
              value={tableLabel}
              onChange={(e) => setTableLabel(e.target.value)}
              placeholder="Ej. Mesa VIP 1"
              className="w-full rounded-xl border border-zinc-700 bg-zinc-950/80 px-3.5 py-2.5 text-sm text-zinc-100 outline-none focus:border-amber-400"
            />
          </div>

          <div className="flex items-end">
            <button
              type="submit"
              disabled={generating}
              className="gala-gold-btn flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm font-bold disabled:opacity-50"
            >
              {generating ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Plus className="h-4 w-4" />
              )}
              <span>Generar Códigos</span>
            </button>
          </div>
        </div>

        <div className="mt-4">
          <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-zinc-400">
            Lista opcional de nombres (uno por línea; si la llenas, genera 1
            código por cada nombre)
          </label>
          <textarea
            rows={2}
            value={namesText}
            onChange={(e) => setNamesText(e.target.value)}
            placeholder="María López&#10;Carlos Hernández"
            className="w-full rounded-xl border border-zinc-800 bg-zinc-950/70 px-3.5 py-2 text-xs text-zinc-200 placeholder-zinc-500 outline-none focus:border-amber-400"
          />
        </div>
      </form>

      {/* Filters & Paginated Table */}
      <div className="gala-card overflow-hidden rounded-3xl">
        <div className="flex flex-col gap-3 border-b border-zinc-800 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative flex-1 max-w-sm">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Buscar por código, nombre o mesa..."
              className="w-full rounded-xl border border-zinc-700 bg-zinc-950/80 py-2 pl-9 pr-3 text-xs text-zinc-100 outline-none focus:border-amber-400"
            />
          </div>

          <div className="flex flex-wrap gap-1.5">
            {(["ALL", "ACTIVE", "USED", "REVOKED"] as const).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => {
                  setStatusFilter(st);
                  setPage(1);
                }}
                className={`cursor-pointer rounded-xl px-3 py-1.5 text-xs font-semibold transition ${
                  statusFilter === st
                    ? "bg-amber-400 text-zinc-950"
                    : "border border-zinc-700 bg-zinc-900 text-zinc-300 hover:border-amber-400/40"
                }`}
              >
                {st === "ALL"
                  ? "Todos"
                  : st === "ACTIVE"
                    ? "Disponibles"
                    : st === "USED"
                      ? "Usados"
                      : "Revocados"}
              </button>
            ))}
          </div>
        </div>

        {loading ? (
          <div className="flex min-h-[220px] items-center justify-center">
            <Loader2 className="h-7 w-7 animate-spin text-amber-400" />
          </div>
        ) : guests.length === 0 ? (
          <div className="p-10 text-center text-sm text-zinc-400">
            <Users className="mx-auto mb-3 h-8 w-8 text-zinc-600" />
            No hay códigos de invitado que coincidan con el filtro.
          </div>
        ) : showCardsView ? (
          <div className="grid gap-4 p-4 sm:grid-cols-2 lg:grid-cols-3">
            {guests.map((g) => (
              <div
                key={g.id}
                className="relative overflow-hidden rounded-2xl border-2 border-cyan-300/45 bg-gradient-to-br from-[#0B2264] via-[#07143D] to-[#04091E] p-4 text-center shadow-lg"
              >
                <div className="flex justify-center">
                  <OfficialLogo size="xs" />
                </div>
                <p className="font-display mt-1.5 text-[10px] font-extrabold uppercase tracking-[0.2em] text-cyan-200">
                  LA VASA DE LOS FAMOSOS 2026
                </p>
                <div className="mt-3 rounded-xl border border-cyan-300/35 bg-[#04081A]/85 px-3 py-2.5">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-sky-300/80">
                    Código Único de Invitado
                  </p>
                  <p className="mt-0.5 font-mono text-lg font-black tracking-widest text-white">
                    {g.code}
                  </p>
                </div>
                <p className="mt-2.5 text-xs font-bold text-sky-100">
                  {g.guestName || "Invitado Especial"}
                  {g.tableLabel ? ` • ${g.tableLabel}` : ""}
                </p>
                <p className="mt-1 truncate font-mono text-[10px] text-cyan-300/80">
                  {(voteBaseUrl || "/votar") + "?codigo=" + g.code}
                </p>
              </div>
            ))}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-zinc-800 bg-zinc-950/60 uppercase tracking-wider text-zinc-400">
                <tr>
                  <th className="px-4 py-3">Código</th>
                  <th className="px-4 py-3">Invitado / Mesa</th>
                  <th className="px-4 py-3">Estado</th>
                  <th className="px-4 py-3">Uso</th>
                  <th className="px-4 py-3 text-right">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-800/70">
                {guests.map((g) => (
                  <tr key={g.id} className="hover:bg-zinc-900/50">
                    <td className="px-4 py-3 font-mono text-sm font-bold text-amber-200">
                      {g.code}
                    </td>
                    <td className="px-4 py-3 text-zinc-200">
                      <p className="font-medium">
                        {g.guestName || "Invitado general"}
                      </p>
                      {g.tableLabel && (
                        <p className="text-[11px] text-zinc-400">
                          {g.tableLabel}
                        </p>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-flex rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider ${
                          g.status === "ACTIVE"
                            ? "border border-emerald-500/35 bg-emerald-500/10 text-emerald-300"
                            : g.status === "USED"
                              ? "border border-amber-400/35 bg-amber-400/15 text-amber-200"
                              : "border border-red-500/35 bg-red-500/15 text-red-300"
                        }`}
                      >
                        {g.status === "ACTIVE"
                          ? "Disponible"
                          : g.status === "USED"
                            ? "Utilizado"
                            : "Revocado"}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-zinc-400">
                      {g.usedAt
                        ? new Date(g.usedAt).toLocaleString("es-MX", {
                            dateStyle: "short",
                            timeStyle: "short",
                          })
                        : "Sin usar"}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => copyPersonalUrl(g)}
                          className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-zinc-700 bg-zinc-900 px-2.5 py-1.5 text-[11px] font-semibold text-zinc-200 hover:border-amber-400/40"
                        >
                          {copiedId === g.id ? (
                            <>
                              <Check className="h-3 w-3 text-emerald-400" />
                              <span>Copiado</span>
                            </>
                          ) : (
                            <>
                              <Copy className="h-3 w-3" />
                              <span>Link QR</span>
                            </>
                          )}
                        </button>

                        {g.status !== "USED" && (
                          <button
                            type="button"
                            onClick={() => handleToggleStatus(g)}
                            className={`inline-flex cursor-pointer items-center gap-1 rounded-lg px-2.5 py-1.5 text-[11px] font-semibold ${
                              g.status === "REVOKED"
                                ? "border border-emerald-500/35 bg-emerald-500/10 text-emerald-200"
                                : "border border-red-500/30 bg-red-950/40 text-red-300"
                            }`}
                          >
                            {g.status === "REVOKED" ? (
                              <>
                                <RotateCcw className="h-3 w-3" />
                                <span>Reactivar</span>
                              </>
                            ) : (
                              <>
                                <Ban className="h-3 w-3" />
                                <span>Revocar</span>
                              </>
                            )}
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* Pagination footer */}
        <div className="flex items-center justify-between border-t border-zinc-800 px-4 py-3 text-xs text-zinc-400">
          <span>
            Página {pagination.page} de {pagination.totalPages} (
            {pagination.total} registros)
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={pagination.page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-1.5 text-zinc-200 disabled:opacity-40"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
              <span>Anterior</span>
            </button>
            <button
              type="button"
              disabled={pagination.page >= pagination.totalPages}
              onClick={() =>
                setPage((p) => Math.min(pagination.totalPages, p + 1))
              }
              className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-1.5 text-zinc-200 disabled:opacity-40"
            >
              <span>Siguiente</span>
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
