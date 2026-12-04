export type PollStatus = "DRAFT" | "ACTIVE" | "PAUSED" | "CLOSED";
export type GuestStatus = "ACTIVE" | "USED" | "REVOKED";

export interface PaginationMeta {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
}

export interface Candidate {
  id: string;
  name: string;
  subtitle: string;
  bio: string;
  photoUrl: string;
  sortOrder: number;
  isActive: boolean;
  isArchived: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface Poll {
  id: string;
  title: string;
  description: string;
  finalistsCount: number;
  maxVotesPerGuest: number;
  requireGuestCode: boolean;
  resultsRevealed: boolean;
  revealedAt: string | null;
  status: PollStatus;
  isCurrent: boolean;
  openedAt: string | null;
  closedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface PollSummary extends Poll {
  candidateCount: number;
  totalVotes: number;
  candidateIds: string[];
}

export interface Guest {
  id: string;
  code: string;
  guestName: string;
  tableLabel: string;
  pollId: string | null;
  status: GuestStatus;
  voteId: string | null;
  createdAt: string;
  usedAt: string | null;
}

export interface GuestStatsSummary {
  total: number;
  active: number;
  used: number;
  revoked: number;
}

export interface AuditLogEntry {
  id: string;
  adminId: string | null;
  actorUsername: string;
  actorName: string;
  action: string;
  entityType: string;
  entityId: string;
  details: Record<string, unknown>;
  createdAt: string;
}

export type CandidateRankingStatus = "FINALIST" | "TIED_CUTOFF" | "CONTENDER";

export interface RankedCandidate {
  id: string;
  name: string;
  subtitle: string;
  bio: string;
  photoUrl: string;
  displayOrder: number;
  votes: number;
  percentage: number;
  exactPercentage: number;
  rank: number;
  status: CandidateRankingStatus;
}

export interface PollRankingResult {
  totalVotes: number;
  finalistsCount: number;
  ranked: RankedCandidate[];
  confirmedFinalists: RankedCandidate[];
  tiedAtCutoff: RankedCandidate[];
  hasTieAtCutoff: boolean;
  cutoffVotes: number | null;
  slotsRemainingForTie: number;
}

export interface PollResetLog {
  id: string;
  pollId: string;
  pollTitle: string;
  previousTotalVotes: number;
  archivedVotesCount: number;
  snapshotJson: string;
  resetByAdminId: string | null;
  resetByName: string | null;
  resetAt: string;
}

export interface PublicCandidate {
  id: string;
  name: string;
  subtitle: string;
  bio: string;
  photoUrl: string;
}

export interface PublicPollState {
  status: PollStatus | "NONE";
  poll: {
    id: string;
    title: string;
    description: string;
    finalistsCount: number;
    maxVotesPerGuest: number;
    requireGuestCode: boolean;
    resultsRevealed: boolean;
    resetVersion: string;
  } | null;
  candidates: PublicCandidate[];
  hasVoted: boolean;
  votedCandidateId: string | null;
}
