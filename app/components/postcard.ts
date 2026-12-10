export type PostcardTemplate = "gold" | "polaroid" | "editorial" | "stamp";
export type PostcardRatio = "landscape" | "portrait" | "square";

export type PostcardOptions = {
  template: PostcardTemplate;
  ratio: PostcardRatio;
  title: string;
  subtitle: string;
  toName: string;
  fromName: string;
  sceneName: string;
  wishText?: string;
};

export const POSTCARD_TEMPLATES: ReadonlyArray<{ id: PostcardTemplate; label: string; note: string }> = [
  { id: "gold", label: "鎏金典藏", note: "暗夜金框与星芒印记" },
  { id: "polaroid", label: "复古拍立得", note: "暖白相纸与火漆印章" },
  { id: "editorial", label: "冬夜画报", note: "杂志封面与毛玻璃语录" },
  { id: "stamp", label: "星穹邮柬", note: "北极星邮票与双语邮戳" },
];

export const POSTCARD_RATIOS: ReadonlyArray<{ id: PostcardRatio; label: string; w: number; h: number }> = [
  { id: "landscape", label: "横版 16:10", w: 1800, h: 1125 },
  { id: "portrait", label: "竖版 3:4", w: 1200, h: 1600 },
  { id: "square", label: "方卡 1:1", w: 1440, h: 1440 },
];

const SERIF = '"Songti SC", "Source Han Serif SC", "Noto Serif SC", Georgia, serif';
const SANS = '"PingFang SC", "Hiragino Sans GB", system-ui, sans-serif';

function drawCoverImage(
  ctx: CanvasRenderingContext2D,
  source: HTMLCanvasElement,
  dx: number,
  dy: number,
  dw: number,
  dh: number,
) {
  const sw = source.width;
  const sh = source.height;
  if (!sw || !sh) return;
  const srcAspect = sw / sh;
  const dstAspect = dw / dh;
  let sx = 0, sy = 0, cw = sw, ch = sh;
  if (srcAspect > dstAspect) {
    cw = sh * dstAspect;
    sx = (sw - cw) * 0.5;
  } else {
    ch = sw / dstAspect;
    sy = (sh - ch) * 0.42;
  }
  ctx.drawImage(source, sx, sy, cw, ch, dx, dy, dw, dh);
}

