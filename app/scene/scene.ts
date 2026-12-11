import * as THREE from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { createFir } from "./fir";
import { createDecorations } from "./decorations";
import { createFormation } from "./formation";
import { createParticleTree } from "./particle-tree";
import { createWinter } from "./winter";
import { createNeighborhood } from "./neighborhoods";
import { createParlor } from "./parlor";
import { createBackgroundDissolve, TREE_LAYER } from "./background-dissolve";
import { createFireworks } from "./fireworks";
import { createMagicEffects } from "./magic-effects";
import { createWishLanterns } from "./wishes";
import { createPhotoWall, type PhotoCardInfo } from "./photo-wall";
import { createSantaSleigh, type SantaPath } from "./santa";
import type { AudioSample } from "./music-engine";
import {
  DEFAULT_BACKGROUND,
  DEFAULT_LIGHT_PALETTE,
  DEFAULT_LIGHT_PATTERN,
  DEFAULT_MAGIC,
  type Background,
  type LightPalette,
  type LightPattern,
  type MagicSettings,
  type SnowSettings,
  type TreeForm,
} from "./settings";

export type LightState = "dark" | "lighting" | "lit" | "dimming";
export type { TreeForm, LightPalette, LightPattern, MagicSettings, FireworkPreset } from "./settings";
export type { PhotoCardInfo } from "./photo-wall";
type Callbacks = {
  onBackgroundApplied: (value: Background) => void;
  onBackgroundFailed: (current: Background) => void;
  onLight: (state: LightState) => void;
  onSpin: (active: boolean) => void;
  onForm: (form: TreeForm) => void;
  onPalette: (palette: LightPalette) => void;
  onPattern: (pattern: LightPattern) => void;
  onAssembling: (active: boolean) => void;
  onContextLost: () => void;
  onFireworkLaunch?: (panX: number) => void;
  onFireworkDetonate?: (panX: number, crackleIntensity: number) => void;
  onFireworkCrossette?: (panX: number) => void;
  onLightToggle?: (lit: boolean) => void;
  onPhotoSelect?: (card: PhotoCardInfo) => void;
  onSantaFlight?: (direction: number, duration: number) => void;
  sampleAudio?: (dt: number) => AudioSample | null;
};

type AtmosphereUpdater = (
  elapsed: number,
  treeLight: number,
  treeColor: THREE.Color,
  particles: number,
) => void;

