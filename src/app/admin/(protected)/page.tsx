"use client";

import { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import { motion, AnimatePresence } from "framer-motion";
import {
  Play,
  Pause,
  Square,
  RotateCcw,
  Trophy,
  QrCode,
  Download,
  Users,
  AlertTriangle,
  Sparkles,
  Radio,
  Plus,
  Loader2,
  Crown,
  Swords,
  DatabaseBackup,
  Ticket,
} from "lucide-react";
import type { PollRankingResult, PollSummary } from "@/lib/types";
import { StatusBadge } from "@/components/gala/StatusBadge";
import { ResetConfirmModal } from "@/components/admin/ResetConfirmModal";
import {
  getCharacterTheme,
  isCutoutCharacterImage,
} from "@/lib/theme/characters";

interface StreamData {
  poll: PollSummary;
  ranking: PollRankingResult;
}

export default function AdminDashboardPage() {
  const [data, setData] = useState<StreamData | null>(null);
  const [loading, setLoading] = useState(true);
  const [sseConnected, setSseConnected] = useState(false);
  const [qrPreview, setQrPreview] = useState<{
    voteUrl: string;
    dataUrl: string;
  } | null>(null);
  const [actionBusy, setActionBusy] = useState<string | null>(null);
  const [resetOpen, setResetOpen] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  const loadSnapshot = useCallback(async () => {
    try {
      const res = await fetch("/api/admin/polls", { cache: "no-store" });
      if (res.ok) {
        const json = await res.json();
        setData(json.currentPollResults ?? null);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  const loadQr = useCallback(async () => {
    const res = await fetch("/api/admin/qr", { cache: "no-store" });
    if (res.ok) {
      setQrPreview(await res.json());
    }
  }, []);

  useEffect(() => {
    loadSnapshot();
    loadQr();

    const source = new EventSource("/api/admin/stream");
    source.onopen = () => setSseConnected(true);
    source.onerror = () => setSseConnected(false);
    source.addEventListener("results", (event) => {
      try {
        const parsed = JSON.parse(event.data);
        setData(parsed.results ?? null);
        setLoading(false);
      } catch {
        // ignore malformed event
      }
    });

    return () => {
      source.close();
    };
  }, [loadSnapshot, loadQr]);

  async function handleStatusAction(
    pollId: string,
    action: "activate" | "pause" | "resume" | "close"
  ) {
    setActionBusy(action);
    setFeedback(null);
    try {
      const res = await fetch(`/api/admin/polls/${pollId}/status`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action }),
      });
      if (!res.ok) {
        const err = await res.json();
        setFeedback(err.error || "No se pudo cambiar el estado.");
      }
    } finally {
      setActionBusy(null);
    }
  }

  async function handleResetConfirm() {
    if (!data?.poll) return;
    const res = await fetch(`/api/admin/polls/${data.poll.id}/reset`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ confirmation: "REINICIAR" }),
    });
    if (res.ok) {
      setFeedback("Votación reiniciada. Los contadores volvieron a 0.");
    } else {
      const err = await res.json();
      setFeedback(err.error || "Error al reiniciar.");
    }
  }

  async function handleQuickBackup() {
    setActionBusy("backup");
    setFeedback(null);
    try {
      const res = await fetch("/api/admin/backup", { method: "POST" });
      const json = await res.json();
      if (res.ok) {
        if (json.snapshotJson) {
          const blob = new Blob([json.snapshotJson], {
            type: "application/json",
          });
          const url = URL.createObjectURL(blob);
          const a = document.createElement("a");
          a.href = url;
          a.download = json.backup.filename;
          a.click();
          URL.revokeObjectURL(url);
        }
        setFeedback(
          `Respaldo generado (${json.backup.filename} • SHA-256: ${String(
            json.backup.sha256
          ).slice(0, 12)}...).`
        );
      } else {
        setFeedback(json.error || "No se pudo crear el respaldo.");
      }
    } finally {
      setActionBusy(null);
    }
  }

  async function handleCreateTiebreaker() {
    if (!data?.poll) return;
    setActionBusy("tiebreaker");
    try {
      const res = await fetch(`/api/admin/polls/${data.poll.id}/tiebreaker`, {
        method: "POST",
      });
      const json = await res.json();
      if (res.ok) {
        setFeedback(
          `Ronda de desempate creada ("${json.poll.title}"). Puedes activarla en Encuestas.`
        );
      } else {
        setFeedback(json.error || "No se pudo crear el desempate.");
      }
    } finally {
      setActionBusy(null);
    }
  }

  if (loading) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-amber-400" />
      </div>
    );
  }

  const poll = data?.poll ?? null;
  const ranking = data?.ranking ?? null;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-3">
            <h1 className="font-display text-2xl font-bold gala-gold-text sm:text-3xl">
              Control de Gala en Vivo
            </h1>
            <span
              className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                sseConnected
                  ? "border-emerald-500/35 bg-emerald-500/10 text-emerald-300"
                  : "border-zinc-700 bg-zinc-800 text-zinc-400"
              }`}
            >
              <Radio className="h-3 w-3" />
              {sseConnected ? "Tiempo real activo" : "Reconectando..."}
            </span>
          </div>
          <p className="mt-1 text-sm text-zinc-400">
            Administra la encuesta activa del código QR, controla la votación y
            supervisa a los 4 finalistas.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Link
            href="/admin/candidatos"
            className="inline-flex items-center gap-2 rounded-xl border border-zinc-700/80 bg-zinc-900/80 px-3.5 py-2.5 text-xs font-semibold text-zinc-200 transition hover:border-amber-400/40"
          >
            <Users className="h-4 w-4 text-amber-300" />
            <span>Participantes</span>
          </Link>
          <Link
            href="/admin/invitados"
            className="inline-flex items-center gap-2 rounded-xl border border-zinc-700/80 bg-zinc-900/80 px-3.5 py-2.5 text-xs font-semibold text-zinc-200 transition hover:border-amber-400/40"
          >
            <Ticket className="h-4 w-4 text-amber-300" />
            <span>Invitados</span>
          </Link>
          <button
            type="button"
            disabled={actionBusy === "backup"}
            onClick={handleQuickBackup}
            className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-3.5 py-2.5 text-xs font-semibold text-emerald-200 transition hover:bg-emerald-500/20 disabled:opacity-50"
          >
            <DatabaseBackup className="h-4 w-4" />
            <span>
              {actionBusy === "backup" ? "Respaldando..." : "Respaldar BD"}
            </span>
          </button>
          <Link
            href="/admin/encuestas"
            className="inline-flex items-center gap-2 rounded-xl border border-zinc-700/80 bg-zinc-900/80 px-3.5 py-2.5 text-xs font-semibold text-zinc-200 transition hover:border-amber-400/40"
          >
            <Plus className="h-4 w-4 text-amber-300" />
            <span>Encuestas</span>
          </Link>
        </div>
      </div>

      {feedback && (
        <div className="flex items-center justify-between rounded-2xl border border-amber-400/35 bg-amber-500/10 px-4 py-3 text-sm text-amber-100">
          <span>{feedback}</span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="text-xs font-semibold text-amber-300 underline"
          >
            Ocultar
          </button>
        </div>
      )}

      {/* Empty State if no poll is current */}
      {!poll || !ranking ? (
        <div className="gala-card rounded-3xl p-8 text-center sm:p-12">
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-amber-400/15 text-amber-300 ring-1 ring-amber-400/30">
            <Sparkles className="h-7 w-7" />
          </div>
          <h2 className="font-display mt-5 text-2xl font-bold text-amber-50">
            Prepara la primera votación de la noche
          </h2>
          <p className="mx-auto mt-2 max-w-md text-sm text-zinc-400">
            Registra primero a los participantes con sus fotografías y después
            crea una encuesta para asignarla al código QR del evento.
          </p>
          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            <Link
              href="/admin/candidatos"
              className="gala-gold-btn inline-flex items-center gap-2 rounded-xl px-5 py-3 text-sm font-bold"
            >
              <Users className="h-4 w-4" />
              <span>1. Agregar Participantes</span>
            </Link>
            <Link
              href="/admin/encuestas"
              className="inline-flex items-center gap-2 rounded-xl border border-amber-400/35 bg-amber-400/10 px-5 py-3 text-sm font-semibold text-amber-200 hover:bg-amber-400/20"
            >
              <Plus className="h-4 w-4" />
              <span>2. Crear Encuesta</span>
            </Link>
          </div>
        </div>
      ) : (
        <div className="grid gap-6 lg:grid-cols-12">
          {/* Left 8 cols: Controls + Real-time Results */}
          <div className="space-y-6 lg:col-span-8">
            {/* Active Poll Control Card */}
            <div className="gala-card rounded-3xl p-5 sm:p-6">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <div className="flex flex-wrap items-center gap-2.5">
                    <StatusBadge status={poll.status} />
                    <span className="rounded-full border border-amber-400/25 bg-amber-400/10 px-2.5 py-0.5 text-[11px] font-semibold text-amber-200">
                      Conectada al QR Dinámico
                    </span>
                  </div>
                  <h2 className="font-display mt-3 text-xl font-bold text-white sm:text-2xl">
                    {poll.title}
                  </h2>
                  {poll.description && (
                    <p className="mt-1 text-sm text-zinc-400">
                      {poll.description}
                    </p>
                  )}
                </div>

                <div className="rounded-2xl border border-amber-400/25 bg-black/40 px-5 py-3 text-right">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                    Total de votos
                  </p>
                  <motion.p
                    key={ranking.totalVotes}
                    initial={{ scale: 1.12, color: "#f5d76e" }}
                    animate={{ scale: 1, color: "#fef3c7" }}
                    className="font-display text-3xl font-extrabold"
                  >
                    {ranking.totalVotes}
                  </motion.p>
                </div>
              </div>

              {/* Action Buttons */}
              <div className="mt-6 flex flex-wrap items-center gap-2.5 border-t border-zinc-800/90 pt-5">
                {poll.status === "DRAFT" && (
                  <button
                    type="button"
                    disabled={actionBusy !== null}
                    onClick={() => handleStatusAction(poll.id, "activate")}
                    className="gala-gold-btn inline-flex cursor-pointer items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-bold disabled:opacity-50"
                  >
                    <Play className="h-4 w-4" />
                    <span>Activar Votación</span>
                  </button>
                )}

                {poll.status === "ACTIVE" && (
                  <>
                    <button
                      type="button"
                      disabled={actionBusy !== null}
                      onClick={() => handleStatusAction(poll.id, "pause")}
                      className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-orange-400/40 bg-orange-500/15 px-4 py-2.5 text-sm font-semibold text-orange-200 transition hover:bg-orange-500/25 disabled:opacity-50"
                    >
                      <Pause className="h-4 w-4" />
                      <span>Pausar</span>
                    </button>
                    <button
                      type="button"
                      disabled={actionBusy !== null}
                      onClick={() => handleStatusAction(poll.id, "close")}
                      className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-red-500/50 bg-red-600/20 px-4 py-2.5 text-sm font-semibold text-red-200 transition hover:bg-red-600/35 disabled:opacity-50"
                    >
                      <Square className="h-4 w-4" />
                      <span>Cerrar Votación</span>
                    </button>
                  </>
                )}

                {poll.status === "PAUSED" && (
                  <>
                    <button
                      type="button"
                      disabled={actionBusy !== null}
                      onClick={() => handleStatusAction(poll.id, "resume")}
                      className="gala-gold-btn inline-flex cursor-pointer items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-bold disabled:opacity-50"
                    >
                      <Play className="h-4 w-4" />
                      <span>Reanudar Votación</span>
                    </button>
                    <button
                      type="button"
                      disabled={actionBusy !== null}
                      onClick={() => handleStatusAction(poll.id, "close")}
                      className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-red-500/50 bg-red-600/20 px-4 py-2.5 text-sm font-semibold text-red-200 transition hover:bg-red-600/35 disabled:opacity-50"
                    >
                      <Square className="h-4 w-4" />
                      <span>Cerrar Votación</span>
                    </button>
                  </>
                )}

                {poll.status === "CLOSED" && (
                  <button
                    type="button"
                    disabled={actionBusy !== null}
                    onClick={() => handleStatusAction(poll.id, "resume")}
                    className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-amber-400/40 bg-amber-400/10 px-4 py-2.5 text-sm font-semibold text-amber-200 transition hover:bg-amber-400/20 disabled:opacity-50"
                  >
                    <Play className="h-4 w-4" />
                    <span>Reabrir Votación</span>
                  </button>
                )}

                <Link
                  href={`/admin/resultados/${poll.id}`}
                  className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-bold transition ${
                    poll.status === "CLOSED"
                      ? "gala-gold-btn"
                      : "border border-amber-400/35 bg-amber-400/10 text-amber-200 hover:bg-amber-400/20"
                  }`}
                >
                  <Trophy className="h-4 w-4" />
                  <span>
                    {poll.status === "CLOSED"
                      ? "Presentar Resultados (Gala)"
                      : "Vista Previa Premiación"}
                  </span>
                </Link>

                <button
                  type="button"
                  onClick={() => setResetOpen(true)}
                  className="ml-auto inline-flex cursor-pointer items-center gap-2 rounded-xl border border-zinc-700 bg-zinc-900/80 px-3.5 py-2.5 text-xs font-semibold text-zinc-300 transition hover:border-red-500/50 hover:text-red-200"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>Reiniciar Votos</span>
                </button>
              </div>
            </div>

            {/* Tie at 4th place alert */}
            {ranking.hasTieAtCutoff && (
              <div className="rounded-3xl border border-red-500/45 bg-gradient-to-r from-red-950/70 via-red-900/30 to-amber-950/40 p-5">
                <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex items-start gap-3">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-red-500/20 text-red-200 ring-1 ring-red-400/40">
                      <AlertTriangle className="h-5 w-5" />
                    </div>
                    <div>
                      <h3 className="font-display text-lg font-bold text-red-100">
                        Empate detectado en el corte ({ranking.finalistsCount}.°
                        lugar)
                      </h3>
                      <p className="mt-1 text-xs leading-relaxed text-red-100/85 sm:text-sm">
                        Hay{" "}
                        <span className="font-bold">
                          {ranking.tiedAtCutoff.length} participantes
                        </span>{" "}
                        empatados con{" "}
                        <span className="font-bold">
                          {ranking.cutoffVotes} votos
                        </span>{" "}
                        por{" "}
                        {ranking.slotsRemainingForTie === 1
                          ? "el último lugar de finalista"
                          : `los últimos ${ranking.slotsRemainingForTie} lugares de finalistas`}
                        :{" "}
                        <span className="font-semibold text-amber-200">
                          {ranking.tiedAtCutoff.map((c) => c.name).join(", ")}
                        </span>
                        .
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    disabled={actionBusy === "tiebreaker"}
                    onClick={handleCreateTiebreaker}
                    className="inline-flex shrink-0 cursor-pointer items-center gap-2 rounded-xl border border-amber-300/50 bg-amber-400/20 px-4 py-2.5 text-xs font-bold text-amber-100 transition hover:bg-amber-400/30"
                  >
                    <Swords className="h-4 w-4" />
                    <span>Crear Ronda de Desempate</span>
                  </button>
                </div>
              </div>
            )}

            {/* Real-time Ranking */}
            <div className="gala-card rounded-3xl p-5 sm:p-6">
              <div className="mb-4 flex items-center justify-between">
                <div>
                  <h3 className="font-display text-lg font-bold text-amber-50">
                    Resultados en Tiempo Real
                  </h3>
                  <p className="text-xs text-zinc-400">
                    Solo visibles para Producción. Los {ranking.finalistsCount}{" "}
                    primeros lugares pasan como finalistas.
                  </p>
                </div>
                <span className="rounded-full border border-zinc-700 bg-zinc-900 px-3 py-1 text-xs font-medium text-zinc-300">
                  {ranking.ranked.length} participantes
                </span>
              </div>

              <div className="space-y-3">
                <AnimatePresence initial={false}>
                  {ranking.ranked.map((candidate) => {
                    const isFinalist = candidate.status === "FINALIST";
                    const isTied = candidate.status === "TIED_CUTOFF";
                    const theme = getCharacterTheme(
                      candidate.name,
                      candidate.photoUrl
                    );
                    const isCutout = isCutoutCharacterImage(candidate.photoUrl);

                    return (
                      <motion.div
                        key={candidate.id}
                        layout
                        transition={{ duration: 0.35 }}
                        className={`relative overflow-hidden rounded-2xl border p-3.5 sm:p-4 ${
                          isFinalist
                            ? `${theme.cardBg} ${theme.cardBorder}`
                            : isTied
                              ? "border-fuchsia-400/50 bg-fuchsia-950/30"
                              : "border-cyan-400/15 bg-[#06102D]/70"
                        }`}
                      >
                        <div className="flex items-center gap-3.5">
                          <div
                            className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-sm font-black ${
                              isFinalist
                                ? "bg-gradient-to-br from-cyan-300 to-blue-600 text-slate-950"
                                : isTied
                                  ? "bg-fuchsia-500/30 text-fuchsia-100 ring-1 ring-fuchsia-400/50"
                                  : "bg-blue-950 text-sky-300"
                            }`}
                          >
                            #{candidate.rank}
                          </div>

                          <div
                            className="flex h-14 w-12 shrink-0 items-end justify-center overflow-hidden rounded-xl border border-white/15 p-0.5"
                            style={{ background: theme.stageAura }}
                          >
                            <img
                              src={candidate.photoUrl}
                              alt={candidate.name}
                              className={`h-full w-full ${
                                isCutout
                                  ? "object-contain object-bottom"
                                  : "rounded-lg object-cover object-top"
                              }`}
                            />
                          </div>

                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <p
                                className={`truncate font-display text-base font-extrabold ${theme.nameGradient}`}
                              >
                                {candidate.name}
                              </p>
                              {isFinalist && (
                                <span className="inline-flex items-center gap-1 rounded-full bg-cyan-400/20 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-cyan-100 ring-1 ring-cyan-300/40">
                                  <Crown className="h-2.5 w-2.5 text-yellow-300" />
                                  Finalista
                                </span>
                              )}
                              {isTied && (
                                <span className="inline-flex items-center gap-1 rounded-full bg-fuchsia-500/25 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-fuchsia-100 ring-1 ring-fuchsia-400/45">
                                  Empate 4.° lugar
                                </span>
                              )}
                            </div>

                            {candidate.subtitle && (
                              <p className="truncate text-xs text-sky-200/70">
                                {candidate.subtitle}
                              </p>
                            )}

                            {/* Progress bar */}
                            <div className="mt-2 h-2.5 w-full overflow-hidden rounded-full bg-blue-950/90">
                              <motion.div
                                className={`h-full rounded-full bg-gradient-to-r ${theme.barGradient}`}
                                initial={false}
                                animate={{
                                  width: `${Math.max(
                                    candidate.votes > 0 ? 3 : 0,
                                    candidate.exactPercentage
                                  )}%`,
                                }}
                                transition={{ duration: 0.45 }}
                              />
                            </div>
                          </div>

                          <div className="shrink-0 text-right">
                            <p className="text-lg font-extrabold text-amber-100">
                              {candidate.votes}
                            </p>
                            <p className="text-xs font-medium text-zinc-400">
                              {candidate.percentage}%
                            </p>
                          </div>
                        </div>
                      </motion.div>
                    );
                  })}
                </AnimatePresence>
              </div>
            </div>
          </div>

          {/* Right 4 cols: QR Widget & Top 4 Summary */}
          <div className="space-y-6 lg:col-span-4">
            <div className="gala-card rounded-3xl p-5 sm:p-6">
              <div className="flex items-center justify-between">
                <h3 className="font-display text-lg font-bold text-amber-50">
                  Código QR Dinámico
                </h3>
                <QrCode className="h-5 w-5 text-amber-300" />
              </div>
              <p className="mt-1 text-xs text-zinc-400">
                URL fija para toda la noche. Redirige siempre a la encuesta
                activa.
              </p>

              {qrPreview && (
                <div className="mt-4 flex flex-col items-center">
                  <div className="rounded-2xl bg-white p-3 shadow-lg">
                    <img
                      src={qrPreview.dataUrl}
                      alt="Código QR de LA VASA DE LOS FAMOSOS 2026"
                      className="h-44 w-44"
                    />
                  </div>
                  <p className="mt-3 break-all text-center text-[11px] text-zinc-400">
                    {qrPreview.voteUrl}
                  </p>
                </div>
              )}

              <div className="mt-4 grid grid-cols-2 gap-2.5">
                <a
                  href="/api/admin/qr?download=1"
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-amber-400/35 bg-amber-400/10 px-3 py-2.5 text-xs font-semibold text-amber-200 transition hover:bg-amber-400/20"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>PNG</span>
                </a>
                <Link
                  href="/admin/qr"
                  className="gala-gold-btn inline-flex items-center justify-center gap-1.5 rounded-xl px-3 py-2.5 text-xs font-bold"
                >
                  <QrCode className="h-3.5 w-3.5" />
                  <span>Proyectar</span>
                </Link>
              </div>
            </div>

            {/* Finalists Snapshot */}
            <div className="gala-card rounded-3xl p-5 sm:p-6">
              <div className="flex items-center justify-between">
                <h3 className="font-display text-lg font-bold text-amber-50">
                  Top {ranking.finalistsCount} Actual
                </h3>
                <Trophy className="h-5 w-5 text-amber-300" />
              </div>
              {ranking.confirmedFinalists.length === 0 ? (
                <p className="mt-3 text-xs text-zinc-400">
                  Aún no hay votos registrados en esta encuesta.
                </p>
              ) : (
                <ul className="mt-4 space-y-2.5">
                  {ranking.confirmedFinalists.map((f) => (
                    <li
                      key={f.id}
                      className="flex items-center gap-3 rounded-xl border border-amber-400/20 bg-amber-400/5 px-3 py-2"
                    >
                      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-amber-400 text-xs font-extrabold text-zinc-950">
                        {f.rank}
                      </span>
                      <img
                        src={f.photoUrl}
                        alt={f.name}
                        className="h-8 w-8 rounded-lg object-cover object-top"
                      />
                      <span className="min-w-0 flex-1 truncate text-sm font-semibold text-amber-100">
                        {f.name}
                      </span>
                      <span className="text-xs font-bold text-amber-300">
                        {f.votes} ({f.percentage}%)
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </div>
      )}

      {poll && (
        <ResetConfirmModal
          open={resetOpen}
          pollTitle={poll.title}
          totalVotes={ranking?.totalVotes ?? 0}
          onClose={() => setResetOpen(false)}
          onConfirm={handleResetConfirm}
        />
      )}
    </div>
  );
}
