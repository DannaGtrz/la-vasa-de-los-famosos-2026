"use client";

import { useEffect, useState, useCallback, use } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { motion, AnimatePresence } from "framer-motion";
import {
  ArrowLeft,
  Crown,
  Maximize2,
  Minimize2,
  Sparkles,
  Trophy,
  BarChart3,
  Eye,
  RotateCcw,
  AlertTriangle,
  Swords,
  Loader2,
} from "lucide-react";
import type { PollRankingResult, PollSummary, RankedCandidate } from "@/lib/types";
import { BrandHeader } from "@/components/gala/BrandHeader";
import { StatusBadge } from "@/components/gala/StatusBadge";
import { GoldConfettiCanvas } from "@/components/awards/GoldConfettiCanvas";
import {
  getCharacterTheme,
  isCutoutCharacterImage,
} from "@/lib/theme/characters";

interface ResultsPayload {
  poll: PollSummary;
  ranking: PollRankingResult;
}

export default function AwardsResultsPage({
  params,
}: {
  params: Promise<{ pollId: string }>;
}) {
  const { pollId } = use(params);
  const router = useRouter();

  const [data, setData] = useState<ResultsPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [mode, setMode] = useState<"reveal" | "ranking">("reveal");
  const [revealedCount, setRevealedCount] = useState(0);
  const [confettiTick, setConfettiTick] = useState(0);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [creatingTiebreaker, setCreatingTiebreaker] = useState(false);

  const loadResults = useCallback(async () => {
    try {
      const res = await fetch(`/api/admin/polls/${pollId}/results`, {
        cache: "no-store",
      });
      if (res.ok) {
        setData(await res.json());
      }
    } finally {
      setLoading(false);
    }
  }, [pollId]);

  useEffect(() => {
    loadResults();

    const source = new EventSource(`/api/admin/stream?pollId=${pollId}`);
    source.addEventListener("results", (event) => {
      try {
        const parsed = JSON.parse(event.data);
        if (parsed.results) {
          setData(parsed.results);
        }
      } catch {
        // ignore
      }
    });

    return () => source.close();
  }, [loadResults, pollId]);

  const revealSequence: RankedCandidate[] = data
    ? [...data.ranking.confirmedFinalists].reverse()
    : [];

  const revealNext = useCallback(() => {
    if (!data) return;
    const maxCount = revealSequence.length;
    setRevealedCount((prev) => {
      if (prev >= maxCount) return prev;
      setConfettiTick((t) => t + 1);
      return prev + 1;
    });
  }, [data, revealSequence.length]);

  const revealAll = useCallback(() => {
    setRevealedCount(revealSequence.length);
    setConfettiTick((t) => t + 1);
  }, [revealSequence.length]);

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (mode !== "reveal") return;
      if (e.code === "Space" || e.code === "ArrowRight") {
        e.preventDefault();
        revealNext();
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [mode, revealNext]);

  function toggleFullscreen() {
    if (!document.fullscreenElement) {
      document.documentElement
        .requestFullscreen()
        .then(() => setIsFullscreen(true))
        .catch(() => {});
    } else {
      document
        .exitFullscreen()
        .then(() => setIsFullscreen(false))
        .catch(() => {});
    }
  }

  async function handleCreateTiebreaker() {
    if (!data) return;
    setCreatingTiebreaker(true);
    try {
      const res = await fetch(`/api/admin/polls/${data.poll.id}/tiebreaker`, {
        method: "POST",
      });
      if (res.ok) {
        router.push("/admin/encuestas");
      }
    } finally {
      setCreatingTiebreaker(false);
    }
  }

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <Loader2 className="h-10 w-10 animate-spin text-cyan-300" />
      </div>
    );
  }

  if (!data) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center p-6 text-center">
        <p className="font-display text-2xl text-white">
          Encuesta no encontrada
        </p>
        <Link
          href="/admin"
          className="vasa-primary-btn mt-4 rounded-xl px-5 py-2.5 text-sm font-bold"
        >
          Volver al Panel
        </Link>
      </div>
    );
  }

  const { poll, ranking } = data;
  const visibleFinalists = revealSequence.slice(0, revealedCount);
  const allRevealed =
    revealSequence.length > 0 && revealedCount >= revealSequence.length;

  return (
    <div className="relative min-h-screen px-4 pb-16 pt-5 sm:px-8">
      <GoldConfettiCanvas triggerKey={confettiTick} />

      {/* Top Production Control Bar */}
      <div className="mx-auto mb-7 flex max-w-6xl flex-wrap items-center justify-between gap-3 rounded-2xl border border-cyan-400/25 bg-[#050C26]/75 px-4 py-3 backdrop-blur-md">
        <div className="flex items-center gap-3">
          <Link
            href="/admin"
            className="inline-flex items-center gap-1.5 rounded-xl border border-cyan-400/25 bg-blue-950/70 px-3 py-2 text-xs font-bold text-sky-100 hover:border-cyan-300"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Panel</span>
          </Link>
          <StatusBadge status={poll.status} />
          {poll.status !== "CLOSED" && (
            <span className="hidden text-xs font-semibold text-cyan-200 sm:inline">
              Vista exclusiva de Producción (votación abierta)
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setMode("reveal")}
            className={`inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-extrabold transition ${
              mode === "reveal"
                ? "vasa-primary-btn"
                : "border border-cyan-400/25 bg-blue-950/70 text-sky-200"
            }`}
          >
            <Trophy className="h-3.5 w-3.5" />
            <span>Modo Revelación</span>
          </button>

          <button
            type="button"
            onClick={() => setMode("ranking")}
            className={`inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-extrabold transition ${
              mode === "ranking"
                ? "vasa-primary-btn"
                : "border border-cyan-400/25 bg-blue-950/70 text-sky-200"
            }`}
          >
            <BarChart3 className="h-3.5 w-3.5" />
            <span>Ranking Completo</span>
          </button>

          <button
            type="button"
            onClick={toggleFullscreen}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-cyan-400/25 bg-blue-950/70 px-3 py-2 text-xs font-semibold text-sky-100 hover:border-cyan-300"
          >
            {isFullscreen ? (
              <Minimize2 className="h-3.5 w-3.5" />
            ) : (
              <Maximize2 className="h-3.5 w-3.5" />
            )}
            <span className="hidden sm:inline">
              {isFullscreen ? "Salir" : "Pantalla Completa"}
            </span>
          </button>
        </div>
      </div>

      {/* Stage Header */}
      <div className="mx-auto max-w-6xl text-center">
        <BrandHeader subtitle={poll.title} />
        <div className="mt-4 inline-flex items-center gap-3 rounded-full border border-cyan-300/40 bg-cyan-400/15 px-5 py-1.5 text-sm font-bold text-cyan-100 backdrop-blur-md">
          <Sparkles className="h-4 w-4 text-yellow-300" />
          <span>
            {ranking.totalVotes}{" "}
            {ranking.totalVotes === 1 ? "voto registrado" : "votos registrados"}
          </span>
        </div>
      </div>

      {/* Mode 1: Dramatic Reveal */}
      {mode === "reveal" && (
        <section className="mx-auto mt-8 max-w-6xl">
          <div className="mb-8 flex flex-wrap items-center justify-center gap-3">
            {!allRevealed && revealSequence.length > 0 && (
              <button
                type="button"
                onClick={revealNext}
                className="vasa-primary-btn inline-flex cursor-pointer items-center gap-2 rounded-2xl px-6 py-3.5 text-base font-black uppercase tracking-wide shadow-xl transition hover:scale-[1.03]"
              >
                <Crown className="h-5 w-5 text-yellow-300" />
                <span>
                  {revealedCount === 0
                    ? "Revelar Primer Finalista"
                    : "Revelar Siguiente Finalista"}
                </span>
              </button>
            )}

            {!allRevealed && revealSequence.length > 1 && (
              <button
                type="button"
                onClick={revealAll}
                className="inline-flex cursor-pointer items-center gap-2 rounded-2xl border border-cyan-300/45 bg-cyan-400/15 px-5 py-3.5 text-sm font-bold text-cyan-100 hover:bg-cyan-400/25"
              >
                <Eye className="h-4 w-4" />
                <span>Revelar Todos</span>
              </button>
            )}

            {revealedCount > 0 && (
              <button
                type="button"
                onClick={() => setRevealedCount(0)}
                className="inline-flex cursor-pointer items-center gap-2 rounded-2xl border border-white/20 bg-white/5 px-4 py-3.5 text-xs font-bold text-sky-100 hover:bg-white/10"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Reiniciar Revelación</span>
              </button>
            )}
          </div>

          {ranking.totalVotes === 0 ? (
            <div className="vasa-card mx-auto max-w-lg rounded-3xl p-10 text-center">
              <p className="font-display text-xl font-bold text-white">
                Aún no hay votos registrados
              </p>
              <p className="mt-2 text-sm text-sky-200/80">
                Los finalistas aparecerán aquí en cuanto comience la votación.
              </p>
            </div>
          ) : (
            <>
              {revealedCount === 0 && (
                <div className="vasa-card mx-auto max-w-xl rounded-[2rem] border-cyan-300/40 p-10 text-center">
                  <Crown className="mx-auto h-12 w-12 text-yellow-300" />
                  <h2 className="font-display mt-4 text-2xl font-black vasa-title-text sm:text-3xl">
                    ¡Los Resultados Están Listos!
                  </h2>
                  <p className="mt-2 text-sm text-sky-100/90">
                    Presiona <span className="font-extrabold text-cyan-300">Revelar</span>{" "}
                    o la barra espaciadora para destapar uno por uno en pantalla.
                  </p>
                </div>
              )}

              <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
                <AnimatePresence>
                  {visibleFinalists.map((finalist) => {
                    const isFirst = finalist.rank === 1;
                    const theme = getCharacterTheme(
                      finalist.name,
                      finalist.photoUrl
                    );
                    const isCutout = isCutoutCharacterImage(finalist.photoUrl);

                    return (
                      <motion.div
                        key={finalist.id}
                        initial={{ opacity: 0, y: 46, scale: 0.85 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        transition={{
                          type: "spring",
                          stiffness: 210,
                          damping: 19,
                        }}
                        className={`relative overflow-hidden rounded-[2rem] border-2 p-1 shadow-2xl ${
                          theme.cardBg
                        } ${
                          isFirst
                            ? "border-yellow-300 ring-2 ring-cyan-300/70 shadow-[0_0_65px_rgba(0,229,255,0.45)]"
                            : theme.cardBorderSelected
                        }`}
                      >
                        <div className="overflow-hidden rounded-[1.7rem] bg-[#04091E]/60">
                          <div
                            className="relative flex aspect-[3/4] w-full flex-col items-center justify-end overflow-hidden p-3"
                            style={{ background: theme.stageAura }}
                          >
                            <div
                              className={`absolute left-3.5 top-3.5 z-10 flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-black shadow-lg ${
                                isFirst
                                  ? "bg-gradient-to-r from-yellow-300 via-amber-400 to-orange-400 text-slate-950"
                                  : "bg-gradient-to-r from-cyan-300 to-blue-500 text-slate-950"
                              }`}
                            >
                              <Crown className="h-3.5 w-3.5" />
                              <span>{finalist.rank}.° Lugar</span>
                            </div>

                            <img
                              src={finalist.photoUrl}
                              alt={finalist.name}
                              className={`h-full w-full ${
                                isCutout
                                  ? "object-contain object-bottom drop-shadow-[0_14px_24px_rgba(0,0,0,0.75)]"
                                  : "rounded-xl object-cover object-top"
                              }`}
                            />
                          </div>

                          <div className="border-t border-white/15 bg-[#04091D]/90 p-4 text-center">
                            <h3
                              className={`font-display text-xl font-black leading-tight ${theme.nameGradient}`}
                            >
                              {finalist.name}
                            </h3>
                            <div className="mt-3 flex items-center justify-between rounded-xl border border-white/10 bg-white/5 px-3.5 py-2">
                              <div className="text-left">
                                <p className="text-[10px] font-bold uppercase tracking-wider text-sky-300/80">
                                  Votos
                                </p>
                                <p className="font-display text-xl font-black text-white">
                                  {finalist.votes}
                                </p>
                              </div>
                              <div className="text-right">
                                <p className="text-[10px] font-bold uppercase tracking-wider text-sky-300/80">
                                  Porcentaje
                                </p>
                                <p className="font-display text-xl font-black text-cyan-300">
                                  {finalist.percentage}%
                                </p>
                              </div>
                            </div>
                          </div>
                        </div>
                      </motion.div>
                    );
                  })}
                </AnimatePresence>
              </div>

              {/* Tie at cutoff spotlight */}
              {ranking.hasTieAtCutoff && (
                <motion.div
                  initial={{ opacity: 0, y: 18 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="mt-8 rounded-3xl border-2 border-fuchsia-400/60 bg-gradient-to-br from-fuchsia-950/75 via-[#101038] to-blue-950/70 p-6 shadow-[0_0_50px_rgba(224,64,251,0.35)] sm:p-8"
                >
                  <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
                    <div className="flex items-start gap-3.5">
                      <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-fuchsia-500/25 text-fuchsia-200 ring-1 ring-fuchsia-400/50">
                        <AlertTriangle className="h-6 w-6" />
                      </div>
                      <div>
                        <p className="text-xs font-extrabold uppercase tracking-[0.2em] text-fuchsia-300">
                          Resolución Especial del Escenario
                        </p>
                        <h3 className="font-display mt-1 text-2xl font-black text-white">
                          ¡Empate en el {ranking.finalistsCount}.° Lugar!
                        </h3>
                        <p className="mt-1 text-sm text-sky-100/90">
                          Estos {ranking.tiedAtCutoff.length} participantes
                          empataron con{" "}
                          <span className="font-bold text-cyan-300">
                            {ranking.cutoffVotes} votos
                          </span>
                          .
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      disabled={creatingTiebreaker}
                      onClick={handleCreateTiebreaker}
                      className="vasa-primary-btn inline-flex shrink-0 cursor-pointer items-center gap-2 rounded-2xl px-5 py-3 text-sm font-extrabold"
                    >
                      <Swords className="h-4 w-4" />
                      <span>
                        {creatingTiebreaker
                          ? "Creando..."
                          : "Crear Ronda de Desempate"}
                      </span>
                    </button>
                  </div>

                  <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                    {ranking.tiedAtCutoff.map((c) => (
                      <div
                        key={c.id}
                        className="flex items-center gap-3.5 rounded-2xl border border-fuchsia-400/35 bg-[#04091E]/75 p-3.5"
                      >
                        <img
                          src={c.photoUrl}
                          alt={c.name}
                          className="h-16 w-14 rounded-xl object-contain"
                        />
                        <div className="min-w-0 flex-1">
                          <span className="inline-block rounded-full bg-fuchsia-500/25 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-fuchsia-200">
                            Empatado #{c.rank}
                          </span>
                          <p className="font-display mt-1 truncate text-lg font-black text-white">
                            {c.name}
                          </p>
                          <p className="text-xs font-bold text-cyan-300">
                            {c.votes} votos ({c.percentage}%)
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                </motion.div>
              )}
            </>
          )}
        </section>
      )}

      {/* Mode 2: Full Ranking Leaderboard */}
      {mode === "ranking" && (
        <section className="mx-auto mt-8 max-w-4xl space-y-3.5">
          {ranking.ranked.map((candidate, idx) => {
            const isFinalist = candidate.status === "FINALIST";
            const isTied = candidate.status === "TIED_CUTOFF";
            const theme = getCharacterTheme(candidate.name, candidate.photoUrl);
            const isCutout = isCutoutCharacterImage(candidate.photoUrl);

            return (
              <motion.div
                key={candidate.id}
                initial={{ opacity: 0, x: -20 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ duration: 0.35, delay: idx * 0.05 }}
                className={`vasa-card rounded-3xl p-4 sm:p-5 ${
                  isFinalist ? theme.cardBorderSelected : "border-cyan-400/25"
                }`}
              >
                <div className="flex items-center gap-4">
                  <div
                    className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl font-display text-xl font-black ${
                      isFinalist
                        ? "bg-gradient-to-br from-cyan-300 to-blue-600 text-slate-950 shadow-lg"
                        : isTied
                          ? "bg-fuchsia-500/30 text-fuchsia-100 ring-1 ring-fuchsia-400/60"
                          : "bg-blue-950/80 text-sky-300"
                    }`}
                  >
                    {candidate.rank}°
                  </div>

                  <div
                    className="flex h-16 w-14 shrink-0 items-end justify-center overflow-hidden rounded-2xl border border-white/15 p-1"
                    style={{ background: theme.stageAura }}
                  >
                    <img
                      src={candidate.photoUrl}
                      alt={candidate.name}
                      className={`h-full w-full ${
                        isCutout
                          ? "object-contain object-bottom"
                          : "rounded-xl object-cover object-top"
                      }`}
                    />
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3
                        className={`font-display truncate text-xl font-black ${theme.nameGradient}`}
                      >
                        {candidate.name}
                      </h3>
                      {isFinalist && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-cyan-400/20 px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider text-cyan-200 ring-1 ring-cyan-300/40">
                          <Crown className="h-3 w-3 text-yellow-300" />
                          Finalista
                        </span>
                      )}
                      {isTied && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-fuchsia-500/20 px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider text-fuchsia-200 ring-1 ring-fuchsia-400/40">
                          Empate {ranking.finalistsCount}.° lugar
                        </span>
                      )}
                    </div>

                    <div className="mt-2.5 h-3 w-full overflow-hidden rounded-full bg-blue-950/90">
                      <motion.div
                        initial={{ width: 0 }}
                        animate={{
                          width: `${Math.max(
                            candidate.votes > 0 ? 3 : 0,
                            candidate.exactPercentage
                          )}%`,
                        }}
                        transition={{ duration: 0.7, delay: idx * 0.05 }}
                        className={`h-full rounded-full bg-gradient-to-r ${theme.barGradient}`}
                      />
                    </div>
                  </div>

                  <div className="shrink-0 text-right">
                    <p className="font-display text-2xl font-black text-white">
                      {candidate.votes}
                    </p>
                    <p className="text-sm font-bold text-cyan-300">
                      {candidate.percentage}%
                    </p>
                  </div>
                </div>
              </motion.div>
            );
          })}
        </section>
      )}
    </div>
  );
}
