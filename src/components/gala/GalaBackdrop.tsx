"use client";

export function GalaBackdrop({
  intensity = "normal",
}: {
  intensity?: "subtle" | "normal" | "dramatic";
}) {
  const imgOpacity =
    intensity === "dramatic"
      ? "opacity-75"
      : intensity === "normal"
        ? "opacity-55"
        : "opacity-30";

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 -z-10 overflow-hidden bg-[#04081A]"
    >
      {/* Official electric blue & neon magenta 3D studio stage background */}
      <img
        src="/brand/stage-bg.jpg"
        alt=""
        className={`h-full w-full object-cover object-center ${imgOpacity}`}
      />

      {/* Depth readability gradient */}
      <div
        className="absolute inset-0"
        style={{
          background:
            intensity === "dramatic"
              ? "linear-gradient(180deg, rgba(4,8,26,0.38) 0%, rgba(4,10,34,0.48) 55%, rgba(3,7,22,0.82) 100%)"
              : intensity === "normal"
                ? "linear-gradient(180deg, rgba(4,8,26,0.52) 0%, rgba(5,12,38,0.68) 55%, rgba(4,8,26,0.92) 100%)"
                : "linear-gradient(180deg, rgba(4,8,26,0.78) 0%, rgba(4,10,32,0.88) 55%, rgba(4,8,26,0.96) 100%)",
        }}
      />

      {/* Luminous cyan & royal blue upper studio glow */}
      <div
        className="absolute -top-36 left-1/2 h-[480px] w-[860px] -translate-x-1/2 rounded-full opacity-40 blur-[120px]"
        style={{
          background:
            "radial-gradient(circle, rgba(0,229,255,0.48) 0%, rgba(0,102,255,0.24) 48%, transparent 74%)",
        }}
      />

      {/* Neon magenta & turquoise lateral studio rims */}
      <div
        className="absolute -left-36 top-1/3 h-[420px] w-[420px] rounded-full opacity-25 blur-[130px]"
        style={{
          background:
            "radial-gradient(circle, rgba(224,64,251,0.75) 0%, rgba(37,99,235,0.25) 55%, transparent 75%)",
        }}
      />
      <div
        className="absolute -right-36 bottom-0 h-[440px] w-[440px] rounded-full opacity-25 blur-[130px]"
        style={{
          background:
            "radial-gradient(circle, rgba(0,229,255,0.65) 0%, rgba(224,64,251,0.3) 55%, transparent 75%)",
        }}
      />

      {/* Subtle luminous cyan top accent bar */}
      <div className="absolute inset-x-0 top-0 h-[3px] bg-gradient-to-r from-fuchsia-500/80 via-cyan-300 to-blue-600/80" />
    </div>
  );
}
