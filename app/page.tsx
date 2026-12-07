"use client";

import { useEffect, useRef, useState } from "react";
import type { createScene, LightState } from "./scene/scene";
import {
  DEFAULT_BACKGROUND,
  DEFAULT_LIGHT_PALETTE,
  type Background,
  type LightPalette,
  type TreeForm,
} from "./scene/settings";
import SceneOptions from "./scene-options";

const LOADER_STARS = [
  { x: "14%", y: "18%", s: 2, d: "0s" },
  { x: "27%", y: "31%", s: 1.5, d: "0.7s" },
  { x: "78%", y: "20%", s: 2.2, d: "1.1s" },
  { x: "86%", y: "38%", s: 1.4, d: "0.4s" },
  { x: "65%", y: "15%", s: 1.8, d: "1.6s" },
  { x: "38%", y: "14%", s: 1.4, d: "2.0s" },
  { x: "21%", y: "72%", s: 1.7, d: "0.9s" },
  { x: "74%", y: "74%", s: 1.6, d: "1.4s" },
  { x: "52%", y: "84%", s: 1.3, d: "0.3s" },
  { x: "88%", y: "66%", s: 2, d: "1.8s" },
  { x: "11%", y: "48%", s: 1.5, d: "1.2s" },
  { x: "61%", y: "28%", s: 1.2, d: "0.5s" },
];

