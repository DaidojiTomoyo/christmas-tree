import type { HandLandmarker as HandLandmarkerType } from "@mediapipe/tasks-vision";

export type GestureMode = "idle" | "loading" | "ai" | "error";

export type GestureCommand =
  | { type: "rotate"; deltaAngle: number; screenX: number; screenY: number }
  | { type: "disperse"; active: boolean }
  | { type: "firework" }
  | { type: "santa" }
  | { type: "pinchPhoto" };

export type GestureCallbacks = {
  onMode: (mode: GestureMode, message?: string) => void;
  onLabel: (label: string) => void;
  onCommand: (cmd: GestureCommand) => void;
};

const HAND_CONNECTIONS: ReadonlyArray<[number, number]> = [
  [0, 1], [1, 2], [2, 3], [3, 4],
  [0, 5], [5, 6], [6, 7], [7, 8],
  [5, 9], [9, 10], [10, 11], [11, 12],
  [9, 13], [13, 14], [14, 15], [15, 16],
  [13, 17], [17, 18], [18, 19], [19, 20], [0, 17],
];

const FINGERTIPS = new Set([4, 8, 12, 16, 20]);
const IDLE_INTERVAL_MS = 125; // ~8fps while waiting for a hand to enter frame
const ACTIVE_INTERVAL_MS = 50; // ~20fps while actively tracking a hand
const MAX_DETECT_WIDTH = 256; // exceeds MediaPipe BlazePalm 192px & Landmark 224px inputs
const LOST_GRACE_MS = 320; // ride out single dropped frames instead of resetting gestures
const VOTE_WINDOW = 5;
const STILL_SPEED = .5; // normalised frame widths per second

type HandSign = "open" | "fist" | "victory" | "pinch" | "thumb" | "move";

// Hold time (ms) before a sign fires, whether the palm must be still, and the cooldown (s) afterwards.
const SIGN_RULES: Record<Exclude<HandSign, "move">, { hold: number; still: boolean; cooldown: number }> = {
  open: { hold: 420, still: true, cooldown: 1.0 },
  fist: { hold: 340, still: false, cooldown: 1.0 },
  victory: { hold: 300, still: false, cooldown: 1.4 },
  thumb: { hold: 450, still: true, cooldown: 3.0 },
  pinch: { hold: 340, still: false, cooldown: 1.6 },
};

const SIGN_LABELS: Record<HandSign, [string, string]> = {
  open: ["🖐️ 保持张开 · 星海散开", "🖐️ 星海已散开"],
  fist: ["✊ 握紧拳头 · 聚拢成树", "✊ 已聚拢成树"],
  victory: ["✌️ 比耶 · 绽放礼花", "✌️ 礼花已绽放"],
  thumb: ["👍 保持拇指 · 召唤雪橇", "👍 圣诞老人出发啦"],
  pinch: ["👌 捏合 · 聚焦记忆照片", "👌 已放大照片"],
  move: ["👋 手掌移动 · 隔空旋转撒星", "👋 手掌移动 · 隔空旋转撒星"],
};

// Compact packed landmark helpers (Float32Array of length 42: [x0, y0, x1, y1, ...])
function distPacked(lm: Float32Array, a: number, b: number) {
  return Math.hypot(lm[a * 2] - lm[b * 2], lm[a * 2 + 1] - lm[b * 2 + 1]);
}

// Reject degenerate or non-palm false positives using anatomical palm proportions.
function isPlausiblePalm(lm: Float32Array): boolean {
  if (lm.length < 42) return false;
  const palmSize = distPacked(lm, 0, 9);
  if (palmSize < 0.065 || palmSize > 0.58) return false;
  const knuckleSpan = distPacked(lm, 5, 17);
  if (knuckleSpan < palmSize * 0.22 || knuckleSpan > palmSize * 1.45) return false;
  return true;
}

