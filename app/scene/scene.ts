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
import { DEFAULT_BACKGROUND, type Background, type SnowSettings, type TreeForm } from "./settings";

export type LightState = "dark" | "lighting" | "lit" | "dimming";
export type { TreeForm } from "./settings";
type Callbacks = {
  onLight: (state: LightState) => void;
  onSpin: (active: boolean) => void;
  onForm: (form: TreeForm) => void;
  onAssembling: (active: boolean) => void;
  onContextLost: () => void;
};

export function createScene(canvas: HTMLCanvasElement, callbacks: Callbacks) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.08;
  // The lamp and architecture are stationary. Bake their shadow only when entering the room.
  renderer.shadowMap.autoUpdate = false;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.65));

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(36, 1, 0.1, 120);
  camera.layers.enable(TREE_LAYER);
  const dissolve = createBackgroundDissolve(renderer, scene, camera);
  const room = new RoomEnvironment();
  const pmrem = new THREE.PMREMGenerator(renderer);
  const reflection = pmrem.fromScene(room, 0.04, 0.1, 60, { size: 64 });
  room.dispose();
  pmrem.dispose();
  scene.environment = reflection.texture;
  scene.environmentIntensity = .52;

  const skyLight = new THREE.HemisphereLight(0xc5d9f1, 0x64786c, .92);
  const moon = new THREE.DirectionalLight(0xe2ecfb, 1.95);
  moon.position.set(4.8, 7.5, -3.4);
  const fill = new THREE.DirectionalLight(0xc5d5e6, 1.42);
  fill.position.set(-4.2, 5.2, 5.5);
  scene.add(skyLight, moon, fill);
  for (const light of [skyLight, moon, fill]) light.layers.enable(TREE_LAYER);
  const exteriorSky = skyLight.color.clone();
  const exteriorGround = skyLight.groundColor.clone();
  const interiorSky = new THREE.Color(0xe8cfab);
  const interiorGround = new THREE.Color(0x73523d);
  const moonColor = moon.color.clone();
  const polarLight = new THREE.Color(0x9ae9dc);
  const sunsetLight = new THREE.Color(0xffc188);
  const nightFill = fill.color.clone();
  const sunsetFill = new THREE.Color(0xf5dbd6);
  const firelitFill = new THREE.Color(0xffc995);

  const winter = createWinter(scene);
  winter.fallingSnow.layers.set(TREE_LAYER);
  const places = new Map<Background, THREE.Group>();
  let activePlace: THREE.Group | undefined;
  let parlor: ReturnType<typeof createParlor> | undefined;
  let background: Background = DEFAULT_BACKGROUND;
  // Indoor and street weights drive the camera and the lighting of the live tree.
  const spaceMix = new THREE.Vector2();
  const spaceFrom = new THREE.Vector2();
  const spaceTo = new THREE.Vector2();
  let cameraDistance = 1;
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
  let elapsed = 0;
  let previousTime = 0;
  let needsFrame = true;
  let assembly = motion.matches ? 1 : 0;
  let form: TreeForm = "fir";
  let blend = 0;
  // The remaining weight belongs to stardust. Interpolating the full vector
  // keeps overlapping effects at the same total brightness on rapid switches.
  const effectMix = new THREE.Vector3();
  const effectFrom = new THREE.Vector3();
  const effectTo = new THREE.Vector3();
  let effectTransition = 1;

  function setForm(next: TreeForm) {
    if (next === form) return;
    form = next;
    if (next !== "fir") {
      effectTo.set(Number(next === "aurora"), Number(next === "frost"), Number(next === "lantern"));
      effectFrom.copy(effectMix);
      effectTransition = blend === 0 || motion.matches ? 1 : 0;
      if (effectTransition === 1) effectMix.copy(effectTo);
    }
    callbacks.onForm(next);
    needsFrame = true;
  }

  function applyBackground(next: Background) {
    background = next;
    if (activePlace) activePlace.visible = false;
    activePlace = places.get(next);
    if (!activePlace && (next === "city" || next === "villas" || next === "living")) {
      if (next === "living") {
        parlor = createParlor();
        activePlace = parlor.group;
        parlor.lighting.traverse(object => object.layers.enable(TREE_LAYER));
        scene.add(parlor.lighting);
      } else {
        activePlace = createNeighborhood(next);
      }
      scene.add(activePlace);
      places.set(next, activePlace);
    }
    if (activePlace) activePlace.visible = true;
    const indoors = next === "living";
    const street = next === "city" || next === "villas";
    spaceFrom.copy(spaceMix);
    spaceTo.set(Number(indoors), Number(street));
    if (!dissolve.active) {
      spaceMix.copy(spaceTo);
      positionCamera();
    }
    renderer.shadowMap.enabled = indoors || spaceMix.x > 0;
    renderer.shadowMap.needsUpdate = indoors;
    winter.setBackground(next, activePlace);
    needsFrame = true;
  }

  function setBackground(next: Background) {
    if (background === next) return;
    const animate = !motion.matches && !document.hidden;
    if (animate) dissolve.capture();
    else dissolve.advance(0, true);
    applyBackground(next);
    if (animate) {
      // Present the live tree again before returning control to the browser.
      draw(previousTime || performance.now());
      previousTime = 0;
    }
  }

  function setSnow(next: SnowSettings) {
    winter.setSnow(next);
    needsFrame = true;
  }

  function clearSnow() {
    winter.clearSnow();
    needsFrame = true;
  }

  function replay() {
    if (motion.matches) {
      // A short stationary fade gives feedback without replaying the vortex.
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
    const azimuth = .145 * spaceMix.x;
    camera.position.set(cameraDistance * Math.sin(azimuth), 3.6, cameraDistance * Math.cos(azimuth));
    camera.lookAt(0, 3.0, 0);
    camera.updateMatrixWorld();
  }

  function resize() {
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    if (!width || !height) return;
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    const headroom = Math.min(48, height * .055);
    const compactLandscape = height <= 480 && width >= 541;
    const controlsSpace = compactLandscape ? 103 : width <= 640 ? 163 : Math.min(172, 83 + height * .115);
    const frameHeight = Math.max(6.28 * height / (height - headroom - controlsSpace), 3.98 / camera.aspect);
    cameraDistance = frameHeight / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)));
    camera.setViewOffset(width, height, 0, (controlsSpace - headroom) * .5, width, height);
    camera.updateProjectionMatrix();
    positionCamera();
    needsFrame = true;
  }

  let dragId: number | null = null;
  let previousX = 0;
  function pointerDown(event: PointerEvent) {
    if (!event.isPrimary || event.button !== 0) return;
    dragId = event.pointerId;
    previousX = event.clientX;
    canvas.setPointerCapture(event.pointerId);
    canvas.classList.add("dragging");
  }
  function pointerMove(event: PointerEvent) {
    if (event.pointerId !== dragId) return;
    const travel = event.clientX - previousX;
    if (travel === 0) return;
    previousX = event.clientX;
    rotate(travel * Math.PI * 2 / Math.max(340, canvas.clientWidth * .78));
  }
  function pointerUp(event: PointerEvent) {
    if (event.pointerId !== dragId) return;
    dragId = null;
    canvas.classList.remove("dragging");
    if (canvas.hasPointerCapture(event.pointerId)) canvas.releasePointerCapture(event.pointerId);
  }
  function keyDown(event: KeyboardEvent) {
    if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
    event.preventDefault();
    rotate((event.key === "ArrowLeft" ? -1 : 1) * Math.PI / 12);
  }

  function draw(now: number) {
    if (document.hidden) {
      previousTime = 0;
      return;
    }
    const dt = previousTime ? THREE.MathUtils.clamp((now - previousTime) / 1000, 0, .25) : 0;
    previousTime = now;
    const goal = lightsOn ? 1 : 0;
    const formGoal = form === "fir" ? 0 : 1;
    const turning = Math.abs(targetAngle - tree.rotation.y) > .0001;
    if (motion.matches && !spinning && !turning && progress === goal && assembly === 1
        && formGoal === blend && effectTransition === 1 && !dissolve.active && !needsFrame) return;

    if (!motion.matches) elapsed += dt;
    if (spinning && dragId === null) targetAngle += dt * .105;
    tree.rotation.y = motion.matches ? targetAngle : THREE.MathUtils.damp(tree.rotation.y, targetAngle, 15, dt);
    if (progress !== goal) {
      progress = motion.matches ? goal : THREE.MathUtils.clamp(progress + (lightsOn ? dt / 2.3 : -dt / .95), 0, 1);
      if (progress === goal) callbacks.onLight(lightsOn ? "lit" : "dark");
    }
    if (assembly < 1) {
      assembly = motion.matches ? 1 : Math.min(1, assembly + dt / 4.6);
      if (assembly === 1) callbacks.onAssembling(false);
    }
    const step = motion.matches ? 1 : dt / .95;
    blend += THREE.MathUtils.clamp(formGoal - blend, -step, step);
    if (effectTransition < 1) {
      effectTransition = Math.min(1, effectTransition + step);
      effectMix.lerpVectors(effectFrom, effectTo, THREE.MathUtils.smoothstep(effectTransition, 0, 1));
    }
    revealSolid(assembly, blend);
    if (solid.visible) decorations.update(progress, elapsed);
    particles.update(assembly, blend, progress, elapsed, effectMix.x, effectMix.y, effectMix.z);
    winter.update(elapsed, progress * THREE.MathUtils.smoothstep(assembly, .15, .9),
      motion.matches, blend, (effectMix.x + effectMix.y) * blend);
    const { x: polar, y: sunset } = winter.backgroundMix;
    const fraction = dissolve.advance(dt, motion.matches);
    if (!spaceMix.equals(spaceTo)) {
      spaceMix.lerpVectors(spaceFrom, spaceTo, fraction);
      if (fraction === 1) spaceMix.copy(spaceTo);
      positionCamera();
    }
    const { x: indoors, y: street } = spaceMix;
    skyLight.color.lerpColors(exteriorSky, interiorSky, indoors);
    skyLight.groundColor.lerpColors(exteriorGround, interiorGround, indoors);
    skyLight.intensity = .92 - .56 * indoors - .17 * street;
    moon.intensity = 1.95 - 1.18 * indoors - .33 * street;
    fill.intensity = 1.42 - .97 * indoors - .26 * street;
    scene.environmentIntensity = .52 - .29 * indoors - .09 * street;
    parlor?.setLightLevel(indoors);
    if (indoors === 0 && background !== "living") renderer.shadowMap.enabled = false;
    moon.color.copy(moonColor).lerp(polarLight, polar).lerp(sunsetLight, sunset);
    moon.position.x = THREE.MathUtils.lerp(4.8, -5.5, sunset);
    fill.color.lerpColors(nightFill, sunsetFill, sunset).lerp(firelitFill, indoors);
    if (background === "living") parlor?.update(elapsed);
    fill.position.x = THREE.MathUtils.lerp(-4.2, 3.2, sunset);
    dissolve.render();
    needsFrame = false;
  }

  const onMotionChange = () => {
    if (motion.matches) setSpin(false);
    needsFrame = true;
  };
  const onContextLost = (event: Event) => {
    event.preventDefault();
    renderer.setAnimationLoop(null);
    callbacks.onContextLost();
  };
  const observer = new ResizeObserver(resize);
  applyBackground(DEFAULT_BACKGROUND);
  observer.observe(canvas);
  resize();
  callbacks.onSpin(spinning);
  callbacks.onForm(form);
  callbacks.onAssembling(assembly < 1);
  motion.addEventListener("change", onMotionChange);
  canvas.addEventListener("pointerdown", pointerDown);
  canvas.addEventListener("pointermove", pointerMove);
  canvas.addEventListener("pointerup", pointerUp);
  canvas.addEventListener("pointercancel", pointerUp);
  canvas.addEventListener("lostpointercapture", pointerUp);
  canvas.addEventListener("keydown", keyDown);
  canvas.addEventListener("webglcontextlost", onContextLost);
  renderer.setAnimationLoop(draw);

  return {
    setForm,
    setBackground,
    setSnow,
    clearSnow,
    replay,
    toggleLights,
    toggleSpin: () => setSpin(!spinning),
    dispose() {
      renderer.setAnimationLoop(null);
      observer.disconnect();
      motion.removeEventListener("change", onMotionChange);
      canvas.removeEventListener("pointerdown", pointerDown);
      canvas.removeEventListener("pointermove", pointerMove);
      canvas.removeEventListener("pointerup", pointerUp);
      canvas.removeEventListener("pointercancel", pointerUp);
      canvas.removeEventListener("lostpointercapture", pointerUp);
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
      dissolve.dispose();
      winter.dispose();
      reflection.dispose();
      renderer.dispose();
    },
  };
}
