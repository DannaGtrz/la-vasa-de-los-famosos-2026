export function OfficialLogo({
  size = "md",
  className = "",
}: {
  size?: "xs" | "sm" | "md" | "lg" | "hero";
  className?: string;
}) {
  const sizeClass = {
    xs: "h-9 w-auto max-w-[140px]",
    sm: "h-12 w-auto max-w-[190px]",
    md: "h-20 sm:h-24 w-auto max-w-[300px] sm:max-w-[360px]",
    lg: "h-28 sm:h-32 w-auto max-w-[380px] sm:max-w-[460px]",
    hero: "h-32 sm:h-40 md:h-44 w-auto max-w-[92vw] sm:max-w-[540px]",
  }[size];

  return (
    <img
      src="/brand/logo-la-vasa-2026.png"
      alt="LA VASA DE LOS FAMOSOS 2026"
      className={`object-contain select-none drop-shadow-[0_10px_28px_rgba(0,180,255,0.48)] ${sizeClass} ${className}`}
    />
  );
}
