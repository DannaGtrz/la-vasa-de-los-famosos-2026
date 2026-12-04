"use client";

import { motion } from "framer-motion";
import { CheckCircle2, Lock, PartyPopper, Sparkles } from "lucide-react";
import { GoldConfettiCanvas } from "@/components/awards/GoldConfettiCanvas";

export function VoteSuccessView({
  mode,
}: {
  mode: "just-voted" | "already-participated";
}) {
  const isJustVoted = mode === "just-voted";

  return (
    <>
      {isJustVoted && <GoldConfettiCanvas triggerKey={1} />}
      <motion.div
        initial={{ opacity: 0, scale: 0.94 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: 0.45 }}
        className="vasa-card mx-auto max-w-md rounded-[2rem] border-cyan-300/45 p-6 text-center sm:p-8"
      >
        <motion.div
          initial={{ scale: 0.4, rotate: -14 }}
          animate={{ scale: 1, rotate: 0 }}
          transition={{ type: "spring", stiffness: 260, damping: 16 }}
          className={`mx-auto flex h-16 w-16 items-center justify-center rounded-full text-white ${
            isJustVoted
              ? "bg-gradient-to-br from-cyan-300 via-sky-400 to-blue-600 shadow-[0_0_40px_rgba(0,229,255,0.6)]"
              : "bg-gradient-to-br from-blue-500 via-indigo-500 to-fuchsia-600 shadow-[0_0_36px_rgba(99,102,241,0.5)]"
          }`}
        >
          {isJustVoted ? (
            <CheckCircle2 className="h-9 w-9" />
          ) : (
            <Lock className="h-8 w-8" />
          )}
        </motion.div>

        <div className="mt-4 inline-flex items-center gap-1.5 rounded-full border border-cyan-300/40 bg-cyan-400/15 px-3.5 py-1 text-[11px] font-extrabold uppercase tracking-widest text-cyan-100">
          {isJustVoted ? (
            <>
              <PartyPopper className="h-3.5 w-3.5 text-yellow-300" />
              <span>¡Participación Confirmada!</span>
            </>
          ) : (
            <>
              <Sparkles className="h-3.5 w-3.5 text-cyan-300" />
              <span>Participación Registrada</span>
            </>
          )}
        </div>

        <h2 className="font-display mt-3 text-2xl font-black vasa-title-text sm:text-3xl">
          {isJustVoted
            ? "¡Tu voto ha sido registrado! Gracias por participar"
            : "Ya participaste en esta encuesta"}
        </h2>

        <p className="mt-3 text-sm leading-relaxed text-sky-100/90">
          {isJustVoted
            ? "Tu participación en LA VASA DE LOS FAMOSOS 2026 quedó registrada en este navegador."
            : "Ya registramos tu participación desde este navegador y no es posible volver a votar."}
        </p>

        <div className="mt-6 rounded-2xl border border-cyan-400/25 bg-[#04091E]/75 px-4 py-3 text-xs leading-relaxed text-sky-100/85">
          ¡Gracias por ser parte de la gran noche de{" "}
          <span className="font-extrabold text-cyan-300">
            LA VASA DE LOS FAMOSOS 2026
          </span>
          !
        </div>
      </motion.div>
    </>
  );
}