// Classify ergonomic palm signs from 21 MediaPipe hand landmarks.
function classifyHand(lm: Float32Array): HandSign {
  const palmSize = Math.max(0.065, distPacked(lm, 0, 9));

  const extIndex = distPacked(lm, 0, 8) > distPacked(lm, 0, 6) * 1.15;
  const extMiddle = distPacked(lm, 0, 12) > distPacked(lm, 0, 10) * 1.15;
  const extRing = distPacked(lm, 0, 16) > distPacked(lm, 0, 14) * 1.13;
  const extPinky = distPacked(lm, 0, 20) > distPacked(lm, 0, 18) * 1.13;
  const extThumb =
    distPacked(lm, 4, 17) > distPacked(lm, 3, 17) * 1.07 &&
    distPacked(lm, 4, 5) > palmSize * 0.45;

  const pinchDist = distPacked(lm, 4, 8) / palmSize;
  if (pinchDist < 0.34 && (extMiddle || extRing)) return "pinch";

  const count = Number(extIndex) + Number(extMiddle) + Number(extRing) + Number(extPinky);
  // Four straight fingers read as an open palm even when the thumb is tucked.
  if (count >= 4) return "open";
  if (count === 0) {
    // Thumb clearly pointing up above the knuckles = thumbs-up; otherwise any closed hand is a fist.
    const thumbUp = extThumb
      && lm[4 * 2 + 1] < lm[3 * 2 + 1]
      && lm[4 * 2 + 1] < lm[5 * 2 + 1] - palmSize * 0.25;
    return thumbUp ? "thumb" : "fist";
  }
  if (extIndex && extMiddle && !extRing && !extPinky) return "victory";
  return "move";
}

export class WinterGestureEngine {
  private stream: MediaStream | null = null;
  private video: HTMLVideoElement | null = null;
  private overlayCanvas: HTMLCanvasElement | null = null;
  private overlayCtx: CanvasRenderingContext2D | null = null;
  private overlayDirty = false;

  // Off-thread Worker path (preferred: zero main-thread blocking & zero GPU contention with Three.js)
  private worker: Worker | null = null;
  private workerBusy = false;

  // Fallback main-thread MediaPipe path (only used if Worker / createImageBitmap is unavailable)
  private landmarker: HandLandmarkerType | null = null;
  private mainPacked = new Float32Array(42);

  private mode: GestureMode = "idle";
  private sessionId = 0;

  private timerId: number | null = null;
  private lastTick = 0;
  private lastVideoTime = -1;
  private lastTimestamp = 0;
  private hasActiveHand = false;

  private prevHandX: number | null = null;
  private lastLabel = "";
  // Smoothed palm centre & speed (normalised, mirrored) for jitter-free rotation and stillness checks.
  private smoothX: number | null = null;
  private smoothY = 0;
  private palmSpeed = 0;
  private lastSampleAt = 0;
  private lostSince: number | null = null;
  // Majority-vote sign stabiliser with millisecond hold timers.
  private signHistory: HandSign[] = [];
  private stableSign: HandSign | "" = "";
  private stableSince = 0;
  private signFired = false;
  private flashUntil = 0;
  private cooldowns: Record<Exclude<HandSign, "move">, number> = { open: 0, fist: 0, victory: 0, thumb: 0, pinch: 0 };

  constructor(private readonly callbacks: GestureCallbacks) {}

  private emitLabel(label: string) {
    if (label === this.lastLabel) return;
    this.lastLabel = label;
    this.callbacks.onLabel(label);
  }

  private initWorker(session: number): Promise<boolean> {
    return new Promise((resolve) => {
      if (typeof Worker === "undefined" || typeof createImageBitmap !== "function") {
        resolve(false);
        return;
      }
      let settled = false;
      const done = (ok: boolean) => {
        if (settled) return;
        settled = true;
        resolve(ok);
      };

      try {
        const worker = new Worker("/mediapipe/gesture-worker.js");
        const timeout = window.setTimeout(() => {
          worker.terminate();
          done(false);
        }, 12000);

        worker.onmessage = (event: MessageEvent<{ type: string; hand?: Float32Array | null; score?: number }>) => {
          if (session !== this.sessionId) {
            worker.terminate();
            return;
          }
          const data = event.data;
          if (!data) return;
          if (data.type === "ready") {
            window.clearTimeout(timeout);
            this.worker = worker;
            done(true);
            return;
          }
          if (data.type === "error") {
            window.clearTimeout(timeout);
            worker.terminate();
            done(false);
            return;
          }
          if (data.type === "result") {
            this.workerBusy = false;
            this.handleDetectionResult(data.hand ?? null, data.score ?? 0);
          }
        };

        worker.onerror = () => {
          window.clearTimeout(timeout);
          worker.terminate();
          if (this.worker === worker) this.worker = null;
          this.workerBusy = false;
          done(false);
        };

        worker.postMessage({ type: "init", origin: window.location.origin });
      } catch {
        done(false);
      }
    });
  }

