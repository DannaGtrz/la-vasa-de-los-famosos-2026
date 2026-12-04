"use client";

import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { CheckCircle2, PartyPopper, Sparkles, Trophy } from "lucide-react";
import type { PublicCandidate } from "@/lib/types";
import {
  getCharacterTheme,
  isCutoutCharacterImage,
} from "@/lib/theme/characters";
import { GoldConfettiCanvas } from "@/components/awards/GoldConfettiCanvas";

export function VoteSuccessView({
  pollTitle,
  votedCandidate,
}: {
  pollTitle: string;
  votedCandidate: PublicCandidate | null;
}) {
  const [confettiKey, setConfettiKey] = useState(0);

  useEffect(() => {
    setConfettiKey(1);
  }, []);

  const theme = votedCandidate
    ? getCharacterTheme(votedCandidate.name, votedCandidate.photoUrl)
    : null;
  const isCutout = votedCandidate
    ? isCutoutCharacterImage(votedCandidate.photoUrl)
    : false;

  return (
    <>
      <GoldConfettiCanvas triggerKey={confettiKey} />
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
          className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-gradient-to-br from-cyan-300 via-sky-400 to-blue-600 text-white shadow-[0_0_40px_rgba(0,229,255,0.6)]"
        >
          <CheckCircle2 className="h-9 w-9" />
        </motion.div>

        <div className="mt-4 inline-flex items-center gap-1.5 rounded-full border border-cyan-300/40 bg-cyan-400/15 px-3.5 py-1 text-[11px] font-extrabold uppercase tracking-widest text-cyan-100">
          <PartyPopper className="h-3.5 w-3.5 text-yellow-300" />
          <span>¡Voto Registrado!</span>
        </div>

        <h2 className="font-display mt-3 text-2xl font-black vasa-title-text sm:text-3xl">
          ¡Gracias por participar!
        </h2>

        <p className="mt-2 text-sm text-sky-100/90">
          Tu voto en <span className="font-bold text-white">{pollTitle}</span>{" "}
          ya está guardado de forma segura.
        </p>

        {votedCandidate && theme && (
          <div
            className={`mt-6 flex items-center gap-4 rounded-2xl border-2 p-3.5 text-left ${theme.cardBg} ${theme.cardBorderSelected}`}
          >
            <div
              className="flex h-20 w-16 shrink-0 items-end justify-center overflow-hidden rounded-xl border border-white/15 p-1"
              style={{ background: theme.stageAura }}
            >
              <img
                src={votedCandidate.photoUrl}
                alt={votedCandidate.name}
                className={`h-full w-full ${
                  isCutout
                    ? "object-contain object-bottom"
                    : "rounded-lg object-cover object-top"
                }`}
              />
            </div>
            <div className="min-w-0 flex-1">
              <p className="inline-flex items-center gap-1 text-[10px] font-extrabold uppercase tracking-widest text-cyan-300">
                <Sparkles className="h-3 w-3" />
                <span>Tu favorito de la noche</span>
              </p>
              <p
                className={`font-display mt-0.5 truncate text-lg font-black ${theme.nameGradient}`}
              >
                {votedCandidate.name}
              </p>
              {votedCandidate.subtitle && (
                <p className="truncate text-xs text-sky-200/80">
                  {votedCandidate.subtitle}
                </p>
              )}
            </div>
            <Trophy className="h-5 w-5 shrink-0 text-yellow-300" />
          </div>
        )}

        <div className="mt-6 rounded-2xl border border-cyan-400/25 bg-[#04091E]/75 px-4 py-3 text-xs leading-relaxed text-sky-100/85">
          ¡No despeguen la mirada de la pantalla principal! Muy pronto Producción
          revelará los resultados de{" "}
          <span className="font-extrabold text-cyan-300">
            LA VASA DE LOS FAMOSOS 2026
          </span>
          .
        </div>
      </motion.div>
    </>
  );
}
