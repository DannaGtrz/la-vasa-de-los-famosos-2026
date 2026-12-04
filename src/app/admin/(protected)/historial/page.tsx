"use client";

import { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import {
  History,
  Trophy,
  RotateCcw,
  Crown,
  AlertTriangle,
  Loader2,
  Calendar,
  ShieldAlert,
  ChevronLeft,
  ChevronRight,
  Archive,
} from "lucide-react";
import type {
  AuditLogEntry,
  PaginationMeta,
  PollRankingResult,
  PollResetLog,
  PollSummary,
} from "@/lib/types";
import { StatusBadge } from "@/components/gala/StatusBadge";

interface HistoryResponse {
  polls: Array<{
    poll: PollSummary;
    ranking: PollRankingResult;
  }>;
  pollsPagination: PaginationMeta;
  resets: PollResetLog[];
  auditLogs: AuditLogEntry[];
  auditPagination: PaginationMeta;
  totalArchivedVotes: number;
}

function formatDate(iso: string | null) {
  if (!iso) return "—";
  return new Date(iso).toLocaleString("es-MX", {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

export default function AdminHistoryPage() {
  const [history, setHistory] = useState<HistoryResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [pollsPage, setPollsPage] = useState(1);
  const [auditPage, setAuditPage] = useState(1);

  const loadHistory = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({
        page: String(pollsPage),
        pageSize: "10",
        auditPage: String(auditPage),
        auditPageSize: "20",
      });
      const res = await fetch(`/api/admin/history?${qs.toString()}`, {
        cache: "no-store",
      });
      if (res.ok) {
        setHistory(await res.json());
      }
    } finally {
      setLoading(false);
    }
  }, [pollsPage, auditPage]);

  useEffect(() => {
    loadHistory();
  }, [loadHistory]);

  if (loading && !history) {
    return (
      <div className="flex min-h-[40vh] items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-amber-400" />
      </div>
    );
  }

  const polls = history?.polls ?? [];
  const resets = history?.resets ?? [];
  const auditLogs = history?.auditLogs ?? [];
  const pollsPagination = history?.pollsPagination;
  const auditPagination = history?.auditPagination;

  return (
    <div className="space-y-8">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold gala-gold-text sm:text-3xl">
            Historial y Auditoría de Acciones
          </h1>
          <p className="mt-1 text-sm text-zinc-400">
            Consulta las votaciones registradas, votos preservados tras
            reinicios y la bitácora completa de operaciones de Producción.
          </p>
        </div>

        <div className="inline-flex items-center gap-2 rounded-2xl border border-amber-400/25 bg-amber-400/10 px-4 py-2 text-xs font-semibold text-amber-200">
          <Archive className="h-4 w-4" />
          <span>
            {history?.totalArchivedVotes ?? 0} votos históricos archivados
          </span>
        </div>
      </div>

      {/* Polls History */}
      <section className="space-y-4">
        <div className="flex items-center gap-2 text-sm font-bold uppercase tracking-wider text-amber-200">
          <History className="h-4 w-4" />
          <span>
            Encuestas Registradas ({pollsPagination?.total ?? polls.length})
          </span>
        </div>

        {polls.length === 0 ? (
          <div className="gala-card rounded-3xl p-8 text-center text-sm text-zinc-400">
            Todavía no hay encuestas registradas en el historial.
          </div>
        ) : (
          <div className="space-y-4">
            {polls.map(({ poll, ranking }) => (
              <div key={poll.id} className="gala-card rounded-3xl p-5 sm:p-6">
                <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <StatusBadge status={poll.status} />
                      {ranking.hasTieAtCutoff && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-red-500/20 px-2.5 py-0.5 text-[11px] font-bold text-red-200 ring-1 ring-red-400/40">
                          <AlertTriangle className="h-3 w-3" />
                          Empate en {ranking.finalistsCount}.° lugar
                        </span>
                      )}
                    </div>
                    <h2 className="font-display mt-2.5 text-xl font-bold text-white">
                      {poll.title}
                    </h2>
                    <div className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 text-xs text-zinc-400">
                      <span className="inline-flex items-center gap-1">
                        <Calendar className="h-3.5 w-3.5" />
                        Creada: {formatDate(poll.createdAt)}
                      </span>
                      {poll.closedAt && (
                        <span>Cerrada: {formatDate(poll.closedAt)}</span>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-3">
                    <div className="rounded-2xl border border-zinc-800 bg-black/40 px-4 py-2 text-right">
                      <p className="text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
                        Total votos
                      </p>
                      <p className="font-display text-xl font-bold text-amber-200">
                        {ranking.totalVotes}
                      </p>
                    </div>
                    <Link
                      href={`/admin/resultados/${poll.id}`}
                      className="gala-gold-btn inline-flex items-center gap-1.5 rounded-xl px-4 py-2.5 text-xs font-bold"
                    >
                      <Trophy className="h-3.5 w-3.5" />
                      <span>Ver Pantalla Gala</span>
                    </Link>
                  </div>
                </div>

                {ranking.confirmedFinalists.length > 0 && (
                  <div className="mt-4 border-t border-zinc-800/80 pt-4">
                    <p className="mb-2.5 text-xs font-semibold uppercase tracking-wider text-zinc-400">
                      Finalistas destacados
                    </p>
                    <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
                      {ranking.confirmedFinalists.map((f) => (
                        <div
                          key={f.id}
                          className="flex items-center gap-2.5 rounded-xl border border-amber-400/20 bg-amber-400/5 px-3 py-2"
                        >
                          <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-amber-400 text-xs font-extrabold text-zinc-950">
                            {f.rank}
                          </span>
                          <img
                            src={f.photoUrl}
                            alt={f.name}
                            className="h-8 w-8 rounded-lg object-cover object-top"
                          />
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-xs font-bold text-amber-100">
                              {f.name}
                            </p>
                            <p className="text-[11px] text-zinc-400">
                              {f.votes} votos ({f.percentage}%)
                            </p>
                          </div>
                          <Crown className="h-3.5 w-3.5 shrink-0 text-amber-400" />
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}

        {pollsPagination && pollsPagination.totalPages > 1 && (
          <div className="flex items-center justify-between rounded-2xl border border-zinc-800 bg-zinc-950/60 px-4 py-3 text-xs text-zinc-400">
            <span>
              Página {pollsPagination.page} de {pollsPagination.totalPages}
            </span>
            <div className="flex gap-2">
              <button
                type="button"
                disabled={pollsPagination.page <= 1}
                onClick={() => setPollsPage((p) => Math.max(1, p - 1))}
                className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-1.5 text-zinc-200 disabled:opacity-40"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
                <span>Anterior</span>
              </button>
              <button
                type="button"
                disabled={pollsPagination.page >= pollsPagination.totalPages}
                onClick={() =>
                  setPollsPage((p) =>
                    Math.min(pollsPagination.totalPages, p + 1)
                  )
                }
                className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-1.5 text-zinc-200 disabled:opacity-40"
              >
                <span>Siguiente</span>
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        )}
      </section>

      {/* Resets Audit Log */}
      <section className="space-y-4">
        <div className="flex items-center gap-2 text-sm font-bold uppercase tracking-wider text-zinc-300">
          <RotateCcw className="h-4 w-4 text-red-400" />
          <span>Registro de Reinicios ({resets.length})</span>
        </div>

        {resets.length === 0 ? (
          <div className="gala-card rounded-3xl p-6 text-sm text-zinc-400">
            No se ha reiniciado ninguna votación.
          </div>
        ) : (
          <div className="gala-card overflow-hidden rounded-3xl">
            <div className="divide-y divide-zinc-800/80">
              {resets.map((r) => (
                <div
                  key={r.id}
                  className="flex flex-col gap-2 px-5 py-4 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div>
                    <p className="text-sm font-semibold text-zinc-100">
                      {r.pollTitle}
                    </p>
                    <p className="text-xs text-zinc-400">
                      Reiniciada por{" "}
                      <span className="text-zinc-200">
                        {r.resetByName || "Producción"}
                      </span>{" "}
                      • {formatDate(r.resetAt)}
                    </p>
                  </div>
                  <span className="inline-flex w-fit items-center rounded-full border border-amber-400/30 bg-amber-500/10 px-3 py-1 text-xs font-semibold text-amber-200">
                    {r.previousTotalVotes} votos preservados ({r.archivedVotesCount}{" "}
                    registros individuales)
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* Paginated Admin Actions Audit Log */}
      <section className="space-y-4">
        <div className="flex items-center gap-2 text-sm font-bold uppercase tracking-wider text-zinc-300">
          <ShieldAlert className="h-4 w-4 text-amber-300" />
          <span>
            Bitácora de Acciones Administrativas (
            {auditPagination?.total ?? auditLogs.length})
          </span>
        </div>

        <div className="gala-card overflow-hidden rounded-3xl">
          {auditLogs.length === 0 ? (
            <div className="p-6 text-sm text-zinc-400">
              Sin acciones registradas todavía.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-zinc-800 bg-zinc-950/60 uppercase tracking-wider text-zinc-400">
                  <tr>
                    <th className="px-4 py-3">Fecha y Hora</th>
                    <th className="px-4 py-3">Responsable</th>
                    <th className="px-4 py-3">Acción</th>
                    <th className="px-4 py-3">Detalles</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-800/70">
                  {auditLogs.map((log) => (
                    <tr key={log.id} className="hover:bg-zinc-900/40">
                      <td className="whitespace-nowrap px-4 py-3 text-zinc-400">
                        {formatDate(log.createdAt)}
                      </td>
                      <td className="px-4 py-3 font-semibold text-zinc-200">
                        {log.actorName}{" "}
                        <span className="font-normal text-zinc-500">
                          (@{log.actorUsername})
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <span className="inline-flex rounded-full border border-amber-400/25 bg-amber-400/10 px-2.5 py-0.5 font-mono text-[10px] font-bold text-amber-200">
                          {log.action}
                        </span>
                      </td>
                      <td className="max-w-md truncate px-4 py-3 font-mono text-[11px] text-zinc-400">
                        {JSON.stringify(log.details)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {auditPagination && auditPagination.totalPages > 1 && (
            <div className="flex items-center justify-between border-t border-zinc-800 px-4 py-3 text-xs text-zinc-400">
              <span>
                Página {auditPagination.page} de {auditPagination.totalPages} (
                {auditPagination.total} eventos)
              </span>
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={auditPagination.page <= 1}
                  onClick={() => setAuditPage((p) => Math.max(1, p - 1))}
                  className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-1.5 text-zinc-200 disabled:opacity-40"
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                  <span>Anterior</span>
                </button>
                <button
                  type="button"
                  disabled={auditPagination.page >= auditPagination.totalPages}
                  onClick={() =>
                    setAuditPage((p) =>
                      Math.min(auditPagination.totalPages, p + 1)
                    )
                  }
                  className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-1.5 text-zinc-200 disabled:opacity-40"
                >
                  <span>Siguiente</span>
                  <ChevronRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