export function createScene(canvas: HTMLCanvasElement, callbacks: Callbacks) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.14;
  // The lamp and architecture are stationary. The room needs one shadow bake.
  renderer.shadowMap.autoUpdate = false;
  // Adaptive pixel ratio cap improves FPS & battery life on high-DPI mobile and laptop GPUs,
  // and trims fragment fillrate (~45%) while live webcam compositing + AI tracking are active.
  let cameraActive = false;
  const maxDpr = () => {
    const mobile = window.innerWidth <= 780;
    const cap = cameraActive ? (mobile ? 1.05 : 1.15) : (mobile ? 1.35 : 1.55);
    return Math.min(window.devicePixelRatio || 1, cap);
  };
  let activeDpr = maxDpr();
  renderer.setPixelRatio(activeDpr);
  let emaFrameMs = 16.6;
  let drsCooldown = 1.6;
  let cachedRect = { left: 0, top: 0, width: 1, height: 1 };

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(36, 1, 0.1, 145);
  camera.layers.enable(TREE_LAYER);
  const dissolve = createBackgroundDissolve(renderer, scene, camera);

  const room = new RoomEnvironment();
  const pmrem = new THREE.PMREMGenerator(renderer);
  const reflection = pmrem.fromScene(room, 0.04, 0.1, 60, { size: 64 });
  room.dispose();
  pmrem.dispose();
  scene.environment = reflection.texture;
  scene.environmentIntensity = .58;

  const skyLight = new THREE.HemisphereLight(0xc5daf3, 0x62776b, .94);
  const moon = new THREE.DirectionalLight(0xe5effc, 2.02);
  moon.position.set(4.8, 7.5, -3.4);
  const fill = new THREE.DirectionalLight(0xc6d6e8, 1.44);
  fill.position.set(-4.2, 5.2, 5.5);

  // Real-time PBR tree lights stay permanently in the scene (intensity 0 when dark)
  // so glass ornaments, gold edges, and gifts catch live specular highlights without shader recompiles.
  const treeHeartLight = new THREE.PointLight(0xffad52, 0, 12.5, 1.85);
  treeHeartLight.position.set(0, 2.75, 1.45);
  const starPointLight = new THREE.PointLight(0xffcf72, 0, 9.5, 1.85);
  starPointLight.position.set(0, 5.74, 0.55);

  scene.add(skyLight, moon, fill, treeHeartLight, starPointLight);
  for (const light of [skyLight, moon, fill, treeHeartLight, starPointLight]) {
    light.layers.enable(TREE_LAYER);
  }

  const exteriorSky = skyLight.color.clone();
  const exteriorGround = skyLight.groundColor.clone();
  const interiorSky = new THREE.Color(0xebd2ae);
  const interiorGround = new THREE.Color(0x76533e);
  const moonColor = moon.color.clone();
  const polarLight = new THREE.Color(0x9beee0);
  const sunsetLight = new THREE.Color(0xffbe82);
  const nightFill = fill.color.clone();
  const sunsetFill = new THREE.Color(0xf6dad4);
  const firelitFill = new THREE.Color(0xffca94);

  const winter = createWinter(scene);
  winter.fallingSnow.layers.set(TREE_LAYER);

  // Fireworks sit on layer 0 so the parlor wall naturally masks them to the French window!
  const fireworks = createFireworks({
    onLaunch: callbacks.onFireworkLaunch,
    onDetonate: callbacks.onFireworkDetonate,
    onCrossetteSplit: callbacks.onFireworkCrossette,
  });
  scene.add(fireworks.points);

  // Magic effects sit on TREE_LAYER so ribbons, astrolabe, aura, shockwaves & cursor dust stay sharp over dissolves.
  const magicEffects = createMagicEffects();
  magicEffects.group.traverse(object => object.layers.set(TREE_LAYER));
  scene.add(magicEffects.group);

  // 3D Orbiting Polaroid Memory Photo Wall (expands into panoramic gallery ring when dispersed).
  const photoWall = createPhotoWall();
  photoWall.group.traverse(object => object.layers.set(TREE_LAYER));
  scene.add(photoWall.group);

  // 3D Wishing Sky Lanterns spiral around the tree and drift into the winter sky.
  const wishes = createWishLanterns((apexPos) => {
    if (!motion.matches) {
      magicEffects.triggerShockwave();
      magicEffects.emitCursorSparkle(apexPos, 24);
    }
  });
  wishes.group.traverse(object => object.layers.set(TREE_LAYER));
  scene.add(wishes.group);

  // Santa's reindeer sleigh lives on layer 0 so parlor walls mask it to the window, like fireworks.
  const santa = createSantaSleigh();
  scene.add(santa.group);
  let santaDirection = 1;
  // First automatic flight comes shortly after the tree is lit, then every minute or so.
  let santaTimer = Infinity;

  const places = new Map<Background, THREE.Group>();
  let activePlace: THREE.Group | undefined;
  let parlor: ReturnType<typeof createParlor> | undefined;
  let background: Background = DEFAULT_BACKGROUND;
  let requestedBackground = background;
  type Preparation = "landscape" | "living" | "villas";
  const prepared = new Set<Preparation>();
  const remaining = new Set<Preparation>(["landscape", "living", "villas"]);
  const warmupMaterials = new Map<THREE.Material, THREE.Material>();
  let preparing = false;
  let stopped = false;

  // Indoor and street weights drive the camera and the lighting of the live tree.
  const spaceMix = new THREE.Vector2();
  const spaceFrom = new THREE.Vector2();
  const spaceTo = new THREE.Vector2();
  let baseCameraDistance = 1;
  let zoom = 1;
  let targetZoom = 1;
  let pitch = 0;
  let targetPitch = 0;

  const tree = new THREE.Group();
  const fir = createFir();
  const decorations = createDecorations(fir.tips, fir.group);
  const solid = new THREE.Group();
  solid.add(fir.group, decorations.group);
  const revealSolid = createFormation(solid);
  const particles = createParticleTree(fir.tips);
  tree.add(solid, particles.group);
  tree.traverse(object => object.layers.set(TREE_LAYER));
  scene.add(tree);

  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  let spinning = !motion.matches;
  let targetAngle = 0;
  let progress = 0;
  let lightsOn = false;
  let ignitionWaveSent = false;
  let elapsed = 0;
  let previousTime = 0;
  let needsFrame = true;
  let assembly = motion.matches ? 1 : 0;
  let form: TreeForm = "fir";
  let palette: LightPalette = DEFAULT_LIGHT_PALETTE;
  let pattern: LightPattern = DEFAULT_LIGHT_PATTERN;
  let magic: MagicSettings = { ...DEFAULT_MAGIC };
  let blend = 0;
  let disperseMix = 0;
  let backgroundsPrewarmed = false;
  const effectMix = new THREE.Vector4();
  const effectFrom = new THREE.Vector4();
  const effectTo = new THREE.Vector4();
  let effectTransition = 1;

  const activeBounceColor = new THREE.Color(1.0, 0.54, 0.18);
  const auroraBounce = new THREE.Color(0.24, 0.92, 0.80);
  const frostBounce = new THREE.Color(0.50, 0.84, 1.0);
  const lanternBounce = new THREE.Color(1.0, 0.62, 0.22);
  const coolLanternBounce = new THREE.Color(0.45, 0.86, 0.98);
  const galaxyBounce = new THREE.Color(0.96, 0.44, 0.78);
  const starTintScratch = new THREE.Color();

  function paletteToFireworkIndex() {
    if (form === "galaxy" || palette === "rose") return 4;
    if (form === "aurora") return 2;
    if (form === "frost" || palette === "frost") return 3;
    if (palette === "festive") return 1;
    return 0;
  }

  function setForm(next: TreeForm) {
    if (next === form) return;
    form = next;
    if (next !== "fir") {
      effectTo.set(
        Number(next === "aurora"),
        Number(next === "frost"),
        Number(next === "lantern"),
        Number(next === "galaxy"),
      );
      effectFrom.copy(effectMix);
      effectTransition = blend === 0 || motion.matches ? 1 : 0;
      if (effectTransition === 1) effectMix.copy(effectTo);
    }
    if (!motion.matches) magicEffects.triggerShockwave();
    callbacks.onForm(next);
    needsFrame = true;
  }

  function setLightPalette(next: LightPalette) {
    if (next === palette) return;
    palette = next;
    decorations.setPalette(next);
    particles.setPalette(next);
    callbacks.onPalette(next);
    needsFrame = true;
  }

  function setLightPattern(next: LightPattern) {
    if (next === pattern) return;
    pattern = next;
    decorations.setPattern(next);
    callbacks.onPattern(next);
    needsFrame = true;
  }

  function setMagic(next: MagicSettings) {
    const prevDispersed = magic.dispersed;
    magic = { ...next };
    fireworks.setPreset(magic.fireworkPreset);
    if (prevDispersed !== magic.dispersed && !motion.matches) {
      magicEffects.triggerShockwave();
    }
    needsFrame = true;
  }

  function rotateByGesture(deltaAngle: number, normX: number, normY: number) {
    if (spinning) setSpin(false);
    targetAngle += deltaAngle;
    if (cachedRect.width > 0 && cachedRect.height > 0 && sparkleCooldown <= 0) {
      emitSparkleAtPointer(cachedRect.left + normX * cachedRect.width, cachedRect.top + normY * cachedRect.height, 4);
      sparkleCooldown = 0.05;
    }
    needsFrame = true;
  }

  function setCameraMode(active: boolean) {
    if (cameraActive === active) return;
    cameraActive = active;
    const targetCap = maxDpr();
    if (activeDpr > targetCap || (!active && activeDpr < targetCap && emaFrameMs < 20)) {
      activeDpr = targetCap;
      if (canvas.clientWidth > 0 && canvas.clientHeight > 0) {
        renderer.setPixelRatio(activeDpr);
        renderer.setSize(canvas.clientWidth, canvas.clientHeight, false);
      }
    }
    drsCooldown = 1.5;
    if (!active && backgroundsPrewarmed && remaining.size && !preparing) {
      void prepareBackgrounds();
    }
    needsFrame = true;
  }

  function selectFrontPhoto(): PhotoCardInfo | null {
    return photoWall.getClosestFrontCard(camera);
  }

  function launchFirework() {
    if (motion.matches) return;
    fireworks.launchSalvo(background === "living", paletteToFireworkIndex());
    magicEffects.triggerShockwave();
    needsFrame = true;
  }

  const wishOriginScratch = new THREE.Vector3(0, 0.85, 1.2);
  function launchWish() {
    const pal = palette === "rose" || form === "galaxy" ? 1 : palette === "frost" || form === "frost" ? 2 : form === "aurora" ? 3 : 0;
    wishes.launch(pal);
    if (!motion.matches) {
      magicEffects.emitCursorSparkle(wishOriginScratch, 18);
    }
    needsFrame = true;
  }

  function santaPath(direction: number): SantaPath {
    let start: [number, number] = [-1.3, .46];
    let middle: [number, number] = [0, .6];
    let end: [number, number] = [1.3, .52];
    let depth = -30;
    if (background === "moon") {
      // Cross right in front of the crescent moon drawn by the sky shader.
      const moonX = THREE.MathUtils.lerp(.83, .77, THREE.MathUtils.smoothstep(camera.aspect, .65, 1.5)) * 2 - 1;
      start = [-1.3, .4];
      middle = [moonX, .63];
      end = [1.3, .6];
    } else if (background === "sunset") {
      // Silhouette against the low setting sun.
      start = [-1.3, .22];
      middle = [-.56, .29];
      end = [1.3, .6];
    } else if (background === "city") {
      // In front of the facades, high above the rooftops and clear of the tree's star.
      start = [-1.3, .74];
      middle = [0, .86];
      end = [1.3, .78];
      depth = -15;
    } else if (background === "villas") {
      depth = -26;
    } else if (background === "living") {
      // Behind the wall so the team only shows through the French window.
      start = [-.25, .4];
      middle = [.55, .5];
      end = [1.35, .44];
      depth = -22;
    }
    // Flying the other way simply reverses the same arc.
    if (direction < 0) [start, end] = [end, start];
    return { start, middle, end, depth, duration: background === "living" ? 8.5 : 12 };
  }

  function summonSanta() {
    if (motion.matches || santa.active || stopped) return false;
    const path = santaPath(santaDirection);
    if (!santa.launch(camera, path)) return false;
    callbacks.onSantaFlight?.(santaDirection, path.duration);
    santaDirection *= -1;
    santaTimer = 55 + Math.random() * 30;
    needsFrame = true;
    return true;
  }

  function captureFrame() {
    dissolve.render();
    return canvas;
  }

  function resetView() {
    targetZoom = 1;
    targetPitch = 0;
    needsFrame = true;
  }

  function buildPlace(next: "city" | "villas" | "living") {
    let place: THREE.Group;
    if (next === "living") {
      parlor = createParlor();
      place = parlor.group;
      parlor.lighting.traverse(object => object.layers.enable(TREE_LAYER));
      parlor.setLightLevel(0);
      scene.add(parlor.lighting);
    } else {
      place = createNeighborhood(next);
      renderer.initTexture(winter.prepareContacts(next, place));
    }
    place.visible = false;
    scene.add(place);
    places.set(next, place);
    return place;
  }

  function preparationFor(value: Background): Preparation {
    return value === "living" || value === "villas" ? value : "landscape";
  }

  function warmupMaterial(material: THREE.Material) {
    let copy = warmupMaterials.get(material);
    if (!copy) {
      copy = material.clone();
      copy.onBeforeCompile = material.onBeforeCompile.bind(material);
      copy.customProgramCacheKey = material.customProgramCacheKey.bind(material);
      warmupMaterials.set(material, copy);
    }
    return copy;
  }

  function compileLighting(objects: THREE.Object3D, indoors: boolean) {
    const shadows = renderer.shadowMap.enabled;
    const lighting = parlor?.lighting;
    const visible = lighting?.visible ?? false;
    const originals = new Map<THREE.Mesh | THREE.Points | THREE.Line, THREE.Material | THREE.Material[]>();
    try {
      objects.traverse(object => {
        if (object instanceof THREE.Mesh || object instanceof THREE.Points || object instanceof THREE.Line) {
          originals.set(object, object.material);
          object.material = Array.isArray(object.material)
            ? object.material.map(warmupMaterial)
            : warmupMaterial(object.material);
        }
      });
      if (lighting) lighting.visible = indoors;
      renderer.shadowMap.enabled = indoors;
      return renderer.compileAsync(objects, camera, scene);
    } finally {
      for (const [object, material] of originals) object.material = material;
      if (lighting) lighting.visible = visible;
      renderer.shadowMap.enabled = shadows;
    }
  }

  function idle() {
    return new Promise<void>(resolve => {
      if (typeof window.requestIdleCallback === "function") {
        window.requestIdleCallback(() => resolve(), { timeout: 100 });
      } else {
        window.setTimeout(resolve, 16);
      }
    });
  }

  async function prepareBackgrounds() {
    if (preparing || stopped) return;
    preparing = true;
    while (!stopped && remaining.size) {
      const preferred = preparationFor(requestedBackground);
      // Avoid background shader-compile stalls while live webcam gestures are running,
      // unless the user explicitly clicked to switch into an unprepared background.
      if (cameraActive && !remaining.has(preferred)) break;
      await idle();
      if (stopped) return;
      const next = remaining.has(preferred) ? preferred : remaining.values().next().value!;
      let objects: THREE.Object3D = scene;
      try {
        if (next !== "landscape") {
          const place = places.get(next) ?? buildPlace(next);
          if (next === "villas") objects = place;
        }
      } catch (error) {
        console.error("场景模型未能创建", next, error);
        remaining.delete(next);
        if (preparationFor(requestedBackground) === next) {
          requestedBackground = background;
          callbacks.onBackgroundFailed(background);
        }
        continue;
      }
      try {
        await idle();
        if (stopped) return;
        if (!prepared.size) await dissolve.prepare();
        if (stopped) return;
        await compileLighting(objects, false);
        if (parlor) {
          await idle();
          if (stopped) return;
          await compileLighting(objects, true);
        }
      } catch (error) {
        if (stopped) return;
        console.warn("场景材质将在首次绘制时准备", next, error);
      }
      prepared.add(next);
      remaining.delete(next);
      needsFrame = true;
    }
    preparing = false;
  }

  function applyBackground(next: Background, resetSpace: boolean) {
    background = next;
    if (activePlace) activePlace.visible = false;
    activePlace = places.get(next);
    if (activePlace) activePlace.visible = true;
    const indoors = next === "living";
    const street = next === "city" || next === "villas";
    if (resetSpace) {
      spaceFrom.copy(spaceMix);
      spaceTo.set(Number(indoors), Number(street));
    }
    if (!dissolve.active) {
      spaceMix.copy(spaceTo);
      positionCamera();
    }
    renderer.shadowMap.enabled = indoors || spaceMix.x > 0;
    renderer.shadowMap.needsUpdate = indoors && !parlor?.shadow.map;
    winter.setBackground(next, activePlace);
    callbacks.onBackgroundApplied(next);
    needsFrame = true;
  }

  function setBackground(next: Background) {
    requestedBackground = next;
    const key = preparationFor(next);
    if (!prepared.has(key)) {
      remaining.add(key);
      void prepareBackgrounds();
    }
    needsFrame = true;
  }

  function setSnow(next: SnowSettings) {
    winter.setSnow(next);
    needsFrame = true;
  }

  function clearSnow() {
    winter.clearSnow(requestedBackground);
    needsFrame = true;
  }

  function replay() {
    if (motion.matches) {
      canvas.animate([{ opacity: .4 }, { opacity: 1 }], { duration: 240 });
      assembly = 1;
    } else {
      assembly = 0;
    }
    callbacks.onAssembling(assembly < 1);
    needsFrame = true;
  }

  function setSpin(next: boolean) {
    spinning = next;
    callbacks.onSpin(next);
    needsFrame = true;
  }

  function toggleLights() {
    lightsOn = !lightsOn;
    santaTimer = lightsOn ? Math.min(santaTimer, 9) : Infinity;
    ignitionWaveSent = false;
    callbacks.onLightToggle?.(lightsOn);
    if (motion.matches) progress = lightsOn ? 1 : 0;
    if (progress === Number(lightsOn)) callbacks.onLight(lightsOn ? "lit" : "dark");
    else callbacks.onLight(lightsOn ? "lighting" : "dimming");
    needsFrame = true;
  }

  function rotate(angle: number) {
    if (spinning) setSpin(false);
    targetAngle += angle;
    needsFrame = true;
  }

  function positionCamera() {
    const introEase = motion.matches ? 1 : THREE.MathUtils.smootherstep(assembly, 0, 1);
    const introDolly = 1 + (1 - introEase) * .175;
    const tourActive = magic.cinemaTour && !motion.matches && dragId === null;
    const tourZoom = tourActive ? (0.94 - 0.08 * Math.sin(elapsed * 0.34)) : 1;
    const tourPitch = tourActive ? (0.11 * Math.sin(elapsed * 0.27)) : 0;
    const dist = baseCameraDistance * zoom * tourZoom * introDolly;
    const introAzimuth = (1 - introEase) * -0.22 * (1 - spaceMix.x * 0.7);
    const azimuth = .145 * spaceMix.x + introAzimuth;
    const clampedPitch = (pitch + tourPitch) * (1 - spaceMix.x * .38);
    const camY = THREE.MathUtils.clamp(3.56 + clampedPitch * 2.45 - (1 - introEase) * .62, 2.38, 4.78);
    camera.position.set(dist * Math.sin(azimuth), camY, dist * Math.cos(azimuth));
    camera.lookAt(0, 2.98 + clampedPitch * .22 + (1 - introEase) * .22, 0);
    camera.updateMatrixWorld();
  }

  function resize() {
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    if (!width || !height) return;
    const rect = canvas.getBoundingClientRect();
    cachedRect = { left: rect.left, top: rect.top, width: rect.width || width, height: rect.height || height };
    activeDpr = Math.min(activeDpr, maxDpr());
    renderer.setPixelRatio(activeDpr);
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    fireworks.setAspect(camera.aspect);
    const headroom = Math.min(44, height * .05);
    const compactLandscape = height <= 480 && width >= 541;
    // Slimmer floating capsule HUD frees desktop/iPad stage while keeping portrait & short-phone greetings clear of gifts.
    const controlsSpace = compactLandscape
      ? 108
      : width <= 640
        ? (height < 720 ? 202 : 172)
        : Math.min(144, 72 + height * .094);
    const frameHeight = Math.max(6.42 * height / Math.max(120, height - headroom - controlsSpace), 4.02 / camera.aspect);
    baseCameraDistance = frameHeight / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)));
    camera.setViewOffset(width, height, 0, (controlsSpace - headroom) * .48, width, height);
    camera.updateProjectionMatrix();
    positionCamera();
    needsFrame = true;
  }

  const raycaster = new THREE.Raycaster();
  raycaster.layers.enable(TREE_LAYER);
  const ndc = new THREE.Vector2();
  const sparklePlane = new THREE.Plane(new THREE.Vector3(0, 0, 1), -0.9);
  const sparkleHit = new THREE.Vector3();
  function emitSparkleAtPointer(clientX: number, clientY: number, burst: number) {
    if (motion.matches) return;
    if (!cachedRect.width || !cachedRect.height) return;
    ndc.set(
      ((clientX - cachedRect.left) / cachedRect.width) * 2 - 1,
      -((clientY - cachedRect.top) / cachedRect.height) * 2 + 1,
    );
    raycaster.setFromCamera(ndc, camera);
    if (raycaster.ray.intersectPlane(sparklePlane, sparkleHit)) {
      magicEffects.emitCursorSparkle(sparkleHit, burst);
    }
  }

  let dragId: number | null = null;
  let previousX = 0;
  let previousY = 0;
  let dragDistance = 0;
  let sparkleCooldown = 0;

  function pointerDown(event: PointerEvent) {
    if (!event.isPrimary || event.button !== 0) return;
    dragId = event.pointerId;
    previousX = event.clientX;
    previousY = event.clientY;
    dragDistance = 0;
    canvas.setPointerCapture(event.pointerId);
    canvas.classList.add("dragging");
  }
  function pointerMove(event: PointerEvent) {
    if (event.pointerId !== dragId) return;
    const travelX = event.clientX - previousX;
    const travelY = event.clientY - previousY;
    if (travelX === 0 && travelY === 0) return;
    dragDistance += Math.hypot(travelX, travelY);
    previousX = event.clientX;
    previousY = event.clientY;
    if (travelX !== 0) {
      rotate(travelX * Math.PI * 2 / Math.max(340, canvas.clientWidth * .78));
    }
    if (travelY !== 0) {
      targetPitch = THREE.MathUtils.clamp(targetPitch + travelY * .0016, -.22, .28);
      needsFrame = true;
    }
    if (sparkleCooldown <= 0) {
      emitSparkleAtPointer(event.clientX, event.clientY, 3);
      sparkleCooldown = 0.028;
    }
  }
  function pointerUp(event: PointerEvent) {
    if (event.pointerId !== dragId) return;
    if (dragDistance < 6) {
      if (cachedRect.width > 0 && cachedRect.height > 0) {
        ndc.set(
          ((event.clientX - cachedRect.left) / cachedRect.width) * 2 - 1,
          -((event.clientY - cachedRect.top) / cachedRect.height) * 2 + 1,
        );
        raycaster.setFromCamera(ndc, camera);
        const picked = photoWall.pickCard(raycaster);
        if (picked) {
          callbacks.onPhotoSelect?.(picked);
        } else {
          emitSparkleAtPointer(event.clientX, event.clientY, 16);
        }
      }
    }
    dragId = null;
    canvas.classList.remove("dragging");
    if (canvas.hasPointerCapture(event.pointerId)) canvas.releasePointerCapture(event.pointerId);
  }
  function onWheel(event: WheelEvent) {
    event.preventDefault();
    const delta = Math.sign(event.deltaY) * Math.min(Math.abs(event.deltaY), 80);
    targetZoom = THREE.MathUtils.clamp(targetZoom + delta * .0011, .72, 1.18);
    needsFrame = true;
  }
  function keyDown(event: KeyboardEvent) {
    if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
      event.preventDefault();
      rotate((event.key === "ArrowLeft" ? -1 : 1) * Math.PI / 12);
    } else if (event.key === "ArrowUp" || event.key === "ArrowDown") {
      event.preventDefault();
      targetPitch = THREE.MathUtils.clamp(targetPitch + (event.key === "ArrowUp" ? .06 : -.06), -.22, .28);
      needsFrame = true;
    } else if (event.key === "=" || event.key === "+") {
      event.preventDefault();
      targetZoom = THREE.MathUtils.clamp(targetZoom - .06, .72, 1.18);
      needsFrame = true;
    } else if (event.key === "-") {
      event.preventDefault();
      targetZoom = THREE.MathUtils.clamp(targetZoom + .06, .72, 1.18);
      needsFrame = true;
    }
  }

  function draw(now: number) {
    if (document.hidden) {
      previousTime = 0;
      return;
    }
    const dt = previousTime ? THREE.MathUtils.clamp((now - previousTime) / 1000, 0, .25) : 0;
    previousTime = now;
    if (sparkleCooldown > 0) sparkleCooldown -= dt;

    // Adaptive Dynamic Resolution Scaling: smoothly trims DPR when GPU frame time climbs > 23.5ms.
    if (dt > 0.002 && dt < 0.12 && !motion.matches) {
      emaFrameMs = emaFrameMs * 0.92 + dt * 1000 * 0.08;
      drsCooldown -= dt;
      if (drsCooldown <= 0) {
        const cap = maxDpr();
        const floor = cameraActive ? 0.85 : 0.95;
        if (emaFrameMs > 23.5 && activeDpr > floor) {
          activeDpr = Math.max(floor, activeDpr - 0.14);
          renderer.setPixelRatio(activeDpr);
          renderer.setSize(canvas.clientWidth, canvas.clientHeight, false);
          drsCooldown = 1.6;
        } else if (emaFrameMs < 15.5 && activeDpr < cap) {
          activeDpr = Math.min(cap, activeDpr + 0.10);
          renderer.setPixelRatio(activeDpr);
          renderer.setSize(canvas.clientWidth, canvas.clientHeight, false);
          drsCooldown = 3.0;
        }
      }
    }

    if (background !== requestedBackground && prepared.has(preparationFor(requestedBackground))) {
      const changesArchitecture = !!activePlace || places.has(requestedBackground);
      if (motion.matches) dissolve.advance(now, true);
      else if (changesArchitecture) dissolve.capture(now);
      applyBackground(requestedBackground, changesArchitecture || !dissolve.active);
    }

    const goal = lightsOn ? 1 : 0;
    const formGoal = form === "fir" ? 0 : 1;
    const turning = Math.abs(targetAngle - tree.rotation.y) > .0001;
    const zooming = Math.abs(targetZoom - zoom) > .0002;
    const pitching = Math.abs(targetPitch - pitch) > .0002;

    if (
      motion.matches && !spinning && !turning && !zooming && !pitching
      && progress === goal && assembly === 1 && formGoal === blend
      && effectTransition === 1 && !dissolve.active && !needsFrame
    ) {
      return;
    }

    if (!motion.matches) elapsed += dt;
    if ((spinning || magic.cinemaTour) && dragId === null) {
      targetAngle += dt * (magic.cinemaTour ? .155 : .11);
    }
    tree.rotation.y = motion.matches ? targetAngle : THREE.MathUtils.damp(tree.rotation.y, targetAngle, 14, dt);

    const prevZoom = zoom;
    const prevPitch = pitch;
    const prevAssembly = assembly;
    zoom = motion.matches ? targetZoom : THREE.MathUtils.damp(zoom, targetZoom, 11, dt);
    pitch = motion.matches ? targetPitch : THREE.MathUtils.damp(pitch, targetPitch, 11, dt);

    if (progress !== goal) {
      progress = motion.matches ? goal : THREE.MathUtils.clamp(progress + (lightsOn ? dt / 2.15 : -dt / .88), 0, 1);
      if (lightsOn && !ignitionWaveSent && progress >= 0.86) {
        ignitionWaveSent = true;
        if (!motion.matches) {
          magicEffects.triggerShockwave();
          fireworks.launchSalvo(background === "living", paletteToFireworkIndex());
        }
      }
      if (progress === goal) callbacks.onLight(lightsOn ? "lit" : "dark");
    }
    if (assembly < 1) {
      assembly = motion.matches ? 1 : Math.min(1, assembly + dt / 4.2);
      if (assembly === 1) {
        if (!motion.matches) magicEffects.triggerShockwave();
        callbacks.onAssembling(false);
        if (!backgroundsPrewarmed) {
          backgroundsPrewarmed = true;
          void prepareBackgrounds();
        }
      }
    }

    const targetDisperse = magic.dispersed ? 1 : 0;
    disperseMix = motion.matches ? targetDisperse : THREE.MathUtils.damp(disperseMix, targetDisperse, 3.0, dt);
    if (Math.abs(disperseMix - targetDisperse) < 0.001) disperseMix = targetDisperse;

    const step = motion.matches ? 1 : dt / .90;
    blend += THREE.MathUtils.clamp(formGoal - blend, -step, step);
    if (effectTransition < 1) {
      effectTransition = Math.min(1, effectTransition + step);
      effectMix.lerpVectors(effectFrom, effectTo, THREE.MathUtils.smoothstep(effectTransition, 0, 1));
    }

    const fraction = dissolve.advance(now, motion.matches);
    let moveCamera =
      Math.abs(zoom - prevZoom) > .00005
      || Math.abs(pitch - prevPitch) > .00005
      || assembly !== prevAssembly
      || (magic.cinemaTour && !motion.matches && dragId === null);
    if (!spaceMix.equals(spaceTo)) {
      spaceMix.lerpVectors(spaceFrom, spaceTo, fraction);
      if (fraction === 1) spaceMix.copy(spaceTo);
      moveCamera = true;
    }
    if (moveCamera) positionCamera();

    const { x: indoors, y: street } = spaceMix;
    const breeze = motion.matches ? 0 : (1 - indoors) * .0052;
    tree.rotation.z = breeze * Math.sin(elapsed * .78);
    tree.rotation.x = breeze * .55 * Math.cos(elapsed * .61);

    const audio = callbacks.sampleAudio?.(dt) ?? null;
    const reactive = magic.audioReactive && !motion.matches && !!audio;
    const audioBeat = reactive ? audio.beat : 0;
    const audioEnergy = reactive ? audio.energy : 0;

    const effectiveParticleBlend = Math.max(blend, disperseMix);
    revealSolid(assembly, effectiveParticleBlend);
    if (solid.visible) decorations.update(progress, elapsed, audioBeat);
    particles.update(assembly, blend, progress, elapsed, effectMix.x, effectMix.y, effectMix.z, effectMix.w, audioBeat, disperseMix);
    photoWall.update(dt, elapsed, magic.photoWall, assembly, disperseMix, camera, motion.matches);

    // Unified bounce color driven by active tree form and lighting palette.
    const solidLightColor = decorations.getLightColor();
    const auroraW = effectMix.x * blend;
    const frostW = effectMix.y * blend;
    const lanternW = effectMix.z * blend;
    const galaxyW = effectMix.w * blend;
    activeBounceColor.copy(solidLightColor);
    if (auroraW > .001) activeBounceColor.lerp(auroraBounce, auroraW);
    if (frostW > .001) activeBounceColor.lerp(frostBounce, frostW);
    if (lanternW > .001) {
      activeBounceColor.lerp(palette === "frost" ? coolLanternBounce : lanternBounce, lanternW);
    }
    if (galaxyW > .001) activeBounceColor.lerp(galaxyBounce, galaxyW);
    const effectiveLight = progress * THREE.MathUtils.smoothstep(assembly, .15, .90);

    // Update live fireworks, wishing lanterns & dynamic PBR tree lights
    fireworks.update(dt, elapsed, magic.fireworksShow, background === "living", motion.matches);
    wishes.update(dt, elapsed, motion.matches);
    if (!motion.matches) {
      // Auto flights only while the tree is fully lit and settled.
      if (lightsOn && progress === 1 && assembly === 1 && !santa.active) {
        santaTimer -= dt;
        if (santaTimer <= 0) summonSanta();
      }
      santa.update(dt, elapsed);
    }
    const flashEnergy = fireworks.flashEnergy;
    const shimmerBeat = motion.matches ? 1 : (0.94 + 0.06 * Math.sin(elapsed * 2.4) + audioBeat * 0.28);
    treeHeartLight.color.copy(activeBounceColor);
    treeHeartLight.intensity = effectiveLight * (11.5 - 3.5 * indoors) * shimmerBeat;
    starTintScratch.setRGB(1, 0.94, 0.76);
    starPointLight.color.copy(activeBounceColor).lerp(starTintScratch, 0.35);
    starPointLight.intensity = effectiveLight * 6.5 * shimmerBeat;

    magicEffects.update(
      dt,
      elapsed,
      assembly,
      effectiveLight,
      magic.ribbon,
      magic.astrolabe,
      magic.aura,
      activeBounceColor,
      auroraW,
      frostW,
      galaxyW,
      disperseMix,
      audioEnergy,
      audioBeat,
      reactive ? audio.bars : null,
      magic.audioReactive,
      motion.matches,
    );

    winter.update(
      elapsed,
      effectiveLight,
      motion.matches,
      blend,
      auroraW,
      frostW,
      activeBounceColor,
      magic.meteorShower,
      flashEnergy,
      fireworks.flashColor,
    );

    const { x: polar, y: sunset } = winter.backgroundMix;
    // Stage dimming: once the tree is lit the surroundings settle back so its glow leads the frame.
    const stage = 1 - effectiveLight * (.2 - .08 * indoors);
    skyLight.color.lerpColors(exteriorSky, interiorSky, indoors);
    skyLight.groundColor.lerpColors(exteriorGround, interiorGround, indoors);
    skyLight.intensity = (.94 - .55 * indoors - .16 * street) * stage + flashEnergy * .35 * (1 - indoors);
    moon.intensity = (2.02 - 1.20 * indoors - .34 * street) * stage + flashEnergy * .55 * (1 - indoors);
    fill.intensity = (1.44 - .96 * indoors - .25 * street) * stage;
    scene.environmentIntensity = (.58 - .31 * indoors - .09 * street) * (.5 + .5 * stage);
    parlor?.setLightLevel(indoors);
    if (indoors === 0 && background !== "living") renderer.shadowMap.enabled = false;
    moon.color.copy(moonColor).lerp(polarLight, polar).lerp(sunsetLight, sunset);
    if (flashEnergy > .01 && indoors < .5) moon.color.lerp(fireworks.flashColor, flashEnergy * .32);
    moon.position.x = THREE.MathUtils.lerp(4.8, -5.5, sunset);
    fill.color.lerpColors(nightFill, sunsetFill, sunset).lerp(firelitFill, indoors);
    fill.position.x = THREE.MathUtils.lerp(-4.2, 3.2, sunset);

    if (background === "living" || indoors > 0) {
      parlor?.update(elapsed, effectiveLight, activeBounceColor, blend);
    }
    const updateNeighborhood = activePlace?.userData.updateAtmosphere as AtmosphereUpdater | undefined;
    updateNeighborhood?.(elapsed, effectiveLight, activeBounceColor, blend);

    dissolve.render();
    needsFrame = false;
  }

  const onMotionChange = () => {
    if (motion.matches) setSpin(false);
    positionCamera();
    needsFrame = true;
  };
  const onContextLost = (event: Event) => {
    event.preventDefault();
    stopped = true;
    renderer.setAnimationLoop(null);
    callbacks.onContextLost();
  };

  const observer = new ResizeObserver(resize);
  buildPlace("city");
  applyBackground(DEFAULT_BACKGROUND, true);
  observer.observe(canvas);
  resize();
  callbacks.onSpin(spinning);
  callbacks.onForm(form);
  callbacks.onPalette(palette);
  callbacks.onPattern(pattern);
  callbacks.onAssembling(assembly < 1);
  motion.addEventListener("change", onMotionChange);
  canvas.addEventListener("pointerdown", pointerDown);
  canvas.addEventListener("pointermove", pointerMove);
  canvas.addEventListener("pointerup", pointerUp);
  canvas.addEventListener("pointercancel", pointerUp);
  canvas.addEventListener("lostpointercapture", pointerUp);
  canvas.addEventListener("wheel", onWheel, { passive: false });
  canvas.addEventListener("dblclick", resetView);
  canvas.addEventListener("keydown", keyDown);
  canvas.addEventListener("webglcontextlost", onContextLost);
  renderer.setAnimationLoop(draw);
  if (assembly >= 1) {
    backgroundsPrewarmed = true;
    void prepareBackgrounds();
  }

  return {
    setForm,
    setLightPalette,
    setLightPattern,
    setMagic,
    launchFirework,
    launchWish,
    summonSanta,
    captureFrame,
    rotateByGesture,
    setCameraMode,
    addUserPhotos: (files: FileList | File[]) => photoWall.addUserPhotos(files),
    resetPhotos: () => photoWall.resetToPresetArt(),
    getAllPhotos: () => photoWall.getAllCards(),
    selectFrontPhoto,
    setBackground,
    setSnow,
    clearSnow,
    resetView,
    replay,
    toggleLights,
    toggleSpin: () => setSpin(!spinning),
    dispose() {
      stopped = true;
      renderer.setAnimationLoop(null);
      observer.disconnect();
      motion.removeEventListener("change", onMotionChange);
      canvas.removeEventListener("pointerdown", pointerDown);
      canvas.removeEventListener("pointermove", pointerMove);
      canvas.removeEventListener("pointerup", pointerUp);
      canvas.removeEventListener("pointercancel", pointerUp);
      canvas.removeEventListener("lostpointercapture", pointerUp);
      canvas.removeEventListener("wheel", onWheel);
      canvas.removeEventListener("dblclick", resetView);
      canvas.removeEventListener("keydown", keyDown);
      canvas.removeEventListener("webglcontextlost", onContextLost);
      const geometries = new Set<THREE.BufferGeometry>();
      const materials = new Set<THREE.Material>();
      scene.traverse((object) => {
        if (object instanceof THREE.SpotLight) object.shadow.dispose();
        if (object instanceof THREE.InstancedMesh) object.dispose();
        if (object instanceof THREE.Mesh || object instanceof THREE.Points || object instanceof THREE.Line) {
          geometries.add(object.geometry);
          for (const material of [object.material].flat()) materials.add(material);
        }
      });
      for (const geometry of geometries) geometry.dispose();
      for (const material of materials) material.dispose();
      for (const material of warmupMaterials.values()) material.dispose();
      dissolve.dispose();
      winter.dispose();
      magicEffects.dispose();
      photoWall.dispose();
      santa.dispose();
      reflection.dispose();
      renderer.dispose();
    },
  };
}
