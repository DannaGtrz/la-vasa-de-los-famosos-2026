"use client";

import { useEffect, useState, useCallback } from "react";
import { motion } from "framer-motion";
import {
  Download,
  Maximize2,
  Minimize2,
  QrCode,
  Check,
  Copy,
  Sparkles,
  Wifi,
  Loader2,
  ImageDown,
} from "lucide-react";
import { BrandHeader } from "@/components/gala/BrandHeader";
import { OfficialLogo } from "@/components/gala/OfficialLogo";
import { OFFICIAL_CHARACTERS } from "@/lib/theme/characters";

export default function AdminQrPage() {
  const [qrDataUrl, setQrDataUrl] = useState<string>("");
  const [voteUrl, setVoteUrl] = useState<string>("");
  const [publicBaseUrl, setPublicBaseUrl] = useState<string>("");
  const [lanSuggestions, setLanSuggestions] = useState<string[]>([]);
  const [savingUrl, setSavingUrl] = useState(false);
  const [copied, setCopied] = useState(false);
  const [projectionMode, setProjectionMode] = useState(false);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const loadQrAndSettings = useCallback(async () => {
    setLoading(true);
    try {
      const [settingsRes, qrRes] = await Promise.all([
        fetch("/api/admin/settings", { cache: "no-store" }),
        fetch("/api/admin/qr", { cache: "no-store" }),
      ]);
      if (settingsRes.ok) {
        const s = await settingsRes.json();
        setPublicBaseUrl(s.publicBaseUrl || "");
        setLanSuggestions(s.lanSuggestions || []);
      }
      if (qrRes.ok) {
        const q = await qrRes.json();
        setQrDataUrl(q.dataUrl);
        setVoteUrl(q.voteUrl);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadQrAndSettings();
  }, [loadQrAndSettings]);

  async function saveBaseUrl(nextUrl: string) {
    setSavingUrl(true);
    setSavedNotice(null);
    try {
      const res = await fetch("/api/admin/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ publicBaseUrl: nextUrl }),
      });
      if (res.ok) {
        setPublicBaseUrl(nextUrl);
        await loadQrAndSettings();
        setSavedNotice("URL del QR dinámico actualizada correctamente.");
      }
    } finally {
      setSavingUrl(false);
    }
  }

  async function copyUrl() {
    if (!voteUrl) return;
    await navigator.clipboard.writeText(voteUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  async function downloadGalaPosterPng() {
    if (!qrDataUrl) return;
    const canvas = document.createElement("canvas");
    canvas.width = 1200;
    canvas.height = 1600;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const loadImg = (src: string) =>
      new Promise<HTMLImageElement>((resolve, reject) => {
        const image = new Image();
        image.crossOrigin = "anonymous";
        image.onload = () => resolve(image);
        image.onerror = reject;
        image.src = src;
      });

    // Draw official electric stage background
    try {
      const bgImg = await loadImg("/brand/stage-bg.jpg");
      ctx.drawImage(bgImg, 0, 0, 1200, 1600);
      ctx.fillStyle = "rgba(4, 8, 26, 0.45)";
      ctx.fillRect(0, 0, 1200, 1600);
    } catch {
      const bg = ctx.createLinearGradient(0, 0, 0, 1600);
      bg.addColorStop(0, "#05144D");
      bg.addColorStop(0.5, "#071E6F");
      bg.addColorStop(1, "#04081A");
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, 1200, 1600);
    }

    // Luminous cyan/blue border frame
    ctx.strokeStyle = "#00E5FF";
    ctx.lineWidth = 6;
    ctx.strokeRect(42, 42, 1116, 1516);
    ctx.strokeStyle = "rgba(224, 64, 251, 0.55)";
    ctx.lineWidth = 2;
    ctx.strokeRect(60, 60, 1080, 1480);

    // Draw official logo
    try {
      const logoImg = await loadImg("/brand/logo-la-vasa-2026.png");
      const logoW = 680;
      const logoH = (logoImg.height / logoImg.width) * logoW;
      ctx.drawImage(logoImg, (1200 - logoW) / 2, 90, logoW, logoH);
    } catch {
      ctx.textAlign = "center";
      ctx.fillStyle = "#BAF7FF";
      ctx.font = "bold 56px sans-serif";
      ctx.fillText("LA VASA DE LOS FAMOSOS 2026", 600, 220);
    }

    ctx.textAlign = "center";
    ctx.fillStyle = "#FFFFFF";
    ctx.font = "bold 36px sans-serif";
    ctx.fillText("¡ELIGE A TU PARTICIPANTE FAVORITO!", 600, 445);

    // White QR card with cyan rim
    const cardSize = 640;
    const cardX = (1200 - cardSize) / 2;
    const cardY = 490;
    ctx.fillStyle = "#FFFFFF";
    ctx.beginPath();
    ctx.roundRect(cardX, cardY, cardSize, cardSize, 38);
    ctx.fill();
    ctx.strokeStyle = "#00E5FF";
    ctx.lineWidth = 8;
    ctx.stroke();

    const qrImg = await loadImg(qrDataUrl);
    ctx.drawImage(qrImg, cardX + 36, cardY + 36, cardSize - 72, cardSize - 72);

    ctx.fillStyle = "#00E5FF";
    ctx.font = "bold 40px sans-serif";
    ctx.fillText("ESCANEA EL CÓDIGO QR CON TU CELULAR", 600, 1235);

    ctx.fillStyle = "#E0F2FE";
    ctx.font = "600 28px sans-serif";
    ctx.fillText(
      "Blanca la de las Nieves • Yerikendi • La Chapulina • El Monkey",
      600,
      1305
    );

    ctx.fillStyle = "#93C5FD";
    ctx.font = "400 24px monospace";
    ctx.fillText(voteUrl, 600, 1445);

    const link = document.createElement("a");
    link.download = "poster-qr-la-vasa-2026.png";
    link.href = canvas.toDataURL("image/png");
    link.click();
  }

  async function downloadProjectionScreenPng() {
    if (!qrDataUrl) return;
    const W = 1920;
    const H = 1080;
    const canvas = document.createElement("canvas");
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const loadImg = (src: string) =>
      new Promise<HTMLImageElement>((resolve, reject) => {
        const image = new Image();
        image.crossOrigin = "anonymous";
        image.onload = () => resolve(image);
        image.onerror = reject;
        image.src = src;
      });

    // 1. Official electric blue/magenta neon stage background
    try {
      const bgImg = await loadImg("/brand/stage-bg.jpg");
      ctx.drawImage(bgImg, 0, 0, W, H);
      const overlay = ctx.createLinearGradient(0, 0, 0, H);
      overlay.addColorStop(0, "rgba(4, 8, 26, 0.42)");
      overlay.addColorStop(0.5, "rgba(4, 8, 26, 0.08)");
      overlay.addColorStop(1, "rgba(4, 8, 26, 0.72)");
      ctx.fillStyle = overlay;
      ctx.fillRect(0, 0, W, H);
    } catch {
      ctx.fillStyle = "#04081A";
      ctx.fillRect(0, 0, W, H);
    }

    // 2. Top Official 3D Logo
    try {
      const logoImg = await loadImg("/brand/logo-la-vasa-2026.png");
      const logoW = 520;
      const logoH = (logoImg.height / logoImg.width) * logoW;
      ctx.save();
      ctx.shadowColor = "rgba(0, 195, 255, 0.55)";
      ctx.shadowBlur = 28;
      ctx.drawImage(logoImg, (W - logoW) / 2, 28, logoW, logoH);
      ctx.restore();
    } catch {
      ctx.textAlign = "center";
      ctx.fillStyle = "#BAF7FF";
      ctx.font = "900 54px sans-serif";
      ctx.fillText("LA VASA DE LOS FAMOSOS 2026", W / 2, 140);
    }

    ctx.textAlign = "center";
    ctx.fillStyle = "#A5F3FC";
    ctx.font = "800 22px sans-serif";
    ctx.fillText("LA VASA DE LOS FAMOSOS 2026", W / 2, 286);

    // 3. Draw all 4 official characters flanking the QR
    const charSlots = [
      { profile: OFFICIAL_CHARACTERS[0], cx: 215 },
      { profile: OFFICIAL_CHARACTERS[1], cx: 525 },
      { profile: OFFICIAL_CHARACTERS[2], cx: 1395 },
      { profile: OFFICIAL_CHARACTERS[3], cx: 1705 },
    ];

    for (const slot of charSlots) {
      const { profile, cx } = slot;
      try {
        const cImg = await loadImg(profile.photoUrl);
        const targetH = 470;
        const targetW = (cImg.width / cImg.height) * targetH;
        const x = cx - targetW / 2;
        const y = 370;

        // Subtle character floor glow
        const glow = ctx.createRadialGradient(
          cx,
          y + targetH - 12,
          10,
          cx,
          y + targetH - 12,
          130
        );
        glow.addColorStop(0, `${profile.theme.accentHex}70`);
        glow.addColorStop(1, "rgba(0,0,0,0)");
        ctx.fillStyle = glow;
        ctx.fillRect(cx - 140, y + targetH - 55, 280, 90);

        ctx.save();
        ctx.shadowColor = "rgba(0, 0, 0, 0.72)";
        ctx.shadowBlur = 26;
        ctx.shadowOffsetY = 12;
        ctx.drawImage(cImg, x, y, targetW, targetH);
        ctx.restore();

        // Name pill badge
        ctx.font = "800 20px sans-serif";
        const label = profile.name;
        const textW = ctx.measureText(label).width;
        const pillW = Math.max(170, textW + 40);
        const pillH = 42;
        const pillX = cx - pillW / 2;
        const pillY = 858;

        ctx.fillStyle = "rgba(5, 12, 38, 0.85)";
        ctx.beginPath();
        ctx.roundRect(pillX, pillY, pillW, pillH, 21);
        ctx.fill();
        ctx.strokeStyle = profile.theme.accentHex;
        ctx.lineWidth = 2.5;
        ctx.stroke();

        ctx.fillStyle = "#FFFFFF";
        ctx.fillText(label, cx, pillY + 28);
      } catch {
        // skip if image unavailable
      }
    }

    // 4. Center Giant Glowing QR Card
    const cardSize = 420;
    const cardX = (W - cardSize) / 2;
    const cardY = 330;

    ctx.save();
    ctx.shadowColor = "rgba(0, 229, 255, 0.65)";
    ctx.shadowBlur = 65;
    ctx.fillStyle = "#FFFFFF";
    ctx.beginPath();
    ctx.roundRect(cardX, cardY, cardSize, cardSize, 36);
    ctx.fill();
    ctx.restore();

    ctx.strokeStyle = "#67E8F9";
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.roundRect(cardX, cardY, cardSize, cardSize, 36);
    ctx.stroke();

    const qrImg = await loadImg(qrDataUrl);
    ctx.drawImage(qrImg, cardX + 26, cardY + 26, cardSize - 52, cardSize - 52);

    // 5. Call to action under QR
    ctx.fillStyle = "#FFFFFF";
    ctx.font = "900 44px sans-serif";
    ctx.fillText("¡ESCANEA Y VOTA YA!", W / 2, 818);

    ctx.fillStyle = "#A5F3FC";
    ctx.font = "600 24px sans-serif";
    ctx.fillText(
      "Apunta la cámara de tu celular para elegir a tu favorito",
      W / 2,
      860
    );

    // URL pill
    ctx.font = "600 20px monospace";
    const urlW = ctx.measureText(voteUrl).width + 44;
    ctx.fillStyle = "rgba(5, 12, 38, 0.85)";
    ctx.beginPath();
    ctx.roundRect(W / 2 - urlW / 2, 886, urlW, 42, 21);
    ctx.fill();
    ctx.strokeStyle = "rgba(103, 232, 249, 0.45)";
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle = "#E0F2FE";
    ctx.fillText(voteUrl, W / 2, 914);

    // 6. Bottom strip
    ctx.fillStyle = "rgba(186, 230, 253, 0.85)";
    ctx.font = "700 20px sans-serif";
    ctx.fillText(
      "BLANCA LA DE LAS NIEVES   •   YERIKENDI   •   LA CHAPULINA   •   EL MONKEY",
      W / 2,
      1025
    );

    const link = document.createElement("a");
    link.download = "pantalla-proyeccion-la-vasa-2026.png";
    link.href = canvas.toDataURL("image/png");
    link.click();
  }

  function toggleProjection() {
    const next = !projectionMode;
    setProjectionMode(next);
    if (next && document.documentElement.requestFullscreen) {
      document.documentElement.requestFullscreen().catch(() => {});
    } else if (!next && document.fullscreenElement) {
      document.exitFullscreen().catch(() => {});
    }
  }

  if (projectionMode) {
    const leftChars = OFFICIAL_CHARACTERS.slice(0, 2);
    const rightChars = OFFICIAL_CHARACTERS.slice(2, 4);

    return (
      <div className="fixed inset-0 z-50 flex flex-col items-center justify-between overflow-hidden bg-[#04081A] px-6 py-6 text-center">
        {/* Official electric stage background */}
        <img
          src="/brand/stage-bg.jpg"
          alt=""
          className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-85"
        />
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-[#04081A]/45 via-transparent to-[#04081A]/80" />

        <div className="fixed right-6 top-6 z-30 flex items-center gap-2.5">
          <button
            type="button"
            onClick={downloadProjectionScreenPng}
            className="vasa-primary-btn inline-flex cursor-pointer items-center gap-2 rounded-xl px-4 py-2 text-xs font-extrabold"
          >
            <Download className="h-4 w-4" />
            <span>Descargar Pantalla PNG</span>
          </button>
          <button
            type="button"
            onClick={toggleProjection}
            className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-cyan-300/40 bg-[#050C26]/85 px-4 py-2 text-xs font-bold text-cyan-100 backdrop-blur-md hover:border-cyan-200"
          >
            <Minimize2 className="h-4 w-4" />
            <span>Salir de Proyección</span>
          </button>
        </div>

        {/* Top Official Logo */}
        <div className="relative z-10 flex flex-col items-center">
          <OfficialLogo size="lg" />
          <p className="font-display mt-1 text-sm font-black uppercase tracking-[0.26em] text-cyan-200">
            LA VASA DE LOS FAMOSOS 2026
          </p>
        </div>

        {/* Center Stage: Characters + Giant Scannable QR */}
        <div className="relative z-10 my-auto grid w-full max-w-7xl items-center gap-6 lg:grid-cols-12">
          {/* Left 2 Official Characters */}
          <div className="hidden items-end justify-center gap-4 lg:col-span-4 lg:flex">
            {leftChars.map((c, idx) => (
              <motion.div
                key={c.slug}
                animate={{ y: [0, -8, 0] }}
                transition={{
                  duration: 3.6 + idx * 0.5,
                  repeat: Infinity,
                  ease: "easeInOut",
                }}
                className="flex flex-col items-center"
              >
                <img
                  src={c.photoUrl}
                  alt={c.name}
                  className="h-64 w-auto object-contain drop-shadow-[0_14px_26px_rgba(0,0,0,0.75)] xl:h-72"
                />
                <span
                  className={`mt-2 rounded-full border px-3 py-1 text-xs font-black backdrop-blur-md ${c.theme.badgeClasses}`}
                >
                  {c.name}
                </span>
              </motion.div>
            ))}
          </div>

          {/* Center Giant QR */}
          <div className="flex flex-col items-center lg:col-span-4">
            {qrDataUrl && (
              <div className="rounded-[2.2rem] border-4 border-cyan-300 bg-white p-5 shadow-[0_0_90px_rgba(0,229,255,0.55)]">
                <img
                  src={qrDataUrl}
                  alt="QR LA VASA DE LOS FAMOSOS 2026"
                  className="h-64 w-64 sm:h-80 sm:w-80"
                />
              </div>
            )}
            <p className="font-display mt-5 text-2xl font-black text-white drop-shadow-[0_4px_16px_rgba(0,140,255,0.65)] sm:text-3xl">
              ¡ESCANEA Y VOTA YA!
            </p>
            <p className="mt-1 text-sm font-semibold text-cyan-200">
              Apunta la cámara de tu celular para elegir a tu favorito
            </p>
            <p className="mt-2 rounded-full border border-cyan-300/35 bg-[#050C26]/80 px-4 py-1 font-mono text-xs text-sky-200">
              {voteUrl}
            </p>
          </div>

          {/* Right 2 Official Characters */}
          <div className="hidden items-end justify-center gap-4 lg:col-span-4 lg:flex">
            {rightChars.map((c, idx) => (
              <motion.div
                key={c.slug}
                animate={{ y: [0, -8, 0] }}
                transition={{
                  duration: 3.9 + idx * 0.5,
                  repeat: Infinity,
                  ease: "easeInOut",
                }}
                className="flex flex-col items-center"
              >
                <img
                  src={c.photoUrl}
                  alt={c.name}
                  className="h-64 w-auto object-contain drop-shadow-[0_14px_26px_rgba(0,0,0,0.75)] xl:h-72"
                />
                <span
                  className={`mt-2 rounded-full border px-3 py-1 text-xs font-black backdrop-blur-md ${c.theme.badgeClasses}`}
                >
                  {c.name}
                </span>
              </motion.div>
            ))}
          </div>
        </div>

        {/* Bottom strip */}
        <div className="relative z-10 text-xs font-bold uppercase tracking-[0.2em] text-sky-200/80">
          Blanca la de las Nieves • Yerikendi • La Chapulina • El Monkey
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-black vasa-title-text sm:text-3xl">
            Pantalla de Proyección & Código QR
          </h1>
          <p className="mt-1 text-sm text-sky-200/80">
            Código QR dinámico permanente hacia /votar con pantalla de
            proyección oficial para el escenario de la cena.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={downloadProjectionScreenPng}
            className="inline-flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-cyan-300/45 bg-cyan-400/15 px-4 py-3 text-sm font-bold text-cyan-100 transition hover:bg-cyan-400/25"
          >
            <ImageDown className="h-4 w-4" />
            <span>Descargar Pantalla PNG (1920×1080)</span>
          </button>
          <button
            type="button"
            onClick={toggleProjection}
            className="vasa-primary-btn inline-flex cursor-pointer items-center justify-center gap-2 rounded-xl px-5 py-3 text-sm font-extrabold"
          >
            <Maximize2 className="h-4 w-4" />
            <span>Abrir Pantalla de Proyección</span>
          </button>
        </div>
      </div>

      {loading ? (
        <div className="flex min-h-[40vh] items-center justify-center">
          <Loader2 className="h-8 w-8 animate-spin text-cyan-300" />
        </div>
      ) : (
        <div className="grid gap-6 lg:grid-cols-12">
          {/* QR Card */}
          <div className="vasa-card flex flex-col items-center rounded-3xl p-6 text-center sm:p-8 lg:col-span-6">
            <BrandHeader compact subtitle="QR Permanente de la Noche" />

            {qrDataUrl && (
              <div className="mt-6 rounded-3xl border-4 border-cyan-300/80 bg-white p-5 shadow-[0_0_60px_rgba(0,229,255,0.3)]">
                <img
                  src={qrDataUrl}
                  alt="Código QR LA VASA DE LOS FAMOSOS 2026"
                  className="h-60 w-60 sm:h-68 sm:w-68"
                />
              </div>
            )}

            <div className="mt-5 flex w-full max-w-md items-center gap-2 rounded-xl border border-cyan-400/25 bg-[#04091E]/85 px-3.5 py-2.5">
              <QrCode className="h-4 w-4 shrink-0 text-cyan-300" />
              <span className="min-w-0 flex-1 truncate font-mono text-xs text-sky-100">
                {voteUrl}
              </span>
              <button
                type="button"
                onClick={copyUrl}
                className="inline-flex cursor-pointer items-center gap-1 rounded-lg bg-blue-900/80 px-2.5 py-1 text-[11px] font-bold text-cyan-100 hover:bg-blue-800"
              >
                {copied ? (
                  <>
                    <Check className="h-3 w-3 text-emerald-300" />
                    <span>Copiado</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-3 w-3" />
                    <span>Copiar</span>
                  </>
                )}
              </button>
            </div>

            <div className="mt-6 grid w-full max-w-md gap-3 sm:grid-cols-2">
              <a
                href="/api/admin/qr?download=1"
                className="vasa-primary-btn inline-flex items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm font-extrabold"
              >
                <Download className="h-4 w-4" />
                <span>Descargar QR PNG</span>
              </a>
              <button
                type="button"
                onClick={downloadGalaPosterPng}
                className="inline-flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-cyan-300/40 bg-cyan-400/15 px-4 py-3 text-sm font-bold text-cyan-100 transition hover:bg-cyan-400/25"
              >
                <ImageDown className="h-4 w-4" />
                <span>Póster Oficial PNG</span>
              </button>
            </div>
          </div>

          {/* URL & Network Settings */}
          <div className="space-y-6 lg:col-span-6">
            <div className="vasa-card rounded-3xl p-6 sm:p-8">
              <div className="flex items-center gap-2">
                <Sparkles className="h-5 w-5 text-cyan-300" />
                <h2 className="font-display text-xl font-black text-white">
                  Dirección Pública del QR
                </h2>
              </div>
              <p className="mt-1.5 text-sm text-sky-200/80">
                Si proyectas desde Wi-Fi local o dominio propio, confirma que el
                QR apunte a una dirección alcanzable desde los celulares.
              </p>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  saveBaseUrl(publicBaseUrl);
                }}
                className="mt-5 space-y-4"
              >
                <div>
                  <label className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-sky-200">
                    URL base personalizada (opcional)
                  </label>
                  <input
                    type="text"
                    value={publicBaseUrl}
                    onChange={(e) => setPublicBaseUrl(e.target.value)}
                    placeholder="Ej. https://lavasa2026.tudominio.com o http://192.168.1.50:3000"
                    className="w-full rounded-xl border border-cyan-400/30 bg-[#04091E]/85 px-4 py-3 text-sm text-white placeholder-sky-300/40 outline-none focus:border-cyan-300"
                  />
                </div>

                <div className="flex flex-wrap gap-2">
                  <button
                    type="submit"
                    disabled={savingUrl}
                    className="vasa-primary-btn inline-flex cursor-pointer items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-extrabold disabled:opacity-50"
                  >
                    {savingUrl && (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    )}
                    <span>Guardar y Actualizar QR</span>
                  </button>
                  {publicBaseUrl && (
                    <button
                      type="button"
                      disabled={savingUrl}
                      onClick={() => saveBaseUrl("")}
                      className="cursor-pointer rounded-xl border border-cyan-400/25 bg-blue-950/60 px-4 py-2.5 text-xs font-semibold text-sky-200 hover:bg-blue-900/60"
                    >
                      Usar dominio automático
                    </button>
                  )}
                </div>

                {savedNotice && (
                  <p className="text-xs font-bold text-emerald-300">
                    {savedNotice}
                  </p>
                )}
              </form>

              {lanSuggestions.length > 0 && (
                <div className="mt-6 border-t border-cyan-400/15 pt-5">
                  <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-sky-200">
                    <Wifi className="h-4 w-4 text-cyan-300" />
                    <span>IPs detectadas en tu red local (Wi-Fi)</span>
                  </div>
                  <div className="mt-3 flex flex-wrap gap-2">
                    {lanSuggestions.map((ipUrl) => (
                      <button
                        key={ipUrl}
                        type="button"
                        onClick={() => saveBaseUrl(ipUrl)}
                        className="cursor-pointer rounded-xl border border-cyan-300/35 bg-cyan-400/10 px-3 py-1.5 font-mono text-xs text-cyan-200 transition hover:bg-cyan-400/25"
                      >
                        {ipUrl}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Mini preview of the 4 Official Stars */}
            <div className="vasa-card rounded-3xl p-5">
              <p className="mb-3 text-xs font-extrabold uppercase tracking-wider text-cyan-200">
                Protagonistas en Pantalla de Proyección
              </p>
              <div className="grid grid-cols-4 gap-2.5">
                {OFFICIAL_CHARACTERS.map((c) => (
                  <div
                    key={c.slug}
                    className={`flex flex-col items-center rounded-2xl border p-2 text-center ${c.theme.cardBg} ${c.theme.cardBorder}`}
                  >
                    <img
                      src={c.photoUrl}
                      alt={c.name}
                      className="h-20 w-auto object-contain"
                    />
                    <p className="mt-1 line-clamp-1 text-[10px] font-bold text-white">
                      {c.name}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
