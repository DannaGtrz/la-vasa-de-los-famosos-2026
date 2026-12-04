import { Sparkles } from "lucide-react";
import { OfficialLogo } from "@/components/gala/OfficialLogo";

export function BrandHeader({
  subtitle = "Votaciones Oficiales en Vivo • Cena de Fin de Año",
  compact = false,
  hero = false,
}: {
  subtitle?: string;
  compact?: boolean;
  hero?: boolean;
}) {
  return (
    <div className="flex flex-col items-center text-center">
      <div className="flex justify-center">
        <OfficialLogo size={hero ? "hero" : compact ? "md" : "lg"} />
      </div>

      <h1 className="font-display mt-2 text-xs font-extrabold uppercase tracking-[0.26em] text-cyan-200 sm:text-sm">
        LA VASA DE LOS FAMOSOS 2026
      </h1>

      {subtitle && (
        <div className="mt-2 inline-flex items-center gap-1.5 rounded-full border border-cyan-300/35 bg-blue-950/60 px-4 py-1 text-[11px] font-semibold tracking-wide text-sky-100 shadow-sm backdrop-blur-md sm:text-xs">
          <Sparkles className="h-3.5 w-3.5 text-cyan-300" />
          <span>{subtitle}</span>
        </div>
      )}
    </div>
  );
}
