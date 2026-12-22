"use client";

import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import type { createScene, LightState, PhotoCardInfo } from "./scene/scene";
import {
  DEFAULT_BACKGROUND,
  DEFAULT_LIGHT_PALETTE,
  DEFAULT_LIGHT_PATTERN,
  DEFAULT_MAGIC,
  type Background,
  type LightPalette,
  type LightPattern,
  type MagicSettings,
  type TreeForm,
} from "./scene/settings";
import { MUSIC_TRACKS, WinterMusicEngine, type MusicTrackId } from "./scene/music-engine";
import { WinterGestureEngine, type GestureMode } from "./scene/gesture-engine";
import SceneOptions, { getPlaceLabel } from "./scene-options";
import OpeningCurtain from "./components/opening-curtain";
import PostcardStudio from "./components/postcard-studio";

const REPO_URL = "https://github.com/DaidojiTomoyo/christmas-tree";
const HOME_URL = "https://dewletter.com";
const SCENERY_URL = "https://scenery.dewletter.com";
const GUIDE_DISMISSED_KEY = "christmas-tree:welcome-guide-v2-dismissed";

const SCENERY_SPOTS = [
  "杭州 · 西湖",
  "宁波 · 东钱湖",
  "北京 · 颐和园",
] as const;

const WISH_PRESETS = [
  "平安喜乐，万事胜意",
  "愿今冬有人共看雪",
  "星河常明，所愿皆成",
  "岁岁常欢愉，年年皆胜意",
] as const;

