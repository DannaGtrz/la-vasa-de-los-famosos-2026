export interface OfficialCharacterProfile {
  slug: string;
  name: string;
  subtitle: string;
  bio: string;
  photoUrl: string;
  sortOrder: number;
  theme: CharacterVisualTheme;
}

export interface CharacterVisualTheme {
  id: string;
  accentHex: string;
  secondaryHex: string;
  badgeText: string;
  cardBorder: string;
  cardBorderSelected: string;
  cardBg: string;
  stageAura: string;
  pedestalGlow: string;
  nameGradient: string;
  badgeClasses: string;
  buttonClasses: string;
  ringGlow: string;
  barGradient: string;
}

const DEFAULT_THEME: CharacterVisualTheme = {
  id: "vasa-electric",
  accentHex: "#00E5FF",
  secondaryHex: "#2563EB",
  badgeText: "Estrella 2026",
  cardBorder: "border-cyan-400/35 hover:border-cyan-300/80",
  cardBorderSelected:
    "border-cyan-300 ring-2 ring-cyan-300/70 shadow-[0_0_45px_rgba(0,229,255,0.45)]",
  cardBg:
    "bg-gradient-to-b from-[#0C1D4A]/95 via-[#081332]/95 to-[#050B20]/98",
  stageAura:
    "radial-gradient(circle at 50% 42%, rgba(0,229,255,0.34) 0%, rgba(37,99,235,0.2) 48%, transparent 74%)",
  pedestalGlow:
    "radial-gradient(ellipse at center, rgba(0,229,255,0.55) 0%, rgba(37,99,235,0.2) 55%, transparent 75%)",
  nameGradient:
    "bg-gradient-to-r from-white via-cyan-100 to-sky-300 bg-clip-text text-transparent",
  badgeClasses:
    "border-cyan-300/50 bg-cyan-500/20 text-cyan-100",
  buttonClasses:
    "bg-gradient-to-r from-cyan-400 via-sky-500 to-blue-600 text-white shadow-[0_10px_25px_-6px_rgba(0,229,255,0.55)] hover:brightness-110",
  ringGlow: "shadow-[0_0_32px_rgba(0,229,255,0.4)]",
  barGradient: "from-cyan-300 via-sky-400 to-blue-500",
};

