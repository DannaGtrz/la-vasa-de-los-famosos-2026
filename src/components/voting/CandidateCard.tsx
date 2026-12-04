"use client";

import { motion } from "framer-motion";
import { Sparkles, CheckCircle2, Star } from "lucide-react";
import type { PublicCandidate } from "@/lib/types";
import {
  getCharacterTheme,
  isCutoutCharacterImage,
} from "@/lib/theme/characters";

export function CandidateCard({
  candidate,
  index,
  selected,
  disabled,
  onSelect,
}: {
  candidate: PublicCandidate;
  index: number;
  selected: boolean;
  disabled: boolean;
  onSelect: (candidate: PublicCandidate) => void;
}) {
  const theme = getCharacterTheme(candidate.name, candidate.photoUrl);
  const isCutout = isCutoutCharacterImage(candidate.photoUrl);

  return (
    <motion.article
      initial={{ opacity: 0, y: 22 }}
      animate={{ opacity: 1, y: 0 }}
      whileHover={disabled ? undefined : { y: -5 }}
      transition={{ duration: 0.36, delay: Math.min(index * 0.07, 0.3) }}
      className={`group relative flex flex-col overflow-hidden rounded-[1.75rem] border-2 shadow-2xl transition-all duration-300 ${
        theme.cardBg
      } ${selected ? theme.cardBorderSelected : theme.cardBorder}`}
    >
      {/* Top luminous rim */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-[3px]"
        style={{
          background: `linear-gradient(90deg, transparent, ${theme.accentHex}, ${theme.secondaryHex}, transparent)`,
        }}
      />

      {/* Character Stage Area */}
      <button
        type="button"
        disabled={disabled}
        onClick={() => onSelect(candidate)}
        className="relative flex aspect-[3/4] w-full cursor-pointer flex-col items-center justify-end overflow-hidden p-2 pt-4 text-left focus:outline-none disabled:cursor-default sm:p-3"
      >
        {/* Character-colored spotlight aura */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 transition-opacity duration-300 group-hover:opacity-100"
          style={{ background: theme.stageAura }}
        />

        {/* Glowing stage floor pedestal */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute bottom-1 left-1/2 h-12 w-4/5 -translate-x-1/2 rounded-full blur-md"
          style={{ background: theme.pedestalGlow }}
        />

        {/* Character Badge */}
        <div className="absolute left-2.5 top-2.5 z-10 sm:left-3 sm:top-3">
          <span
            className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider backdrop-blur-md ${theme.badgeClasses}`}
          >
            <Star className="h-2.5 w-2.5 fill-current" />
            <span className="truncate max-w-[115px] sm:max-w-[150px]">
              {theme.badgeText}
            </span>
          </span>
        </div>

        {/* Selected Pill */}
        {selected && (
          <div className="absolute right-2.5 top-2.5 z-10 flex items-center gap-1 rounded-full bg-cyan-300 px-2.5 py-1 text-[10px] font-black uppercase text-slate-950 shadow-lg">
            <CheckCircle2 className="h-3.5 w-3.5" />
            <span>Elegido</span>
          </div>
        )}

        {/* Original Full Character Artwork */}
        <img
          src={candidate.photoUrl}
          alt={candidate.name}
          className={`relative z-[2] h-full w-full transition duration-500 group-hover:scale-[1.04] ${
            isCutout
              ? "object-contain object-bottom drop-shadow-[0_14px_24px_rgba(0,0,0,0.65)]"
              : "rounded-2xl object-cover object-top"
          }`}
        />
      </button>

      {/* Nickname & CTA */}
      <div className="relative z-10 flex flex-1 flex-col justify-between border-t border-white/10 bg-[#04091D]/85 p-3.5 backdrop-blur-md sm:p-4">
        <div className="mb-3 text-center">
          <h2
            className={`font-display text-lg font-black leading-tight tracking-tight sm:text-xl ${theme.nameGradient}`}
          >
            {candidate.name}
          </h2>
          {candidate.subtitle && (
            <p className="mt-1 line-clamp-1 text-[11px] font-semibold text-sky-200/80">
              {candidate.subtitle}
            </p>
          )}
        </div>

        <button
          type="button"
          disabled={disabled}
          onClick={() => onSelect(candidate)}
          className={`flex min-h-[48px] w-full cursor-pointer items-center justify-center gap-2 rounded-2xl px-3.5 py-3 text-xs font-black uppercase tracking-wider transition active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-50 sm:text-sm ${theme.buttonClasses}`}
        >
          <Sparkles className="h-4 w-4 shrink-0" />
          <span className="truncate">¡Votar!</span>
        </button>
      </div>
    </motion.article>
  );
}
