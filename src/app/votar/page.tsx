"use client";

import { useEffect, useState, useCallback } from "react";
import { Loader2, Sparkles, Ticket, Hand } from "lucide-react";
import type { PublicCandidate, PublicPollState } from "@/lib/types";
import { computeDeviceFingerprint } from "@/lib/fingerprint";
import { GalaBackdrop } from "@/components/gala/GalaBackdrop";
import { BrandHeader } from "@/components/gala/BrandHeader";
import { CandidateCard } from "@/components/voting/CandidateCard";
import { VoteConfirmModal } from "@/components/voting/VoteConfirmModal";
import { VoteSuccessView } from "@/components/voting/VoteSuccessView";
import { PollStatusScreen } from "@/components/voting/PollStatusScreen";

interface LocalVoteReceipt {
  candidateId: string;
  resetVersion: string;
}

function getReceiptKey(pollId: string) {
  return `vasada_vote_receipt_${pollId}`;
}

export default function VotarPage() {
  const [pollState, setPollState] = useState<PublicPollState | null>(null);
  const [loading, setLoading] = useState(true);
  const [selectedCandidate, setSelectedCandidate] =
    useState<PublicCandidate | null>(null);
  const [guestCode, setGuestCode] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [voteError, setVoteError] = useState<string | null>(null);
  const [localVotedId, setLocalVotedId] = useState<string | null>(null);
  const [alreadyVotedBanner, setAlreadyVotedBanner] = useState(false);

  // Read optional ?codigo=VASA-XXXXXX from personalized guest QR cards
  useEffect(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      const codeParam = params.get("codigo")?.trim().toUpperCase();
      if (codeParam) {
        setGuestCode(codeParam);
      }
    } catch {
      // ignore
    }
  }, []);

  const syncLocalReceipt = useCallback((state: PublicPollState) => {
    if (!state.poll) {
      setLocalVotedId(null);
      return;
    }

    if (state.poll.requireGuestCode) {
      setLocalVotedId(null);
      return;
    }

    if (state.hasVoted && state.votedCandidateId) {
      setLocalVotedId(state.votedCandidateId);
      try {
        localStorage.setItem(
          getReceiptKey(state.poll.id),
          JSON.stringify({
            candidateId: state.votedCandidateId,
            resetVersion: state.poll.resetVersion,
          } satisfies LocalVoteReceipt)
        );
      } catch {
        // ignore
      }
      return;
    }

    try {
      const raw = localStorage.getItem(getReceiptKey(state.poll.id));
      if (raw) {
        const parsed = JSON.parse(raw) as LocalVoteReceipt;
        if (parsed.resetVersion === state.poll.resetVersion) {
          setLocalVotedId(parsed.candidateId);
          return;
        }
        localStorage.removeItem(getReceiptKey(state.poll.id));
      }
    } catch {
      // ignore
    }

    setLocalVotedId(null);
    setAlreadyVotedBanner(false);
  }, []);

  const fetchPollState = useCallback(async () => {
    try {
      const res = await fetch("/api/public/poll", { cache: "no-store" });
      if (res.ok) {
        const data = (await res.json()) as PublicPollState;
        setPollState(data);
        syncLocalReceipt(data);
      }
    } finally {
      setLoading(false);
    }
  }, [syncLocalReceipt]);

  useEffect(() => {
    fetchPollState();

    const source = new EventSource("/api/public/stream");
    source.addEventListener("poll-state", () => {
      fetchPollState();
    });

    return () => {
      source.close();
    };
  }, [fetchPollState]);

  async function handleConfirmVote() {
    if (!pollState?.poll || !selectedCandidate || submitting) return;
    setSubmitting(true);
    setVoteError(null);

    try {
      const deviceFingerprint = await computeDeviceFingerprint();
      const res = await fetch("/api/public/vote", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          pollId: pollState.poll.id,
          candidateId: selectedCandidate.id,
          deviceFingerprint,
          guestCode: guestCode.trim().toUpperCase(),
        }),
      });
      const data = await res.json();

      if (!res.ok) {
        if (data.code === "ALREADY_VOTED") {
          setAlreadyVotedBanner(true);
          setSelectedCandidate(null);
          await fetchPollState();
          return;
        }
        if (data.code === "POLL_NOT_ACTIVE") {
          setSelectedCandidate(null);
          await fetchPollState();
          return;
        }
        setVoteError(data.error || "No pudimos registrar tu voto.");
        return;
      }

      const votedId = data.votedCandidateId as string;
      setLocalVotedId(votedId);
      if (!pollState.poll.requireGuestCode) {
        try {
          localStorage.setItem(
            getReceiptKey(pollState.poll.id),
            JSON.stringify({
              candidateId: votedId,
              resetVersion: pollState.poll.resetVersion,
            } satisfies LocalVoteReceipt)
          );
        } catch {
          // ignore
        }
      }
      setSelectedCandidate(null);
      if (!pollState.poll.requireGuestCode) {
        await fetchPollState();
      }
    } catch {
      setVoteError("Error de conexión. Verifica tu internet e intenta de nuevo.");
    } finally {
      setSubmitting(false);
    }
  }

  const effectiveVotedId = pollState?.votedCandidateId || localVotedId;
  const hasVoted = Boolean(
    pollState?.hasVoted || localVotedId || alreadyVotedBanner
  );
  const votedCandidate =
    pollState?.candidates.find((c) => c.id === effectiveVotedId) ?? null;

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

        {loading || !pollState ? (
          <div className="flex min-h-[45vh] flex-col items-center justify-center gap-3 text-cyan-200">
            <Loader2 className="h-9 w-9 animate-spin text-cyan-300" />
            <p className="text-sm font-medium text-sky-200/80">
              Encendiendo las luces del escenario...
            </p>
          </div>
        ) : pollState.status !== "ACTIVE" || !pollState.poll ? (
          <div className="py-4">
            <PollStatusScreen
              status={
                pollState.status === "ACTIVE" ? "NONE" : pollState.status
              }
              pollTitle={pollState.poll?.title}
            />
          </div>
        ) : hasVoted ? (
          <div className="py-4">
            <VoteSuccessView
              pollTitle={pollState.poll.title}
              votedCandidate={votedCandidate}
            />
          </div>
        ) : (
          <section>
            {/* Fun Welcome & Quick Instructions Card */}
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
                {pollState.poll.description ||
                  "Toca a tu participante favorito, confirma tu voto en un segundo y ayúdalo a coronarse en LA VASA DE LOS FAMOSOS 2026."}
              </p>

              <div className="mt-3 flex flex-wrap items-center justify-center gap-2 text-[11px] font-bold">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-cyan-300/35 bg-cyan-500/15 px-3 py-1 text-cyan-100">
                  <Hand className="h-3.5 w-3.5 text-cyan-300" />
                  <span>1. Elige a tu estrella</span>
                </span>
                <span className="inline-flex items-center gap-1.5 rounded-full border border-blue-400/35 bg-blue-500/15 px-3 py-1 text-sky-100">
                  <Sparkles className="h-3.5 w-3.5 text-yellow-300" />
                  <span>2. Confirma tu voto (1 por persona)</span>
                </span>
                {pollState.poll.requireGuestCode && (
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-yellow-300/45 bg-yellow-400/15 px-3 py-1 text-yellow-100">
                    <Ticket className="h-3.5 w-3.5" />
                    <span>
                      {guestCode
                        ? `Código: ${guestCode}`
                        : "Requiere código de invitado"}
                    </span>
                  </span>
                )}
              </div>
            </div>

            {/* Mobile-First 2x2 Grid -> 4 Columns on Desktop */}
            <div
              className={`grid gap-3.5 sm:gap-5 ${
                pollState.candidates.length <= 2
                  ? "mx-auto max-w-2xl grid-cols-1 sm:grid-cols-2"
                  : "grid-cols-2 lg:grid-cols-4"
              }`}
            >
              {pollState.candidates.map((candidate, index) => (
                <CandidateCard
                  key={candidate.id}
                  candidate={candidate}
                  index={index}
                  selected={selectedCandidate?.id === candidate.id}
                  disabled={submitting}
                  onSelect={(c) => {
                    setVoteError(null);
                    setSelectedCandidate(c);
                  }}
                />
              ))}
            </div>
          </section>
        )}
      </div>

      <VoteConfirmModal
        candidate={selectedCandidate}
        requireGuestCode={Boolean(pollState?.poll?.requireGuestCode)}
        guestCode={guestCode}
        onGuestCodeChange={setGuestCode}
        submitting={submitting}
        error={voteError}
        onCancel={() => {
          if (!submitting) setSelectedCandidate(null);
        }}
        onConfirm={handleConfirmVote}
      />
    </main>
  );
}