export default function Home() {
  const canvas = useRef<HTMLCanvasElement>(null);
  const scene = useRef<ReturnType<typeof createScene> | null>(null);
  const [status, setStatus] = useState<"loading" | "ready" | "unavailable">("loading");
  const [showLoader, setShowLoader] = useState(true);
  const [light, setLight] = useState<LightState>("dark");
  const [form, setForm] = useState<TreeForm>("fir");
  const [palette, setPalette] = useState<LightPalette>(DEFAULT_LIGHT_PALETTE);
  const [background, setBackground] = useState<Background>(DEFAULT_BACKGROUND);
  const [renderedBackground, setRenderedBackground] = useState<Background>(DEFAULT_BACKGROUND);
  const [assembling, setAssembling] = useState(true);
  const [spinning, setSpinning] = useState(false);
  const [immersive, setImmersive] = useState(false);

  const lit = light === "lit" || light === "lighting";
  const showGreeting = light === "lit" && !assembling;
  const switchingBackground = background !== renderedBackground;

  useEffect(() => {
    let active = true;
    import("./scene/scene").then(({ createScene }) => {
      if (!active || !canvas.current) return;
      scene.current = createScene(canvas.current, {
        onBackgroundApplied: setRenderedBackground,
        onBackgroundFailed: setBackground,
        onLight: setLight,
        onForm: setForm,
        onPalette: setPalette,
        onAssembling: setAssembling,
        onSpin: setSpinning,
        onContextLost: () => setStatus("unavailable"),
      });
      setStatus("ready");
    }).catch((error: unknown) => {
      if (active) {
        console.error("圣诞树的三维场景未能初始化", error);
        setStatus("unavailable");
      }
    });
    return () => {
      active = false;
      scene.current?.dispose();
      scene.current = null;
    };
  }, []);

  useEffect(() => {
    if (status !== "ready") return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const timer = window.setTimeout(() => setShowLoader(false), reduced ? 40 : 680);
    return () => window.clearTimeout(timer);
  }, [status]);

  useEffect(() => {
    if (status !== "ready") return;
    function onKeyDown(event: KeyboardEvent) {
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      const target = event.target as HTMLElement | null;
      const interactive = target?.closest("button, input, select, textarea, a, [contenteditable]");
      if (event.key === "Escape" && immersive) {
        setImmersive(false);
        return;
      }
      if (interactive) return;
      if (event.key === " ") {
        event.preventDefault();
        scene.current?.toggleLights();
      } else if (event.key === "r" || event.key === "R") {
        scene.current?.replay();
      } else if (event.key === "h" || event.key === "H") {
        setImmersive(value => !value);
      } else if (event.key === "0") {
        scene.current?.resetView();
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [status, immersive]);

  return (
    <main
      className="night"
      data-status={status}
      data-light={light}
      data-form={form}
      data-palette={palette}
      data-background={background}
      data-assembling={assembling}
      data-immersive={immersive}
      aria-label="雪夜圣诞树"
    >
      <canvas
        ref={canvas}
        className="woodland"
        data-background={renderedBackground}
        aria-busy={status === "loading" || switchingBackground}
        tabIndex={status === "ready" ? 0 : -1}
        role="group"
        aria-label="可旋转的三维圣诞树。拖动或按方向键环绕查看，滚轮缩放，双击重置视角。"
        aria-keyshortcuts="ArrowLeft ArrowRight ArrowUp ArrowDown Space"
      />

      <div className="ambient-vignette" aria-hidden="true" />

      {status === "ready" && (
        <>
          <footer className={`scene-panel${immersive ? " is-hidden" : ""}`}>
            <div className="stage-caption">
              <div className="greeting" aria-live="polite" aria-atomic="true">
                {showGreeting && (
                  <div className="greeting-card">
                    <h1>圣诞快乐</h1>
                    <p className="greeting-sub">
                      <span className="rule-line" aria-hidden="true" />
                      <span className="spark-glyph" aria-hidden="true">✦</span>
                      <span>愿你今夜有光，也有暖意。</span>
                      <span className="spark-glyph" aria-hidden="true">✦</span>
                      <span className="rule-line" aria-hidden="true" />
                    </p>
                  </div>
                )}
              </div>
              {!showGreeting && (
                <p className="scene-hint">
                  {assembling ? (
                    <span className="assembling-hint">星尘汇聚中…</span>
                  ) : (
                    <>
                      <span className="hint-desktop">拖动环视 · 滚轮缩放 · 空格点灯</span>
                      <span className="hint-mobile">左右拖动，360° 环视</span>
                    </>
                  )}
                </p>
              )}
            </div>

            <div className="caption-strip" role="group" aria-label="圣诞树控制">
              <SceneOptions
                form={form}
                background={background}
                palette={palette}
                switchingBackground={switchingBackground}
                onForm={value => scene.current?.setForm(value)}
                onBackground={value => {
                  setBackground(value);
                  scene.current?.setBackground(value);
                }}
                onPalette={value => scene.current?.setLightPalette(value)}
                onSnow={value => scene.current?.setSnow(value)}
                onClearSnow={() => scene.current?.clearSnow()}
              />

              <div className="playback" role="group" aria-label="场景操作">
                <button
                  type="button"
                  className="light-button"
                  aria-label={lit ? "熄灯" : "点亮星星"}
                  aria-pressed={lit}
                  onClick={() => scene.current?.toggleLights()}
                >
                  <svg className="icon star-svg" viewBox="0 0 18 18" fill="currentColor" aria-hidden="true">
                    <path d="M9 1.3l2.06 4.74 5.14.46-3.88 3.38 1.15 5.02L9 12.26 4.53 14.9l1.15-5.02L1.8 6.5l5.14-.46L9 1.3Z" />
                  </svg>
                  <span>{lit ? "熄灯" : "点亮星星"}</span>
                </button>

                <button
                  type="button"
                  className="playback-button"
                  aria-label="自动旋转"
                  aria-pressed={spinning}
                  title={spinning ? "暂停自动旋转" : "开启自动旋转"}
                  onClick={() => scene.current?.toggleSpin()}
                >
                  {spinning ? (
                    <svg className="icon" viewBox="0 0 18 18" fill="currentColor" aria-hidden="true">
                      <rect x="4.5" y="3.5" width="3" height="11" rx="1.2" />
                      <rect x="10.5" y="3.5" width="3" height="11" rx="1.2" />
                    </svg>
                  ) : (
                    <svg className="icon" viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <path d="M14.7 10.6c-.7 2.2-3 3.7-5.7 3.7-3.4 0-6.2-2.2-6.2-5S5.6 4.3 9 4.3c2.4 0 4.5 1.1 5.5 2.8" />
                      <path d="M14.8 4.4v3h-3" />
                    </svg>
                  )}
                  <span>{spinning ? "暂停旋转" : "自动旋转"}</span>
                </button>

                <button
                  type="button"
                  className="playback-button"
                  aria-label="重播成树动画"
                  title="重播成树动画 (R)"
                  onClick={() => scene.current?.replay()}
                >
                  <svg className="icon" viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M3.8 9a5.2 5.2 0 1 0 1.4-3.6L3.3 7.2" />
                    <path d="M3.2 3.9v3.4h3.4" />
                  </svg>
                  <span>重播</span>
                </button>

                <button
                  type="button"
                  className="playback-button icon-only"
                  aria-label="隐藏控制栏"
                  title="沉浸观景 (H)"
                  onClick={() => setImmersive(true)}
                >
                  <svg className="icon" viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="1.45" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M2.2 9s2.6-4.4 6.8-4.4S15.8 9 15.8 9s-2.6 4.4-6.8 4.4S2.2 9 2.2 9Z" />
                    <circle cx="9" cy="9" r="2.1" />
                  </svg>
                </button>
              </div>
            </div>
          </footer>

          {immersive && (
            <button
              type="button"
              className="restore-dock"
              aria-label="显示控制栏"
              title="显示控制栏 (H / Esc)"
              onClick={() => setImmersive(false)}
            >
              <svg className="icon" viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="1.45" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M3 11.5 9 6l6 5.5" />
              </svg>
              <span>显示控制</span>
            </button>
          )}
        </>
      )}

      {showLoader && status !== "unavailable" && (
        <div
          className={`loader-curtain${status === "ready" ? " is-leaving" : ""}`}
          role="status"
          aria-live="polite"
          aria-hidden={status === "ready"}
        >
          <div className="loader-stars" aria-hidden="true">
            {LOADER_STARS.map((star, index) => (
              <span
                key={index}
                style={{ left: star.x, top: star.y, width: star.s, height: star.s, animationDelay: star.d }}
              />
            ))}
          </div>
          <div className="loader-core">
            <div className="loader-emblem" aria-hidden="true">
              <div className="loader-halo" />
              <svg className="loader-tree-svg" viewBox="0 0 120 140" fill="none">
                <circle className="orbit-ring" cx="60" cy="70" r="50" stroke="url(#goldRing)" strokeWidth="0.7" strokeDasharray="3 5" />
                <path
                  className="spiral-trace"
                  d="M60 28 C55 42, 74 44, 60 54 C44 64, 82 68, 58 80 C36 92, 92 98, 42 112 C56 116, 74 116, 86 112"
                  stroke="url(#goldTrace)"
                  strokeWidth="1.5"
                  strokeLinecap="round"
                />
                <path
                  className="loader-star-rays"
                  d="M60 8 L63.1 18.6 L73.8 18.6 L65.2 25 L68.4 35.4 L60 29.1 L51.6 35.4 L54.8 25 L46.2 18.6 L56.9 18.6 Z"
                  fill="url(#goldStar)"
                />
                <path d="M60 2 V40 M41 21 H79" stroke="#fff3d2" strokeWidth="0.75" strokeLinecap="round" opacity="0.58" />
                <circle className="loader-mote m1" cx="44" cy="64" r="1.9" fill="#ffe6b2" />
                <circle className="loader-mote m2" cx="76" cy="76" r="1.7" fill="#bfe9d8" />
                <circle className="loader-mote m3" cx="48" cy="96" r="2.1" fill="#ffcf9e" />
                <circle className="loader-mote m4" cx="74" cy="104" r="1.6" fill="#ffe6b2" />
                <defs>
                  <linearGradient id="goldStar" x1="46" y1="8" x2="74" y2="36" gradientUnits="userSpaceOnUse">
                    <stop stopColor="#fff8e3" />
                    <stop offset="0.55" stopColor="#f5cc7d" />
                    <stop offset="1" stopColor="#c98b3d" />
                  </linearGradient>
                  <linearGradient id="goldTrace" x1="60" y1="28" x2="60" y2="116" gradientUnits="userSpaceOnUse">
                    <stop stopColor="#fff2cf" />
                    <stop offset="0.5" stopColor="#e7be72" stopOpacity="0.88" />
                    <stop offset="1" stopColor="#86d6b6" stopOpacity="0.45" />
                  </linearGradient>
                  <linearGradient id="goldRing" x1="10" y1="20" x2="110" y2="120" gradientUnits="userSpaceOnUse">
                    <stop stopColor="#ffe5ad" stopOpacity="0.5" />
                    <stop offset="0.5" stopColor="#9ed7cd" stopOpacity="0.22" />
                    <stop offset="1" stopColor="#ffe5ad" stopOpacity="0.48" />
                  </linearGradient>
                </defs>
              </svg>
            </div>
            <h1 className="loader-title">雪夜圣诞树</h1>
            <p className="loader-copy">正在汇聚星尘，布置冬夜…</p>
            <div className="loader-bar" aria-hidden="true">
              <span />
            </div>
          </div>
        </div>
      )}

      {status === "unavailable" && (
        <div className="status-overlay" role="status">
          <div className="status-card">
            <svg className="status-star" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
              <path d="M12 2l2.6 6.1 6.6.6-5 4.3 1.5 6.5L12 16l-5.7 3.5L7.8 13 2.8 8.7l6.6-.6L12 2Z" />
            </svg>
            <h2>三维场景未能显示</h2>
            <p>请确认浏览器已启用 WebGL 图形加速后重试。</p>
            <button type="button" className="light-button" onClick={() => window.location.reload()}>
              重新载入
            </button>
          </div>
        </div>
      )}
    </main>
  );
}