function drawFourPointStar(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, color: string) {
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(0, -r);
  ctx.lineTo(r * 0.28, -r * 0.28);
  ctx.lineTo(r, 0);
  ctx.lineTo(r * 0.28, r * 0.28);
  ctx.lineTo(0, r);
  ctx.lineTo(-r * 0.28, r * 0.28);
  ctx.lineTo(-r, 0);
  ctx.lineTo(-r * 0.28, -r * 0.28);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function formatDateStamp() {
  const now = new Date();
  return `${now.getFullYear()}.${String(now.getMonth() + 1).padStart(2, "0")}.${String(now.getDate()).padStart(2, "0")}`;
}

// Renders any of the 4 boutique winter postcard templates onto targetCanvas (used for both live preview & HD export).
export function renderWinterPostcard(
  targetCanvas: HTMLCanvasElement,
  sourceCanvas: HTMLCanvasElement,
  options: PostcardOptions,
  scaleFactor = 1,
): boolean {
  if (!sourceCanvas.width || !sourceCanvas.height) return false;
  const spec = POSTCARD_RATIOS.find(r => r.id === options.ratio) ?? POSTCARD_RATIOS[0];
  const outW = Math.round(spec.w * scaleFactor);
  const outH = Math.round(spec.h * scaleFactor);
  targetCanvas.width = outW;
  targetCanvas.height = outH;

  const ctx = targetCanvas.getContext("2d");
  if (!ctx) return false;
  ctx.save();
  ctx.scale(scaleFactor, scaleFactor);

  const w = spec.w;
  const h = spec.h;
  const stamp = formatDateStamp();
  const title = options.title.trim() || "圣诞快乐";
  const subtitle = options.subtitle.trim() || "愿你今夜有光，也有暖意。";
  const wish = options.wishText?.trim() || "";
  const toLine = options.toName.trim();
  const fromLine = options.fromName.trim();
  const sigText = [toLine ? `To ${toLine}` : "", fromLine ? `From ${fromLine}` : ""].filter(Boolean).join("  ·  ");

  if (options.template === "polaroid") {
    // 2. Warm Vintage Polaroid Film Cardstock
    const paper = ctx.createLinearGradient(0, 0, w, h);
    paper.addColorStop(0, "#faf4e8");
    paper.addColorStop(1, "#ede3d0");
    ctx.fillStyle = paper;
    ctx.fillRect(0, 0, w, h);

    // Subtle cardstock frame border
    ctx.strokeStyle = "rgba(168, 134, 86, 0.28)";
    ctx.lineWidth = 3;
    ctx.strokeRect(18, 18, w - 36, h - 36);

    const marginX = Math.round(w * 0.058);
    const marginTop = Math.round(h * 0.055);
    const bottomSpace = options.ratio === "landscape" ? 235 : 320;
    const photoW = w - marginX * 2;
    const photoH = h - marginTop - bottomSpace;

    // Soft recess shadow around photo
    ctx.save();
    ctx.shadowColor = "rgba(42, 30, 18, 0.22)";
    ctx.shadowBlur = 24;
    ctx.shadowOffsetY = 8;
    ctx.fillStyle = "#0b121c";
    ctx.fillRect(marginX, marginTop, photoW, photoH);
    ctx.restore();

    drawCoverImage(ctx, sourceCanvas, marginX, marginTop, photoW, photoH);

    // Crisp gold inner hairline
    ctx.strokeStyle = "rgba(255, 232, 184, 0.45)";
    ctx.lineWidth = 2;
    ctx.strokeRect(marginX + 2, marginTop + 2, photoW - 4, photoH - 4);

    // Bottom cream margin typography
    const textTop = marginTop + photoH + (options.ratio === "landscape" ? 68 : 90);
    ctx.textAlign = "left";
    ctx.fillStyle = "#262018";
    ctx.font = `600 ${options.ratio === "landscape" ? 54 : 58}px ${SERIF}`;
    ctx.fillText(title, marginX + 6, textTop);

    ctx.fillStyle = "#5c5142";
    ctx.font = `400 ${options.ratio === "landscape" ? 24 : 26}px ${SERIF}`;
    ctx.fillText(subtitle, marginX + 6, textTop + 44);

    if (wish) {
      ctx.fillStyle = "#8a683a";
      ctx.font = `400 20px ${SANS}`;
      ctx.fillText(`「${wish.slice(0, 32)}」`, marginX + 6, textTop + 82);
    }

    // Bottom right crimson wax-seal medallion + signature
    const sealX = w - marginX - 56;
    const sealY = marginTop + photoH + bottomSpace * 0.50;
    const sealGrad = ctx.createRadialGradient(sealX - 10, sealY - 10, 6, sealX, sealY, 44);
    sealGrad.addColorStop(0, "#b93346");
    sealGrad.addColorStop(0.7, "#821c2c");
    sealGrad.addColorStop(1, "#57101c");
    ctx.save();
    ctx.shadowColor = "rgba(86, 18, 28, 0.32)";
    ctx.shadowBlur = 14;
    ctx.shadowOffsetY = 5;
    ctx.fillStyle = sealGrad;
    ctx.beginPath();
    ctx.arc(sealX, sealY, 42, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    ctx.strokeStyle = "rgba(255, 224, 166, 0.55)";
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(sealX, sealY, 33, 0, Math.PI * 2);
    ctx.stroke();
    drawFourPointStar(ctx, sealX, sealY, 17, "#ffe4ad");

    ctx.textAlign = "right";
    ctx.fillStyle = "#7a6d5a";
    ctx.font = `500 18px ${SANS}`;
    ctx.fillText(sigText || `${options.sceneName} · ${stamp}`, sealX - 62, h - 42);
  } else if (options.template === "editorial") {
    // 3. Winter Editorial Magazine Cover
    drawCoverImage(ctx, sourceCanvas, 0, 0, w, h);

    // Rich top & bottom editorial scrims
    const topGrad = ctx.createLinearGradient(0, 0, 0, h * 0.28);
    topGrad.addColorStop(0, "rgba(7, 12, 20, 0.78)");
    topGrad.addColorStop(1, "rgba(7, 12, 20, 0)");
    ctx.fillStyle = topGrad;
    ctx.fillRect(0, 0, w, h * 0.28);

    const botGrad = ctx.createLinearGradient(0, h * 0.58, 0, h);
    botGrad.addColorStop(0, "rgba(7, 12, 20, 0)");
    botGrad.addColorStop(1, "rgba(6, 10, 18, 0.88)");
    ctx.fillStyle = botGrad;
    ctx.fillRect(0, h * 0.58, w, h * 0.42);

    const pad = Math.round(Math.min(w, h) * 0.048);
    // Bold serif masthead
    ctx.textAlign = "center";
    ctx.fillStyle = "rgba(255, 246, 224, 0.94)";
    ctx.font = `500 ${options.ratio === "portrait" ? 112 : 96}px ${SERIF}`;
    ctx.fillText("N O Ë L", w * 0.5, pad + (options.ratio === "portrait" ? 96 : 82));

    // Hairline masthead rule + side edition notes
    const ruleY = pad + (options.ratio === "portrait" ? 122 : 104);
    ctx.strokeStyle = "rgba(255, 232, 182, 0.42)";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(pad, ruleY);
    ctx.lineTo(w - pad, ruleY);
    ctx.stroke();

    ctx.font = `500 18px ${SANS}`;
    ctx.fillStyle = "rgba(255, 234, 188, 0.84)";
    ctx.textAlign = "left";
    ctx.fillText(`WINTER EDITION · ${options.sceneName}`, pad, ruleY + 28);
    ctx.textAlign = "right";
    ctx.fillText(`ISSUE ${stamp}`, w - pad, ruleY + 28);

    // Bottom frosted editorial quote panel
    const cardH = wish ? 210 : 172;
    const cardY = h - pad - cardH;
    ctx.fillStyle = "rgba(12, 18, 28, 0.64)";
    ctx.beginPath();
    ctx.roundRect(pad, cardY, w - pad * 2, cardH, 20);
    ctx.fill();
    ctx.strokeStyle = "rgba(255, 234, 190, 0.34)";
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.textAlign = "left";
    ctx.fillStyle = "#fffaf0";
    ctx.font = `500 ${options.ratio === "portrait" ? 56 : 52}px ${SERIF}`;
    ctx.fillText(title, pad + 36, cardY + 72);

    ctx.fillStyle = "rgba(255, 242, 214, 0.88)";
    ctx.font = `400 24px ${SERIF}`;
    ctx.fillText(subtitle, pad + 36, cardY + 116);

    if (wish) {
      ctx.fillStyle = "#ffe0a0";
      ctx.font = `400 20px ${SANS}`;
      ctx.fillText(`✦ ${wish.slice(0, 34)}`, pad + 36, cardY + 158);
    }

    ctx.textAlign = "right";
    ctx.fillStyle = "rgba(255, 232, 184, 0.78)";
    ctx.font = `500 20px ${SERIF}`;
    ctx.fillText(sigText || "雪夜圣诞树 · 3D", w - pad - 36, cardY + cardH - 32);
  } else if (options.template === "stamp") {
    // 4. Celestial Air-Mail Postcard with Postage Stamp & Postmark
    ctx.fillStyle = "#111824";
    ctx.fillRect(0, 0, w, h);

    // Alternating crimson & gold airmail frame stripes along outer edge
    const stripe = 14;
    ctx.save();
    for (let x = -h; x < w + h; x += 56) {
      ctx.fillStyle = "rgba(176, 46, 62, 0.78)";
      ctx.beginPath();
      ctx.moveTo(x, 0); ctx.lineTo(x + 24, 0); ctx.lineTo(x + 12, stripe); ctx.lineTo(x - 12, stripe);
      ctx.fill();
      ctx.fillStyle = "rgba(232, 192, 114, 0.78)";
      ctx.beginPath();
      ctx.moveTo(x + 28, 0); ctx.lineTo(x + 52, 0); ctx.lineTo(x + 40, stripe); ctx.lineTo(x + 16, stripe);
      ctx.fill();
    }
    for (let x = -h; x < w + h; x += 56) {
      ctx.fillStyle = "rgba(176, 46, 62, 0.78)";
      ctx.beginPath();
      ctx.moveTo(x, h - stripe); ctx.lineTo(x + 24, h - stripe); ctx.lineTo(x + 12, h); ctx.lineTo(x - 12, h);
      ctx.fill();
      ctx.fillStyle = "rgba(232, 192, 114, 0.78)";
      ctx.beginPath();
      ctx.moveTo(x + 28, h - stripe); ctx.lineTo(x + 52, h - stripe); ctx.lineTo(x + 40, h); ctx.lineTo(x + 16, h);
      ctx.fill();
    }
    ctx.restore();

    const inset = 28;
    drawCoverImage(ctx, sourceCanvas, inset, inset, w - inset * 2, h - inset * 2);

    const botGrad = ctx.createLinearGradient(0, h * 0.56, 0, h);
    botGrad.addColorStop(0, "rgba(8, 12, 20, 0)");
    botGrad.addColorStop(0.55, "rgba(8, 12, 20, 0.62)");
    botGrad.addColorStop(1, "rgba(6, 10, 18, 0.92)");
    ctx.fillStyle = botGrad;
    ctx.fillRect(inset, h * 0.56, w - inset * 2, h * 0.44 - inset);

    // Decorative North Pole Postage Stamp in top-right
    const stW = 132, stH = 158;
    const stX = w - inset - stW - 32;
    const stY = inset + 32;
    ctx.save();
    ctx.shadowColor = "rgba(4, 8, 14, 0.48)";
    ctx.shadowBlur = 16;
    ctx.fillStyle = "#f9f2e2";
    ctx.fillRect(stX, stY, stW, stH);
    ctx.restore();

    // Inner deep winter blue stamp artwork
    ctx.fillStyle = "#162944";
    ctx.fillRect(stX + 12, stY + 12, stW - 24, stH - 42);
    drawFourPointStar(ctx, stX + stW * 0.5, stY + 62, 26, "#ffe4a8");
    ctx.textAlign = "center";
    ctx.fillStyle = "#2b2319";
    ctx.font = `600 13px ${SANS}`;
    ctx.fillText("NORTH POLE · 25¢", stX + stW * 0.5, stY + stH - 12);

    // Circular postmark & wavy cancellation lines overlapping the stamp edge
    ctx.strokeStyle = "rgba(255, 232, 186, 0.65)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(stX - 24, stY + 86, 44, 0, Math.PI * 2);
    ctx.stroke();
    ctx.font = `600 12px ${SANS}`;
    ctx.fillStyle = "rgba(255, 238, 198, 0.85)";
    ctx.fillText("WINTER POST", stX - 24, stY + 82);
    ctx.fillText(stamp, stX - 24, stY + 100);

    // Bottom greeting + To/From postcard lines
    const baseY = h - inset - (wish ? 154 : 118);
    ctx.textAlign = "left";
    ctx.fillStyle = "#fffaf0";
    ctx.font = `500 62px ${SERIF}`;
    ctx.fillText(title, inset + 42, baseY);

    ctx.fillStyle = "rgba(255, 244, 218, 0.92)";
    ctx.font = `400 25px ${SERIF}`;
    ctx.fillText(`✦  ${subtitle}`, inset + 42, baseY + 46);

    if (wish) {
      ctx.fillStyle = "#ffe09e";
      ctx.font = `400 21px ${SANS}`;
      ctx.fillText(`「${wish.slice(0, 34)}」`, inset + 42, baseY + 86);
    }

    ctx.textAlign = "right";
    ctx.fillStyle = "rgba(255, 236, 196, 0.88)";
    ctx.font = `400 22px ${SERIF}`;
    ctx.fillText(sigText || `寄自 ${options.sceneName}`, w - inset - 42, h - inset - 36);
  } else {
    // 1. Classic Gold Gallery (Upgraded signature template)
    ctx.fillStyle = "#0b121c";
    ctx.fillRect(0, 0, w, h);
    drawCoverImage(ctx, sourceCanvas, 0, 0, w, h);

    const botGrad = ctx.createLinearGradient(0, h * 0.58, 0, h);
    botGrad.addColorStop(0, "rgba(6, 11, 18, 0)");
    botGrad.addColorStop(0.55, "rgba(6, 11, 18, 0.52)");
    botGrad.addColorStop(1, "rgba(5, 9, 15, 0.88)");
    ctx.fillStyle = botGrad;
    ctx.fillRect(0, h * 0.58, w, h * 0.42);

    const topGrad = ctx.createLinearGradient(0, 0, 0, h * 0.18);
    topGrad.addColorStop(0, "rgba(6, 11, 18, 0.46)");
    topGrad.addColorStop(1, "rgba(6, 11, 18, 0)");
    ctx.fillStyle = topGrad;
    ctx.fillRect(0, 0, w, h * 0.18);

    const pad = Math.round(Math.min(w, h) * 0.034);
    ctx.strokeStyle = "rgba(255, 229, 174, 0.42)";
    ctx.lineWidth = 1.6;
    ctx.strokeRect(pad, pad, w - pad * 2, h - pad * 2);
    ctx.strokeStyle = "rgba(255, 229, 174, 0.16)";
    ctx.lineWidth = 1;
    ctx.strokeRect(pad + 9, pad + 9, w - (pad + 9) * 2, h - (pad + 9) * 2);

    drawFourPointStar(ctx, pad, pad, 8, "rgba(255, 232, 180, 0.86)");
    drawFourPointStar(ctx, w - pad, pad, 8, "rgba(255, 232, 180, 0.86)");
    drawFourPointStar(ctx, pad, h - pad, 8, "rgba(255, 232, 180, 0.86)");
    drawFourPointStar(ctx, w - pad, h - pad, 8, "rgba(255, 232, 180, 0.86)");

    ctx.textAlign = "left";
    ctx.fillStyle = "rgba(255, 240, 206, 0.78)";
    ctx.font = `500 19px ${SANS}`;
    ctx.fillText(`WINTER STARLIGHT · ${options.sceneName}`, pad + 28, pad + 44);

    ctx.textAlign = "right";
    ctx.fillStyle = "rgba(255, 240, 206, 0.66)";
    ctx.fillText(stamp, w - pad - 28, pad + 44);

    const cx = w * 0.5;
    const baseY = h - pad - (wish || sigText ? 128 : 92);
    ctx.textAlign = "center";
    ctx.shadowColor = "rgba(255, 204, 118, 0.36)";
    ctx.shadowBlur = 24;
    ctx.fillStyle = "#fffaf0";
    ctx.font = `500 66px ${SERIF}`;
    ctx.fillText(title, cx, baseY);

    ctx.shadowBlur = 8;
    ctx.shadowColor = "rgba(4, 8, 14, 0.75)";
    ctx.fillStyle = "rgba(255, 244, 218, 0.92)";
    ctx.font = `400 25px ${SERIF}`;
    ctx.fillText(`✦  ${subtitle}  ✦`, cx, baseY + 46);

    if (wish) {
      ctx.fillStyle = "rgba(255, 224, 168, 0.88)";
      ctx.font = `400 21px ${SANS}`;
      ctx.fillText(`「${wish.slice(0, 36)}」`, cx, baseY + 86);
    }

    ctx.shadowBlur = 0;
    ctx.fillStyle = "rgba(232, 232, 224, 0.62)";
    ctx.font = `400 17px ${SANS}`;
    ctx.fillText(sigText || "雪夜圣诞树 · 3D Winter Starlight", cx, h - pad - 22);
  }

  ctx.restore();
  return true;
}

export function downloadWinterPostcard(sourceCanvas: HTMLCanvasElement, options: PostcardOptions): boolean {
  const out = document.createElement("canvas");
  const ok = renderWinterPostcard(out, sourceCanvas, options, 1);
  if (!ok) return false;
  const stamp = formatDateStamp().replace(/\./g, "");
  const link = document.createElement("a");
  link.download = `christmas-tree-${options.template}-${stamp}.png`;
  link.href = out.toDataURL("image/png");
  link.click();
  return true;
}
