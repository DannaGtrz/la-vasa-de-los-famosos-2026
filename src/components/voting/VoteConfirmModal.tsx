"use client";

import { motion, AnimatePresence } from "framer-motion";
import { Check, ShieldCheck, X } from "lucide-react";
import type { PublicCandidate } from "@/lib/types";
import {
  getCharacterTheme,
  isCutoutCharacterImage,
} from "@/lib/theme/characters";

export function VoteConfirmModal({
  candidate,
  onCancel,
  onConfirm,
}: {
  candidate: PublicCandidate | null;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  const theme = candidate
    ? getCharacterTheme(candidate.name, candidate.photoUrl)
    : null;
  const isCutout = candidate
    ? isCutoutCharacterImage(candidate.photoUrl)
    : false;

  return (
    <AnimatePresence>
      {candidate && theme && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-50 flex items-end justify-center bg-[#020617]/85 p-0 backdrop-blur-md sm:items-center sm:p-4"
        >
          <motion.div
            initial={{ y: 40, opacity: 0, scale: 0.96 }}
            animate={{ y: 0, opacity: 1, scale: 1 }}
            exit={{ y: 40, opacity: 0 }}
            transition={{ type: "spring", stiffness: 320, damping: 28 }}
            className={`w-full max-w-md rounded-t-[2rem] border-2 p-6 pb-8 shadow-2xl sm:rounded-3xl sm:pb-6 ${theme.cardBg} ${theme.cardBorderSelected}`}
          >
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-cyan-300/40 bg-cyan-400/15 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-cyan-100">
                <ShieldCheck className="h-3.5 w-3.5" />
                Confirmar Voto
              </span>
              <button
                type="button"
                onClick={onCancel}
                className="cursor-pointer rounded-full p-2 text-sky-200/70 hover:bg-white/10 hover:text-white"
                aria-label="Cerrar"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-4 flex flex-col items-center text-center">
              <div
                className="relative flex h-44 w-36 items-end justify-center overflow-hidden rounded-2xl border border-white/20 p-2"
                style={{ background: theme.stageAura }}
              >
                <img
                  src={candidate.photoUrl}
                  alt={candidate.name}
                  className={`h-full w-full ${
                    isCutout
                      ? "object-contain object-bottom drop-shadow-[0_10px_18px_rgba(0,0,0,0.65)]"
                      : "rounded-xl object-cover object-top"
                  }`}
                />
              </div>

              <p className="mt-4 text-xs font-bold uppercase tracking-[0.18em] text-sky-200/80">
                ¿Confirmas tu voto por?
              </p>
              <h3
                className={`font-display mt-1 text-2xl font-black ${theme.nameGradient}`}
              >
                {candidate.name}
              </h3>
              {candidate.subtitle && (
                <p className="mt-0.5 text-xs font-medium text-sky-100/80">
                  {candidate.subtitle}
                </p>
              )}

              <p className="mt-3 text-xs leading-relaxed text-sky-200/75">
                Solo puedes participar una vez desde este navegador. ¡Haz que
                cuente!
              </p>
            </div>

            <div className="mt-6 space-y-2.5">
              <button
                type="button"
                onClick={onConfirm}
                className={`flex min-h-[52px] w-full cursor-pointer items-center justify-center gap-2 rounded-2xl px-5 py-3.5 text-base font-black uppercase tracking-wide transition active:scale-[0.98] ${theme.buttonClasses}`}
              >
                <Check className="h-5 w-5" />
                <span>¡Sí, confirmar mi voto!</span>
              </button>

              <button
                type="button"
                onClick={onCancel}
                className="flex min-h-[46px] w-full cursor-pointer items-center justify-center rounded-2xl border border-white/15 bg-white/5 px-5 py-3 text-sm font-semibold text-sky-100 transition hover:bg-white/10"
              >
                Cambiar elección
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
