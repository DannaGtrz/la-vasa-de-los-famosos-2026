import type {
  CandidateRankingStatus,
  PollRankingResult,
  RankedCandidate,
} from "@/lib/types";

export interface CandidateVoteInput {
  id: string;
  name: string;
  subtitle: string;
  bio: string;
  photoUrl: string;
  displayOrder: number;
  votes: number;
}

/**
 * Computes candidate ranking, vote percentages, top-N finalists, and
 * detects ties at the cutoff position (e.g. 4th place tie).
 */
export function computePollRanking(
  candidatesWithVotes: CandidateVoteInput[],
  finalistsCount = 4
): PollRankingResult {
  const safeFinalistsCount = Math.max(1, finalistsCount);
  const totalVotes = candidatesWithVotes.reduce((sum, c) => sum + c.votes, 0);

  const sorted = [...candidatesWithVotes].sort((a, b) => {
    if (b.votes !== a.votes) return b.votes - a.votes;
    if (a.displayOrder !== b.displayOrder) return a.displayOrder - b.displayOrder;
    return a.name.localeCompare(b.name, "es");
  });

  // Assign standard competition ranks (1, 2, 3, 4, 4, 6...)
  let lastVotes = -1;
  let lastRank = 0;
  const withRanks = sorted.map((c, index) => {
    const rank = c.votes === lastVotes ? lastRank : index + 1;
    lastVotes = c.votes;
    lastRank = rank;
    const exactPercentage = totalVotes > 0 ? (c.votes / totalVotes) * 100 : 0;
    const percentage =
      totalVotes > 0 ? Number(exactPercentage.toFixed(1)) : 0;
    return {
      ...c,
      rank,
      percentage,
      exactPercentage,
    };
  });

  const withVotes = withRanks.filter((c) => c.votes > 0);
  let hasTieAtCutoff = false;
  let cutoffVotes: number | null = null;
  let slotsRemainingForTie = 0;

  const confirmedIds = new Set<string>();
  const tiedIds = new Set<string>();

  if (withVotes.length > 0) {
    if (withVotes.length <= safeFinalistsCount) {
      for (const c of withVotes) {
        confirmedIds.add(c.id);
      }
    } else {
      cutoffVotes = withVotes[safeFinalistsCount - 1].votes;
      const nextVotes = withVotes[safeFinalistsCount].votes;

      if (nextVotes === cutoffVotes) {
        hasTieAtCutoff = true;
        for (const c of withVotes) {
          if (c.votes > cutoffVotes) {
            confirmedIds.add(c.id);
          } else if (c.votes === cutoffVotes) {
            tiedIds.add(c.id);
          }
        }
        slotsRemainingForTie = Math.max(
          1,
          safeFinalistsCount - confirmedIds.size
        );
      } else {
        for (const c of withVotes.slice(0, safeFinalistsCount)) {
          confirmedIds.add(c.id);
        }
      }
    }
  }

  const ranked: RankedCandidate[] = withRanks.map((c) => {
    let status: CandidateRankingStatus = "CONTENDER";
    if (confirmedIds.has(c.id)) {
      status = "FINALIST";
    } else if (tiedIds.has(c.id)) {
      status = "TIED_CUTOFF";
    }
    return {
      ...c,
      status,
    };
  });

  return {
    totalVotes,
    finalistsCount: safeFinalistsCount,
    ranked,
    confirmedFinalists: ranked.filter((c) => c.status === "FINALIST"),
    tiedAtCutoff: ranked.filter((c) => c.status === "TIED_CUTOFF"),
    hasTieAtCutoff,
    cutoffVotes,
    slotsRemainingForTie,
  };
}
