import * as THREE from "three";
import { TREE_LAYER } from "./background-dissolve";

const TAU = Math.PI * 2;
const CARD_COUNT = 12;

export type PhotoCardInfo = {
  index: number;
  title: string;
  caption: string;
  dataUrl: string;
  isUserPhoto: boolean;
};

type PresetArt = {
  title: string;
  caption: string;
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void;
};

// 8 bespoke procedural winter art memories so the 3D Photo Wall shines immediately with zero external assets.
const PRESET_ARTWORKS: ReadonlyArray<PresetArt> = [
  {
    title: "极夜初雪",
    caption: "AURORA WINTER · 2026",
    draw(ctx, w, h) {
      const sky = ctx.createLinearGradient(0, 0, 0, h);
      sky.addColorStop(0, "#081428");
      sky.addColorStop(0.55, "#0d3544");
      sky.addColorStop(1, "#182838");
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, w, h);

      // Emerald & violet aurora ribbon
      const aur = ctx.createLinearGradient(0, h * 0.12, w, h * 0.52);
      aur.addColorStop(0, "rgba(62, 236, 178, 0)");
      aur.addColorStop(0.35, "rgba(74, 240, 190, 0.65)");
      aur.addColorStop(0.68, "rgba(138, 92, 245, 0.52)");
      aur.addColorStop(1, "rgba(62, 236, 178, 0)");
      ctx.fillStyle = aur;
      ctx.beginPath();
      ctx.moveTo(0, h * 0.36);
      ctx.bezierCurveTo(w * 0.3, h * 0.14, w * 0.7, h * 0.48, w, h * 0.22);
      ctx.lineTo(w, h * 0.45);
      ctx.bezierCurveTo(w * 0.7, h * 0.66, w * 0.3, h * 0.32, 0, h * 0.56);
      ctx.closePath();
      ctx.fill();

      // Snow ridge + silhouette pines
      ctx.fillStyle = "#c8d9e8";
      ctx.beginPath();
      ctx.moveTo(0, h * 0.76);
      ctx.quadraticCurveTo(w * 0.5, h * 0.66, w, h * 0.78);
      ctx.lineTo(w, h);
      ctx.lineTo(0, h);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = "#0e2228";
      for (const [px, py, s] of [[0.18, 0.77, 1], [0.32, 0.74, 0.78], [0.76, 0.76, 1.1], [0.88, 0.79, 0.85]]) {
        const x = w * px, y = h * py;
        ctx.beginPath();
        ctx.moveTo(x, y - 78 * s);
        ctx.lineTo(x - 26 * s, y + 6);
        ctx.lineTo(x + 26 * s, y + 6);
        ctx.closePath();
        ctx.fill();
      }
      // Crescent moon & stars
      ctx.fillStyle = "#fff4d2";
      ctx.beginPath();
      ctx.arc(w * 0.78, h * 0.2, 16, 0, TAU);
      ctx.fill();
      ctx.fillStyle = "#091b30";
      ctx.beginPath();
      ctx.arc(w * 0.81, h * 0.18, 15, 0, TAU);
      ctx.fill();
    },
  },
  {
    title: "炉火暖夜",
    caption: "WARM HEARTH · COZY NIGHT",
    draw(ctx, w, h) {
      const bg = ctx.createRadialGradient(w * 0.5, h * 0.62, 16, w * 0.5, h * 0.5, w * 0.78);
      bg.addColorStop(0, "#ffbe6b");
      bg.addColorStop(0.38, "#a8442a");
      bg.addColorStop(0.75, "#3a1b1b");
      bg.addColorStop(1, "#180d0e");
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);

      // Warm bokeh lights
      for (let i = 0; i < 24; i++) {
        const x = ((i * 89) % 100) / 100 * w;
        const y = ((i * 53) % 72) / 100 * h;
        const r = 8 + (i % 5) * 7;
        ctx.fillStyle = i % 2 === 0 ? "rgba(255, 224, 152, 0.28)" : "rgba(255, 166, 98, 0.22)";
        ctx.beginPath();
        ctx.arc(x, y, r, 0, TAU);
        ctx.fill();
      }
      // Cozy mug silhouette + steam swirls
      ctx.fillStyle = "#2b1615";
      ctx.beginPath();
      ctx.roundRect(w * 0.34, h * 0.58, w * 0.32, h * 0.26, 16);
      ctx.fill();
      ctx.strokeStyle = "#2b1615";
      ctx.lineWidth = 10;
      ctx.beginPath();
      ctx.arc(w * 0.67, h * 0.71, 22, -Math.PI / 2, Math.PI / 2);
      ctx.stroke();

      ctx.strokeStyle = "rgba(255, 240, 214, 0.55)";
      ctx.lineWidth = 3;
      for (const sx of [0.43, 0.50, 0.57]) {
        ctx.beginPath();
        ctx.moveTo(w * sx, h * 0.54);
        ctx.bezierCurveTo(w * (sx - 0.04), h * 0.44, w * (sx + 0.05), h * 0.38, w * sx, h * 0.28);
        ctx.stroke();
      }
    },
  },
  {
    title: "雪夜星桥",
    caption: "MIDNIGHT EXPRESS · SNOW",
    draw(ctx, w, h) {
      const sky = ctx.createLinearGradient(0, 0, 0, h);
      sky.addColorStop(0, "#0b1428");
      sky.addColorStop(0.6, "#1f3454");
      sky.addColorStop(1, "#304868");
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, w, h);

      // Glowing full moon
      const moon = ctx.createRadialGradient(w * 0.28, h * 0.26, 6, w * 0.28, h * 0.26, 74);
      moon.addColorStop(0, "#fff8e0");
      moon.addColorStop(0.38, "rgba(255, 232, 178, 0.55)");
      moon.addColorStop(1, "rgba(255, 232, 178, 0)");
      ctx.fillStyle = moon;
      ctx.beginPath();
      ctx.arc(w * 0.28, h * 0.26, 74, 0, TAU);
      ctx.fill();

      // Viaduct arches
      ctx.fillStyle = "#121d2e";
      ctx.fillRect(0, h * 0.62, w, h * 0.38);
      ctx.fillStyle = "#233956";
      for (let i = 0; i < 4; i++) {
        ctx.beginPath();
        ctx.arc(w * (0.14 + i * 0.24), h * 0.86, 36, Math.PI, 0);
        ctx.lineTo(w * (0.14 + i * 0.24) + 36, h);
        ctx.lineTo(w * (0.14 + i * 0.24) - 36, h);
        ctx.fill();
      }
      // Golden illuminated winter train windows
      ctx.fillStyle = "#192234";
      ctx.fillRect(w * 0.08, h * 0.54, w * 0.84, 34);
      ctx.fillStyle = "#ffdb8a";
      for (let i = 0; i < 11; i++) {
        ctx.fillRect(w * 0.11 + i * 26, h * 0.565, 16, 14);
      }
    },
  },
  {
    title: "玫瑰礼花",
    caption: "ROSE FIREWORKS · NOËL",
    draw(ctx, w, h) {
      const sky = ctx.createLinearGradient(0, 0, 0, h);
      sky.addColorStop(0, "#140f24");
      sky.addColorStop(0.65, "#2b1c3a");
      sky.addColorStop(1, "#4c2842");
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, w, h);

      // Rose-gold & champagne firework bursts
      const bursts: ReadonlyArray<[number, number, number, string]> = [
        [0.36, 0.34, 72, "#ff8ab8"],
        [0.68, 0.44, 58, "#ffe094"],
        [0.54, 0.24, 42, "#a8e6ff"],
      ];
      for (const [bx, by, br, col] of bursts) {
        const cx = w * bx, cy = h * by;
        ctx.strokeStyle = col;
        ctx.lineWidth = 2;
        for (let k = 0; k < 24; k++) {
          const a = (k / 24) * TAU;
          const r2 = br * (0.65 + (k % 3) * 0.18);
          ctx.beginPath();
          ctx.moveTo(cx + Math.cos(a) * 10, cy + Math.sin(a) * 10);
          ctx.lineTo(cx + Math.cos(a) * r2, cy + Math.sin(a) * r2);
          ctx.stroke();
        }
      }
      // Roofline silhouette
      ctx.fillStyle = "#0e0c18";
      ctx.beginPath();
      ctx.moveTo(0, h);
      ctx.lineTo(0, h * 0.78);
      ctx.lineTo(w * 0.22, h * 0.68);
      ctx.lineTo(w * 0.44, h * 0.78);
      ctx.lineTo(w * 0.68, h * 0.66);
      ctx.lineTo(w, h * 0.78);
      ctx.lineTo(w, h);
      ctx.closePath();
      ctx.fill();
    },
  },
  {
    title: "天灯星河",
    caption: "WISH LANTERNS · SKY",
    draw(ctx, w, h) {
      const sky = ctx.createLinearGradient(0, 0, 0, h);
      sky.addColorStop(0, "#0a1020");
      sky.addColorStop(0.65, "#19253c");
      sky.addColorStop(1, "#352c38");
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, w, h);

      // Glowing drifting sky lanterns
      const pts = [[0.24, 0.56, 1], [0.46, 0.34, 1.25], [0.72, 0.46, 0.95], [0.60, 0.68, 0.8], [0.34, 0.22, 0.65], [0.80, 0.26, 0.6]];
      for (const [lx, ly, s] of pts) {
        const x = w * lx, y = h * ly;
        const glow = ctx.createRadialGradient(x, y, 2, x, y, 36 * s);
        glow.addColorStop(0, "rgba(255, 240, 186, 0.95)");
        glow.addColorStop(0.42, "rgba(255, 166, 78, 0.48)");
        glow.addColorStop(1, "rgba(255, 140, 62, 0)");
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(x, y, 36 * s, 0, TAU);
        ctx.fill();
        ctx.fillStyle = "#ffcb78";
        ctx.beginPath();
        ctx.roundRect(x - 8 * s, y - 11 * s, 16 * s, 21 * s, 4 * s);
        ctx.fill();
      }
    },
  },
  {
    title: "水晶冰湖",
    caption: "FROZEN MIRROR · ALPS",
    draw(ctx, w, h) {
      const sky = ctx.createLinearGradient(0, 0, 0, h);
      sky.addColorStop(0, "#0a1b33");
      sky.addColorStop(0.5, "#245478");
      sky.addColorStop(0.52, "#7ab4d6");
      sky.addColorStop(1, "#122b44");
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, w, h);

      // Alpine peak + reflection
      ctx.fillStyle = "#dcebf7";
      ctx.beginPath();
      ctx.moveTo(0, h * 0.52);
      ctx.lineTo(w * 0.28, h * 0.26);
      ctx.lineTo(w * 0.52, h * 0.44);
      ctx.lineTo(w * 0.74, h * 0.22);
      ctx.lineTo(w, h * 0.52);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = "rgba(200, 232, 250, 0.34)";
      ctx.beginPath();
      ctx.moveTo(0, h * 0.52);
      ctx.lineTo(w * 0.28, h * 0.78);
      ctx.lineTo(w * 0.52, h * 0.60);
      ctx.lineTo(w * 0.74, h * 0.82);
      ctx.lineTo(w, h * 0.52);
      ctx.closePath();
      ctx.fill();
    },
  },
  {
    title: "鎏金暮雪",
    caption: "GOLDEN DUSK · PINES",
    draw(ctx, w, h) {
      const sky = ctx.createLinearGradient(0, 0, 0, h);
      sky.addColorStop(0, "#242246");
      sky.addColorStop(0.42, "#9c4b58");
      sky.addColorStop(0.72, "#f2ab6e");
      sky.addColorStop(1, "#3b2838");
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, w, h);

      const sun = ctx.createRadialGradient(w * 0.5, h * 0.64, 8, w * 0.5, h * 0.64, 96);
      sun.addColorStop(0, "#fff4cf");
      sun.addColorStop(0.45, "rgba(255, 190, 112, 0.52)");
      sun.addColorStop(1, "rgba(255, 170, 96, 0)");
      ctx.fillStyle = sun;
      ctx.beginPath();
      ctx.arc(w * 0.5, h * 0.64, 96, 0, TAU);
      ctx.fill();

      ctx.fillStyle = "#201726";
      ctx.beginPath();
      ctx.moveTo(0, h * 0.74);
      ctx.quadraticCurveTo(w * 0.5, h * 0.82, w, h * 0.72);
      ctx.lineTo(w, h);
      ctx.lineTo(0, h);
      ctx.closePath();
      ctx.fill();
    },
  },
  {
    title: "北极之星",
    caption: "NORTH STAR · WISHES",
    draw(ctx, w, h) {
      const bg = ctx.createRadialGradient(w * 0.5, h * 0.44, 10, w * 0.5, h * 0.46, w * 0.85);
      bg.addColorStop(0, "#3a4c6e");
      bg.addColorStop(0.45, "#15233a");
      bg.addColorStop(1, "#080f1c");
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);

      // Glowing 8-point North Star
      const cx = w * 0.5, cy = h * 0.44;
      const halo = ctx.createRadialGradient(cx, cy, 4, cx, cy, 92);
      halo.addColorStop(0, "#fffaf0");
      halo.addColorStop(0.3, "rgba(255, 224, 146, 0.62)");
      halo.addColorStop(1, "rgba(255, 210, 128, 0)");
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(cx, cy, 92, 0, TAU);
      ctx.fill();

      ctx.fillStyle = "#fff8e2";
      ctx.beginPath();
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * TAU - Math.PI / 2;
        const r = i % 2 === 0 ? 58 : 14;
        if (i === 0) ctx.moveTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
        else ctx.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
      }
      ctx.closePath();
      ctx.fill();
    },
  },
];