export default function Home() {
  const canvas = useRef<HTMLCanvasElement>(null);
  const scene = useRef<ReturnType<typeof createScene> | null>(null);
  const music = useRef<WinterMusicEngine | null>(null);
  const gestureEngine = useRef<WinterGestureEngine | null>(null);
  const gestureVideoRef = useRef<HTMLVideoElement>(null);
  const gestureCanvasRef = useRef<HTMLCanvasElement>(null);
  const audioFileInputRef = useRef<HTMLInputElement>(null);
  const lightboxPhotoInputRef = useRef<HTMLInputElement>(null);

  const quietTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const hudQuietRef = useRef(false);
  const lastWakeRef = useRef(0);
  const triggerFireworkRef = useRef<() => void>(() => {});
  const triggerSantaRef = useRef<() => void>(() => {});
  const fireworkPulseTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const wishToastTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const leaveTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const hideLoaderTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const enteredManually = useRef(false);
  const guideShownRef = useRef(false);

  const [status, setStatus] = useState<"loading" | "ready" | "unavailable">("loading");
  const [showLoader, setShowLoader] = useState(true);
  const [loaderLeaving, setLoaderLeaving] = useState(false);

  const [light, setLight] = useState<LightState>("dark");
  const [form, setForm] = useState<TreeForm>("fir");
  const [palette, setPalette] = useState<LightPalette>(DEFAULT_LIGHT_PALETTE);
  const [pattern, setPattern] = useState<LightPattern>(DEFAULT_LIGHT_PATTERN);
  const [magic, setMagic] = useState<MagicSettings>(DEFAULT_MAGIC);
  const [background, setBackground] = useState<Background>(DEFAULT_BACKGROUND);
  const [renderedBackground, setRenderedBackground] = useState<Background>(DEFAULT_BACKGROUND);
  const [assembling, setAssembling] = useState(true);
  const [spinning, setSpinning] = useState(false);
  const [immersive, setImmersive] = useState(false);
  const [hudQuiet, setHudQuiet] = useState(false);
  const [fireworkBursting, setFireworkBursting] = useState(false);

  // Music Box + Custom Local Audio state
  const [musicPlaying, setMusicPlaying] = useState(false);
  const [track, setTrack] = useState<MusicTrackId>("silent-night");
  const [customTrackTitle, setCustomTrackTitle] = useState<string | null>(null);
  const [volume, setVolume] = useState(0.72);
  const [sfxEnabled, setSfxEnabled] = useState(true);

  // Wishes & Multi-Template Postcard Studio state
  const [wishInput, setWishInput] = useState("");
  const [wishBanner, setWishBanner] = useState<string | null>(null);
  const [wishCount, setWishCount] = useState(0);
  const [greetingTitle, setGreetingTitle] = useState("圣诞快乐");
  const [greetingSub, setGreetingSub] = useState("愿你今夜有光，也有暖意。");
  const [studioOpen, setStudioOpen] = useState(false);

  // 3D Photo Wall Lightbox state
  const [userPhotoCount, setUserPhotoCount] = useState(0);
  const [activePhoto, setActivePhoto] = useState<PhotoCardInfo | null>(null);

  // Mobile-only gentle big-screen experience tip (dismissible & auto-hides cleanly)
  const [deviceTipDismissed, setDeviceTipDismissed] = useState(false);

  // Welcome popup explaining open-source customization/deployment & pointing to top-right source entry
  const [guideOpen, setGuideOpen] = useState(false);

  // Webcam Gesture Engine state
  const [gestureActive, setGestureActive] = useState(false);
  const [gestureMode, setGestureMode] = useState<GestureMode>("idle");
  const [gestureHint, setGestureHint] = useState("伸出手掌开始隔空互动");
  const [gestureStatusNote, setGestureStatusNote] = useState<string | null>(null);

  const lit = light === "lit" || light === "lighting";
  const showGreeting = light === "lit" && !assembling;
  const switchingBackground = background !== renderedBackground;
  const currentTrackTitle =
    track === "custom" && customTrackTitle
      ? customTrackTitle
      : (MUSIC_TRACKS.find(item => item.id === track) ?? MUSIC_TRACKS[0]).title;
  const currentTrackSubtitle =
    track === "custom"
      ? "本地音频实时声光同步"
      : (MUSIC_TRACKS.find(item => item.id === track) ?? MUSIC_TRACKS[0]).subtitle;

  const wakeHud = useCallback(() => {
    const now = performance.now();
    if (!hudQuietRef.current && now - lastWakeRef.current < 450) return;
    lastWakeRef.current = now;
    if (hudQuietRef.current) {
      hudQuietRef.current = false;
      setHudQuiet(false);
    }
    clearTimeout(quietTimer.current);
    quietTimer.current = setTimeout(() => {
      hudQuietRef.current = true;
      setHudQuiet(true);
    }, 4500);
  }, []);

  const ensureMusicEngine = useCallback(() => {
    if (!music.current) {
      music.current = new WinterMusicEngine();
    }
    return music.current;
  }, []);

  const updateMagic = useCallback((next: MagicSettings) => {
    if (next.fireworksShow) {
      const engine = ensureMusicEngine();
      engine.setVolume(volume);
      engine.setSfxEnabled(sfxEnabled);
      engine.unlock();
    }
    setMagic(next);
    scene.current?.setMagic(next);
  }, [ensureMusicEngine, sfxEnabled, volume]);

  const dismissLoader = useCallback(() => {
    clearTimeout(leaveTimer.current);
    clearTimeout(hideLoaderTimer.current);
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    setLoaderLeaving(true);
    hideLoaderTimer.current = setTimeout(() => setShowLoader(false), reduced ? 80 : 780);
  }, []);

  const handleEnterWithMusic = useCallback(() => {
    enteredManually.current = true;
    const engine = ensureMusicEngine();
    engine.setVolume(volume);
    engine.setSfxEnabled(sfxEnabled);
    if (engine.start(track)) {
      setMusicPlaying(true);
    }
    if (status === "ready") {
      dismissLoader();
    }
  }, [dismissLoader, ensureMusicEngine, sfxEnabled, status, track, volume]);

  const toggleMusic = useCallback(() => {
    const engine = ensureMusicEngine();
    engine.setVolume(volume);
    engine.setSfxEnabled(sfxEnabled);
    const next = engine.toggle();
    setMusicPlaying(next);
    wakeHud();
  }, [ensureMusicEngine, sfxEnabled, volume, wakeHud]);

  const selectTrack = useCallback((nextTrack: MusicTrackId) => {
    setTrack(nextTrack);
    const engine = ensureMusicEngine();
    engine.setVolume(volume);
    engine.setSfxEnabled(sfxEnabled);
    engine.setTrack(nextTrack);
    if (!engine.isPlaying()) {
      if (engine.start(nextTrack)) setMusicPlaying(true);
    }
  }, [ensureMusicEngine, sfxEnabled, volume]);

  const handleUploadAudio = useCallback((file: File) => {
    const engine = ensureMusicEngine();
    engine.setVolume(volume);
    engine.setSfxEnabled(sfxEnabled);
    const name = engine.loadCustomAudio(file);
    if (name) {
      setCustomTrackTitle(name);
      setTrack("custom");
      setMusicPlaying(true);
      wakeHud();
    }
  }, [ensureMusicEngine, sfxEnabled, volume, wakeHud]);

  const updateVolume = useCallback((nextVolume: number) => {
    setVolume(nextVolume);
    music.current?.setVolume(nextVolume);
  }, []);

  const toggleSfx = useCallback(() => {
    setSfxEnabled(prev => {
      const next = !prev;
      music.current?.setSfxEnabled(next);
      return next;
    });
  }, []);

  const triggerFirework = useCallback(() => {
    const engine = ensureMusicEngine();
    engine.setVolume(volume);
    engine.setSfxEnabled(sfxEnabled);
    engine.unlock();
    scene.current?.launchFirework();
    setFireworkBursting(true);
    clearTimeout(fireworkPulseTimer.current);
    fireworkPulseTimer.current = setTimeout(() => setFireworkBursting(false), 520);
  }, [ensureMusicEngine, sfxEnabled, volume]);

  useEffect(() => {
    triggerFireworkRef.current = triggerFirework;
  }, [triggerFirework]);

  const triggerSanta = useCallback(() => {
    const engine = ensureMusicEngine();
    engine.setVolume(volume);
    engine.setSfxEnabled(sfxEnabled);
    engine.unlock();
    scene.current?.summonSanta();
  }, [ensureMusicEngine, sfxEnabled, volume]);

  useEffect(() => {
    triggerSantaRef.current = triggerSanta;
  }, [triggerSanta]);

  const handleForm = useCallback((value: TreeForm) => scene.current?.setForm(value), []);
  const handleBackground = useCallback((value: Background) => {
    setBackground(value);
    scene.current?.setBackground(value);
  }, []);
  const handlePalette = useCallback((value: LightPalette) => scene.current?.setLightPalette(value), []);
  const handlePattern = useCallback((value: LightPattern) => scene.current?.setLightPattern(value), []);
  const handleSnow = useCallback((value: import("./scene/settings").SnowSettings) => scene.current?.setSnow(value), []);
  const handleClearSnow = useCallback(() => scene.current?.clearSnow(), []);

  const handleLaunchWish = useCallback((customText?: string) => {
    const text = (customText ?? wishInput).trim() || WISH_PRESETS[wishCount % WISH_PRESETS.length];
    const engine = ensureMusicEngine();
    engine.setVolume(volume);
    engine.setSfxEnabled(sfxEnabled);
    engine.unlock();
    scene.current?.launchWish();
    engine.playWishChime();
    setWishCount(c => c + 1);
    setWishBanner(text);
    if (!customText) setWishInput("");
    clearTimeout(wishToastTimer.current);
    wishToastTimer.current = setTimeout(() => setWishBanner(null), 4600);
  }, [ensureMusicEngine, sfxEnabled, volume, wishCount, wishInput]);

  const handleUploadPhotos = useCallback(async (files: FileList) => {
    const added = await scene.current?.addUserPhotos(files);
    if (added && added > 0) {
      setUserPhotoCount(c => Math.min(12, c + added));
      setMagic(prev => {
        const next = { ...prev, photoWall: true };
        scene.current?.setMagic(next);
        return next;
      });
    }
  }, []);

  const handleResetPhotos = useCallback(() => {
    scene.current?.resetPhotos();
    setUserPhotoCount(0);
    setActivePhoto(null);
  }, []);

  const stopGesture = useCallback(() => {
    gestureEngine.current?.stop();
    gestureEngine.current = null;
    setGestureActive(false);
    setGestureMode("idle");
    setGestureStatusNote(null);
  }, []);

  const toggleGesture = useCallback(() => {
    if (gestureActive) {
      stopGesture();
      return;
    }
    const engine = ensureMusicEngine();
    engine.setVolume(volume);
    engine.setSfxEnabled(sfxEnabled);
    engine.unlock();
    setGestureActive(true);
    setGestureMode("loading");
    setGestureStatusNote("正在启动摄像头…");
  }, [ensureMusicEngine, gestureActive, sfxEnabled, stopGesture, volume]);

  // Boot the Off-Thread Gesture Engine & activate camera-aware GPU DPR budget when gestureActive mounts the PIP
  useEffect(() => {
    scene.current?.setCameraMode(gestureActive);
    if (!gestureActive) return;
    const videoEl = gestureVideoRef.current;
    const overlayEl = gestureCanvasRef.current;
    if (!videoEl || !overlayEl) return;

    const engine = new WinterGestureEngine({
      onMode(mode, message) {
        setGestureMode(mode);
        if (message) setGestureStatusNote(message);
      },
      onLabel(label) {
        setGestureHint(label);
      },
      onCommand(cmd) {
        if (cmd.type === "rotate") {
          scene.current?.rotateByGesture(cmd.deltaAngle, cmd.screenX, cmd.screenY);
        } else if (cmd.type === "firework") {
          triggerFireworkRef.current();
        } else if (cmd.type === "santa") {
          triggerSantaRef.current();
        } else if (cmd.type === "disperse") {
          if (!cmd.active) setActivePhoto(null);
          setMagic(prev => {
            if (prev.dispersed === cmd.active) return prev;
            const next = { ...prev, dispersed: cmd.active, photoWall: cmd.active ? true : prev.photoWall };
            scene.current?.setMagic(next);
            return next;
          });
        } else if (cmd.type === "pinchPhoto") {
          const card = scene.current?.selectFrontPhoto();
          if (card) setActivePhoto(card);
        }
      },
    });
    gestureEngine.current = engine;
    void engine.start(videoEl, overlayEl);

    return () => {
      engine.stop();
      if (gestureEngine.current === engine) gestureEngine.current = null;
      scene.current?.setCameraMode(false);
    };
  }, [gestureActive]);

  const navigatePhoto = useCallback((dir: -1 | 1) => {
    const cards = scene.current?.getAllPhotos();
    if (!cards?.length || !activePhoto) return;
    const nextIdx = (activePhoto.index + dir + cards.length) % cards.length;
    setActivePhoto(cards[nextIdx]);
  }, [activePhoto]);

  useEffect(() => {
    let active = true;
    const engine = ensureMusicEngine();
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
        onFireworkLaunch: panX => engine.playFireworkLaunch(panX),
        onFireworkDetonate: (panX, crackle) => engine.playFireworkBurst(panX, crackle),
        onFireworkCrossette: panX => engine.playCrossettePop(panX),
        onLightToggle: isLit => engine.playLightUpChime(isLit),
        onPhotoSelect: card => setActivePhoto(card),
        onSantaFlight: (direction, duration) => engine.playSleighBells(direction, duration),
        sampleAudio: dt => engine.sample(dt),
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
      clearTimeout(wishToastTimer.current);
      clearTimeout(leaveTimer.current);
      clearTimeout(hideLoaderTimer.current);
      gestureEngine.current?.stop();
      gestureEngine.current = null;
      scene.current?.dispose();
      scene.current = null;
      music.current?.dispose();
      music.current = null;
    };
  }, [ensureMusicEngine]);

  useEffect(() => {
    if (status !== "ready") return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (enteredManually.current || reduced) {
      leaveTimer.current = setTimeout(() => dismissLoader(), reduced ? 40 : 60);
    } else {
      leaveTimer.current = setTimeout(() => dismissLoader(), 1450);
    }
    return () => clearTimeout(leaveTimer.current);
  }, [status, dismissLoader]);

  // Show open-source customization & top-right source guide popup once after curtain clears
  useEffect(() => {
    if (status !== "ready" || showLoader || guideShownRef.current) return;
    try {
      if (window.localStorage.getItem(GUIDE_DISMISSED_KEY) === "1") {
        guideShownRef.current = true;
        return;
      }
    } catch {
      // Ignore storage access errors in restricted browsing modes
    }
    const timer = setTimeout(() => {
      guideShownRef.current = true;
      setGuideOpen(true);
    }, 320);
    return () => clearTimeout(timer);
  }, [status, showLoader]);

  // Auto-hide mobile big-screen tip cleanly after 9s once curtain and guide popup have dismissed
  useEffect(() => {
    if (status !== "ready" || showLoader || guideOpen || deviceTipDismissed) return;
    const timer = setTimeout(() => setDeviceTipDismissed(true), 9000);
    return () => clearTimeout(timer);
  }, [status, showLoader, guideOpen, deviceTipDismissed]);

  useEffect(() => {
    if (status !== "ready") return;
    const onActivity = () => wakeHud();
    quietTimer.current = setTimeout(() => {
      hudQuietRef.current = true;
      setHudQuiet(true);
    }, 5600);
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
      if (guideOpen) {
        if (event.key === "Escape") setGuideOpen(false);
        return;
      }
      if (studioOpen) return;
      if (activePhoto) {
        if (event.key === "Escape") setActivePhoto(null);
        else if (event.key === "ArrowLeft") navigatePhoto(-1);
        else if (event.key === "ArrowRight") navigatePhoto(1);
        return;
      }
      const target = event.target as HTMLElement | null;
      const typing = target?.closest("input, select, textarea, [contenteditable]");
      const buttonOrLink = target?.closest("button, a");
      if (event.key === "Escape" && immersive) {
        setImmersive(false);
        return;
      }
      if (typing) return;
      if (event.key === " ") {
        if (buttonOrLink) return;
        event.preventDefault();
        scene.current?.toggleLights();
      } else if (event.key === "f" || event.key === "F") {
        triggerFirework();
      } else if (event.key === "s" || event.key === "S") {
        triggerSanta();
      } else if (event.key === "m" || event.key === "M") {
        toggleMusic();
      } else if (event.key === "d" || event.key === "D") {
        setMagic(prev => {
          const next = { ...prev, dispersed: !prev.dispersed };
          scene.current?.setMagic(next);
          return next;
        });
      } else if (event.key === "p" || event.key === "P") {
        setMagic(prev => {
          const next = { ...prev, photoWall: !prev.photoWall };
          scene.current?.setMagic(next);
          return next;
        });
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
  }, [status, immersive, guideOpen, studioOpen, activePhoto, navigatePhoto, triggerFirework, triggerSanta, toggleMusic]);

  const dismissGuideForever = useCallback(() => {
    try {
      window.localStorage.setItem(GUIDE_DISMISSED_KEY, "1");
    } catch {
      // Ignore storage access errors in restricted browsing modes
    }
    setGuideOpen(false);
  }, []);

  const openPostcardStudio = useCallback(() => {
    const wishMenu = document.getElementById("wish-menu") as (HTMLElement & { hidePopover?: () => void }) | null;
    wishMenu?.hidePopover?.();
    setStudioOpen(true);
  }, []);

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
      data-music={musicPlaying}
      aria-label="雪夜圣诞树"
    >
      <canvas
        ref={canvas}
        className="woodland"
        data-background={renderedBackground}
        aria-busy={status === "loading" || switchingBackground}
        tabIndex={status === "ready" ? 0 : -1}
        role="group"
        aria-label="可旋转的三维圣诞树。拖动或按方向键环绕查看，点击照片放大或洒下星尘，滚轮缩放，空格点灯，M 音乐，D 星海散开，P 照片墙，F 烟花，S 召唤圣诞雪橇。"
        aria-keyshortcuts="ArrowLeft ArrowRight ArrowUp ArrowDown Space F M D P"
      />

      <div className="ambient-vignette" aria-hidden="true" />

      {status === "ready" && (
        <>
          {/* Top-left official parent brand (dewletter.com), Now-Playing pill & mobile big-screen tip */}
          <aside className={`top-left-meta${immersive ? " is-hidden" : ""}${hudQuiet ? " is-quiet" : ""}`} aria-label="主站入口与播放状态">
            <div className="top-left-row">
              <a
                className="brand-pill"
                href={HOME_URL}
                target="_blank"
                rel="noopener noreferrer"
                aria-label="访问个人主页 dewletter.com"
                title="Daidoji Tomoyo 个人主页 · dewletter.com"
              >
                <span className="brand-mark" aria-hidden="true">D</span>
                <span className="brand-name-full">dewletter.com</span>
                <span className="brand-name-short">dewletter</span>
              </a>

              {musicPlaying && (
                <button
                  type="button"
                  className="now-playing-pill"
                  popoverTarget="music-menu"
                  aria-label={`正在播放 ${currentTrackTitle}，点击打开音乐盒`}
                >
                  <span className="eq-bars is-active" aria-hidden="true">
                    <i /><i /><i />
                  </span>
                  <span className="now-playing-title">{currentTrackTitle}</span>
                </button>
              )}
            </div>

            {/* Mobile-only gentle big-screen tip (hidden on iPad & Desktop via CSS) */}
            {!showLoader && !guideOpen && !deviceTipDismissed && !wishBanner && !gestureActive && !musicPlaying && (
              <div className="device-tip-pill" role="note" aria-label="在 iPad 或电脑上体验效果更佳">
                <span className="device-tip-spark" aria-hidden="true">✦</span>
                <span className="device-tip-text">iPad / 电脑体验更佳</span>
                <button
                  type="button"
                  className="device-tip-close"
                  aria-label="关闭提示"
                  onClick={() => setDeviceTipDismissed(true)}
                >
                  ×
                </button>
              </div>
            )}
          </aside>

          {/* Compact floating corner PIP webcam card when Gesture Control is active */}
          {gestureActive && (
            <aside className="gesture-pip" aria-label="隔空手势摄像头预览">
              <div className="gesture-pip-top">
                <span className={`gesture-dot mode-${gestureMode}`} aria-hidden="true" />
                <span className="gesture-mode-label">
                  {gestureMode === "ai" ? "AI 手掌识别" : gestureMode === "error" ? "手势未开启" : "模型加载中…"}
                </span>
                <button type="button" className="gesture-close" aria-label="关闭隔空手势" onClick={stopGesture}>×</button>
              </div>
              <div className="gesture-video-box">
                <video ref={gestureVideoRef} className="gesture-video" playsInline muted />
                <canvas ref={gestureCanvasRef} className="gesture-overlay" width={160} height={120} />
              </div>
              <p className="gesture-caption">
                {gestureMode === "error"
                  ? (gestureStatusNote ?? "请允许摄像头权限")
                  : gestureMode === "loading"
                    ? (gestureStatusNote ?? "正在加载本地手掌 AI 模型…")
                    : gestureHint}
              </p>
              {gestureMode === "ai" && (
                <ul className="gesture-guide" aria-label="AI 手势列表">
                  <li><span>🖐️ 张开五指停住</span><em>星海散开</em></li>
                  <li><span>✊ 握紧拳头</span><em>聚拢成树</em></li>
                  <li><span>✌️ 比耶手势</span><em>绽放礼花</em></li>
                  <li><span>👍 竖起拇指</span><em>召唤雪橇</em></li>
                  <li><span>👌 拇指食指捏合</span><em>放大照片</em></li>
                  <li><span>👋 手掌左右移</span><em>旋转撒星</em></li>
                </ul>
              )}
            </aside>
          )}

          {/* Poetic floating wish sky banner */}
          {wishBanner && (
            <div className="wish-banner" role="status" aria-live="polite">
              <span className="wish-spark" aria-hidden="true">✦</span>
              <span>许愿星灯已升空 · 「{wishBanner}」</span>
              <span className="wish-spark" aria-hidden="true">✦</span>
            </div>
          )}

          <aside className={`corner-meta${immersive ? " is-hidden" : ""}${hudQuiet ? " is-quiet" : ""}${guideOpen ? " is-spotlight" : ""}`} aria-label="姊妹作品、源码与传播声明">
            <div className="corner-pill">
              <a
                className="corner-link corner-scenery-link"
                href={SCENERY_URL}
                target="_blank"
                rel="noopener noreferrer"
                aria-label="访问姊妹作品：景录 · 三维山水漫游志"
                title="姊妹作品：景录 · 三维山水漫游志（西湖 / 东钱湖 / 颐和园）"
              >
                <svg className="corner-icon" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.35" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M1.8 11.2 5.8 5l3 4.2 1.9-2.4 3.5 4.4" />
                  <path d="M1.8 13.4c2.2-.85 4-.85 6.2 0s4 .85 6.2 0" />
                </svg>
                <span>景录</span>
              </a>
              <span className="corner-sep" aria-hidden="true" />
              <a
                className="corner-link corner-source-link"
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

            {guideOpen && (
              <div className="corner-spotlight-tag" aria-hidden="true">
                <span>↑ 景录与源码入口在这里</span>
              </div>
            )}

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
                  <p>页面含 WebGL 实时渲染、闪烁灯效、烟花闪光与前端 Web Audio 音乐合成，对闪烁光敏感者请开启系统「减弱动态效果」；本地上传的照片、音频及摄像头手势均仅在您的浏览器本地内存中处理，永不上传服务器；线上版托管于 Cloudflare 并通过 Cloudflare Web Analytics 进行无 Cookie 匿名访问与性能统计。</p>
                </div>
                <a
                  className="legal-home-card"
                  href={HOME_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  <span>
                    <strong>个人主页 · dewletter.com</strong>
                    <small>Daidoji Tomoyo 主站 · 收录雪夜圣诞树、景录等三维作品</small>
                  </span>
                  <span className="legal-home-arrow" aria-hidden="true">↗</span>
                </a>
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
                    <h1>{greetingTitle || "圣诞快乐"}</h1>
                    <p className="greeting-sub">
                      <span className="rule-line" aria-hidden="true" />
                      <span className="spark-glyph" aria-hidden="true">✦</span>
                      <span>{greetingSub || "愿你今夜有光，也有暖意。"}</span>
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
                      <span className="hint-desktop">拖动环视 · 空格点灯 · M 音乐 · D 星海散开 · P 照片墙 · F 烟花 · S 雪橇</span>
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
                magic={magic}
                gestureActive={gestureActive}
                userPhotoCount={userPhotoCount}
                switchingBackground={switchingBackground}
                onForm={handleForm}
                onBackground={handleBackground}
                onPalette={handlePalette}
                onPattern={handlePattern}
                onMagic={updateMagic}
                onToggleGesture={toggleGesture}
                onUploadPhotos={handleUploadPhotos}
                onResetPhotos={handleResetPhotos}
                onLaunchFirework={triggerFirework}
                onSummonSanta={triggerSanta}
                onSnow={handleSnow}
                onClearSnow={handleClearSnow}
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

                {/* Music Box popover trigger */}
                <div className="orb-popover-host">
                  <button
                    type="button"
                    className={`orb-button music-orb${musicPlaying ? " is-playing" : ""}`}
                    aria-label="冬夜音乐盒"
                    aria-pressed={musicPlaying}
                    data-tip={musicPlaying ? `音乐 · ${currentTrackTitle} (M)` : "冬夜音乐盒 (M)"}
                    title="冬夜音乐盒 (M 开关音乐)"
                    popoverTarget="music-menu"
                    style={{ anchorName: "--anchor-music-menu" } as CSSProperties}
                  >
                    {musicPlaying ? (
                      <span className="eq-bars is-active" aria-hidden="true">
                        <i /><i /><i />
                      </span>
                    ) : (
                      <svg className="icon" viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                        <path d="M7.2 13.4V4.5l7.4-1.6v8.5" />
                        <circle cx="5.2" cy="13.6" r="2.1" fill="currentColor" stroke="none" />
                        <circle cx="12.6" cy="11.6" r="2.1" fill="currentColor" stroke="none" />
                      </svg>
                    )}
                  </button>

                  <section
                    className="paper-panel panel-music-menu"
                    id="music-menu"
                    popover="auto"
                    aria-labelledby="music-heading"
                    style={{ positionAnchor: "--anchor-music-menu" } as CSSProperties}
                  >
                    <header className="panel-header">
                      <h2 id="music-heading">冬夜音乐盒</h2>
                      <button
                        type="button"
                        className="panel-close"
                        aria-label="关闭冬夜音乐盒"
                        popoverTarget="music-menu"
                        popoverTargetAction="hide"
                      >
                        <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" aria-hidden="true">
                          <path d="M4 4l8 8M12 4l-8 8" />
                        </svg>
                      </button>
                    </header>
                    <div className="panel-body music-body">
                      <div className="music-hero">
                        <div className="music-hero-copy">
                          <span className={`eq-bars${musicPlaying ? " is-active" : ""}`} aria-hidden="true">
                            <i /><i /><i />
                          </span>
                          <div>
                            <strong>{currentTrackTitle}</strong>
                            <small>{musicPlaying ? `${currentTrackSubtitle} · 声光同步` : "温润毛毡钢琴合成 · 支持导入本地 MP3"}</small>
                          </div>
                        </div>
                        <button
                          type="button"
                          className={`music-play-btn${musicPlaying ? " is-active" : ""}`}
                          onClick={toggleMusic}
                        >
                          {musicPlaying ? "暂停" : "播放"}
                        </button>
                      </div>

                      <div className="track-list" role="radiogroup" aria-label="选择圣诞曲目">
                        {customTrackTitle && (
                          <label className="menu-choice">
                            <input
                              type="radio"
                              name="music-track"
                              value="custom"
                              checked={track === "custom"}
                              onChange={() => selectTrack("custom")}
                            />
                            <span>
                              <i className={`track-glyph${track === "custom" && musicPlaying ? " is-playing" : ""}`} aria-hidden="true">♫</i>
                              <span className="choice-copy">
                                <strong>{customTrackTitle}</strong>
                                <small>本地导入音频 · 原声声光律动</small>
                              </span>
                              <svg className="check-mark" viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                                <path d="M2.6 7.4 5.5 10.2 11.4 4" />
                              </svg>
                            </span>
                          </label>
                        )}
                        {MUSIC_TRACKS.map(item => (
                          <label className="menu-choice" key={item.id}>
                            <input
                              type="radio"
                              name="music-track"
                              value={item.id}
                              checked={track === item.id}
                              onChange={() => selectTrack(item.id)}
                            />
                            <span>
                              <i className={`track-glyph${track === item.id && musicPlaying ? " is-playing" : ""}`} aria-hidden="true">♪</i>
                              <span className="choice-copy">
                                <strong>{item.title}</strong>
                                <small>{item.subtitle}</small>
                              </span>
                              <svg className="check-mark" viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                                <path d="M2.6 7.4 5.5 10.2 11.4 4" />
                              </svg>
                            </span>
                          </label>
                        ))}
                      </div>

                      <input
                        ref={audioFileInputRef}
                        type="file"
                        accept="audio/*"
                        hidden
                        onChange={e => {
                          const f = e.currentTarget.files?.[0];
                          if (f) {
                            handleUploadAudio(f);
                            e.currentTarget.value = "";
                          }
                        }}
                      />
                      <button type="button" className="audio-import-btn" onClick={() => audioFileInputRef.current?.click()}>
                        + 导入本地音乐（MP3 / M4A / WAV）
                      </button>

                      <div className="sliders music-sliders">
                        <div className="slider-row">
                          <label htmlFor="music-volume">音乐音量</label>
                          <input
                            type="range"
                            id="music-volume"
                            min={0}
                            max={1}
                            step={0.05}
                            value={volume}
                            style={{ "--level": `${volume * 100}%` } as CSSProperties}
                            aria-valuetext={`${Math.round(volume * 100)}%`}
                            onChange={e => updateVolume(e.currentTarget.valueAsNumber)}
                          />
                          <output htmlFor="music-volume" aria-hidden="true">{Math.round(volume * 100)}%</output>
                        </div>
                      </div>

                      <button
                        type="button"
                        role="switch"
                        aria-checked={sfxEnabled}
                        className="toggle-row"
                        onClick={toggleSfx}
                      >
                        <span className="toggle-copy">
                          <strong>互动音效</strong>
                          <small>点灯竖琴、远空烟花爆响与许愿铃音</small>
                        </span>
                        <span className="switch-track" aria-hidden="true"><i /></span>
                      </button>
                    </div>
                  </section>
                </div>

                {/* Wishing Lantern & Multi-Template Postcard Studio trigger */}
                <div className="orb-popover-host">
                  <button
                    type="button"
                    className="orb-button wish-orb"
                    aria-label="许愿星灯与明信片"
                    data-tip="许愿 · 明信片工坊"
                    title="放飞许愿星灯与定制圣诞明信片"
                    popoverTarget="wish-menu"
                    style={{ anchorName: "--anchor-wish-menu" } as CSSProperties}
                  >
                    <svg className="icon" viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="1.45" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <path d="M5.4 6.2c0-2 1.6-3.4 3.6-3.4s3.6 1.4 3.6 3.4l-.8 5.8a1.2 1.2 0 0 1-1.2 1H7.4a1.2 1.2 0 0 1-1.2-1l-.8-5.8Z" />
                      <path d="M6.8 13h4.4M9 13v2.5M9 7.2v2.4" />
                    </svg>
                  </button>

                  <section
                    className="paper-panel panel-wish-menu"
                    id="wish-menu"
                    popover="auto"
                    aria-labelledby="wish-heading"
                    style={{ positionAnchor: "--anchor-wish-menu" } as CSSProperties}
                  >
                    <header className="panel-header">
                      <h2 id="wish-heading">许愿星灯与明信片</h2>
                      <button
                        type="button"
                        className="panel-close"
                        aria-label="关闭许愿星灯与明信片"
                        popoverTarget="wish-menu"
                        popoverTargetAction="hide"
                      >
                        <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" aria-hidden="true">
                          <path d="M4 4l8 8M12 4l-8 8" />
                        </svg>
                      </button>
                    </header>
                    <div className="panel-body wish-body">
                      <div className="wish-section">
                        <label className="field-label" htmlFor="wish-input">写下今夜心愿，放飞 3D 许愿星灯</label>
                        <div className="wish-input-row">
                          <input
                            id="wish-input"
                            type="text"
                            maxLength={32}
                            placeholder="例如：愿今冬平安顺遂…"
                            value={wishInput}
                            onChange={e => setWishInput(e.currentTarget.value)}
                            onKeyDown={e => {
                              if (e.key === "Enter") {
                                e.preventDefault();
                                handleLaunchWish();
                              }
                            }}
                          />
                          <button type="button" className="wish-send-btn" onClick={() => handleLaunchWish()}>
                            放飞
                          </button>
                        </div>
                        <div className="wish-chips">
                          {WISH_PRESETS.map(preset => (
                            <button
                              type="button"
                              key={preset}
                              className="wish-chip"
                              onClick={() => handleLaunchWish(preset)}
                            >
                              ✦ {preset}
                            </button>
                          ))}
                        </div>
                      </div>

                      <div className="wish-divider" />

                      <div className="wish-section">
                        <span className="field-label">多模板圣诞明信片工坊</span>
                        <div className="card-inputs">
                          <input
                            type="text"
                            maxLength={14}
                            aria-label="主标题祝福"
                            placeholder="主标题（如：圣诞快乐）"
                            value={greetingTitle}
                            onChange={e => setGreetingTitle(e.currentTarget.value)}
                          />
                          <input
                            type="text"
                            maxLength={28}
                            aria-label="副标题祝福语"
                            placeholder="副标题祝福语"
                            value={greetingSub}
                            onChange={e => setGreetingSub(e.currentTarget.value)}
                          />
                        </div>
                        <button type="button" className="postcard-btn" onClick={openPostcardStudio}>
                          <svg className="icon" viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                            <rect x="2.2" y="3.8" width="13.6" height="10.4" rx="2" />
                            <circle cx="9" cy="9" r="2.4" />
                            <path d="M5.6 3.8 6.8 2.4h4.4l1.2 1.4" />
                          </svg>
                          <span>打开明信片工坊（4 款画风 · 实时预览）</span>
                        </button>
                      </div>
                    </div>
                  </section>
                </div>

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

          {/* Welcome Popup: open-source customization notice + sister project "景录" showcase */}
          {guideOpen && (
            <div
              className="guide-backdrop"
              role="dialog"
              aria-modal="true"
              aria-labelledby="guide-heading"
              onClick={() => setGuideOpen(false)}
            >
              <div className="guide-modal" onClick={e => e.stopPropagation()}>
                <header className="guide-header">
                  <div className="guide-title-wrap">
                    <span className="guide-eyebrow">
                      <span aria-hidden="true">✦</span>
                      <span>DEWLETTER.COM</span>
                    </span>
                    <h2 id="guide-heading">欢迎来到雪夜圣诞树</h2>
                  </div>
                  <button
                    type="button"
                    className="panel-close"
                    aria-label="关闭提示"
                    onClick={() => setGuideOpen(false)}
                  >
                    <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" aria-hidden="true">
                      <path d="M4 4l8 8M12 4l-8 8" />
                    </svg>
                  </button>
                </header>

                <div className="guide-body">
                  <p>
                    当前页面为纯前端开源演示，修改与本地上传仅在本次浏览时临时生效。如需保存状态、替换照片与配乐或定制专属版本分享给他人，可点击<strong>右上角「源码」</strong>获取代码自行修改并部署。
                  </p>

                  <a
                    className="guide-sister-card"
                    href={SCENERY_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    <div className="guide-sister-top">
                      <span className="guide-sister-kicker">同系列作品 · 3D 实景漫游</span>
                      <span className="guide-sister-cta">前往漫游 ↗</span>
                    </div>
                    <div className="guide-sister-title">
                      <svg className="guide-sister-icon" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.35" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                        <path d="M1.8 11.2 5.8 5l3 4.2 1.9-2.4 3.5 4.4" />
                        <path d="M1.8 13.4c2.2-.85 4-.85 6.2 0s4 .85 6.2 0" />
                      </svg>
                      <strong>景录 · 三维山水漫游志</strong>
                    </div>
                    <p className="guide-sister-desc">
                      赏完冬夜圣诞树，不妨步入江南湖山与古建园林——可步行、可泛舟的实景三维山水图录。
                    </p>
                    <div className="guide-scenery-tags" aria-label="收录景区">
                      {SCENERY_SPOTS.map(spot => (
                        <span className="guide-scenery-tag" key={spot}>{spot}</span>
                      ))}
                    </div>
                  </a>
                </div>

                <div className="guide-actions">
                  <a
                    className="guide-repo-btn"
                    href={REPO_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    <svg className="corner-icon" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
                      <path d="M8 0.5a7.5 7.5 0 0 0-2.37 14.62c.38.07.52-.16.52-.36v-1.28c-2.1.46-2.55-.9-2.55-.9-.34-.88-.84-1.11-.84-1.11-.69-.47.05-.46.05-.46.76.05 1.16.78 1.16.78.68 1.16 1.78.83 2.21.63.07-.49.26-.83.48-1.02-1.68-.19-3.44-.84-3.44-3.74 0-.83.3-1.5.78-2.03-.08-.19-.34-.96.07-2 0 0 .64-.2 2.08.78a7.2 7.2 0 0 1 3.78 0c1.44-.98 2.08-.78 2.08-.78.41 1.04.15 1.81.07 2 .49.53.78 1.2.78 2.03 0 2.91-1.77 3.55-3.45 3.73.27.24.51.7.51 1.41v2.09c0 .2.14.44.52.36A7.5 7.5 0 0 0 8 .5Z" />
                    </svg>
                    <span>查看源码 ↗</span>
                  </a>
                  <button
                    type="button"
                    className="guide-confirm-btn"
                    onClick={() => setGuideOpen(false)}
                  >
                    我知道了
                  </button>
                </div>

                <div className="guide-footer">
                  <a
                    className="guide-home-link"
                    href={HOME_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    <span className="guide-brand-mark" aria-hidden="true">D</span>
                    <span>个人主页 · dewletter.com ↗</span>
                  </a>
                  <button type="button" className="guide-never-btn" onClick={dismissGuideForever}>
                    不再提示
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Multi-Template Interactive Postcard Studio Modal */}
          {studioOpen && (
            <PostcardStudio
              open
              sceneName={getPlaceLabel(background)}
              initialTitle={greetingTitle}
              initialSubtitle={greetingSub}
              initialWish={wishBanner ?? wishInput}
              onCaptureFrame={() => scene.current?.captureFrame() ?? null}
              onTitleChange={setGreetingTitle}
              onSubtitleChange={setGreetingSub}
              onClose={() => setStudioOpen(false)}
            />
          )}

          {/* Interactive 3D Polaroid Photo Memory Lightbox */}
          {activePhoto && (
            <div className="lightbox-backdrop" role="dialog" aria-modal="true" aria-label={activePhoto.title} onClick={() => setActivePhoto(null)}>
              <div className="lightbox-card" onClick={e => e.stopPropagation()}>
                <button type="button" className="lightbox-nav prev" aria-label="上一张" onClick={() => navigatePhoto(-1)}>‹</button>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img className="lightbox-img" src={activePhoto.dataUrl} alt={activePhoto.title} />
                <button type="button" className="lightbox-nav next" aria-label="下一张" onClick={() => navigatePhoto(1)}>›</button>
                <div className="lightbox-bar">
                  <span>{activePhoto.title} · #{activePhoto.index + 1}</span>
                  <div className="lightbox-actions">
                    <input
                      ref={lightboxPhotoInputRef}
                      type="file"
                      accept="image/*"
                      multiple
                      hidden
                      onChange={e => {
                        if (e.currentTarget.files?.length) {
                          void handleUploadPhotos(e.currentTarget.files);
                          e.currentTarget.value = "";
                        }
                      }}
                    />
                    <button type="button" className="mini-action-btn" onClick={() => lightboxPhotoInputRef.current?.click()}>
                      + 换上我的照片
                    </button>
                    <button type="button" className="mini-action-ghost" onClick={() => setActivePhoto(null)}>
                      关闭
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}
        </>
      )}

      {showLoader && status !== "unavailable" && (
        <OpeningCurtain
          ready={status === "ready"}
          leaving={loaderLeaving}
          onEnterWithMusic={handleEnterWithMusic}
        />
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
