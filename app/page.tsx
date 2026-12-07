"use client";

import { useEffect, useRef, useState } from "react";
import type { createScene, LightState } from "./scene/scene";
import { DEFAULT_BACKGROUND, type Background, type TreeForm } from "./scene/settings";
import SceneOptions from "./scene-options";

export default function Home() {
  const canvas = useRef<HTMLCanvasElement>(null);
  const scene = useRef<ReturnType<typeof createScene> | null>(null);
  const [status, setStatus] = useState<"loading" | "ready" | "unavailable">("loading");
  const [light, setLight] = useState<LightState>("dark");
  const [form, setForm] = useState<TreeForm>("fir");
  const [background, setBackground] = useState<Background>(DEFAULT_BACKGROUND);
  const [renderedBackground, setRenderedBackground] = useState<Background>(DEFAULT_BACKGROUND);
  const [assembling, setAssembling] = useState(true);
  const [spinning, setSpinning] = useState(false);
  const lit = light === "lit" || light === "lighting";
  const showGreeting = light === "lit" && !assembling;

  useEffect(() => {
    let active = true;
    import("./scene/scene").then(({ createScene }) => {
      if (!active || !canvas.current) return;
      scene.current = createScene(canvas.current, {
        onBackgroundApplied: setRenderedBackground,
        onBackgroundFailed: setBackground,
        onLight: setLight,
        onForm: setForm,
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

  return (
    <main className="night" data-status={status} data-light={light} data-form={form} data-background={background}
      data-assembling={assembling} aria-label="雪夜圣诞树">
      <canvas
        ref={canvas}
        className="woodland"
        data-background={renderedBackground}
        aria-busy={status === "loading" || background !== renderedBackground}
        tabIndex={status === "ready" ? 0 : -1}
        role="group"
        aria-label="可旋转的三维圣诞树。左右拖动或按左右方向键，环绕查看整棵树。"
        aria-keyshortcuts="ArrowLeft ArrowRight"
      />

      {status === "ready" ? (
        <footer className="scene-panel">
          <div className="stage-caption">
            <div className="greeting" aria-live="polite" aria-atomic="true">
              {showGreeting && <div><h1>圣诞快乐</h1><p>愿你今夜有光，也有暖意。</p></div>}
            </div>
            {!showGreeting && <p className="scene-hint">左右拖动，360° 环视</p>}
          </div>
          <div className="caption-strip" role="group" aria-label="圣诞树控制">
            <SceneOptions form={form} background={background}
              onForm={value => scene.current?.setForm(value)}
              onBackground={value => { setBackground(value); scene.current?.setBackground(value); }}
              onSnow={value => scene.current?.setSnow(value)}
              onClearSnow={() => scene.current?.clearSnow()} />
            <div className="playback" role="group" aria-label="场景操作">
              <button type="button" className="light-button" aria-label={lit ? "熄灯" : "点亮星星"} aria-pressed={lit}
                onClick={() => scene.current?.toggleLights()}>
                <i className="icon star-icon" aria-hidden="true" /><span>{lit ? "熄灯" : "点亮星星"}</span>
              </button>
              <button type="button" className="playback-button" aria-label="自动旋转" aria-pressed={spinning}
                title={spinning ? "暂停自动旋转" : "开启自动旋转"} onClick={() => scene.current?.toggleSpin()}>
                <i className={`icon ${spinning ? "pause-icon" : "rotate-icon"}`} aria-hidden="true" />
                <span>{spinning ? "暂停旋转" : "自动旋转"}</span>
              </button>
              <button type="button" className="playback-button" aria-label="重播成树动画" title="重播成树动画"
                onClick={() => scene.current?.replay()}>
                <i className="icon replay-icon" aria-hidden="true" /><span>重播</span>
              </button>
            </div>
          </div>
        </footer>
      ) : (
        <div className="status" role="status">
          {status === "loading" ? "正在布置圣诞树…" : (
            <>
              <p>三维场景未能显示。请确认浏览器已启用图形加速。</p>
              <button type="button" onClick={() => window.location.reload()}>重新载入</button>
            </>
          )}
        </div>
      )}
    </main>
  );
}
