"use client";

import { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import {
  Plus,
  Play,
  Pause,
  Square,
  QrCode,
  Trophy,
  Trash2,
  RotateCcw,
  Check,
  Loader2,
  X,
  ClipboardList,
  Pencil,
} from "lucide-react";
import type { Candidate, PollSummary } from "@/lib/types";
import { StatusBadge } from "@/components/gala/StatusBadge";
import { ResetConfirmModal } from "@/components/admin/ResetConfirmModal";

export default function PollsPage() {
  const [polls, setPolls] = useState<PollSummary[]>([]);
  const [candidates, setCandidates] = useState<Candidate[]>([]);
  const [loading, setLoading] = useState(true);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingPoll, setEditingPoll] = useState<PollSummary | null>(null);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [finalistsCount, setFinalistsCount] = useState(4);
  const [requireGuestCode, setRequireGuestCode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [setAsCurrent, setSetAsCurrent] = useState(true);

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [resetTarget, setResetTarget] = useState<PollSummary | null>(null);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [pollsRes, candRes] = await Promise.all([
        fetch("/api/admin/polls", { cache: "no-store" }),
        fetch("/api/admin/candidates?all=1", { cache: "no-store" }),
      ]);
      if (pollsRes.ok) {
        const pJson = await pollsRes.json();
        setPolls(pJson.polls ?? []);
      }
      if (candRes.ok) {
        const cJson = await candRes.json();
        setCandidates(cJson.candidates ?? []);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  function openCreate() {
    setEditingPoll(null);
    setTitle("");
    setDescription("");
    setFinalistsCount(4);
    setRequireGuestCode(false);
    setSelectedIds(candidates.filter((c) => c.isActive).map((c) => c.id));
    setSetAsCurrent(true);
    setError(null);
    setModalOpen(true);
  }

  function openEdit(poll: PollSummary) {
    setEditingPoll(poll);
    setTitle(poll.title);
    setDescription(poll.description);
    setFinalistsCount(poll.finalistsCount);
    setRequireGuestCode(poll.requireGuestCode);
    setSelectedIds(poll.candidateIds);
    setSetAsCurrent(poll.isCurrent);
    setError(null);
    setModalOpen(true);
  }

  function toggleCandidate(id: string) {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (selectedIds.length < 2) {
      setError("Selecciona al menos 2 participantes.");
      return;
    }

    setSaving(true);
    try {
      const url = editingPoll
        ? `/api/admin/polls/${editingPoll.id}`
        : "/api/admin/polls";
      const method = editingPoll ? "PATCH" : "POST";
      const body = editingPoll
        ? {
            title,
            description,
            finalistsCount: Number(finalistsCount) || 4,
            requireGuestCode,
            candidateIds: selectedIds,
          }
        : {
            title,
            description,
            finalistsCount: Number(finalistsCount) || 4,
            requireGuestCode,
            candidateIds: selectedIds,
            setAsCurrent,
          };

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "No se pudo guardar la encuesta.");
        return;
      }

      setModalOpen(false);
      await loadAll();
    } finally {
      setSaving(false);
    }
  }

  async function handleStatus(
    pollId: string,
    action: "activate" | "pause" | "resume" | "close" | "set-current"
  ) {
    const res = await fetch(`/api/admin/polls/${pollId}/status`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action }),
    });
    if (res.ok) {
      await loadAll();
    }
  }

  async function handleDelete(poll: PollSummary) {
    if (
      !window.confirm(
        `¿Eliminar la encuesta "${poll.title}"? También se eliminarán sus votos asociados.`
      )
    ) {
      return;
    }
    const res = await fetch(`/api/admin/polls/${poll.id}`, {
      method: "DELETE",
    });
    if (res.ok) {
      await loadAll();
    }
  }

  async function handleResetConfirm() {
    if (!resetTarget) return;
    const res = await fetch(`/api/admin/polls/${resetTarget.id}/reset`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ confirmation: "REINICIAR" }),
    });
    if (res.ok) {
      await loadAll();
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold gala-gold-text sm:text-3xl">
            Encuestas y Rondas
          </h1>
          <p className="mt-1 text-sm text-zinc-400">
            Crea encuestas, elige a los candidatos participantes y decide cuál
            está conectada al código QR dinámico.
          </p>
        </div>

        <button
          type="button"
          onClick={openCreate}
          disabled={candidates.length < 2}
          className="gala-gold-btn inline-flex cursor-pointer items-center justify-center gap-2 rounded-xl px-5 py-3 text-sm font-bold disabled:cursor-not-allowed disabled:opacity-50"
        >
          <Plus className="h-4 w-4" />
          <span>Nueva Encuesta</span>
        </button>
      </div>

      {candidates.length < 2 && !loading && (
        <div className="rounded-2xl border border-amber-400/35 bg-amber-500/10 px-4 py-3 text-sm text-amber-100">
          Necesitas registrar al menos{" "}
          <Link href="/admin/candidatos" className="font-bold underline">
            2 participantes
          </Link>{" "}
          antes de crear una encuesta.
        </div>
      )}

      {loading ? (
        <div className="flex min-h-[40vh] items-center justify-center">
          <Loader2 className="h-8 w-8 animate-spin text-amber-400" />
        </div>
      ) : polls.length === 0 ? (
        <div className="gala-card rounded-3xl p-10 text-center">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-amber-400/15 text-amber-300 ring-1 ring-amber-400/30">
            <ClipboardList className="h-6 w-6" />
          </div>
          <h2 className="font-display mt-4 text-xl font-bold text-amber-50">
            Aún no hay encuestas creadas
          </h2>
          <p className="mx-auto mt-2 max-w-md text-sm text-zinc-400">
            Configura la encuesta principal de LA VASA DE LOS FAMOSOS 2026 y
            actívala cuando estés listo para recibir votos.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {polls.map((poll) => (
            <div
              key={poll.id}
              className={`gala-card rounded-3xl p-5 sm:p-6 ${
                poll.isCurrent ? "ring-1 ring-amber-400/45" : ""
              }`}
            >
              <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <StatusBadge status={poll.status} />
                    {poll.isCurrent && (
                      <span className="inline-flex items-center gap-1 rounded-full border border-amber-400/40 bg-amber-400/15 px-2.5 py-0.5 text-[11px] font-bold text-amber-200">
                        <QrCode className="h-3 w-3" />
                        Activa en el QR
                      </span>
                    )}
                    <span className="text-xs text-zinc-400">
                      • {poll.candidateCount} candidatos • Top{" "}
                      {poll.finalistsCount} finalistas
                    </span>
                  </div>

                  <h3 className="font-display mt-2.5 text-xl font-bold text-white">
                    {poll.title}
                  </h3>
                  {poll.description && (
                    <p className="mt-1 text-sm text-zinc-400">
                      {poll.description}
                    </p>
                  )}
                </div>

                <div className="flex items-center gap-4">
                  <div className="rounded-2xl border border-zinc-800 bg-black/40 px-4 py-2 text-right">
                    <p className="text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
                      Votos
                    </p>
                    <p className="font-display text-2xl font-bold text-amber-200">
                      {poll.totalVotes}
                    </p>
                  </div>
                </div>
              </div>

              <div className="mt-5 flex flex-wrap items-center gap-2 border-t border-zinc-800/90 pt-4">
                {poll.status === "DRAFT" && (
                  <button
                    type="button"
                    onClick={() => handleStatus(poll.id, "activate")}
                    className="gala-gold-btn inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold"
                  >
                    <Play className="h-3.5 w-3.5" />
                    <span>Activar ahora</span>
                  </button>
                )}

                {poll.status === "ACTIVE" && (
                  <>
                    <button
                      type="button"
                      onClick={() => handleStatus(poll.id, "pause")}
                      className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-orange-400/40 bg-orange-500/15 px-3.5 py-2 text-xs font-semibold text-orange-200"
                    >
                      <Pause className="h-3.5 w-3.5" />
                      <span>Pausar</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleStatus(poll.id, "close")}
                      className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-red-500/45 bg-red-600/20 px-3.5 py-2 text-xs font-semibold text-red-200"
                    >
                      <Square className="h-3.5 w-3.5" />
                      <span>Cerrar</span>
                    </button>
                  </>
                )}

                {poll.status === "PAUSED" && (
                  <>
                    <button
                      type="button"
                      onClick={() => handleStatus(poll.id, "resume")}
                      className="gala-gold-btn inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold"
                    >
                      <Play className="h-3.5 w-3.5" />
                      <span>Reanudar</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleStatus(poll.id, "close")}
                      className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-red-500/45 bg-red-600/20 px-3.5 py-2 text-xs font-semibold text-red-200"
                    >
                      <Square className="h-3.5 w-3.5" />
                      <span>Cerrar</span>
                    </button>
                  </>
                )}

                {poll.status === "CLOSED" && (
                  <button
                    type="button"
                    onClick={() => handleStatus(poll.id, "resume")}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-amber-400/35 bg-amber-400/10 px-3.5 py-2 text-xs font-semibold text-amber-200"
                  >
                    <Play className="h-3.5 w-3.5" />
                    <span>Reabrir</span>
                  </button>
                )}

                {!poll.isCurrent && (
                  <button
                    type="button"
                    onClick={() => handleStatus(poll.id, "set-current")}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-zinc-700 bg-zinc-900 px-3.5 py-2 text-xs font-semibold text-zinc-200 hover:border-amber-400/40"
                  >
                    <QrCode className="h-3.5 w-3.5 text-amber-300" />
                    <span>Asignar al QR</span>
                  </button>
                )}

                <Link
                  href={`/admin/resultados/${poll.id}`}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-amber-400/30 bg-amber-400/10 px-3.5 py-2 text-xs font-semibold text-amber-200 hover:bg-amber-400/20"
                >
                  <Trophy className="h-3.5 w-3.5" />
                  <span>Resultados / Premiación</span>
                </Link>

                <button
                  type="button"
                  onClick={() => openEdit(poll)}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-zinc-700 bg-zinc-900 px-3 py-2 text-xs font-semibold text-zinc-300 hover:border-zinc-500"
                >
                  <Pencil className="h-3.5 w-3.5" />
                  <span>Editar</span>
                </button>

                <button
                  type="button"
                  onClick={() => setResetTarget(poll)}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-zinc-700 bg-zinc-900 px-3 py-2 text-xs font-semibold text-zinc-300 hover:border-red-500/40 hover:text-red-200"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>Reiniciar</span>
                </button>

                <button
                  type="button"
                  onClick={() => handleDelete(poll)}
                  className="ml-auto inline-flex cursor-pointer items-center gap-1 rounded-xl border border-red-500/25 bg-red-950/30 px-3 py-2 text-xs font-semibold text-red-300 hover:bg-red-950/60"
                  aria-label={`Eliminar ${poll.title}`}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Modal Create / Edit Poll */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
          <div className="gala-card max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-3xl p-6">
            <div className="flex items-center justify-between border-b border-zinc-800 pb-4">
              <h2 className="font-display text-xl font-bold text-amber-50">
                {editingPoll ? "Editar Encuesta" : "Nueva Encuesta"}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-800 hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSave} className="mt-5 space-y-4">
              <div>
                <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-zinc-300">
                  Título de la votación *
                </label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Ej. Elección de los 4 Finalistas — Gala 2026"
                  className="w-full rounded-xl border border-zinc-700 bg-zinc-950/80 px-4 py-2.5 text-sm text-zinc-100 outline-none focus:border-amber-400"
                />
              </div>

              <div className="grid gap-4 sm:grid-cols-3">
                <div className="sm:col-span-2">
                  <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-zinc-300">
                    Instrucción / Descripción (opcional)
                  </label>
                  <input
                    type="text"
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="Elige a tu favorito de la noche"
                    className="w-full rounded-xl border border-zinc-700 bg-zinc-950/80 px-4 py-2.5 text-sm text-zinc-100 outline-none focus:border-amber-400"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-zinc-300">
                    N.° de Finalistas
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={20}
                    value={finalistsCount}
                    onChange={(e) => setFinalistsCount(Number(e.target.value))}
                    className="w-full rounded-xl border border-zinc-700 bg-zinc-950/80 px-4 py-2.5 text-sm text-zinc-100 outline-none focus:border-amber-400"
                  />
                </div>
              </div>

              <div>
                <div className="mb-2 flex items-center justify-between">
                  <label className="text-xs font-semibold uppercase tracking-wider text-zinc-300">
                    Participantes incluidos ({selectedIds.length})
                  </label>
                  <button
                    type="button"
                    onClick={() =>
                      setSelectedIds(
                        selectedIds.length === candidates.length
                          ? []
                          : candidates.map((c) => c.id)
                      )
                    }
                    className="text-xs font-semibold text-amber-300 hover:underline"
                  >
                    {selectedIds.length === candidates.length
                      ? "Deseleccionar todos"
                      : "Seleccionar todos"}
                  </button>
                </div>

                <div className="grid max-h-64 gap-2.5 overflow-y-auto rounded-2xl border border-zinc-800 bg-zinc-950/60 p-3 sm:grid-cols-2">
                  {candidates.map((c) => {
                    const checked = selectedIds.includes(c.id);
                    return (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => toggleCandidate(c.id)}
                        className={`flex cursor-pointer items-center gap-3 rounded-xl border p-2.5 text-left transition ${
                          checked
                            ? "border-amber-400/60 bg-amber-400/10"
                            : "border-zinc-800 bg-zinc-900/60 hover:border-zinc-700"
                        }`}
                      >
                        <img
                          src={c.photoUrl}
                          alt={c.name}
                          className="h-10 w-10 rounded-lg object-cover object-top"
                        />
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-semibold text-zinc-100">
                            {c.name}
                          </p>
                          {c.subtitle && (
                            <p className="truncate text-[11px] text-zinc-400">
                              {c.subtitle}
                            </p>
                          )}
                        </div>
                        <div
                          className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md border ${
                            checked
                              ? "border-amber-400 bg-amber-400 text-zinc-950"
                              : "border-zinc-600"
                          }`}
                        >
                          {checked && <Check className="h-3.5 w-3.5" />}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <label className="flex cursor-pointer items-center gap-3 rounded-xl border border-zinc-800 bg-zinc-900/60 px-4 py-3 text-sm text-zinc-200">
                <input
                  type="checkbox"
                  checked={requireGuestCode}
                  onChange={(e) => setRequireGuestCode(e.target.checked)}
                  className="h-4 w-4 accent-amber-400"
                />
                <span>
                  Exigir <strong>código único de invitado</strong> para emitir
                  voto (tarjetas personalizadas)
                </span>
              </label>

              {!editingPoll && (
                <label className="flex cursor-pointer items-center gap-3 rounded-xl border border-zinc-800 bg-zinc-900/60 px-4 py-3 text-sm text-zinc-200">
                  <input
                    type="checkbox"
                    checked={setAsCurrent}
                    onChange={(e) => setSetAsCurrent(e.target.checked)}
                    className="h-4 w-4 accent-amber-400"
                  />
                  <span>Asignar inmediatamente al Código QR dinámico</span>
                </label>
              )}

              {error && (
                <div className="rounded-xl border border-red-500/40 bg-red-950/50 px-4 py-2.5 text-xs text-red-200">
                  {error}
                </div>
              )}

              <div className="flex items-center justify-end gap-3 border-t border-zinc-800 pt-4">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="rounded-xl border border-zinc-700 bg-zinc-900 px-4 py-2.5 text-sm font-semibold text-zinc-300"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="gala-gold-btn inline-flex cursor-pointer items-center gap-2 rounded-xl px-5 py-2.5 text-sm font-bold disabled:opacity-50"
                >
                  {saving && <Loader2 className="h-4 w-4 animate-spin" />}
                  <span>
                    {editingPoll ? "Guardar Cambios" : "Crear Encuesta"}
                  </span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {resetTarget && (
        <ResetConfirmModal
          open={Boolean(resetTarget)}
          pollTitle={resetTarget.title}
          totalVotes={resetTarget.totalVotes}
          onClose={() => setResetTarget(null)}
          onConfirm={handleResetConfirm}
        />
      )}
    </div>
  );
}