// Renders a tactile cream Polaroid frame with gold hairline & caption onto an offscreen canvas.
function renderPolaroidTexture(
  drawPhoto: (ctx: CanvasRenderingContext2D, w: number, h: number) => void,
  title: string,
  caption: string,
): { texture: THREE.CanvasTexture; canvas: HTMLCanvasElement } {
  const cw = 360;
  const ch = 436;
  const canvas = document.createElement("canvas");
  canvas.width = cw;
  canvas.height = ch;
  const ctx = canvas.getContext("2d")!;

  // Warm cream matte polaroid cardstock
  const paper = ctx.createLinearGradient(0, 0, cw, ch);
  paper.addColorStop(0, "#fbf7ee");
  paper.addColorStop(1, "#efe6d4");
  ctx.fillStyle = paper;
  ctx.fillRect(0, 0, cw, ch);

  // Inner photo viewport
  const padX = 22;
  const padTop = 24;
  const pw = cw - padX * 2;
  const ph = 316;

  ctx.save();
  ctx.beginPath();
  ctx.rect(padX, padTop, pw, ph);
  ctx.clip();
  ctx.translate(padX, padTop);
  drawPhoto(ctx, pw, ph);
  ctx.restore();

  // Delicate champagne-gold inner border around the photo
  ctx.strokeStyle = "rgba(186, 148, 84, 0.42)";
  ctx.lineWidth = 1.5;
  ctx.strokeRect(padX, padTop, pw, ph);

  // Subtle gold outer trim
  ctx.strokeStyle = "rgba(198, 162, 98, 0.35)";
  ctx.lineWidth = 2;
  ctx.strokeRect(4, 4, cw - 8, ch - 8);

  // Handwritten-feel Polaroid caption on bottom margin
  const serif = '"Songti SC", "Source Han Serif SC", "Noto Serif SC", Georgia, serif';
  const sans = '"PingFang SC", "Hiragino Sans GB", system-ui, sans-serif';
  ctx.textAlign = "center";
  ctx.fillStyle = "#2b251c";
  ctx.font = `600 22px ${serif}`;
  ctx.fillText(title.slice(0, 14), cw * 0.5, padTop + ph + 44);

  ctx.fillStyle = "#7a6d5a";
  ctx.font = `500 12px ${sans}`;
  ctx.fillText(caption.slice(0, 26), cw * 0.5, padTop + ph + 72);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 2;
  texture.needsUpdate = true;

  return { texture, canvas };
}