  private async initMainThreadLandmarker(session: number): Promise<boolean> {
    const { FilesetResolver, HandLandmarker } = await import("@mediapipe/tasks-vision");
    if (session !== this.sessionId) return false;

    const origin = window.location.origin;
    const vision = await FilesetResolver.forVisionTasks(`${origin}/mediapipe/wasm`);
    if (session !== this.sessionId) return false;

    const modelAssetPath = `${origin}/mediapipe/hand_landmarker.task`;
    const baseConfig = {
      runningMode: "VIDEO" as const,
      numHands: 1,
      minHandDetectionConfidence: 0.72,
      minHandPresenceConfidence: 0.72,
      minTrackingConfidence: 0.65,
    };

    let landmarker: HandLandmarkerType;
    try {
      landmarker = await HandLandmarker.createFromOptions(vision, {
        ...baseConfig,
        baseOptions: { modelAssetPath, delegate: "GPU" },
      });
    } catch {
      landmarker = await HandLandmarker.createFromOptions(vision, {
        ...baseConfig,
        baseOptions: { modelAssetPath, delegate: "CPU" },
      });
    }

    if (session !== this.sessionId || !this.stream) {
      landmarker.close();
      return false;
    }
    this.landmarker = landmarker;
    return true;
  }

  async start(videoEl: HTMLVideoElement, overlayEl: HTMLCanvasElement): Promise<boolean> {
    this.stop();
    const session = ++this.sessionId;
    this.video = videoEl;
    this.overlayCanvas = overlayEl;
    this.overlayCtx = overlayEl.getContext("2d");
    this.setMode("loading", "正在开启摄像头…");

    if (!navigator.mediaDevices?.getUserMedia) {
      this.setMode("error", "当前浏览器不支持摄像头访问");
      return false;
    }

    try {
      // Compact 320x240 @ 15fps capture cuts video decode & memory bandwidth by ~70%
      // while remaining sharper than MediaPipe's internal 192x192 / 224x224 inputs.
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: "user",
          width: { ideal: 320, max: 480 },
          height: { ideal: 240, max: 360 },
          frameRate: { ideal: 20, max: 24 },
        },
        audio: false,
      });
      if (session !== this.sessionId) {
        for (const t of stream.getTracks()) t.stop();
        return false;
      }
      this.stream = stream;
      videoEl.srcObject = stream;
      await videoEl.play();
    } catch {
      if (session === this.sessionId) {
        this.setMode("error", "未获得摄像头权限，请在浏览器地址栏允许访问后重试");
      }
      return false;
    }

    if (session !== this.sessionId) return false;
    this.setMode("loading", "正在后台线程加载手掌 AI 模型…");

    try {
      let ready = await this.initWorker(session);
      if (!ready && session === this.sessionId) {
        ready = await this.initMainThreadLandmarker(session);
      }
      if (!ready || session !== this.sessionId || !this.stream) {
        if (session === this.sessionId) {
          this.stopMediaOnly();
          this.setMode("error", "手掌 AI 模型加载失败，请刷新页面后重试");
        }
        return false;
      }

      this.setMode("ai", "AI 手掌识别已就绪（独立线程 · 仅追踪手掌）");
      this.emitLabel("请将手掌伸入镜头中");
    } catch (err) {
      console.error("HandLandmarker 初始化失败", err);
      if (session === this.sessionId) {
        this.stopMediaOnly();
        this.setMode("error", "手掌 AI 模型加载失败，请刷新页面后重试");
      }
      return false;
    }

    this.lastTick = performance.now();
    this.lastVideoTime = -1;
    this.lastTimestamp = 0;
    this.hasActiveHand = false;
    this.scheduleNextTick(session, IDLE_INTERVAL_MS);
    return true;
  }

  private setMode(next: GestureMode, message?: string) {
    this.mode = next;
    this.callbacks.onMode(next, message);
  }

  private scheduleNextTick(session: number, delayMs: number) {
    if (session !== this.sessionId || this.mode !== "ai") return;
    if (this.timerId !== null) window.clearTimeout(this.timerId);
    this.timerId = window.setTimeout(() => {
      this.timerId = null;
      this.tick(session);
    }, delayMs);
  }

  private tick(session: number) {
    if (session !== this.sessionId || this.mode !== "ai") return;
    const now = performance.now();
    const dt = Math.min(0.3, Math.max(0.001, (now - this.lastTick) / 1000));
    this.lastTick = now;

    for (const key of Object.keys(this.cooldowns) as (keyof typeof this.cooldowns)[]) {
      if (this.cooldowns[key] > 0) this.cooldowns[key] -= dt;
    }

    const video = this.video;
    const nextDelay = this.hasActiveHand ? ACTIVE_INTERVAL_MS : IDLE_INTERVAL_MS;

    if (
      document.hidden ||
      !video ||
      video.readyState < 2 ||
      video.videoWidth === 0 ||
      video.videoHeight === 0 ||
      video.currentTime === this.lastVideoTime
    ) {
      this.scheduleNextTick(session, document.hidden ? 400 : nextDelay);
      return;
    }

    // Off-thread Worker inference with strict backpressure (never queue overlapping frames)
    if (this.worker) {
      if (!this.workerBusy) {
        this.lastVideoTime = video.currentTime;
        this.workerBusy = true;
        const vw = video.videoWidth;
        const vh = video.videoHeight;
        const downscale = Math.min(1, MAX_DETECT_WIDTH / vw);
        const rw = Math.max(64, Math.round(vw * downscale));
        const rh = Math.max(48, Math.round(vh * downscale));
        const ts = Math.max(this.lastTimestamp + 1, Math.round(now));
        this.lastTimestamp = ts;

        createImageBitmap(video, { resizeWidth: rw, resizeHeight: rh, resizeQuality: "low" })
          .then((bitmap) => {
            if (session !== this.sessionId || !this.worker) {
              bitmap.close();
              this.workerBusy = false;
              return;
            }
            this.worker.postMessage({ type: "frame", bitmap, ts }, [bitmap]);
          })
          .catch(() => {
            this.workerBusy = false;
          });
      }
      this.scheduleNextTick(session, nextDelay);
      return;
    }

    // Main-thread fallback inference
    if (this.landmarker) {
      this.lastVideoTime = video.currentTime;
      const ts = Math.max(this.lastTimestamp + 1, Math.round(now));
      this.lastTimestamp = ts;
      try {
        const res = this.landmarker.detectForVideo(video, ts);
        const raw = res?.landmarks?.[0];
        const score = res?.handedness?.[0]?.[0]?.score ?? 1;
        if (raw && raw.length >= 21) {
          for (let i = 0; i < 21; i++) {
            this.mainPacked[i * 2] = raw[i].x;
            this.mainPacked[i * 2 + 1] = raw[i].y;
          }
          this.handleDetectionResult(this.mainPacked, score);
        } else {
          this.handleDetectionResult(null, 0);
        }
      } catch {
        // Ignore transient video frame errors
      }
    }

    this.scheduleNextTick(session, this.hasActiveHand ? ACTIVE_INTERVAL_MS : IDLE_INTERVAL_MS);
  }

  private resetTracking() {
    this.hasActiveHand = false;
    this.prevHandX = null;
    this.smoothX = null;
    this.palmSpeed = 0;
    this.lostSince = null;
    this.signHistory = [];
    this.stableSign = "";
    this.signFired = false;
  }

  private handleDetectionResult(hand: Float32Array | null, score: number) {
    const video = this.video;
    const canvas = this.overlayCanvas;
    const ctx = this.overlayCtx;
    if (!video || !canvas || !ctx) return;
    const now = performance.now();

    if (!hand || score < 0.60 || !isPlausiblePalm(hand)) {
      // Brief dropouts keep the current sign and smoothing alive; only a sustained loss resets.
      if (this.lostSince === null) this.lostSince = now;
      if (now - this.lostSince < LOST_GRACE_MS && this.hasActiveHand) return;
      if (this.overlayDirty) {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        this.overlayDirty = false;
      }
      this.resetTracking();
      this.emitLabel("请将手掌伸入镜头中");
      return;
    }

    this.lostSince = null;
    this.hasActiveHand = true;
    const dt = Math.min(0.3, Math.max(0.016, (now - (this.lastSampleAt || now - 50)) / 1000));
    this.lastSampleAt = now;

    // Adaptive exponential smoothing of the palm centre: heavy when still (kills jitter),
    // light when moving fast (keeps latency low).
    const rawX = 1 - hand[9 * 2];
    const rawY = hand[9 * 2 + 1];
    if (this.smoothX === null) {
      this.smoothX = rawX;
      this.smoothY = rawY;
      this.palmSpeed = 0;
    } else {
      const rawSpeed = Math.hypot(rawX - this.smoothX, rawY - this.smoothY) / dt;
      this.palmSpeed = this.palmSpeed * 0.6 + rawSpeed * 0.4;
      const alpha = Math.min(0.8, Math.max(0.28, 0.28 + this.palmSpeed * 0.55));
      this.smoothX += (rawX - this.smoothX) * alpha;
      this.smoothY += (rawY - this.smoothY) * alpha;
    }

    // Majority vote over the last few frames so a single misread never flips the sign.
    const raw = classifyHand(hand);
    this.signHistory.push(raw);
    if (this.signHistory.length > VOTE_WINDOW) this.signHistory.shift();
    let candidate: HandSign | "" = this.stableSign;
    let best = 0;
    for (const sign of this.signHistory) {
      let votes = 0;
      for (const other of this.signHistory) if (other === sign) votes++;
      if (votes > best) {
        best = votes;
        if (votes >= 3) candidate = sign;
      }
    }
    if (candidate === "") candidate = raw;
    if (candidate !== this.stableSign) {
      this.stableSign = candidate;
      this.stableSince = now;
      this.signFired = false;
    }
    const sign = this.stableSign as HandSign;
    const moving = this.palmSpeed > STILL_SPEED;

    // Rotation follows the smoothed palm; static signs that need precision don't spin the tree.
    if (this.prevHandX !== null && sign !== "victory" && sign !== "pinch" && sign !== "thumb") {
      const dx = this.smoothX - this.prevHandX;
      if (Math.abs(dx) > 0.0025) {
        this.callbacks.onCommand({
          type: "rotate",
          deltaAngle: Math.max(-0.2, Math.min(0.2, dx)) * 3.4,
          screenX: this.smoothX,
          screenY: this.smoothY,
        });
      }
    }
    this.prevHandX = this.smoothX;

    let progress = 0;
    let label = SIGN_LABELS.move[0];
    if (sign !== "move") {
      const rule = SIGN_RULES[sign];
      // Signs that need a still palm restart their hold whenever the hand is swept around,
      // so waving an open hand rotates the tree instead of scattering it.
      if (rule.still && moving && !this.signFired) this.stableSince = now;
      progress = Math.min(1, (now - this.stableSince) / rule.hold);
      label = rule.still && moving && !this.signFired ? SIGN_LABELS.move[0] : SIGN_LABELS[sign][this.signFired ? 1 : 0];
      if (progress >= 1 && !this.signFired && this.cooldowns[sign] <= 0) {
        this.signFired = true;
        this.flashUntil = now + 480;
        this.cooldowns[sign] = rule.cooldown;
        if (sign === "open" || sign === "fist") this.cooldowns.open = this.cooldowns.fist = rule.cooldown;
        if (sign === "open") this.callbacks.onCommand({ type: "disperse", active: true });
        else if (sign === "fist") this.callbacks.onCommand({ type: "disperse", active: false });
        else if (sign === "victory") this.callbacks.onCommand({ type: "firework" });
        else if (sign === "thumb") this.callbacks.onCommand({ type: "santa" });
        else if (sign === "pinch") this.callbacks.onCommand({ type: "pinchPhoto" });
        label = SIGN_LABELS[sign][1];
      }
    }
    this.emitLabel(label);
    this.drawOverlay(hand, progress, sign !== "move" && !this.signFired && !(SIGN_RULES[sign as Exclude<HandSign, "move">]?.still && moving), now);
  }

  private drawOverlay(hand: Float32Array, progress: number, showProgress: boolean, now: number) {
    const video = this.video;
    const canvas = this.overlayCanvas;
    const ctx = this.overlayCtx;
    if (!video || !canvas || !ctx) return;
    const w = canvas.width;
    const h = canvas.height;
    const vw = video.videoWidth || w;
    const vh = video.videoHeight || h;
    const scale = Math.max(w / vw, h / vh);
    const drawnW = vw * scale;
    const drawnH = vh * scale;
    const ox = (w - drawnW) * 0.5;
    const oy = (h - drawnH) * 0.5;
    const mapX = (nx: number) => ox + (1 - nx) * drawnW;
    const mapY = (ny: number) => oy + ny * drawnH;

    // Mirrored champagne-gold 21-point palm skeleton on the PIP preview.
    ctx.clearRect(0, 0, w, h);
    this.overlayDirty = true;
    ctx.strokeStyle = "rgba(255, 226, 156, 0.82)";
    ctx.lineWidth = 1.5;
    ctx.lineCap = "round";
    ctx.beginPath();
    for (const [a, b] of HAND_CONNECTIONS) {
      ctx.moveTo(mapX(hand[a * 2]), mapY(hand[a * 2 + 1]));
      ctx.lineTo(mapX(hand[b * 2]), mapY(hand[b * 2 + 1]));
    }
    ctx.stroke();
    for (let i = 0; i < 21; i++) {
      const isTip = FINGERTIPS.has(i);
      ctx.fillStyle = isTip ? "#fff5d6" : "rgba(255, 224, 150, 0.9)";
      ctx.beginPath();
      ctx.arc(mapX(hand[i * 2]), mapY(hand[i * 2 + 1]), isTip ? 2.8 : 1.7, 0, Math.PI * 2);
      ctx.fill();
    }

    // Hold-to-confirm ring around the palm centre, then a soft burst when the sign fires.
    const cx = mapX(hand[9 * 2]);
    const cy = mapY(hand[9 * 2 + 1]);
    const radius = 13;
    if (showProgress && progress > 0.02) {
      ctx.lineWidth = 2.4;
      ctx.strokeStyle = "rgba(255, 244, 220, 0.22)";
      ctx.beginPath();
      ctx.arc(cx, cy, radius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = "rgba(255, 214, 128, 0.95)";
      ctx.beginPath();
      ctx.arc(cx, cy, radius, -Math.PI / 2, -Math.PI / 2 + progress * Math.PI * 2);
      ctx.stroke();
    }
    const flash = (this.flashUntil - now) / 480;
    if (flash > 0) {
      const r = radius + (1 - flash) * 14;
      const glow = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
      glow.addColorStop(0, `rgba(255, 236, 180, ${0.5 * flash})`);
      glow.addColorStop(1, "rgba(255, 214, 128, 0)");
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = `rgba(255, 226, 156, ${0.9 * flash})`;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  private stopMediaOnly() {
    if (this.stream) {
      for (const t of this.stream.getTracks()) t.stop();
      this.stream = null;
    }
    if (this.video) {
      this.video.srcObject = null;
    }
  }

  stop() {
    this.sessionId++;
    if (this.timerId !== null) {
      window.clearTimeout(this.timerId);
      this.timerId = null;
    }
    this.stopMediaOnly();
    this.video = null;
    this.overlayCanvas = null;
    this.overlayCtx = null;
    this.overlayDirty = false;
    if (this.worker) {
      try {
        this.worker.postMessage({ type: "close" });
      } catch {
        // ignore
      }
      this.worker.terminate();
      this.worker = null;
    }
    this.workerBusy = false;
    if (this.landmarker) {
      this.landmarker.close();
      this.landmarker = null;
    }
    this.resetTracking();
    this.lastLabel = "";
    this.flashUntil = 0;
    this.lastVideoTime = -1;
    this.lastTimestamp = 0;
    this.mode = "idle";
  }
}
