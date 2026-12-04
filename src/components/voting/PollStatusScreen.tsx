"use client";

import { motion } from "framer-motion";
import { Clock, PauseCircle, Trophy, Sparkles } from "lucide-react";
import type { PollStatus } from "@/lib/types";

export function PollStatusScreen({
  status,
  pollTitle,
}: {
  status: Exclude<PollStatus, "ACTIVE"> | "NONE";
  pollTitle?: string | null;
}) {
  const content = {
    NONE: {
      icon: Sparkles,
      badge: "¡Calentando Motores!",
      title: "La votación comenzará muy pronto",
      message:
        "Quédate en esta pantalla. En cuanto Producción abra las votaciones, aparecerán automáticamente nuestros 4 famosos listos para tu voto.",
    },
    DRAFT: {
      icon: Clock,
      badge: "Preparando Escenario",
      title: "Votación aún no disponible",
      message:
        "Estamos afinando los reflectores. No necesitas recargar la página: en cuanto Producción dé luz verde, podrás elegir a tu favorito al instante.",
    },
    PAUSED: {
      icon: PauseCircle,
      badge: "Pausa Momentánea",
      title: "Votación en pausa",
      message:
        "Hacemos una breve pausa en la dinámica del escenario. Mantén esta pantalla abierta para continuar votando en unos momentos.",
    },
    CLOSED: {
      icon: Trophy,
      badge: "¡Urnas Cerradas!",
      title: "¡Votación Finalizada!",
      message:
        "¡Gracias por ser parte de la noche! Muy pronto Producción revelará en la pantalla principal a los favoritos de LA VASA DE LOS FAMOSOS 2026.",
    },
  }[status];

  const Icon = content.icon;

  return (
    <motion.div
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4 }}
      className="vasa-card mx-auto max-w-md rounded-[2rem] border-cyan-300/40 p-7 text-center sm:p-9"
    >
      <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-br from-cyan-400/25 via-blue-600/30 to-fuchsia-500/25 text-cyan-200 ring-1 ring-cyan-300/50 shadow-[0_0_30px_rgba(0,229,255,0.3)]">
        <Icon className="h-8 w-8" />
      </div>

      <span className="mt-5 inline-block rounded-full border border-cyan-300/40 bg-cyan-400/15 px-3.5 py-1 text-[11px] font-extrabold uppercase tracking-[0.18em] text-cyan-100">
        {content.badge}
      </span>

      <h2 className="font-display mt-3 text-2xl font-black vasa-title-text sm:text-3xl">
        {content.title}
      </h2>

      {pollTitle && (
        <p className="mt-2 text-xs font-bold uppercase tracking-wider text-sky-300/80">
          {pollTitle}
        </p>
      )}

      <p className="mt-4 text-sm leading-relaxed text-sky-100/90">
        {content.message}
      </p>
    </motion.div>
  );
}
