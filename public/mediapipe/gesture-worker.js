/* eslint-disable no-undef */
// Dedicated off-thread Web Worker for MediaPipe 21-point palm-only HandLandmarker.
// Runs TFLite WASM inference off the main thread and off Three.js's GPU queue so 3D stays 60fps.

let landmarker = null;
let lastTs = 0;

self.onmessage = async (event) => {
  const msg = event.data;
  if (!msg || !msg.type) return;

  if (msg.type === "init") {
    try {
      const origin = msg.origin;
      if (!self.Vision) {
        importScripts(`${origin}/mediapipe/wasm/vision_bundle.js`);
      }
      const { FilesetResolver, HandLandmarker } = self.Vision;
      const vision = await FilesetResolver.forVisionTasks(`${origin}/mediapipe/wasm`);
      const modelAssetPath = `${origin}/mediapipe/hand_landmarker.task`;
      const baseConfig = {
        runningMode: "VIDEO",
        numHands: 1,
        minHandDetectionConfidence: 0.72,
        minHandPresenceConfidence: 0.72,
        minTrackingConfidence: 0.65,
      };

      // Prefer CPU WASM SIMD inside the dedicated worker thread so Three.js owns 100% of the GPU
      // with zero WebGL context contention; fall back to GPU delegate if needed.
      try {
        landmarker = await HandLandmarker.createFromOptions(vision, {
          ...baseConfig,
          baseOptions: { modelAssetPath, delegate: "CPU" },
        });
      } catch {
        landmarker = await HandLandmarker.createFromOptions(vision, {
          ...baseConfig,
          baseOptions: { modelAssetPath, delegate: "GPU" },
        });
      }
      lastTs = 0;
      self.postMessage({ type: "ready" });
    } catch (err) {
      self.postMessage({ type: "error", message: String(err && err.message ? err.message : err) });
    }
    return;
  }

  if (msg.type === "frame") {
    const bitmap = msg.bitmap;
    if (!landmarker || !bitmap) {
      if (bitmap && typeof bitmap.close === "function") bitmap.close();
      self.postMessage({ type: "result", hand: null, score: 0 });
      return;
    }
    try {
      const ts = Math.max(lastTs + 1, Math.round(msg.ts || performance.now()));
      lastTs = ts;
      const res = landmarker.detectForVideo(bitmap, ts);
      const raw = res && res.landmarks && res.landmarks[0];
      const score = (res && res.handedness && res.handedness[0] && res.handedness[0][0] && res.handedness[0][0].score) ?? 1;
      if (raw && raw.length >= 21) {
        // Pack 21 (x, y) coordinates into a compact Float32Array (168 bytes) for minimal IPC overhead.
        const packed = new Float32Array(42);
        for (let i = 0; i < 21; i++) {
          packed[i * 2] = raw[i].x;
          packed[i * 2 + 1] = raw[i].y;
        }
        self.postMessage({ type: "result", hand: packed, score }, [packed.buffer]);
      } else {
        self.postMessage({ type: "result", hand: null, score: 0 });
      }
    } catch {
      self.postMessage({ type: "result", hand: null, score: 0 });
    } finally {
      if (typeof bitmap.close === "function") bitmap.close();
    }
    return;
  }

  if (msg.type === "close") {
    if (landmarker) {
      try {
        landmarker.close();
      } catch {
        // ignore close errors
      }
      landmarker = null;
    }
    self.close();
  }
};