export const OFFICIAL_CHARACTERS: OfficialCharacterProfile[] = [
  {
    slug: "blanca-la-de-las-nieves",
    name: "Blanca la de las Nieves",
    subtitle: "Actitud, Brillo y Flow Verde-Dorado",
    bio: "Con su icónico moño rojo, polo verde y falda amarilla, llega lista para conquistar la pista y el voto del público.",
    photoUrl: "/characters/blanca-la-de-las-nieves.png",
    sortOrder: 1,
    theme: {
      id: "blanca",
      accentHex: "#22C55E",
      secondaryHex: "#FACC15",
      badgeText: "Moño Rojo • Estilo Fresco",
      cardBorder: "border-emerald-400/45 hover:border-yellow-300/85",
      cardBorderSelected:
        "border-yellow-300 ring-2 ring-emerald-400/80 shadow-[0_0_48px_rgba(34,197,94,0.5)]",
      cardBg:
        "bg-gradient-to-b from-[#0B2D2A]/95 via-[#0A1E2E]/95 to-[#061124]/98",
      stageAura:
        "radial-gradient(circle at 50% 40%, rgba(34,197,94,0.38) 0%, rgba(250,204,21,0.22) 44%, rgba(239,68,68,0.14) 68%, transparent 80%)",
      pedestalGlow:
        "radial-gradient(ellipse at center, rgba(250,204,21,0.6) 0%, rgba(34,197,94,0.32) 52%, transparent 76%)",
      nameGradient:
        "bg-gradient-to-r from-yellow-200 via-emerald-200 to-white bg-clip-text text-transparent",
      badgeClasses:
        "border-emerald-300/55 bg-emerald-500/25 text-emerald-100",
      buttonClasses:
        "bg-gradient-to-r from-emerald-500 via-green-500 to-yellow-400 text-slate-950 shadow-[0_10px_26px_-6px_rgba(34,197,94,0.6)] hover:brightness-110",
      ringGlow: "shadow-[0_0_36px_rgba(34,197,94,0.45)]",
      barGradient: "from-emerald-400 via-lime-400 to-yellow-300",
    },
  },
  {
    slug: "yerikendi",
    name: "Yerikendi",
    subtitle: "Glamour Plateado e Impacto Total",
    bio: "Cabellera plateada, vestido oscuro brillante y actitud imparable que enciende cada reflector del escenario.",
    photoUrl: "/characters/yerikendi.png",
    sortOrder: 2,
    theme: {
      id: "yerikendi",
      accentHex: "#C084FC",
      secondaryHex: "#F43F5E",
      badgeText: "Vibra Glam • Cabello Plata",
      cardBorder: "border-fuchsia-400/45 hover:border-purple-300/85",
      cardBorderSelected:
        "border-fuchsia-300 ring-2 ring-purple-400/80 shadow-[0_0_48px_rgba(192,132,252,0.55)]",
      cardBg:
        "bg-gradient-to-b from-[#231042]/95 via-[#140F34]/95 to-[#070B22]/98",
      stageAura:
        "radial-gradient(circle at 50% 40%, rgba(192,132,252,0.42) 0%, rgba(244,63,94,0.22) 48%, rgba(226,232,240,0.12) 68%, transparent 80%)",
      pedestalGlow:
        "radial-gradient(ellipse at center, rgba(217,70,239,0.62) 0%, rgba(168,85,247,0.3) 55%, transparent 78%)",
      nameGradient:
        "bg-gradient-to-r from-fuchsia-200 via-white to-purple-200 bg-clip-text text-transparent",
      badgeClasses:
        "border-fuchsia-300/55 bg-fuchsia-500/25 text-fuchsia-100",
      buttonClasses:
        "bg-gradient-to-r from-purple-500 via-fuchsia-500 to-rose-500 text-white shadow-[0_10px_26px_-6px_rgba(217,70,239,0.6)] hover:brightness-110",
      ringGlow: "shadow-[0_0_36px_rgba(192,132,252,0.5)]",
      barGradient: "from-purple-400 via-fuchsia-400 to-rose-400",
    },
  },
  {
    slug: "la-chapulina",
    name: "La Chapulina",
    subtitle: "La Reina Enmascarada de Oro",
    bio: "Corona brillante, antifaz de misterio, capa negra y botas doradas: pura presencia de estrella de premiación.",
    photoUrl: "/characters/la-chapulina.png",
    sortOrder: 3,
    theme: {
      id: "chapulina",
      accentHex: "#F59E0B",
      secondaryHex: "#818CF8",
      badgeText: "Corona & Botas de Oro",
      cardBorder: "border-amber-400/50 hover:border-yellow-300/90",
      cardBorderSelected:
        "border-yellow-300 ring-2 ring-amber-400/85 shadow-[0_0_48px_rgba(245,158,11,0.55)]",
      cardBg:
        "bg-gradient-to-b from-[#2A1B0E]/95 via-[#171235]/95 to-[#070B22]/98",
      stageAura:
        "radial-gradient(circle at 50% 40%, rgba(251,191,36,0.42) 0%, rgba(129,140,248,0.24) 48%, transparent 78%)",
      pedestalGlow:
        "radial-gradient(ellipse at center, rgba(251,191,36,0.65) 0%, rgba(245,158,11,0.28) 54%, transparent 76%)",
      nameGradient:
        "bg-gradient-to-r from-amber-200 via-yellow-300 to-white bg-clip-text text-transparent",
      badgeClasses:
        "border-amber-300/55 bg-amber-500/25 text-amber-100",
      buttonClasses:
        "bg-gradient-to-r from-amber-400 via-yellow-400 to-orange-500 text-slate-950 shadow-[0_10px_26px_-6px_rgba(245,158,11,0.62)] hover:brightness-110",
      ringGlow: "shadow-[0_0_36px_rgba(245,158,11,0.5)]",
      barGradient: "from-yellow-300 via-amber-400 to-orange-400",
    },
  },
  {
    slug: "el-monkey",
    name: "El Monkey",
    subtitle: "El Jefe del Estilo y Pasión Águila",
    bio: "Gorra hacia atrás, lentes oscuros, traje gris impecable y su playera amarilla lista para levantar el trofeo.",
    photoUrl: "/characters/el-monkey.png",
    sortOrder: 4,
    theme: {
      id: "monkey",
      accentHex: "#38BDF8",
      secondaryHex: "#FACC15",
      badgeText: "Flow Azul & Amarillo",
      cardBorder: "border-sky-400/50 hover:border-yellow-300/90",
      cardBorderSelected:
        "border-cyan-300 ring-2 ring-yellow-300/80 shadow-[0_0_48px_rgba(56,189,248,0.55)]",
      cardBg:
        "bg-gradient-to-b from-[#0E2457]/95 via-[#0B173B]/95 to-[#060C22]/98",
      stageAura:
        "radial-gradient(circle at 50% 40%, rgba(250,204,21,0.34) 0%, rgba(37,99,235,0.4) 46%, rgba(0,229,255,0.2) 70%, transparent 82%)",
      pedestalGlow:
        "radial-gradient(ellipse at center, rgba(56,189,248,0.65) 0%, rgba(250,204,21,0.32) 55%, transparent 78%)",
      nameGradient:
        "bg-gradient-to-r from-yellow-200 via-cyan-200 to-white bg-clip-text text-transparent",
      badgeClasses:
        "border-sky-300/55 bg-blue-500/30 text-sky-100",
      buttonClasses:
        "bg-gradient-to-r from-blue-600 via-sky-500 to-yellow-400 text-white shadow-[0_10px_26px_-6px_rgba(56,189,248,0.62)] hover:brightness-110",
      ringGlow: "shadow-[0_0_36px_rgba(56,189,248,0.5)]",
      barGradient: "from-blue-400 via-cyan-300 to-yellow-300",
    },
  },
];

export function getCharacterTheme(
  name: string,
  photoUrl?: string
): CharacterVisualTheme {
  const normName = name.toLowerCase();
  const normPhoto = (photoUrl || "").toLowerCase();

  for (const profile of OFFICIAL_CHARACTERS) {
    if (
      normName.includes(profile.name.toLowerCase()) ||
      normName.includes(profile.slug.split("-")[0]) ||
      normPhoto.includes(profile.slug)
    ) {
      return profile.theme;
    }
  }
  return DEFAULT_THEME;
}

export function isCutoutCharacterImage(photoUrl?: string): boolean {
  const url = (photoUrl || "").toLowerCase();
  return url.startsWith("/characters/") && url.endsWith(".png");
}
