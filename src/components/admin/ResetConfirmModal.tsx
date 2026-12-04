"use client";

import { useState } from "react";
import { AlertTriangle, Loader2, RotateCcw, X } from "lucide-react";

export function ResetConfirmModal({
  open,
  pollTitle,
  totalVotes,
  onClose,
  onConfirm,
}: {
  open: boolean;
  pollTitle: string;
  totalVotes: number;
  onClose: () => void;
  onConfirm: () => Promise<void>;
}) {
  const [text, setText] = useState("");
  const [loading, setLoading] = useState(false);

  if (!open) return null;

  const isValid = text.trim() === "REINICIAR";

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!isValid || loading) return;
    setLoading(true);
    try {
      await onConfirm();
      setText("");
      onClose();
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
      <div className="gala-card w-full max-w-md rounded-3xl border-red-500/40 p-6">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-red-500/20 text-red-300 ring-1 ring-red-500/40">
              <AlertTriangle className="h-5 w-5" />
            </div>
            <div>
              <h3 className="font-display text-lg font-bold text-red-100">
                Reiniciar Votación
              </h3>
              <p className="text-xs text-zinc-400">{pollTitle}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <p className="mt-4 text-sm leading-relaxed text-zinc-300">
          Esta acción archivará de forma segura los{" "}
          <span className="font-bold text-amber-300">{totalVotes} votos</span>{" "}
          actuales en el historial permanente (sin perder registros previos),
          reactivará los códigos de invitados usados en esta ronda y dejará el
          marcador listo en 0 para votar de nuevo.
        </p>

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <div>
            <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-zinc-400">
              Escribe <span className="text-red-300">REINICIAR</span> para
              confirmar
            </label>
            <input
              type="text"
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder="REINICIAR"
              autoFocus
              className="w-full rounded-xl border border-red-500/35 bg-zinc-950/80 px-4 py-3 text-sm font-semibold tracking-wider text-zinc-100 outline-none focus:border-red-400"
            />
          </div>

          <div className="flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-zinc-700 bg-zinc-900 px-4 py-2.5 text-sm font-semibold text-zinc-300 hover:bg-zinc-800"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={!isValid || loading}
              className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-red-600 px-4 py-2.5 text-sm font-bold text-white transition hover:bg-red-500 disabled:cursor-not-allowed disabled:opacity-40"
            >
              {loading ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <RotateCcw className="h-4 w-4" />
              )}
              <span>Confirmar Reinicio</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
