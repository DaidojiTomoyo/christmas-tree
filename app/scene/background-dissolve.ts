import * as THREE from "three";

export const TREE_LAYER = 1;
const DURATION_MS = 950;

export function createBackgroundDissolve(renderer: THREE.WebGLRenderer, world: THREE.Scene, camera: THREE.Camera) {
  const size = new THREE.Vector2();
  let texture: THREE.FramebufferTexture | null = null;
  let startedAt: number | null = null;
  const overlay = new THREE.Scene();
  const screenCamera = new THREE.Camera();
  const uniforms = {
    previousFrame: { value: null as THREE.FramebufferTexture | null },
    opacity: { value: 0 },
    uvScale: { value: new THREE.Vector2(1, 1) },
  };
  const material = new THREE.ShaderMaterial({
    uniforms, transparent: true, depthTest: false, depthWrite: false, toneMapped: false,
    vertexShader: `varying vec2 screenUV;
      void main() {
        screenUV = position.xy * .5 + .5;
        gl_Position = vec4(position.xy, 0., 1.);
      }`,
    // The source was copied after tone mapping. Its texels are already in display space.
    fragmentShader: `uniform sampler2D previousFrame;
      uniform vec2 uvScale;
      uniform float opacity;
      varying vec2 screenUV;
      void main() {
        vec2 uv = .5 + (screenUV - .5) * uvScale;
        gl_FragColor = vec4(texture2D(previousFrame, uv).rgb, opacity);
      }`,
  });
  const screen = new THREE.BufferGeometry();
  screen.setAttribute("position", new THREE.Float32BufferAttribute([-1,-1,0, 3,-1,0, -1,3,0], 3));
  const triangle = new THREE.Mesh(screen, material);
  triangle.frustumCulled = false;
  overlay.add(triangle);

  function renderBackdrop() {
    const mask = camera.layers.mask;
    camera.layers.set(0);
    renderer.render(world, camera);
    camera.layers.mask = mask;
    if (!texture || startedAt === null) return;
    renderer.getDrawingBufferSize(size);
    const scale = (size.x / size.y) / (texture.image.width / texture.image.height);
    uniforms.uvScale.value.set(Math.min(1, scale), Math.min(1, 1 / scale));
    const clear = renderer.autoClear;
    renderer.autoClear = false;
    renderer.render(overlay, screenCamera);
    renderer.autoClear = clear;
  }

  return {
    get active() { return startedAt !== null; },
    prepare() {
      return renderer.compileAsync(overlay, screenCamera);
    },
    capture(now: number) {
      // An interrupted switch starts at the mixture currently on screen.
      renderBackdrop();
      renderer.getDrawingBufferSize(size);
      if (!texture || texture.image.width !== size.x || texture.image.height !== size.y) {
        texture?.dispose();
        texture = new THREE.FramebufferTexture(size.x, size.y);
        texture.minFilter = texture.magFilter = THREE.LinearFilter;
        uniforms.previousFrame.value = texture;
      }
      renderer.copyFramebufferToTexture(texture);
      startedAt = now;
      uniforms.opacity.value = 1;
    },
    advance(now: number, reducedMotion: boolean) {
      if (startedAt === null) return 1;
      if (reducedMotion || now - startedAt >= DURATION_MS) {
        startedAt = null;
        uniforms.opacity.value = 0;
        return 1;
      }
      const fraction = THREE.MathUtils.smootherstep(now - startedAt, 0, DURATION_MS);
      uniforms.opacity.value = 1 - fraction;
      return fraction;
    },
    render() {
      if (startedAt === null) {
        renderer.render(world, camera);
        return;
      }
      renderBackdrop();
      // Keep the destination depth buffer so the architecture still occludes live snow.
      const background = world.background;
      const mask = camera.layers.mask;
      const clear = renderer.autoClear;
      renderer.autoClear = false;
      world.background = null;
      camera.layers.set(TREE_LAYER);
      renderer.render(world, camera);
      camera.layers.mask = mask;
      world.background = background;
      renderer.autoClear = clear;
    },
    dispose() {
      texture?.dispose();
      material.dispose();
      screen.dispose();
    },
  };
}
