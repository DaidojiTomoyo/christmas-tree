import * as THREE from "three";
import { DEFAULT_SNOW, type Background, type SnowSettings } from "./settings";

// Both the falling flakes and the snow surface read the same patch of ground.
// R stores fresh powder, G stores the height of the underlying alpine terrain.
const GRID = 96;
const SPAN = 36;
const LEFT = -18;
const BACK = -25;
const CEILING = 13;
const COUNT = 2900;

export const snowSurfaceGLSL = `
  uniform sampler2D uSettled;
  uniform float uSite;
  uniform float uSnowpack;
  vec2 groundUV(vec2 p) { return (p - vec2(-18., -25.)) / 36.; }
  float powderDepth(vec2 p) {
    vec2 uv = groundUV(p);
    vec2 edge = min(uv, 1. - uv);
    float inside = smoothstep(.0, .09, min(edge.x, edge.y));
    float localDrift = texture2D(uSettled, uv).r;
    float wind = sin(p.y * 1.16 + .73 * sin(.54*p.x) + .32*p.x);
    float catchment = .96 + .13*wind + .12*cos(.42*p.y-.31*p.x);
    float shelter = 1. - .75*exp(-dot(p*vec2(.74, .85),p*vec2(.74, .85)));
    return (.76*uSnowpack + .24*localDrift) * catchment * shelter * inside;
  }
  float powderHeight(vec2 p) { return .13 * powderDepth(p); }
`;

