/**
 * Deterministic lightweight device fingerprint for public mobile voting.
 * Includes a pure-JS SHA-256 fallback so it works identically on both
 * HTTPS and plain HTTP LAN addresses (where crypto.subtle is undefined).
 */

function pureSha256Hex(ascii: string): string {
  const rightRotate = (value: number, amount: number) =>
    (value >>> amount) | (value << (32 - amount));

  const mathPow = Math.pow;
  const maxWord = mathPow(2, 32);
  let result = "";

  const words: number[] = [];
  const asciiBitLength = ascii.length * 8;

  const hash: number[] = [];
  const k: number[] = [];
  let primeCounter = 0;

  const isComposite: Record<number, boolean> = {};
  for (let candidate = 2; primeCounter < 64; candidate++) {
    if (!isComposite[candidate]) {
      for (let i = 0; i < 313; i += candidate) {
        isComposite[i] = true;
      }
      hash[primeCounter] = (mathPow(candidate, 0.5) * maxWord) | 0;
      k[primeCounter++] = (mathPow(candidate, 1 / 3) * maxWord) | 0;
    }
  }

  const padded = ascii + "\x80";
  let paddedLen = padded.length;
  while ((paddedLen % 64) - 56 !== 0) {
    paddedLen++;
  }
  const fullStr = padded.padEnd(paddedLen, "\x00");

  for (let i = 0; i < fullStr.length; i++) {
    const j = fullStr.charCodeAt(i);
    if (j >> 8) return "";
    words[i >> 2] |= j << (((3 - i) % 4) * 8);
  }
  words[words.length] = (asciiBitLength / maxWord) | 0;
  words[words.length] = asciiBitLength;

  for (let j = 0; j < words.length; ) {
    const w = words.slice(j, (j += 16));
    const oldHash = hash.slice(0);

    for (let i = 0; i < 64; i++) {
      const w15 = w[i - 15];
      const w2 = w[i - 2];
      const a = hash[0];
      const e = hash[4];

      const temp1 =
        hash[7] +
        (rightRotate(e, 6) ^ rightRotate(e, 11) ^ rightRotate(e, 25)) +
        ((e & hash[5]) ^ (~e & hash[6])) +
        k[i] +
        (w[i] =
          i < 16
            ? w[i]
            : (w[i - 16] +
                (rightRotate(w15, 7) ^ rightRotate(w15, 18) ^ (w15 >>> 3)) +
                w[i - 7] +
                (rightRotate(w2, 17) ^ rightRotate(w2, 19) ^ (w2 >>> 10))) |
              0);

      const temp2 =
        (rightRotate(a, 2) ^ rightRotate(a, 13) ^ rightRotate(a, 22)) +
        ((a & hash[1]) ^ (a & hash[2]) ^ (hash[1] & hash[2]));

      hash.unshift((temp1 + temp2) | 0);
      hash.pop();
      hash[4] = (hash[4] + temp1) | 0;
    }

    for (let i = 0; i < 8; i++) {
      hash[i] = (hash[i] + oldHash[i]) | 0;
    }
  }

  for (let i = 0; i < 8; i++) {
    for (let j = 3; j + 1; j--) {
      const b = (hash[i] >> (j * 8)) & 255;
      result += (b < 16 ? "0" : "") + b.toString(16);
    }
  }
  return result;
}

function getCanvasSignature(): string {
  try {
    const canvas = document.createElement("canvas");
    canvas.width = 180;
    canvas.height = 40;
    const ctx = canvas.getContext("2d");
    if (!ctx) return "no-canvas";
    ctx.textBaseline = "top";
    ctx.font = "14px sans-serif";
    ctx.fillStyle = "#d4af37";
    ctx.fillRect(12, 6, 80, 20);
    ctx.fillStyle = "#9b111e";
    ctx.fillText("Vasada2026!", 16, 10);
    return canvas.toDataURL().slice(-64);
  } catch {
    return "canvas-err";
  }
}

export async function computeDeviceFingerprint(): Promise<string> {
  const nav = typeof navigator !== "undefined" ? navigator : null;
  const scr = typeof screen !== "undefined" ? screen : null;

  const tz =
    typeof Intl !== "undefined"
      ? Intl.DateTimeFormat().resolvedOptions().timeZone
      : "unknown";

  const rawSignals = [
    nav?.userAgent || "ua",
    nav?.language || "lang",
    nav?.languages?.join(",") || "",
    String(nav?.hardwareConcurrency || 0),
    String(nav?.maxTouchPoints || 0),
    String(scr?.width || 0),
    String(scr?.height || 0),
    String(scr?.colorDepth || 0),
    String(typeof window !== "undefined" ? window.devicePixelRatio || 1 : 1),
    tz,
    getCanvasSignature(),
  ].join("|");

  try {
    if (
      typeof window !== "undefined" &&
      window.crypto &&
      window.crypto.subtle
    ) {
      const encoded = new TextEncoder().encode(rawSignals);
      const digest = await window.crypto.subtle.digest("SHA-256", encoded);
      return Array.from(new Uint8Array(digest))
        .map((b) => b.toString(16).padStart(2, "0"))
        .join("");
    }
  } catch {
    // Fallback below
  }

  // Pure JS SHA-256 fallback (UTF-8 safe via encodeURIComponent -> binary string)
  const utf8Binary = unescape(encodeURIComponent(rawSignals));
  return pureSha256Hex(utf8Binary) || `fb-${rawSignals.length}-${Date.now()}`;
}
