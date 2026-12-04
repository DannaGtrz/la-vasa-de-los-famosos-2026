import type { PollStatus } from "@/lib/types";

const CONFIG: Record<
  PollStatus | "NONE",
  {
    label: string;
    classes: string;
    dot?: boolean;
  }
> = {
  NONE: {
    label: "Sin encuesta",
    classes: "border-slate-600/80 bg-slate-900/70 text-slate-300",
  },
  DRAFT: {
    label: "En preparación",
    classes: "border-cyan-400/45 bg-cyan-500/15 text-cyan-100",
  },
  ACTIVE: {
    label: "En vivo • Abierta",
    classes: "border-fuchsia-400/60 bg-fuchsia-600/25 text-fuchsia-100",
    dot: true,
  },
  PAUSED: {
    label: "Pausada",
    classes: "border-amber-400/50 bg-amber-500/20 text-amber-100",
  },
  CLOSED: {
    label: "Cerrada",
    classes: "border-emerald-400/45 bg-emerald-500/20 text-emerald-100",
  },
};

export function StatusBadge({ status }: { status: PollStatus | "NONE" }) {
  const cfg = CONFIG[status];
  return (
    <span
      className={`inline-flex items-center gap-2 rounded-full border px-3 py-1 text-xs font-bold uppercase tracking-wider ${cfg.classes}`}
    >
      {cfg.dot && (
        <span className="relative flex h-2 w-2">
          <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-fuchsia-300 opacity-80" />
          <span className="relative inline-flex h-2 w-2 rounded-full bg-fuchsia-400" />
        </span>
      )}
      {cfg.label}
    </span>
  );
}
