/**
 * Zero-dependency HTML5 Canvas 2D generator for crisp 1080×1080
 * WhatsApp / Telegram / X shareable Market Mood Snapshot PNG cards.
 */
import type { MarketMoodResult } from "./marketMood";

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function moodColor(score: number | null): string {
  if (score == null) return "#8fa3ba";
  if (score < 25) return "#ff4d67";
  if (score < 45) return "#ff7086";
  if (score < 56) return "#f4c95d";
  if (score < 76) return "#3ddc97";
  return "#26e39b";
}

export async function renderMarketMoodPngBlob(
  mood: MarketMoodResult,
  asOfLabel?: string
): Promise<Blob | null> {
  const size = 1080;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  const accent = moodColor(mood.score);
  const score = mood.score ?? 50;

  // Obsidian background
  const bg = ctx.createLinearGradient(0, 0, size, size);
  bg.addColorStop(0, "#050911");
  bg.addColorStop(0.55, "#081220");
  bg.addColorStop(1, "#060b14");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, size, size);

  // Subtle top glow
  const glow = ctx.createRadialGradient(540, 120, 40, 540, 120, 620);
  glow.addColorStop(0, `${accent}26`);
  glow.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, size, size);

  // Outer card frame
  roundRect(ctx, 48, 48, 984, 984, 40);
  ctx.fillStyle = "#0a1220";
  ctx.fill();
  ctx.strokeStyle = "rgba(255,255,255,0.12)";
  ctx.lineWidth = 2;
  ctx.stroke();

  // Brand header
  ctx.fillStyle = "#2dd4ff";
  ctx.font = "700 26px ui-monospace, Menlo, monospace";
  ctx.fillText("CAVEAT EMPTOR  ·  NIFTY 500", 104, 126);

  ctx.fillStyle = "#f2f6fb";
  ctx.font = "700 54px system-ui, -apple-system, sans-serif";
  ctx.fillText("Market Mood Index", 104, 198);

  if (asOfLabel) {
    ctx.fillStyle = "#8fa3ba";
    ctx.font = "500 24px system-ui, -apple-system, sans-serif";
    ctx.fillText(asOfLabel, 104, 240);
  }

  // Gauge arc
  const cx = 540;
  const cy = 470;
  const r = 190;
  ctx.lineWidth = 30;
  ctx.lineCap = "round";
  ctx.strokeStyle = "#162235";
  ctx.beginPath();
  ctx.arc(cx, cy, r, Math.PI, Math.PI * 2, false);
  ctx.stroke();

  const grad = ctx.createLinearGradient(cx - r, cy, cx + r, cy);
  grad.addColorStop(0, "#ff4d67");
  grad.addColorStop(0.5, "#f4c95d");
  grad.addColorStop(1, "#3ddc97");
  ctx.strokeStyle = grad;
  ctx.beginPath();
  ctx.arc(cx, cy, r, Math.PI, Math.PI + (Math.max(0, Math.min(100, score)) / 100) * Math.PI, false);
  ctx.stroke();

  // Score text
  ctx.textAlign = "center";
  ctx.fillStyle = accent;
  ctx.font = "700 108px system-ui, -apple-system, sans-serif";
  ctx.fillText(mood.score != null ? String(mood.score) : "—", cx, cy - 18);

  ctx.fillStyle = "#9ab0c7";
  ctx.font = "600 28px ui-monospace, Menlo, monospace";
  ctx.fillText(`${mood.zone.toUpperCase()}  ·  / 100`, cx, cy + 32);

  // Pillar bars
  ctx.textAlign = "left";
  let y = 560;
  for (const p of mood.pillars.slice(0, 4)) {
    roundRect(ctx, 104, y, 872, 74, 16);
    ctx.fillStyle = "#0e1728";
    ctx.fill();
    ctx.strokeStyle = "rgba(255,255,255,0.08)";
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.fillStyle = "#eef4fa";
    ctx.font = "600 24px system-ui, -apple-system, sans-serif";
    ctx.fillText(`${p.label}  (${p.weight}% wt)`, 132, y + 34);

    ctx.textAlign = "right";
    ctx.fillStyle = moodColor(p.score);
    ctx.font = "700 24px ui-monospace, Menlo, monospace";
    ctx.fillText(`${p.rawLabel}   ${p.score}`, 948, y + 34);
    ctx.textAlign = "left";

    // Bar track
    roundRect(ctx, 132, y + 48, 816, 10, 5);
    ctx.fillStyle = "#19263c";
    ctx.fill();

    // Bar fill
    const bw = Math.max(8, (Math.max(0, Math.min(100, p.score)) / 100) * 816);
    roundRect(ctx, 132, y + 48, bw, 10, 5);
    ctx.fillStyle = moodColor(p.score);
    ctx.fill();

    y += 92;
  }

  // Footer
  ctx.fillStyle = "#6e839b";
  ctx.font = "500 22px ui-monospace, Menlo, monospace";
  ctx.fillText("caveat-emptor-nse.vercel.app  ·  Source-verified data", 104, 982);
  ctx.textAlign = "right";
  ctx.fillText("Not investment advice", 976, 982);

  return new Promise((resolve) => canvas.toBlob(resolve, "image/png"));
}

export async function shareOrDownloadMoodPng(
  mood: MarketMoodResult,
  asOfLabel?: string
): Promise<"shared" | "downloaded" | "failed"> {
  const blob = await renderMarketMoodPngBlob(mood, asOfLabel);
  if (!blob) return "failed";

  const file = new File([blob], "caveat-emptor-market-mood.png", { type: "image/png" });
  const nav = navigator as Navigator & { canShare?: (data: ShareData) => boolean };
  if (typeof nav.share === "function" && nav.canShare?.({ files: [file] })) {
    try {
      await nav.share({
        files: [file],
        title: "NIFTY 500 Market Mood",
        text: mood.shareText,
      });
      return "shared";
    } catch {
      // fall through to download if share sheet dismissed/unsupported
    }
  }

  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "caveat-emptor-market-mood.png";
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
  return "downloaded";
}
