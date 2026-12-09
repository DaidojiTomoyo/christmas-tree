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
export type { TreeForm, LightPalette, LightPattern, MagicSettings } from "./settings";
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
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.75));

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
  const fireworks = createFireworks();
  scene.add(fireworks.points);

  // Magic effects sit on TREE_LAYER so ribbons, aura, shockwaves & cursor dust stay sharp over dissolves.
  const magicEffects = createMagicEffects();
  magicEffects.group.traverse(object => object.layers.set(TREE_LAYER));
  scene.add(magicEffects.group);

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
  const effectMix = new THREE.Vector3();
  const effectFrom = new THREE.Vector3();
  const effectTo = new THREE.Vector3();
  let effectTransition = 1;

  const activeBounceColor = new THREE.Color(1.0, 0.54, 0.18);
  const auroraBounce = new THREE.Color(0.24, 0.92, 0.80);
  const frostBounce = new THREE.Color(0.50, 0.84, 1.0);
  const lanternBounce = new THREE.Color(1.0, 0.62, 0.22);
  const coolLanternBounce = new THREE.Color(0.45, 0.86, 0.98);

  function paletteToFireworkIndex() {
    if (form === "aurora") return 2;
    if (form === "frost" || palette === "frost") return 3;
    if (palette === "festive") return 1;
    return 0;
  }

  function setForm(next: TreeForm) {
    if (next === form) return;
    form = next;
    if (next !== "fir") {
      effectTo.set(Number(next === "aurora"), Number(next === "frost"), Number(next === "lantern"));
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
    magic = { ...next };
    needsFrame = true;
  }

  function launchFirework() {
    if (motion.matches) return;
    fireworks.launchSalvo(background === "living", paletteToFireworkIndex());
    magicEffects.triggerShockwave();
    needsFrame = true;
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
      await idle();
      if (stopped) return;
      const preferred = preparationFor(requestedBackground);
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
    ignitionWaveSent = false;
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
    const introDolly = 1 + (1 - introEase) * .095;
    const dist = baseCameraDistance * zoom * introDolly;
    const azimuth = .145 * spaceMix.x;
    const clampedPitch = pitch * (1 - spaceMix.x * .38);
    const camY = THREE.MathUtils.clamp(3.56 + clampedPitch * 2.45 - (1 - introEase) * .35, 2.50, 4.78);
    camera.position.set(dist * Math.sin(azimuth), camY, dist * Math.cos(azimuth));
    camera.lookAt(0, 2.98 + clampedPitch * .22, 0);
    camera.updateMatrixWorld();
  }

  function resize() {
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    if (!width || !height) return;
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    const headroom = Math.min(44, height * .05);
    const compactLandscape = height <= 480 && width >= 541;
    // Slimmer floating capsule HUD frees desktop stage while keeping portrait & landscape greetings clear of gifts.
    const controlsSpace = compactLandscape ? 108 : width <= 640 ? 168 : Math.min(142, 70 + height * .094);
    const frameHeight = Math.max(6.42 * height / Math.max(120, height - headroom - controlsSpace), 4.02 / camera.aspect);
    baseCameraDistance = frameHeight / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)));
    camera.setViewOffset(width, height, 0, (controlsSpace - headroom) * .48, width, height);
    camera.updateProjectionMatrix();
    positionCamera();
    needsFrame = true;
  }

  const raycaster = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  const sparklePlane = new THREE.Plane(new THREE.Vector3(0, 0, 1), -0.9);
  const sparkleHit = new THREE.Vector3();
  function emitSparkleAtPointer(clientX: number, clientY: number, burst: number) {
    if (motion.matches) return;
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    ndc.set(
      ((clientX - rect.left) / rect.width) * 2 - 1,
      -((clientY - rect.top) / rect.height) * 2 + 1,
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
      emitSparkleAtPointer(event.clientX, event.clientY, 16);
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
    if (spinning && dragId === null) targetAngle += dt * .11;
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
      }
    }

    const step = motion.matches ? 1 : dt / .90;
    blend += THREE.MathUtils.clamp(formGoal - blend, -step, step);
    if (effectTransition < 1) {
      effectTransition = Math.min(1, effectTransition + step);
      effectMix.lerpVectors(effectFrom, effectTo, THREE.MathUtils.smoothstep(effectTransition, 0, 1));
    }

    const fraction = dissolve.advance(now, motion.matches);
    let moveCamera = Math.abs(zoom - prevZoom) > .00005 || Math.abs(pitch - prevPitch) > .00005 || assembly !== prevAssembly;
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

    revealSolid(assembly, blend);
    if (solid.visible) decorations.update(progress, elapsed);
    particles.update(assembly, blend, progress, elapsed, effectMix.x, effectMix.y, effectMix.z);

    // Unified bounce color driven by active tree form and lighting palette.
    const solidLightColor = decorations.getLightColor();
    const auroraW = effectMix.x * blend;
    const frostW = effectMix.y * blend;
    const lanternW = effectMix.z * blend;
    activeBounceColor.copy(solidLightColor);
    if (auroraW > .001) activeBounceColor.lerp(auroraBounce, auroraW);
    if (frostW > .001) activeBounceColor.lerp(frostBounce, frostW);
    if (lanternW > .001) {
      activeBounceColor.lerp(palette === "frost" ? coolLanternBounce : lanternBounce, lanternW);
    }
    const effectiveLight = progress * THREE.MathUtils.smoothstep(assembly, .15, .90);

    // Update live fireworks & dynamic PBR tree lights
    fireworks.update(dt, elapsed, magic.fireworksShow, background === "living", motion.matches);
    const flashEnergy = fireworks.flashEnergy;
    const shimmerBeat = motion.matches ? 1 : (0.94 + 0.06 * Math.sin(elapsed * 2.4));
    treeHeartLight.color.copy(activeBounceColor);
    treeHeartLight.intensity = effectiveLight * (11.5 - 3.5 * indoors) * shimmerBeat;
    starPointLight.color.copy(activeBounceColor).lerp(new THREE.Color(1, 0.94, 0.76), 0.35);
    starPointLight.intensity = effectiveLight * 6.5 * shimmerBeat;

    magicEffects.update(
      dt,
      elapsed,
      assembly,
      effectiveLight,
      magic.ribbon,
      magic.aura,
      activeBounceColor,
      auroraW,
      frostW,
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
    skyLight.color.lerpColors(exteriorSky, interiorSky, indoors);
    skyLight.groundColor.lerpColors(exteriorGround, interiorGround, indoors);
    skyLight.intensity = .94 - .55 * indoors - .16 * street + flashEnergy * .35 * (1 - indoors);
    moon.intensity = 2.02 - 1.20 * indoors - .34 * street + flashEnergy * .55 * (1 - indoors);
    fill.intensity = 1.44 - .96 * indoors - .25 * street;
    scene.environmentIntensity = .58 - .31 * indoors - .09 * street;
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
  void prepareBackgrounds();

  return {
    setForm,
    setLightPalette,
    setLightPattern,
    setMagic,
    launchFirework,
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
      reflection.dispose();
      renderer.dispose();
    },
  };
}