type CardSlot = {
  mesh: THREE.Mesh;
  frameMat: THREE.MeshStandardMaterial;
  frontMat: THREE.MeshBasicMaterial;
  canvas: HTMLCanvasElement;
  cachedDataUrl: string | null;
  info: PhotoCardInfo;
  spiralT: number;
  baseAngle: number;
  tiltZ: number;
  phase: number;
  orbitAngle: number;
};

export function createPhotoWall() {
  const group = new THREE.Group();
  group.name = "3D Polaroid photo wall";
  group.visible = false;

  const cardW = 0.56;
  const cardH = 0.68;
  const cardGeo = new THREE.PlaneGeometry(cardW, cardH);
  const backGeo = new THREE.BoxGeometry(cardW + 0.02, cardH + 0.02, 0.016);
  const goldTrimMat = new THREE.MeshStandardMaterial({
    color: 0xd9b97e,
    roughness: 0.36,
    metalness: 0.62,
  });

  const slots: CardSlot[] = [];
  const pickTargets: THREE.Object3D[] = [];
  let initialized = false;

  // Defer rendering 12 Polaroid canvases & GPU textures until the Photo Wall is actually opened,
  // avoiding ~100ms of startup main-thread work and 12 idle GPU textures when Photo Wall is off.
  function ensureInitialized() {
    if (initialized) return;
    initialized = true;
    for (let i = 0; i < CARD_COUNT; i++) {
      const preset = PRESET_ARTWORKS[i % PRESET_ARTWORKS.length];
      const { texture, canvas } = renderPolaroidTexture(preset.draw, preset.title, preset.caption);
      const frontMat = new THREE.MeshBasicMaterial({ map: texture, transparent: true, opacity: 0 });
      const mesh = new THREE.Mesh(cardGeo, frontMat);
      mesh.layers.set(TREE_LAYER);
      const backing = new THREE.Mesh(backGeo, goldTrimMat);
      backing.layers.set(TREE_LAYER);
      backing.position.z = -0.01;
      mesh.add(backing);
      mesh.userData.photoCardIndex = i;
      group.add(mesh);
      pickTargets.push(mesh);

      const spiralT = (i + 0.5) / CARD_COUNT;
      slots.push({
        mesh,
        frameMat: goldTrimMat,
        frontMat,
        canvas,
        cachedDataUrl: null,
        info: {
          index: i,
          title: preset.title,
          caption: preset.caption,
          dataUrl: "",
          isUserPhoto: false,
        },
        spiralT,
        baseAngle: i * 2.399963,
        tiltZ: ((i % 2 === 0 ? 1 : -1) * (0.06 + (i % 3) * 0.03)),
        phase: i * 1.17,
        orbitAngle: (i / CARD_COUNT) * TAU,
      });
    }
  }

  function materializeInfo(slot: CardSlot): PhotoCardInfo {
    if (!slot.cachedDataUrl) {
      slot.cachedDataUrl = slot.canvas.toDataURL("image/jpeg", 0.88);
      slot.info = { ...slot.info, dataUrl: slot.cachedDataUrl };
    }
    return slot.info;
  }

  let visibilityBlend = 0;
  let userSlotCursor = 0;
  const worldPos = new THREE.Vector3();
  const camDir = new THREE.Vector3();
  const toCard = new THREE.Vector3();

  // Load user-uploaded local images (100% browser memory, never uploaded anywhere).
  async function addUserPhotos(files: FileList | File[]): Promise<number> {
    ensureInitialized();
    const list = Array.from(files).filter(f => f.type.startsWith("image/")).slice(0, CARD_COUNT);
    let added = 0;
    for (const file of list) {
      const bitmapUrl = URL.createObjectURL(file);
      try {
        const img = await new Promise<HTMLImageElement>((resolve, reject) => {
          const el = new Image();
          el.onload = () => resolve(el);
          el.onerror = reject;
          el.src = bitmapUrl;
        });
        const slot = slots[userSlotCursor % CARD_COUNT];
        userSlotCursor++;
        const cleanTitle = file.name.replace(/\.[^.]+$/, "").slice(0, 12) || `冬日记忆 #${userSlotCursor}`;
        const dateStr = new Date().toISOString().slice(0, 10).replace(/-/g, ".");
        const { texture, canvas } = renderPolaroidTexture(
          (ctx, pw, ph) => {
            const imgAspect = img.naturalWidth / Math.max(1, img.naturalHeight);
            const boxAspect = pw / ph;
            let sx = 0, sy = 0, sw = img.naturalWidth, sh = img.naturalHeight;
            if (imgAspect > boxAspect) {
              sw = img.naturalHeight * boxAspect;
              sx = (img.naturalWidth - sw) * 0.5;
            } else {
              sh = img.naturalWidth / boxAspect;
              sy = (img.naturalHeight - sh) * 0.5;
            }
            ctx.drawImage(img, sx, sy, sw, sh, 0, 0, pw, ph);
          },
          cleanTitle,
          `WINTER MEMORY · ${dateStr}`,
        );
        slot.frontMat.map?.dispose();
        slot.frontMat.map = texture;
        slot.frontMat.needsUpdate = true;
        slot.canvas = canvas;
        slot.cachedDataUrl = null;
        slot.info = {
          index: slot.info.index,
          title: cleanTitle,
          caption: `WINTER MEMORY · ${dateStr}`,
          dataUrl: "",
          isUserPhoto: true,
        };
        added++;
      } catch {
        // Skip unreadable image files silently
      } finally {
        URL.revokeObjectURL(bitmapUrl);
      }
    }
    return added;
  }

  function resetToPresetArt() {
    userSlotCursor = 0;
    if (!initialized) return;
    slots.forEach((slot, i) => {
      if (!slot.info.isUserPhoto) return;
      const preset = PRESET_ARTWORKS[i % PRESET_ARTWORKS.length];
      const { texture, canvas } = renderPolaroidTexture(preset.draw, preset.title, preset.caption);
      slot.frontMat.map?.dispose();
      slot.frontMat.map = texture;
      slot.frontMat.needsUpdate = true;
      slot.canvas = canvas;
      slot.cachedDataUrl = null;
      slot.info = { index: i, title: preset.title, caption: preset.caption, dataUrl: "", isUserPhoto: false };
    });
  }

  function pickCard(raycaster: THREE.Raycaster): PhotoCardInfo | null {
    if (!initialized || !group.visible || visibilityBlend < 0.25) return null;
    const hits = raycaster.intersectObjects(pickTargets, false);
    if (!hits.length) return null;
    const idx = hits[0].object.userData.photoCardIndex as number | undefined;
    return idx !== undefined && slots[idx] ? materializeInfo(slots[idx]) : null;
  }

  // Returns the card closest to the center of the camera view (used by 👌 Pinch hand gesture!).
  function getClosestFrontCard(camera: THREE.Camera): PhotoCardInfo | null {
    if (!initialized || !group.visible || visibilityBlend < 0.25) return null;
    camera.getWorldDirection(camDir);
    let best: CardSlot | null = null;
    let bestScore = -Infinity;
    for (const slot of slots) {
      slot.mesh.getWorldPosition(worldPos);
      toCard.subVectors(worldPos, camera.position).normalize();
      const align = toCard.dot(camDir);
      const dist = worldPos.distanceTo(camera.position);
      const score = align * 3.0 - dist * 0.08;
      if (score > bestScore) {
        bestScore = score;
        best = slot;
      }
    }
    return best ? materializeInfo(best) : null;
  }

  function getAllCards(): PhotoCardInfo[] {
    ensureInitialized();
    return slots.map(materializeInfo);
  }

  return {
    group,
    addUserPhotos,
    resetToPresetArt,
    pickCard,
    getClosestFrontCard,
    getAllCards,
    update(
      dt: number,
      elapsed: number,
      enabled: boolean,
      assembly: number,
      disperse: number,
      camera: THREE.Camera,
      reducedMotion: boolean,
    ) {
      // Automatically show Photo Wall when enabled OR gently emerge when tree is dispersed!
      const targetVis = enabled || disperse > 0.25 ? 1 : 0;
      if (targetVis > 0 && !initialized) ensureInitialized();
      if (!initialized) return;
      visibilityBlend = reducedMotion
        ? targetVis
        : THREE.MathUtils.damp(visibilityBlend, targetVis, 4.5, dt);

      const strength = visibilityBlend * THREE.MathUtils.smoothstep(assembly, 0.35, 0.95);
      group.visible = strength > 0.008;
      if (!group.visible) return;

      const dEase = THREE.MathUtils.smoothstep(disperse, 0, 1);
      const spin = reducedMotion ? 0 : elapsed * (0.14 + dEase * 0.08);

      for (const slot of slots) {
        // Tree-hugging spiral position
        const treeY = 1.05 + slot.spiralT * 3.75;
        const treeR = 2.25 * Math.pow(Math.max(0.15, 1 - slot.spiralT * 0.85), 0.72) + 0.42;
        const treeA = slot.baseAngle + spin;
        const tx = Math.cos(treeA) * treeR;
        const tz = Math.sin(treeA) * treeR;

        // Wide panoramic 3D floating gallery ring when dispersed!
        const galA = slot.orbitAngle + spin * 0.9;
        const galR = 3.55 + 0.55 * Math.sin(slot.phase + elapsed * 0.4);
        const galY = 1.55 + ((slot.info.index % 3) * 1.15) + Math.sin(elapsed * 0.9 + slot.phase) * 0.16;
        const gx = Math.cos(galA) * galR;
        const gz = Math.sin(galA) * galR;

        const x = THREE.MathUtils.lerp(tx, gx, dEase);
        const y = THREE.MathUtils.lerp(treeY, galY, dEase) + (reducedMotion ? 0 : Math.sin(elapsed * 1.2 + slot.phase) * 0.07);
        const z = THREE.MathUtils.lerp(tz, gz, dEase);

        slot.mesh.position.set(x, y, z);
        // Smoothly face camera while preserving playful Polaroid tilt
        slot.mesh.lookAt(camera.position);
        slot.mesh.rotateZ(slot.tiltZ * (1 - dEase * 0.5));

        const scale = THREE.MathUtils.lerp(0.84, 1.18, dEase) * (0.55 + 0.45 * strength);
        slot.mesh.scale.setScalar(scale);
        slot.frontMat.opacity = strength;
      }
    },
    dispose() {
      for (const slot of slots) {
        slot.frontMat.map?.dispose();
        slot.frontMat.dispose();
      }
      cardGeo.dispose();
      backGeo.dispose();
      goldTrimMat.dispose();
    },
  };
}
