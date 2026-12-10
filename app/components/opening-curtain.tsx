"use client";

import { useEffect, useRef, useState } from "react";

type Props = {
  ready: boolean;
  leaving: boolean;
  onEnterWithMusic: () => void;
};

type VortexMote = {
  t: number; // height 0..1
  angle: number;
  speed: number;
  radiusJitter: number;
  size: number;
  hue: number; // 0 gold, 1 mint-cyan, 2 rose-gold, 3 snow-white
  phase: number;
  sparkle: boolean;
};

type BgStar = {
  x: number;
  y: number;
  z: number;
  size: number;
  phase: number;
};

const PALETTE = [
  [255, 224, 148], // champagne gold
  [148, 240, 214], // aurora mint
  [255, 186, 206], // rose pearl
  [244, 250, 255], // diamond snow
] as const;

export default function OpeningCurtain({ ready, leaving, onEnterWithMusic }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const readyRef = useRef(ready);
  const leavingRef = useRef(leaving);
  const [percent, setPercent] = useState(14);
  const [stageText, setStageText] = useState("唤醒冬夜星轨…");

  useEffect(() => {
    readyRef.current = ready;
  }, [ready]);

  useEffect(() => {
    leavingRef.current = leaving;
  }, [leaving]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    let width = 0;
    let height = 0;
    let dpr = 1;
    function resize() {
      if (!canvas) return;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = canvas.clientWidth || window.innerWidth;
      height = canvas.clientHeight || window.innerHeight;
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
    }
    resize();
    window.addEventListener("resize", resize);

    // Deterministic pseudo-random generator for clean symmetrical vortex
    let seed = 0x51a7c3;
    const rand = () => {
      seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
      return seed / 4294967296;
    };

    const motes: VortexMote[] = Array.from({ length: 260 }, (_, i) => {
      const t = Math.pow(i / 260, 0.92);
      const arm = i % 3;
      return {
        t,
        angle: arm * ((Math.PI * 2) / 3) + t * Math.PI * 6.4 + (rand() - 0.5) * 0.48,
        speed: 0.9 + rand() * 0.75,
        radiusJitter: 0.78 + rand() * 0.42,
        size: 1.15 + rand() * 2.35,
        hue: i % 11 === 0 ? 2 : i % 5 === 0 ? 1 : i % 7 === 0 ? 3 : 0,
        phase: rand() * Math.PI * 2,
        sparkle: i % 9 === 0,
      };
    });

    const bgStars: BgStar[] = Array.from({ length: 88 }, () => ({
      x: (rand() - 0.5) * 2.2,
      y: (rand() - 0.5) * 2.2,
      z: 0.15 + rand() * 0.85,
      size: 0.7 + rand() * 1.5,
      phase: rand() * Math.PI * 2,
    }));

    const startTime = performance.now();
    let leaveStart = 0;
    let progress = 0.08;
    let lastReportedPct = 14;
    let raf = 0;

    function drawStarFlare(x: number, y: number, radius: number, alpha: number, rgb: readonly [number, number, number]) {
      if (!ctx || alpha <= 0.01) return;
      ctx.save();
      ctx.translate(x, y);
      const [r, g, b] = rgb;

      const glow = ctx.createRadialGradient(0, 0, 0, 0, 0, radius);
      glow.addColorStop(0, `rgba(255, 252, 240, ${Math.min(1, alpha * 0.98)})`);
      glow.addColorStop(0.24, `rgba(${r}, ${g}, ${b}, ${alpha * 0.65})`);
      glow.addColorStop(0.65, `rgba(${r}, ${g}, ${b}, ${alpha * 0.16})`);
      glow.addColorStop(1, `rgba(${r}, ${g}, ${b}, 0)`);
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(0, 0, radius, 0, Math.PI * 2);
      ctx.fill();

      // Primary 4-point optical rays + crisp diagonal spikes
      const drawRay = (angle: number, len: number, thick: number, rayAlpha: number) => {
        ctx.save();
        ctx.rotate(angle);
        const grad = ctx.createLinearGradient(-len, 0, len, 0);
        grad.addColorStop(0, `rgba(${r}, ${g}, ${b}, 0)`);
        grad.addColorStop(0.42, `rgba(255, 246, 220, ${rayAlpha * 0.55})`);
        grad.addColorStop(0.5, `rgba(255, 255, 250, ${rayAlpha})`);
        grad.addColorStop(0.58, `rgba(255, 246, 220, ${rayAlpha * 0.55})`);
        grad.addColorStop(1, `rgba(${r}, ${g}, ${b}, 0)`);
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.moveTo(-len, 0);
        ctx.quadraticCurveTo(0, -thick, len, 0);
        ctx.quadraticCurveTo(0, thick, -len, 0);
        ctx.fill();
        ctx.restore();
      };

      drawRay(0, radius * 1.45, Math.max(1.2, radius * 0.06), alpha * 0.9);
      drawRay(Math.PI / 2, radius * 1.45, Math.max(1.2, radius * 0.06), alpha * 0.9);
      drawRay(Math.PI / 4, radius * 0.78, Math.max(0.8, radius * 0.036), alpha * 0.55);
      drawRay(-Math.PI / 4, radius * 0.78, Math.max(0.8, radius * 0.036), alpha * 0.55);

      ctx.restore();
    }

    function frame(now: number) {
      if (!ctx) return;
      const elapsed = (now - startTime) / 1000;
      const isLeaving = leavingRef.current;
      if (isLeaving && leaveStart === 0) leaveStart = now;
      const leaveT = isLeaving ? Math.min(1, (now - leaveStart) / 760) : 0;

      // Smooth cinematic progress tracking
      const targetProgress = readyRef.current ? 1 : Math.min(0.86, 0.14 + elapsed * 0.42);
      progress += (targetProgress - progress) * (reduced ? 1 : readyRef.current ? 0.095 : 0.055);
      const pct = Math.min(100, Math.max(12, Math.round(progress * 100)));
      if (pct !== lastReportedPct) {
        lastReportedPct = pct;
        setPercent(pct);
        if (pct >= 92) setStageText("点亮冬夜星穹");
        else if (pct >= 58) setStageText("编织极光丝带与漫天星尘…");
        else setStageText("唤醒冬夜星轨…");
      }

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, width, height);

      const cx = width * 0.5;
      const compact = height < 560;
      const treeHeight = Math.min(height * (compact ? 0.42 : 0.44), width * 0.62, 340);
      const treeBottomY = height * (compact ? 0.56 : 0.575);
      const treeTopY = treeBottomY - treeHeight;
      const baseRadius = treeHeight * 0.43;

      // 1. Atmospheric aurora cosmic veil behind the tree vortex
      const veilGrad = ctx.createRadialGradient(
        cx,
        treeTopY + treeHeight * 0.45,
        12,
        cx,
        treeTopY + treeHeight * 0.5,
        Math.max(width, height) * 0.62,
      );
      veilGrad.addColorStop(0, `rgba(255, 206, 126, ${0.14 + progress * 0.12})`);
      veilGrad.addColorStop(0.28, `rgba(42, 136, 134, ${0.13 + 0.05 * Math.sin(elapsed * 1.4)})`);
      veilGrad.addColorStop(0.58, "rgba(22, 42, 74, 0.22)");
      veilGrad.addColorStop(1, "rgba(8, 13, 22, 0)");
      ctx.fillStyle = veilGrad;
      ctx.fillRect(0, 0, width, height);

      // 2. Background warp starfield accelerating smoothly on portal reveal
      const warpSpeed = 0.08 + leaveT * 0.95;
      ctx.save();
      for (const s of bgStars) {
        if (!reduced) {
          s.z -= warpSpeed * 0.014;
          if (s.z <= 0.05) s.z = 1;
        }
        const inv = 1 / Math.max(0.08, s.z);
        const sx = cx + s.x * width * 0.34 * inv;
        const sy = height * 0.44 + s.y * height * 0.34 * inv;
        if (sx < -20 || sx > width + 20 || sy < -20 || sy > height + 20) continue;
        const tw = 0.45 + 0.55 * Math.sin(elapsed * 2.6 + s.phase);
        const alpha = (1 - s.z) * 0.78 * tw * (1 - leaveT * 0.65);

        if (leaveT > 0.05) {
          // Radial warp streak lines during exit blast
          const px = cx + s.x * width * 0.34 / Math.min(1, s.z + 0.09 * leaveT);
          const py = height * 0.44 + s.y * height * 0.34 / Math.min(1, s.z + 0.09 * leaveT);
          ctx.strokeStyle = `rgba(255, 240, 204, ${alpha * 0.85})`;
          ctx.lineWidth = s.size * 0.9;
          ctx.beginPath();
          ctx.moveTo(px, py);
          ctx.lineTo(sx, sy);
          ctx.stroke();
        } else {
          ctx.fillStyle = `rgba(248, 242, 224, ${alpha})`;
          ctx.beginPath();
          ctx.arc(sx, sy, s.size * (0.65 + (1 - s.z) * 0.7), 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.restore();

      // 3. Precision tilted celestial astrolabe rings around the vortex
      const ringCenterY = treeTopY + treeHeight * 0.56;
      const ringExpand = 1 + leaveT * 1.15;
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      for (let ringIdx = 0; ringIdx < 2; ringIdx++) {
        const rx = (baseRadius * (ringIdx === 0 ? 1.38 : 1.12)) * ringExpand;
        const ry = rx * (ringIdx === 0 ? 0.31 : 0.38);
        const tilt = ringIdx === 0 ? -0.16 : 0.21;
        const rot = elapsed * (ringIdx === 0 ? 0.35 : -0.46);
        const ringAlpha = (0.28 + progress * 0.28) * (1 - leaveT * 0.85);

        ctx.save();
        ctx.translate(cx, ringCenterY + (ringIdx === 0 ? 12 : -18));
        ctx.rotate(tilt);

        // Glowing elliptic orbit
        ctx.strokeStyle = ringIdx === 0
          ? `rgba(255, 222, 148, ${ringAlpha})`
          : `rgba(148, 236, 224, ${ringAlpha * 0.82})`;
        ctx.lineWidth = ringIdx === 0 ? 1.25 : 0.95;
        ctx.setLineDash(ringIdx === 0 ? [12, 8, 2, 8] : [4, 7]);
        ctx.lineDashOffset = -elapsed * (ringIdx === 0 ? 32 : -24);
        ctx.beginPath();
        ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);

        // Orbiting bright constellation beads along the ring
        const beadCount = ringIdx === 0 ? 3 : 2;
        for (let b = 0; b < beadCount; b++) {
          const a = rot + (b * Math.PI * 2) / beadCount;
          const bx = Math.cos(a) * rx;
          const by = Math.sin(a) * ry;
          const depthAlpha = (0.55 + 0.45 * Math.sin(a)) * ringAlpha * 2.1;
          ctx.fillStyle = `rgba(255, 248, 224, ${Math.min(1, depthAlpha)})`;
          ctx.beginPath();
          ctx.arc(bx, by, ringIdx === 0 ? 2.6 : 2.1, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      // 4. 3D-Projected Conical Christmas Tree Stardust Vortex
      const assemble = Math.min(1, elapsed * 0.72 + progress * 0.45);
      const easeAssemble = 1 - Math.pow(1 - assemble, 3);
      const scatter = leaveT * leaveT * 2.4;

      for (const m of motes) {
        const revealed = Math.max(0, Math.min(1, (easeAssemble * 1.18 - m.t * 0.42) * 1.9));
        if (revealed <= 0.01) continue;

        const spinAngle = m.angle + elapsed * (0.95 + m.speed * 0.45) + (1 - revealed) * 2.4;
        const coneR = baseRadius * Math.pow(Math.max(0.02, 1 - m.t * 0.96), 0.86) * m.radiusJitter;
        const spreadR = coneR + (1 - revealed) * baseRadius * 1.45 + scatter * baseRadius * (1.2 + m.t * 0.8);

        const x3 = Math.cos(spinAngle) * spreadR;
        const z3 = Math.sin(spinAngle) * spreadR;
        const y3 = treeBottomY - m.t * treeHeight - scatter * 48 * (m.t - 0.3);

        const perspective = 620 / (620 - z3 * 0.7);
        const sx = cx + x3 * perspective;
        const sy = y3 + z3 * 0.14;

        const depthGlow = 0.45 + 0.55 * ((z3 / Math.max(1, spreadR) + 1) * 0.5);
        const tw = 0.62 + 0.38 * Math.sin(elapsed * 4.4 + m.phase);
        const alpha = revealed * depthGlow * tw * (1 - leaveT * 0.85);
        const rgb = PALETTE[m.hue];
        const sz = m.size * perspective * (0.7 + 0.4 * revealed);

        // Motion trail arc behind front particles
        const prevAngle = spinAngle - 0.16;
        const px = cx + Math.cos(prevAngle) * spreadR * perspective;
        const py = y3 + Math.sin(prevAngle) * spreadR * 0.14 + 2.5;
        ctx.strokeStyle = `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, ${alpha * 0.36})`;
        ctx.lineWidth = sz * 0.72;
        ctx.beginPath();
        ctx.moveTo(px, py);
        ctx.lineTo(sx, sy);
        ctx.stroke();

        // Luminous mote dot
        ctx.fillStyle = `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, ${Math.min(1, alpha * 0.95)})`;
        ctx.beginPath();
        ctx.arc(sx, sy, sz, 0, Math.PI * 2);
        ctx.fill();

        if (m.sparkle && depthGlow > 0.7 && alpha > 0.35) {
          drawStarFlare(sx, sy, sz * 4.8, alpha * 0.72, rgb);
        }
      }

      // 5. Twin luminous ascending comet ribbons weaving up to the topper star
      for (let strand = 0; strand < 2; strand++) {
        const steps = 44;
        const headT = (elapsed * 0.58 + strand * 0.5) % 1.15;
        ctx.beginPath();
        let started = false;
        for (let i = 0; i <= steps; i++) {
          const u = i / steps;
          const t = headT - (1 - u) * 0.36;
          if (t < 0 || t > 1) continue;
          const a = strand * Math.PI + t * Math.PI * 5.6 + elapsed * 1.4;
          const r = baseRadius * Math.pow(Math.max(0.01, 1 - t * 0.96), 0.85) * 1.04 * (1 + scatter * 0.9);
          const x = cx + Math.cos(a) * r;
          const y = treeBottomY - t * treeHeight + Math.sin(a) * r * 0.14;
          if (!started) {
            ctx.moveTo(x, y);
            started = true;
          } else {
            ctx.lineTo(x, y);
          }
        }
        ctx.strokeStyle = strand === 0
          ? `rgba(255, 224, 152, ${(0.52 + progress * 0.28) * (1 - leaveT)})`
          : `rgba(156, 240, 222, ${(0.44 + progress * 0.24) * (1 - leaveT)})`;
        ctx.lineWidth = strand === 0 ? 2.1 : 1.5;
        ctx.lineCap = "round";
        ctx.stroke();
      }

      // 6. Apex Supernova North Star & Portal Shockwave Blast
      const starPulse = 0.88 + 0.14 * Math.sin(elapsed * 3.8);
      const starScale = (0.55 + progress * 0.65 + leaveT * 1.8) * starPulse;
      const starAlpha = Math.min(1, (0.35 + progress * 0.75) * (1 - leaveT * 0.6));
      drawStarFlare(cx, treeTopY - 8, 34 * starScale, starAlpha, PALETTE[0]);

      // Golden expanding supernova shockwave ring during portal reveal!
      if (leaveT > 0.01) {
        const waveRadius = 24 + Math.pow(leaveT, 0.72) * Math.max(width, height) * 0.88;
        const waveAlpha = (1 - leaveT) * 0.88;
        const ringGrad = ctx.createRadialGradient(
          cx,
          treeTopY + treeHeight * 0.35,
          Math.max(0, waveRadius - 42),
          cx,
          treeTopY + treeHeight * 0.35,
          waveRadius + 16,
        );
        ringGrad.addColorStop(0, "rgba(255, 226, 156, 0)");
        ringGrad.addColorStop(0.65, `rgba(255, 232, 174, ${waveAlpha * 0.65})`);
        ringGrad.addColorStop(0.84, `rgba(255, 250, 236, ${waveAlpha})`);
        ringGrad.addColorStop(1, "rgba(158, 238, 224, 0)");
        ctx.fillStyle = ringGrad;
        ctx.beginPath();
        ctx.arc(cx, treeTopY + treeHeight * 0.35, waveRadius + 16, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.restore();

      if (!reduced) {
        raf = window.requestAnimationFrame(frame);
      }
    }

    raf = window.requestAnimationFrame(frame);
    return () => {
      window.cancelAnimationFrame(raf);
      window.removeEventListener("resize", resize);
    };
  }, []);

  return (
    <div
      className={`loader-curtain${leaving ? " is-leaving" : ""}`}
      role="status"
      aria-live="polite"
      aria-hidden={leaving}
    >
      <canvas ref={canvasRef} className="loader-vortex-canvas" aria-hidden="true" />

      <div className="loader-footer">
        <div className="loader-brand">
          <span className="loader-eyebrow">WINTER STARLIGHT · 3D INTERACTIVE</span>
          <h1 className="loader-title">雪夜圣诞树</h1>
          <p className="loader-copy">
            <span>{stageText}</span>
            <span className="loader-pct">{percent}%</span>
          </p>
        </div>

        <div className="loader-progress-shell" aria-hidden="true">
          <div className="loader-progress-fill" style={{ width: `${percent}%` }} />
        </div>

        <button
          type="button"
          className="loader-sound-cta"
          onClick={onEnterWithMusic}
        >
          <svg className="loader-note-icon" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.45" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M6.5 12.2V4.3l7-1.5v7.6" />
            <circle cx="4.5" cy="12.4" r="2" fill="currentColor" stroke="none" />
            <circle cx="11.5" cy="10.6" r="2" fill="currentColor" stroke="none" />
          </svg>
          <span>开启配乐 · 步入冬夜</span>
        </button>

        <p className="loader-device-tip">
          <span aria-hidden="true">✦</span>
          <span>在 iPad 或电脑上体验效果更佳</span>
        </p>
      </div>
    </div>
  );
}