// Lamps, benches and façades continue to occlude skylight when snow buries the
// bare paving. Each neighborhood keeps its stationary contact shadow texture.
export function createContactMap(shadows: readonly THREE.Vector4[]) {
  const width = shadows.length ? GRID * 2 : 1;
  const data = new Uint8Array(width * width).fill(255);
  const scale = width / SPAN;
  for (const s of shadows) {
    const centerX = (s.x - LEFT) * scale - .5;
    const centerZ = (s.y - BACK) * scale - .5;
    const radiusX = Math.max(.75, s.z * scale);
    const radiusZ = Math.max(.75, s.w * scale);
    for (let iz = Math.max(0, Math.ceil(centerZ - 2 * radiusZ)); iz <= Math.min(width - 1, centerZ + 2 * radiusZ); iz++) {
      for (let ix = Math.max(0, Math.ceil(centerX - 2 * radiusX)); ix <= Math.min(width - 1, centerX + 2 * radiusX); ix++) {
        const r2 = ((ix - centerX) / radiusX) ** 2 + ((iz - centerZ) / radiusZ) ** 2;
        data[iz * width + ix] *= 1 - .51 * Math.exp(-1.75 * r2);
      }
    }
  }
  const texture = new THREE.DataTexture(data, width, width, THREE.RedFormat);
  texture.minFilter = texture.magFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

export function createSnowfall(random: () => number, terrainHeight: (x: number, z: number) => number) {
  const seeds = new Float32Array(COUNT * 3);
  const traits = new Float32Array(COUNT * 3);
  const nextImpact = new Float64Array(COUNT);
  for (let i = 0; i < COUNT; i++) {
    // Bias a gentle share of flakes into mid/foreground so the night reads with layered depth.
    const zBand = i % 5 === 0 ? (-3.5 + random() * 11.8) : (-23 + random() * 32);
    seeds.set([(random() - .5) * 33, random() * CEILING, zBand], i * 3);
    traits.set([.013 + random() ** 2 * .031, random(), random() * 2 * Math.PI], i * 3);
  }

  const clean = new Uint8Array(GRID * GRID * 2);
  for (let z = 0; z < GRID; z++) {
    for (let x = 0; x < GRID; x++) {
      const height = terrainHeight(LEFT + (x + .5) * SPAN / GRID, BACK + (z + .5) * SPAN / GRID);
      clean[(z * GRID + x) * 2 + 1] = Math.round(255 * THREE.MathUtils.clamp((height + 4) / 6, 0, 1));
    }
  }
  type Snowpack = { drifts: Uint8Array<ArrayBuffer>; precipitation: number };
  const deposits = new Map<Background, Snowpack>();
  let pack: Snowpack = { drifts: clean.slice(), precipitation: 0 };
  deposits.set("moon", pack);
  let field = pack.drifts;
  const mean = { value: 0 };
  const texture = new THREE.DataTexture(field, GRID, GRID, THREE.RGFormat);
  texture.minFilter = texture.magFilter = THREE.LinearFilter;
  texture.needsUpdate = true;

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(seeds, 3));
  geometry.setAttribute("flake", new THREE.BufferAttribute(traits, 3));
  const material = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    toneMapped: false,
    uniforms: {
      uTime: { value: 0 },
      uHeight: { value: 900 },
      uLights: { value: 0 },
      uLightColor: { value: new THREE.Color(1.0, 0.74, 0.44) },
      uAmbientTint: { value: new THREE.Color(0.78, 0.88, 1.0) },
      uSize: { value: DEFAULT_SNOW.size },
      uShape: { value: 0 },
      uSite: { value: 0 },
      uSettled: { value: texture },
      uSnowpack: mean,
    },
    vertexShader: `
      uniform float uTime, uHeight, uLights, uSize, uShape;
      attribute vec3 flake;
      varying float vAlpha, vWarm, vAngle, vPointSize, vTilt, vBokeh, vGlint;
      ${snowSurfaceGLSL}
      void main() {
        vec3 p = position;
        float height = mod(position.y - uTime * (.25 + flake.y * .52), 13.);
        p.x = mod(position.x + 16.5 + uTime * .18, 33.) - 16.5;
        p.x += (.18 + .25 * flake.y) * sin(uTime * .56 + flake.z + height * .34);
        if (uSite > 1.5) p.z = -4.65 - mod(position.z + 23., 32.) * .50;
        p.z += .18 * cos(flake.z + uTime * .32);
        float ground = uSite < .5 ? texture2D(uSettled, groundUV(p.xz)).g * 6. - 4.
                                  : (uSite > 1.5 ? -.05 : 0.);
        p.y = height + ground + powderHeight(p.xz);
        vec4 eye = modelViewMatrix * vec4(p, 1.);
        gl_Position = projectionMatrix * eye;

        float dist = max(1., -eye.z);
        vBokeh = 1. - smoothstep(1.6, 6.2, dist);
        float breadth = flake.x * uSize * (uShape < .5 ? (1.15 + .85 * vBokeh) : (uShape < 1.5 ? 2.65 : 2.35));
        vPointSize = clamp(breadth * uHeight * projectionMatrix[1][1] / max(1., 2. * dist), 1.35, 50.);
        gl_PointSize = vPointSize;

        float nearFade = smoothstep(.65, 2.2, dist);
        float bokehSoft = mix(1., .46, vBokeh);
        vAlpha = (.44 + .50 * flake.y) * smoothstep(.0, .065, height)
               * (1. - smoothstep(12.6, 13., height)) * nearFade * bokehSoft;
        vAngle = flake.z + uTime * (.32 + .52 * flake.y);
        float cosT = cos(flake.z * 2. + .58 * uTime);
        vTilt = .60 + .40 * abs(cosT);
        vGlint = pow(max(0., abs(cosT)), 14.) * flake.y;
        vWarm = uLights * exp(-dot(p.xz, p.xz) * .16) * (1. - smoothstep(4.6, 6.8, p.y));
      }`,
    fragmentShader: `
      uniform float uShape;
      uniform vec3 uLightColor, uAmbientTint;
      varying float vAlpha, vWarm, vAngle, vPointSize, vTilt, vBokeh, vGlint;
      float segment(vec2 p, vec2 start, vec2 end) {
        vec2 line = end - start;
        return length(p - start - line * clamp(dot(p - start, line) / dot(line, line), 0., 1.));
      }
      void main() {
        vec2 p = (gl_PointCoord - .5) * 2.;
        float radius = length(p);
        if (radius > 1.) discard;
        // Foreground bokeh discs stay softly luminous like out-of-focus camera snow.
        float crisp = 1. - smoothstep(.06, .98, radius);
        float bokehDisc = (1. - smoothstep(.42, 1., radius)) * (.72 + .28 * (1. - radius * radius));
        float soft = mix(crisp, bokehDisc, vBokeh * .75);
        float alpha = soft;

        if (uShape > .5) {
          float c = cos(vAngle), s = sin(vAngle);
          p = mat2(c, -s, s, c) * p;
          p.y /= vTilt;
          float aa = clamp(1.25 / vPointSize, .022, .28);
          if (uShape < 1.5) {
            float angle = abs(mod(atan(p.y, p.x) + .523599, 1.047198) - .523599);
            vec2 arm = length(p) * vec2(cos(angle), sin(angle));
            float d = segment(arm, vec2(0.), vec2(.94, 0.));
            d = min(d, segment(arm, vec2(.24, 0.), vec2(.36, .14)));
            d = min(d, segment(arm, vec2(.45, 0.), vec2(.66, .25)));
            d = min(d, segment(arm, vec2(.68, 0.), vec2(.84, .18)));
            float coreHex = max(arm.x - .17, abs(arm.y) - .10);
            d = min(d, coreHex);
            alpha = 1. - smoothstep(.030 - .3 * aa, .052 + aa, d);
            alpha = mix(alpha, bokehDisc * .75, vBokeh * .35);
          } else {
            // Soft tumbling snow aggregate with feathered perimeter.
            float d = min(length((p - vec2(-.20, .11)) * vec2(1.08, 1.28)) - .44,
                          length((p - vec2(.20, .02)) * vec2(1.0, 1.18)) - .48);
            d = min(d, length(p - vec2(-.02, -.30)) - .35);
            d += .065 * sin(14. * p.x + 8. * p.y) * sin(11. * p.y);
            alpha = (1. - smoothstep(-.12, aa + .14, d)) * (.68 + .32 * crisp);
          }
          alpha = mix(soft, alpha, smoothstep(2.2, 5.2, vPointSize));
        }
        vec3 snow = mix(uAmbientTint, uLightColor, clamp(vWarm * .92, 0., 1.));
        snow += vec3(.22, .24, .26) * vGlint * (uShape < 1.5 ? .8 : .25);
        gl_FragColor = vec4(snow, alpha * vAlpha);
        #include <colorspace_fragment>
      }`,
  });

  const flakes = new THREE.Points(geometry, material);
  flakes.frustumCulled = false;
  flakes.renderOrder = 5;
  const screen = new THREE.Vector2();
  flakes.onBeforeRender = renderer => {
    material.uniforms.uHeight.value = renderer.getDrawingBufferSize(screen).y;
  };

  let count = 0, speed = 1, time = 0, site = 0;
  let dirtyTexture = false;
  let uploadAccum = 0;
  function setSnow(snow: SnowSettings) {
    const n = Math.round(COUNT * THREE.MathUtils.clamp(snow.density, 0, 100) / 100);
    // Schedule newly enabled flakes at their next actual ground crossing.
    for (let i = count; i < n; i++) {
      const rate = .25 + .52 * traits[3 * i + 1];
      const phase = THREE.MathUtils.euclideanModulo(seeds[3 * i + 1] - time * rate, CEILING);
      nextImpact[i] = time + phase / rate;
    }
    count = n;
    geometry.setDrawRange(0, count);
    flakes.visible = count > 0;
    speed = THREE.MathUtils.clamp(snow.speed, 0, 2);
    material.uniforms.uSize.value = THREE.MathUtils.clamp(snow.size, .5, 2);
    material.uniforms.uShape.value = snow.shape === "crystal" ? 1 : snow.shape === "feather" ? 2 : 0;
  }
  setSnow(DEFAULT_SNOW);

  function land(i: number, at: number) {
    const j = i * 3, phase = traits[j + 2];
    const x = THREE.MathUtils.euclideanModulo(seeds[j] + 16.5 + at * .18, 33) - 16.5
      + (.18 + .25 * traits[j + 1]) * Math.sin(at * .56 + phase);
    const z = (site === 2 ? -4.65 - THREE.MathUtils.euclideanModulo(seeds[j + 2] + 23, 32) * .50 : seeds[j + 2])
      + .18 * Math.cos(phase + at * .32);
    const u = (x - LEFT) * GRID / SPAN - .5;
    const v = (z - BACK) * GRID / SPAN - .5;
    const size = material.uniforms.uSize.value;
    pack.precipitation = Math.min(1, pack.precipitation + .000028 + .000018 * size);
    const reach = 3.5 + .68 * size;
    const crosswind = reach * .59;
    for (let iz = Math.max(0, Math.ceil(v - crosswind)); iz <= Math.min(GRID - 1, v + crosswind); iz++) {
      for (let ix = Math.max(0, Math.ceil(u - reach)); ix <= Math.min(GRID - 1, u + reach); ix++) {
        const dx = (ix - u) / reach;
        const dz = (iz - v) / crosswind;
        const d = dx * dx + dz * dz;
        if (d >= 1) continue;
        const index = (iz * GRID + ix) * 2;
        const amount = (1 - d) ** 2 * (1.5 + 1.5 * size);
        field[index] = Math.min(255, field[index] + Math.round(amount));
      }
    }
  }

  return {
    flakes,
    texture,
    mean,
    setSnow,
    setLocation(value: Background, groundType: number) {
      let next = deposits.get(value);
      if (!next) { next = { drifts: clean.slice(), precipitation: 0 }; deposits.set(value, next); }
      pack = next;
      field = pack.drifts;
      mean.value = pack.precipitation;
      texture.image.data = field;
      texture.needsUpdate = true;
      site = groundType;
      material.uniforms.uSite.value = site;
    },
    clear(value: Background) {
      const target = deposits.get(value);
      if (!target) return;
      target.drifts.set(clean);
      target.precipitation = 0;
      if (target === pack) {
        mean.value = 0;
        texture.needsUpdate = true;
      }
    },
    update(dt: number, lights: number, lightColor: THREE.Color, ambientTint: THREE.Color) {
      material.uniforms.uLights.value = lights;
      material.uniforms.uLightColor.value.copy(lightColor);
      material.uniforms.uAmbientTint.value.copy(ambientTint);
      if (dt <= 0 || speed === 0 || count === 0) return;
      time += dt * speed;
      material.uniforms.uTime.value = time;
      let changed = false;
      for (let i = 0; i < count; i++) {
        if (nextImpact[i] > time) continue;
        land(i, nextImpact[i]);
        nextImpact[i] += CEILING / (.25 + .52 * traits[3 * i + 1]);
        changed = true;
      }
      if (changed) {
        mean.value = pack.precipitation;
        dirtyTexture = true;
      }
      // Batch 96x96 snowpack GPU texture uploads to <= 10Hz instead of 60Hz (visually identical, 83% fewer uploads).
      if (dirtyTexture) {
        uploadAccum += dt;
        if (uploadAccum >= 0.1) {
          uploadAccum = 0;
          dirtyTexture = false;
          texture.needsUpdate = true;
        }
      }
    },
  };
}
