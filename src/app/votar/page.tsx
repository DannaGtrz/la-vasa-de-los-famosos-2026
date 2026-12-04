"use client";

import { useState, useSyncExternalStore } from "react";
import { Hand, Loader2, Sparkles } from "lucide-react";
import type { PublicCandidate } from "@/lib/types";
import { OFFICIAL_CHARACTERS } from "@/lib/theme/characters";
import { GalaBackdrop } from "@/components/gala/GalaBackdrop";
import { BrandHeader } from "@/components/gala/BrandHeader";
import { CandidateCard } from "@/components/voting/CandidateCard";
import { VoteConfirmModal } from "@/components/voting/VoteConfirmModal";
import { VoteSuccessView } from "@/components/voting/VoteSuccessView";

const PARTICIPATION_STORAGE_KEY = "vasa_2026_participated";
const PARTICIPATION_EVENT = "vasa:participation-changed";

const PARTICIPANTS: PublicCandidate[] = OFFICIAL_CHARACTERS.map((profile) => ({
  id: profile.slug,
  name: profile.name,
  subtitle: profile.subtitle,
  bio: profile.bio,
  photoUrl: profile.photoUrl,
}));

type ParticipationState = "loading" | "open" | "participated";

function subscribeParticipation(callback: () => void) {
  const handler = () => callback();
  window.addEventListener("storage", handler);
  window.addEventListener(PARTICIPATION_EVENT, handler);
  return () => {
    window.removeEventListener("storage", handler);
    window.removeEventListener(PARTICIPATION_EVENT, handler);
  };
}

function getClientParticipationSnapshot(): ParticipationState {
  try {
    return window.localStorage.getItem(PARTICIPATION_STORAGE_KEY) === "1"
      ? "participated"
      : "open";
  } catch {
    return "open";
  }
}

function getServerParticipationSnapshot(): ParticipationState {
  return "loading";
}

export default function VotarPage() {
  const participationState = useSyncExternalStore(
    subscribeParticipation,
    getClientParticipationSnapshot,
    getServerParticipationSnapshot
  );

  const [selectedCandidate, setSelectedCandidate] =
    useState<PublicCandidate | null>(null);
  const [justVoted, setJustVoted] = useState(false);

  function handleConfirmVote() {
    if (!selectedCandidate) return;

    // Store ONLY a local boolean participation flag — never the chosen participant or vote counts.
    try {
      window.localStorage.setItem(PARTICIPATION_STORAGE_KEY, "1");
      window.dispatchEvent(new Event(PARTICIPATION_EVENT));
    } catch {
      // Fallback to in-memory session confirmation if localStorage is unavailable
    }

    setSelectedCandidate(null);
    setJustVoted(true);
  }

  return (
    <main className="relative min-h-screen px-3.5 pb-14 pt-5 sm:px-6 sm:pt-8">
      <GalaBackdrop intensity="dramatic" />

      <div className="mx-auto max-w-6xl">
        <header className="mb-6 sm:mb-8">
          <BrandHeader
            compact
            subtitle="¡La Gran Noche de Votación en Vivo!"
          />
        </header>

        {participationState === "loading" ? (
          <div className="flex min-h-[45vh] flex-col items-center justify-center gap-3 text-cyan-200">
            <Loader2 className="h-9 w-9 animate-spin text-cyan-300" />
            <p className="text-sm font-medium text-sky-200/80">
              Encendiendo las luces del escenario...
            </p>
          </div>
        ) : justVoted ? (
          <div className="py-4">
            <VoteSuccessView mode="just-voted" />
          </div>
        ) : participationState === "participated" ? (
          <div className="py-4">
            <VoteSuccessView mode="already-participated" />
          </div>
        ) : (
          <section>
            <div className="vasa-card mx-auto mb-6 max-w-3xl rounded-3xl px-4 py-4 text-center sm:mb-8 sm:px-6 sm:py-5">
              <div className="inline-flex items-center gap-2 rounded-full border border-fuchsia-400/55 bg-fuchsia-600/25 px-3.5 py-1 text-[11px] font-black uppercase tracking-wider text-fuchsia-100">
                <span className="relative flex h-2 w-2">
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-fuchsia-300 opacity-80" />
                  <span className="relative inline-flex h-2 w-2 rounded-full bg-fuchsia-400" />
                </span>
                <span>¡Votación en Vivo!</span>
              </div>

              <h2 className="font-display mt-2.5 text-lg font-black text-white sm:text-2xl">
                ¡Tú decides quién brilla esta noche!
              </h2>
              <p className="mt-1 text-xs leading-relaxed text-sky-100/90 sm:text-sm">
                Toca a tu participante favorito, confirma tu voto en un segundo
                y ayúdalo a coronarse en LA VASA DE LOS FAMOSOS 2026.
              </p>

              <div className="mt-3 flex flex-wrap items-center justify-center gap-2 text-[11px] font-bold">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-cyan-300/35 bg-cyan-500/15 px-3 py-1 text-cyan-100">
                  <Hand className="h-3.5 w-3.5 text-cyan-300" />
                  <span>1. Elige a tu estrella</span>
                </span>
                <span className="inline-flex items-center gap-1.5 rounded-full border border-blue-400/35 bg-blue-500/15 px-3 py-1 text-sky-100">
                  <Sparkles className="h-3.5 w-3.5 text-yellow-300" />
                  <span>2. Confirma tu voto (1 por navegador)</span>
                </span>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3.5 sm:gap-5 lg:grid-cols-4">
              {PARTICIPANTS.map((candidate, index) => (
                <CandidateCard
                  key={candidate.id}
                  candidate={candidate}
                  index={index}
                  selected={selectedCandidate?.id === candidate.id}
                  disabled={false}
                  onSelect={(c) => setSelectedCandidate(c)}
                />
              ))}
            </div>
          </section>
        )}
      </div>

      <VoteConfirmModal
        candidate={selectedCandidate}
        onCancel={() => setSelectedCandidate(null)}
        onConfirm={handleConfirmVote}
      />
    </main>
  );
}
