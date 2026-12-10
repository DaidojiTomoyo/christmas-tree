"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { createScene, LightState } from "./scene/scene";
import {
  DEFAULT_BACKGROUND,
  DEFAULT_LIGHT_PALETTE,
  DEFAULT_LIGHT_PATTERN,
  type Background,
  type LightPalette,
  type LightPattern,
  type TreeForm,
} from "./scene/settings";
import SceneOptions from "./scene-options";

const REPO_URL = "https://github.com/DaidojiTomoyo/christmas-tree";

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
  const quietTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const fireworkPulseTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const [status, setStatus] = useState<"loading" | "ready" | "unavailable">("loading");
  const [showLoader, setShowLoader] = useState(true);
  const [light, setLight] = useState<LightState>("dark");
  const [form, setForm] = useState<TreeForm>("fir");
  const [palette, setPalette] = useState<LightPalette>(DEFAULT_LIGHT_PALETTE);
  const [pattern, setPattern] = useState<LightPattern>(DEFAULT_LIGHT_PATTERN);
  const [background, setBackground] = useState<Background>(DEFAULT_BACKGROUND);
  const [renderedBackground, setRenderedBackground] = useState<Background>(DEFAULT_BACKGROUND);
  const [assembling, setAssembling] = useState(true);
  const [spinning, setSpinning] = useState(false);
  const [immersive, setImmersive] = useState(false);
  const [hudQuiet, setHudQuiet] = useState(false);
  const [fireworkBursting, setFireworkBursting] = useState(false);

  const lit = light === "lit" || light === "lighting";
  const showGreeting = light === "lit" && !assembling;
  const switchingBackground = background !== renderedBackground;

  const wakeHud = useCallback(() => {
    setHudQuiet(false);
    clearTimeout(quietTimer.current);
    quietTimer.current = setTimeout(() => setHudQuiet(true), 4200);
  }, []);

  const triggerFirework = useCallback(() => {
    scene.current?.launchFirework();
    setFireworkBursting(true);
    clearTimeout(fireworkPulseTimer.current);
    fireworkPulseTimer.current = setTimeout(() => setFireworkBursting(false), 520);
  }, []);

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
        onPattern: setPattern,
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
      clearTimeout(quietTimer.current);
      clearTimeout(fireworkPulseTimer.current);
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

  // Immersive auto-quiet HUD: gently dims into whisper mode when idle, wakes immediately on movement.
  useEffect(() => {
    if (status !== "ready") return;
    const onActivity = () => wakeHud();
    quietTimer.current = setTimeout(() => setHudQuiet(true), 5200);
    window.addEventListener("pointermove", onActivity, { passive: true });
    window.addEventListener("pointerdown", onActivity, { passive: true });
    window.addEventListener("keydown", onActivity);
    return () => {
      clearTimeout(quietTimer.current);
      window.removeEventListener("pointermove", onActivity);
      window.removeEventListener("pointerdown", onActivity);
      window.removeEventListener("keydown", onActivity);
    };
  }, [status, wakeHud]);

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
      } else if (event.key === "f" || event.key === "F") {
        triggerFirework();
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
  }, [status, immersive, triggerFirework]);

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
      data-quiet={hudQuiet}
      aria-label="雪夜圣诞树"
    >
      <canvas
        ref={canvas}
        className="woodland"
        data-background={renderedBackground}
        aria-busy={status === "loading" || switchingBackground}
        tabIndex={status === "ready" ? 0 : -1}
        role="group"
        aria-label="可旋转的三维圣诞树。拖动或按方向键环绕查看，点击洒下星尘，滚轮缩放，按 F 绽放烟花。"
        aria-keyshortcuts="ArrowLeft ArrowRight ArrowUp ArrowDown Space F"
      />

      <div className="ambient-vignette" aria-hidden="true" />

      {status === "ready" && (
        <>
          <aside className={`corner-meta${immersive ? " is-hidden" : ""}${hudQuiet ? " is-quiet" : ""}`} aria-label="源码与传播声明">
            <div className="corner-pill">
              <a
                className="corner-link"
                href={REPO_URL}
                target="_blank"
                rel="noopener noreferrer"
                aria-label="查看 GitHub 开源源码"
                title="GitHub 源码"
              >
                <svg className="corner-icon" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
                  <path d="M8 0.5a7.5 7.5 0 0 0-2.37 14.62c.38.07.52-.16.52-.36v-1.28c-2.1.46-2.55-.9-2.55-.9-.34-.88-.84-1.11-.84-1.11-.69-.47.05-.46.05-.46.76.05 1.16.78 1.16.78.68 1.16 1.78.83 2.21.63.07-.49.26-.83.48-1.02-1.68-.19-3.44-.84-3.44-3.74 0-.83.3-1.5.78-2.03-.08-.19-.34-.96.07-2 0 0 .64-.2 2.08.78a7.2 7.2 0 0 1 3.78 0c1.44-.98 2.08-.78 2.08-.78.41 1.04.15 1.81.07 2 .49.53.78 1.2.78 2.03 0 2.91-1.77 3.55-3.45 3.73.27.24.51.7.51 1.41v2.09c0 .2.14.44.52.36A7.5 7.5 0 0 0 8 .5Z" />
                </svg>
                <span>源码</span>
              </a>
              <span className="corner-sep" aria-hidden="true" />
              <button
                type="button"
                className="corner-link"
                popoverTarget="legal-menu"
                aria-label="查看传播与免责声明"
                title="传播与免责声明"
              >
                <svg className="corner-icon" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <circle cx="8" cy="8" r="6.2" />
                  <path d="M8 7.2v3.6" />
                  <circle cx="8" cy="4.8" r=".7" fill="currentColor" stroke="none" />
                </svg>
                <span>声明</span>
              </button>
            </div>

            <section className="paper-panel legal-panel" id="legal-menu" popover="auto" aria-labelledby="legal-heading">
              <header className="panel-header">
                <h2 id="legal-heading">开源与传播声明</h2>
                <button
                  type="button"
                  className="panel-close"
                  aria-label="关闭开源与传播声明"
                  popoverTarget="legal-menu"
                  popoverTargetAction="hide"
                >
                  <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" aria-hidden="true">
                    <path d="M4 4l8 8M12 4l-8 8" />
                  </svg>
                </button>
              </header>
              <div className="panel-body legal-body">
                <div className="legal-block">
                  <h3>自由使用与传播（MIT 协议）</h3>
                  <p>本项目源码基于 MIT License 开源，欢迎自由使用、修改、二创与分享传播；转发或二次分发时请保留原版权声明（Copyright © 2026 DaidojiTomoyo）与许可及免责条款。</p>
                </div>
                <div className="legal-block">
                  <h3>免责声明（AS IS）</h3>
                  <p>本项目完全按「现状」提供，不作任何明示或暗示担保。因访问、使用、传播、修改或自行部署本项目产生的任何直接或间接后果与法律责任，均由使用者及传播者自行承担，原作者不承担任何责任。</p>
                </div>
                <div className="legal-block">
                  <h3>观景安全与隐私统计</h3>
                  <p>页面含 WebGL 实时渲染、闪烁灯效与烟花闪光，对闪烁光敏感者请开启系统「减弱动态效果」；本站不收集个人身份信息，线上版托管于 Cloudflare 并通过 Cloudflare Web Analytics 进行无 Cookie 匿名访问与性能统计。</p>
                </div>
                <div className="legal-links">
                  <a href={REPO_URL} target="_blank" rel="noopener noreferrer">GitHub 源码 ↗</a>
                  <a href={`${REPO_URL}/blob/main/LEGAL.md`} target="_blank" rel="noopener noreferrer">完整法律声明 ↗</a>
                  <a href={`${REPO_URL}/blob/main/LICENSE`} target="_blank" rel="noopener noreferrer">MIT 协议 ↗</a>
                </div>
              </div>
            </section>
          </aside>

          <footer className={`scene-panel${immersive ? " is-hidden" : ""}${hudQuiet ? " is-quiet" : ""}`}>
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
                      <span className="hint-desktop">拖动拂动星尘 · 滚轮缩放 · 空格点灯 · F 放烟花</span>
                      <span className="hint-mobile">轻触洒星尘 · 左右拖动环视</span>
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
                pattern={pattern}
                switchingBackground={switchingBackground}
                onForm={value => scene.current?.setForm(value)}
                onBackground={value => {
                  setBackground(value);
                  scene.current?.setBackground(value);
                }}
                onPalette={value => scene.current?.setLightPalette(value)}
                onPattern={value => scene.current?.setLightPattern(value)}
                onMagic={value => scene.current?.setMagic(value)}
                onLaunchFirework={triggerFirework}
                onSnow={value => scene.current?.setSnow(value)}
                onClearSnow={() => scene.current?.clearSnow()}
              />

              <span className="dock-divider" aria-hidden="true" />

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
                  className={`orb-button firework-btn${fireworkBursting ? " is-bursting" : ""}`}
                  aria-label="绽放烟花"
                  data-tip="放烟花 (F)"
                  title="绽放烟花 (F)"
                  onClick={triggerFirework}
                >
                  <svg className="icon" viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" aria-hidden="true">
                    <path d="M9 2v3.1M9 12.9V16M2 9h3.1M12.9 9H16M4.1 4.1l2.1 2.1M11.8 11.8l2.1 2.1M13.9 4.1l-2.1 2.1M6.2 11.8l-2.1 2.1" />
                    <circle cx="9" cy="9" r="1.4" fill="currentColor" stroke="none" />
                  </svg>
                </button>

                <button
                  type="button"
                  className="orb-button"
                  aria-label="自动旋转"
                  aria-pressed={spinning}
                  data-tip={spinning ? "暂停旋转" : "自动旋转"}
                  title={spinning ? "暂停自动旋转" : "开启自动旋转"}
                  onClick={() => scene.current?.toggleSpin()}
                >
                  {spinning ? (
                    <svg className="icon" viewBox="0 0 18 18" fill="currentColor" aria-hidden="true">
                      <rect x="4.8" y="3.8" width="2.8" height="10.4" rx="1.2" />
                      <rect x="10.4" y="3.8" width="2.8" height="10.4" rx="1.2" />
                    </svg>
                  ) : (
                    <svg className="icon" viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <path d="M14.7 10.6c-.7 2.2-3 3.7-5.7 3.7-3.4 0-6.2-2.2-6.2-5S5.6 4.3 9 4.3c2.4 0 4.5 1.1 5.5 2.8" />
                      <path d="M14.8 4.4v3h-3" />
                    </svg>
                  )}
                </button>

                <button
                  type="button"
                  className="orb-button"
                  aria-label="重播成树动画"
                  data-tip="重播 (R)"
                  title="重播成树动画 (R)"
                  onClick={() => scene.current?.replay()}
                >
                  <svg className="icon" viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M3.8 9a5.2 5.2 0 1 0 1.4-3.6L3.3 7.2" />
                    <path d="M3.2 3.9v3.4h3.4" />
                  </svg>
                </button>

                <button
                  type="button"
                  className="orb-button"
                  aria-label="隐藏控制栏"
                  data-tip="纯享观景 (H)"
                  title="沉浸纯享 (H)"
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
              onClick={() => {
                setImmersive(false);
                wakeHud();
              }}
            >
              <svg className="icon" viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M3.5 11.2 9 5.8l5.5 5.4" />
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
