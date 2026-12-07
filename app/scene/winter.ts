import * as THREE from "three";
import type { Background } from "./settings";
import { createContactMap, createSnowfall, snowSurfaceGLSL } from "./snowfall";
import { pavingGLSL, streetLamps } from "./paving";

const noiseGLSL = `
  float hash(vec2 p) {
    vec3 q = fract(p.xyx * vec3(.1031, .1030, .0973));
    q += dot(q, q.yzx + 33.33);
    return fract((q.x + q.y) * q.z);
  }
  float noise2(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1,0)), f.x),
               mix(hash(i + vec2(0,1)), hash(i + vec2(1,1)), f.x), f.y);
  }
`;

function createSky(backdrop: THREE.Vector2) {
  const material = new THREE.ShaderMaterial({
    depthWrite: false,
    depthTest: false,
    toneMapped: false,
    uniforms: {
      uParticles: { value: 0 }, uAspect: { value: 1 },
      uBackdrop: { value: backdrop }, uTime: { value: 0 },
    },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = vec4(position.xy, 1.0, 1.0);
      }
    `,
    fragmentShader: `
      varying vec2 vUv;
      uniform float uParticles, uAspect, uTime;
      uniform vec2 uBackdrop;
      ${noiseGLSL}
      float stars(vec2 p, float density) {
        vec2 cell = floor(p);
        float chance = hash(cell + 3.1);
        vec2 center = .13 + .74 * vec2(hash(cell + 7.8), hash(cell + 5.7));
        float distanceToStar = length(fract(p) - center);
        float aa = max(fwidth(p.y), .008);
        float radius = .008 + .020 * chance;
        return (1. - smoothstep(radius - aa * .4, radius + aa * .8, distanceToStar))
               * smoothstep(1. - density, 1., chance);
      }
      vec3 curtain(float longitude, float altitude, float phase) {
        float sway = uTime * .065 + phase;
        float folds = noise2(vec2(longitude * 2.0 + phase, sway * .19));
        float hem = .675 + .058 * sin(longitude * 4.1 + sway)
                   + .045 * sin(longitude * 7.2 - sway * .63) + .070 * folds;
        float above = altitude - hem;
        float warp = longitude + .028 * sin(above * 13. + longitude * 4.) + .015 * folds;
        float rays = noise2(vec2(warp * 84., sway * .25)) * .64
                   + noise2(vec2(warp * 213., phase)) * .36;
        float veil = smoothstep(-.025, .015, above)
                   * exp(-max(above, 0.) * (8.5 + 8. * folds));
        float seam = exp(-abs(above) * 69.);
        float gaps = .14 + .86 * smoothstep(.16, .84, noise2(vec2(longitude * 2.8, phase + .9)));
        vec3 hue = mix(vec3(.017, .53, .28), vec3(.22, .077, .42),
                       smoothstep(.028, .16, above) * (.56 + .42 * folds));
        return gaps * (hue * veil * (.28 + 1.25 * rays * rays)
                     + vec3(.027, .143, .098) * seam);
      }
      void main() {
        vec2 screen = vec2(vUv.x * uAspect, vUv.y);
        vec2 moonUV = vec2(mix(.84, .77, smoothstep(.65, 1.5, uAspect)), .805);
        vec2 moon = (vUv - moonUV) * vec2(uAspect, 1.);
        float lunarDistance = length(moon);
        float dusk = 1. - smoothstep(.44, 1.06, vUv.y);
        vec3 color = mix(vec3(.0020, .0048, .024), vec3(.049, .097, .194), dusk);
        float afterglow = exp(-abs(vUv.y - .57) * 11.) *
                          (.22 + .78 * smoothstep(.10, .85, vUv.x));
        color += vec3(.127, .042, .021) * afterglow;

        vec2 wind = screen * vec2(3.1, 21.);
        float clouds = noise2(wind) * .60 + noise2(wind * 2.37 + 14.) * .28
                     + noise2(wind * 5.1) * .12;
        float cloudBand = exp(-abs(vUv.y - .64 - .07 * sin(screen.x * 3.)) * 9.);
        color *= 1. - .25 * cloudBand * smoothstep(.40, .73, clouds);
        color += vec3(.034, .027, .030) * cloudBand * smoothstep(.49, .82, clouds);

        float starlight = stars(screen * 25. + 12.6, .16) + .44 * stars(screen * 36., .14);
        color += vec3(.44, .52, .61) * starlight * smoothstep(.56, .93, vUv.y);
        color *= mix(vec3(1.), vec3(.47, .56, .73), uParticles);
        color += vec3(.063, .059, .047) * exp(-lunarDistance * 22.);
        color += vec3(.070, .063, .044) * exp(-lunarDistance * 75.);

        float edge = max(fwidth(moon.y), .0004);
        float disc = 1. - smoothstep(.011 - edge, .011 + edge, lunarDistance);
        float occlusion = smoothstep(.0108 - edge, .0108 + edge,
                                     length(moon - vec2(-.0044, .0026)));
        color += disc * vec3(.011, .013, .014);
        color = mix(color, vec3(.93, .84, .65), disc * occlusion);
        color *= 1. - uBackdrop.x - uBackdrop.y;

        if (uBackdrop.x > 0.) {
          vec3 polar = mix(vec3(.0035, .0040, .026), vec3(.016, .082, .103), dusk);
          polar += vec3(.56, .67, .80) * starlight * smoothstep(.48, .88, vUv.y);
          float longitude = (vUv.x - .50) * max(uAspect, 1.06);
          polar += .43 * curtain(longitude * .75 - 1., vUv.y + .085, 2.3);
          polar += curtain(longitude + .30, vUv.y, .35);
          color += polar * uBackdrop.x * mix(1., .76, uParticles);
        }
        if (uBackdrop.y > 0.) {
          vec2 sun = (vUv - vec2(.22, .648)) * vec2(uAspect, 1.);
          float solarDistance = length(sun);
          vec3 evening = mix(vec3(.030, .041, .110), vec3(.62, .236, .185),
                             1. - smoothstep(.48, 1.08, vUv.y));
          float warmBank = exp(-abs(vUv.y - .586) * 10.);
          evening += vec3(.32, .135, .026) * warmBank;
          float cirrus = smoothstep(.42, .77, clouds) * cloudBand;
          evening = mix(evening, vec3(.19, .105, .155), cirrus * .72);
          evening += vec3(.46, .193, .044) * exp(-solarDistance * 9.);
          float rim = 1. - smoothstep(.019 - edge, .019 + edge, solarDistance);
          evening = mix(evening, vec3(1., .86, .53), rim * (1. - .45 * cirrus));
          color += evening * uBackdrop.y * mix(1., .72, uParticles);
        }
        gl_FragColor = vec4(color, 1.);
        #include <colorspace_fragment>
        gl_FragColor.rgb += (hash(gl_FragCoord.xy) - .5) / 255.;
      }
    `,
  });
  const sky = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material);
  sky.frustumCulled = false;
  sky.renderOrder = -100;
  const size = new THREE.Vector2();
  sky.onBeforeRender = (renderer) => {
    renderer.getDrawingBufferSize(size);
    material.uniforms.uAspect.value = size.x / Math.max(size.y, 1);
  };
  return sky;
}

// Wind-sculpted banks in the clearing lead into two overlapping alpine ridges.
function snowHeight(x: number, z: number) {
  const distance = x * x + z * z;
  const clearing = 1 - Math.exp(-distance * .04);
  const drift = .20 * Math.sin(.32 * x + .16 * z + .76 * Math.sin(.16 * z))
    + .24 * Math.cos(.40 * z - .09 * x) + .14 * Math.sin(.43 * x - .18 * z);
  const rear = Math.exp(-(((z + 68 - 4 * Math.sin(x * .09)) / 6.9) ** 2));
  const middle = Math.exp(-(((z + 34 + 2.1 * Math.sin(x * .115)) / 5.3) ** 2));
  const farHeight = 3.60 + 1.28 * Math.sin(.119 * x + .4) + .58 * Math.sin(.271 * x + .6)
    + .17 * Math.sin(.66 * x);
  const middleHeight = 1.42 + .84 * Math.sin(.139 * x - 1.25) + .32 * Math.sin(.32 * x);
  const valley = 3.8 * THREE.MathUtils.smoothstep(-z, 6, 48);
  return .016 + clearing * (.22 + drift) + rear * farHeight + middle * middleHeight - valley;
}

function createSnowfields(backdrop: THREE.Vector2, snowfall: ReturnType<typeof createSnowfall>, contacts: THREE.DataTexture) {
  const terrain = new THREE.PlaneGeometry(250, 128, 294, 184);
  terrain.rotateX(-Math.PI / 2);
  terrain.translate(0, 0, -40);
  const vertices = terrain.getAttribute("position");
  for (let i = 0; i < vertices.count; i++) {
    vertices.setY(i, snowHeight(vertices.getX(i), vertices.getZ(i)));
  }
  terrain.computeVertexNormals();

  const parameters = {
    toneMapped: false,
    uniforms: {
      uLights: { value: 0 }, uParticles: { value: 0 }, uAurora: { value: 0 },
      uBackdrop: { value: backdrop }, uSettled: { value: snowfall.texture },
      uSnowpack: snowfall.mean, uSite: { value: 0 }, uVillas: { value: false },
      uContacts: { value: contacts },
      uLamps: { value: streetLamps.city.map(([x, z, h]) => new THREE.Vector3(x, z, h)) },
    },
    vertexShader: `
      varying vec3 vGround, vNormal;
      ${snowSurfaceGLSL}
      void main() {
        vGround = position;
        if (uSite > .5) vGround.y = uSite > 1.5 ? -.047 : .001;
        vGround.y += powderHeight(position.xz);
        vNormal = uSite > .5 ? vec3(0.,1.,0.) : normal;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(vGround, 1.);
      }
    `,
    fragmentShader: `
      varying vec3 vGround, vNormal;
      uniform float uLights, uParticles, uAurora;
      uniform vec2 uBackdrop;
      uniform bool uVillas;
      uniform sampler2D uContacts;
      uniform vec3 uLamps[4];
      ${snowSurfaceGLSL}
      ${noiseGLSL}
      ${pavingGLSL}
      void main() {
        vec2 p = vGround.xz;
        float depth = powderDepth(p);
        if (uSite > .5 && (depth < .0001 || (uSite > 1.5 && p.y > -4.35))) discard;
        float broad = noise2(p * .38);
        float wind = noise2(p * vec2(1.6, 2.4) + 1.5 * broad);
        float frost = noise2(p * 16. + wind);
        float footprint = max(length(dFdx(p)), length(dFdy(p)));
        float crystals = mix(.5, noise2(p * 56. + wind), 1.-smoothstep(.008,.040,footprint));
        float windrows = noise2(vec2(.81*p.x+.24*p.y, 3.1*p.y-.74*p.x) + 2.*broad);
        float packed = smoothstep(.10, .66, depth);
        float joint = 0.;
        if (uSite > .5 && uSite < 1.5) {
          vec2 t = uVillas ? gardenSlabs(p) : graniteSetts(p);
          vec2 e = min(fract(t), 1.-fract(t));
          float mortar = min(e.x,e.y);
          float aa = clamp(fwidth(mortar), .01, .11);
          joint = 1.-smoothstep(.02-aa*.45,.075+aa,mortar);
          if (uVillas) joint *= gardenPath(p, frost);
        }
        // Shallow joints collect the first flakes. Individual facets of stone
        // still show between the grains until the powder bridges over them.
        float seed = .52*(1.-frost) + .28*(1.-windrows) + .20*(1.-crystals);
        float load = depth*(.70 + .60*windrows + .60*joint*(1.-packed));
        float coat = 1.-exp(-load*(2.8 + 3.6*(1.-seed)));
        float cover = smoothstep(.035+.18*seed, .42+.29*seed, load);
        float coverage = clamp(.63*coat + .57*cover, 0., 1.);
        vec3 n = normalize(vNormal + vec3((wind - .5) * .038, 0., (broad - .5) * .052));
        float moonWeight = 1. - uBackdrop.x - uBackdrop.y;
        vec3 shadeColor = moonWeight * vec3(.010, .025, .067)
                        + uBackdrop.x * vec3(.012, .024, .064) + uBackdrop.y * vec3(.080, .066, .116);
        vec3 frostColor = moonWeight * vec3(.131, .186, .254)
                        + uBackdrop.x * vec3(.081, .19, .195) + uBackdrop.y * vec3(.48, .304, .25);
        vec3 sunDirection = normalize(vec3(mix(.85, -.85, uBackdrop.y), .24, -.46));
        float light = smoothstep(-.14, .43, dot(n, sunDirection));
        vec3 snow = mix(shadeColor, frostColor, light);
        snow *= .93 + broad * .065 + wind * .031 + frost * .014;
        float sheen = smoothstep(.22, .45, dot(n, normalize(vec3(.8, .13, -.5))));
        snow += vec3(.075, .082, .082) * sheen;

        float distance = max(-p.y, 0.);
        float mist = smoothstep(10., 85., distance);
        vec3 haze = mix(vec3(.060, .092, .157), vec3(.111, .124, .185),
                        .4 + .6 * smoothstep(-11., 18., p.x));
        haze = haze * moonWeight + uBackdrop.x * vec3(.030, .088, .109)
                                 + uBackdrop.y * vec3(.39, .215, .222);
        float valleyMist = exp(-.50 * abs(vGround.y + 1.5)) * smoothstep(8., 48., distance);
        snow = mix(snow, haze, min(.92, mist * .85 + .23 * valleyMist));
        snow *= mix(vec3(1.), vec3(.38, .46, .61), uParticles);

        // Two scales of contact shadow anchor the trunk and the low canopy.
        vec2 shade = (p - vec2(mix(-.36, .36, uBackdrop.y), .12)) * vec2(.78, 1.);
        float radius2 = dot(p, p);
        snow *= (1. - .44 * exp(-dot(shade, shade))) * (1. - .61 * exp(-4. * radius2));
        float bounce = exp(-.43 * radius2) * smoothstep(.01, .46, radius2) * (.72 + .30 * wind);
        vec3 reflection = mix(vec3(.235, .108, .027), vec3(.035, .158, .20), uAurora);
        snow += (uLights + .12 * uParticles) * bounce * reflection;
        // Recover the continuous powder normal from the wind field, avoiding
        // the faceted lighting of the much coarser alpine terrain geometry.
        float ripples = (.027*(windrows-.5) + .003*(frost-.5))*smoothstep(.015,.5,depth);
        vec3 surface = vec3(p.x, (uSite < .5 ? vGround.y : .13*depth) + ripples, p.y);
        vec3 layerNormal = normalize(cross(dFdx(surface), dFdy(surface)));
        float relief = dot(layerNormal,sunDirection);
        float scatter = .22 + .78*smoothstep(-.08,.51,relief);
        vec3 powder = mix(shadeColor*1.45 + vec3(.024,.031,.044),
                          frostColor*1.52 + vec3(.060,.073,.082), scatter);
        powder *= .88 + .10*windrows + .05*crystals;
        powder *= 1.-.23*joint*(1.-packed);
        powder += vec3(.05,.063,.075)*smoothstep(.68,.88,crystals)*(.3+.7*scatter);
        if (uSite > .5 && uSite < 1.5) {
          for (int i=0; i<4; i++) {
            vec2 delta = uLamps[i].xy-p;
            float h = uLamps[i].z*.92;
            vec3 ray = vec3(delta.x,h,delta.y);
            float falloff = h*h / dot(ray,ray);
            powder += vec3(.32,.165,.062)*falloff*falloff*max(0.,dot(normalize(ray),layerNormal));
          }
          powder *= texture2D(uContacts,groundUV(p)).r;
        }
        powder = mix(powder,haze,mist*.7) * mix(vec3(1.),vec3(.66,.73,.84),uParticles);
        powder *= (1.-.34*exp(-dot(shade,shade))) * (1.-.42*exp(-4.*radius2));
        powder += (uLights+.12*uParticles)*bounce*reflection;
        snow = uSite > .5 ? powder : mix(snow, powder, coverage);
        gl_FragColor = vec4(snow, uSite > .5 ? coverage : 1.);
        #include <colorspace_fragment>
        gl_FragColor.rgb += (hash(gl_FragCoord.xy) - .5) / 265.;
      }
    `,
  };
  const natural = new THREE.Mesh(terrain, new THREE.ShaderMaterial(parameters));
  const built = new THREE.Mesh(terrain, new THREE.ShaderMaterial({ ...parameters, transparent: true, depthWrite: false }));
  built.visible = false;
  return [natural, built] as const;
}

// Small isolated stands give the snowbanks a sense of scale at the horizon.
function createDistantPines(random: () => number) {
  const positions: number[] = [];
  const shades: number[] = [];
  const color = new THREE.Color();
  const shadow = new THREE.Color("#30465e");
  const frost = new THREE.Color("#697b90");
  function pine(x: number, z: number, height: number) {
    const ground = snowHeight(x, z);
    const lean = (random() - .5) * height * .05;
    const whorls = 17;
    const spread = height * (.12 + random() * .05);
    for (let tier = 0; tier < whorls; tier++) {
      const t = (tier + 1) / whorls;
      const reach = spread * (1. - t) ** .79;
      const y = ground + height * (.09 + .91 * t);
      const twist = random() * 2 * Math.PI;
      for (let k = 0; k < 9; k++) {
        const a = twist + k / 9 * Math.PI * 2;
        const r = reach * (.72 + .4 * random());
        const dx = Math.cos(a) * r, dz = Math.sin(a) * r;
        const tipY = y - (.25 + .14 * random()) * r;
        const stemX = x + lean * t;
        positions.push(stemX, y + height * .074, z,
          stemX + dx - dz * .32, tipY + .08 * r, z + dz + dx * .32,
          stemX + dx * 1.10 + dz * .21, tipY, z + dz * 1.10 - dx * .21);
        color.copy(shadow).lerp(frost, .18 + .18 * Math.cos(a) + .14 * random());
        for (let j = 0; j < 3; j++) shades.push(color.r, color.g, color.b);
      }
    }
  }
  for (const [center, depth, count] of [[-14, -35, 7], [18, -38, 4], [8, -51, 3]]) {
    for (let i = 0; i < count; i++) {
      pine(center + (i - count / 2) * .70 + random() * .46, depth + random() * 1.6,
        .52 + 1.07 * random());
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("color", new THREE.Float32BufferAttribute(shades, 3));
  return new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({
    vertexColors: true, side: THREE.DoubleSide, toneMapped: false,
  }));
}

export function createWinter(scene: THREE.Scene) {
  let seed = 94527;
  function random() {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return seed / 4294967296;
  }

  const twilight = new THREE.Color("#536476");
  const midnight = new THREE.Color("#28394d");
  const polarMist = new THREE.Color("#34575e");
  const sunsetMist = new THREE.Color("#bf8991");
  const fog = new THREE.FogExp2(twilight, .012);
  scene.background = midnight;
  scene.fog = fog;

  const backdrop = new THREE.Vector2();
  const targetBackdrop = new THREE.Vector2();
  const sky = createSky(backdrop);
  const snowfall = createSnowfall(random, snowHeight);
  const noContacts = createContactMap([]);
  const contacts = new Map<"city" | "villas", THREE.DataTexture>();
  function prepareContacts(value: "city" | "villas", place: THREE.Group) {
    let texture = contacts.get(value);
    if (!texture) {
      texture = createContactMap(place.userData.snowContacts ?? []);
      contacts.set(value, texture);
    }
    return texture;
  }
  const snowfields = createSnowfields(backdrop, snowfall, noContacts);
  const [naturalSurface, builtSurface] = snowfields;
  const surfaceUniforms = naturalSurface.material.uniforms;
  const pines = createDistantPines(random);
  scene.add(sky, ...snowfields, pines, snowfall.flakes);

  let lastElapsed = 0;
  return {
    backgroundMix: backdrop,
    fallingSnow: snowfall.flakes,
    prepareContacts,
    setSnow: snowfall.setSnow,
    clearSnow: snowfall.clear,
    dispose() {
      snowfall.texture.dispose();
      noContacts.dispose();
      for (const texture of contacts.values()) texture.dispose();
      contacts.clear();
    },
    setBackground(value: Background, place?: THREE.Group) {
      const built = value === "city" || value === "villas" || value === "living";
      const site = value === "living" ? 2 : Number(built);
      targetBackdrop.set(Number(value === "aurora"), Number(value === "sunset"));
      pines.visible = !built;
      naturalSurface.visible = !built;
      builtSurface.visible = built;
      surfaceUniforms.uSite.value = site;
      surfaceUniforms.uVillas.value = value === "villas";
      if (value === "city" || value === "villas") {
        streetLamps[value].forEach(([x,z,h],i) => surfaceUniforms.uLamps.value[i].set(x,z,h));
        surfaceUniforms.uContacts.value = place ? prepareContacts(value, place) : noContacts;
      }
      snowfall.setLocation(value, site);
    },
    update(elapsed: number, progress: number, reducedMotion: boolean, particles: number, aurora: number) {
      const dt = Math.max(0, elapsed - lastElapsed);
      lastElapsed = elapsed;
      if (reducedMotion || backdrop.distanceToSquared(targetBackdrop) < .000001) {
        backdrop.copy(targetBackdrop);
      } else {
        backdrop.lerp(targetBackdrop, 1 - Math.exp(-dt * 5.8));
      }
      snowfall.update(reducedMotion ? 0 : dt, progress * (1 - aurora));
      sky.material.uniforms.uTime.value = elapsed;
      sky.material.uniforms.uParticles.value = particles;
      surfaceUniforms.uLights.value = progress;
      surfaceUniforms.uParticles.value = particles;
      surfaceUniforms.uAurora.value = aurora;
      pines.material.color.setRGB(
        (1 - .62 * particles) * (1 + .36 * backdrop.y),
        (1 - .54 * particles) * (1 + .14 * backdrop.x),
        (1 - .39 * particles) * (1 - .20 * backdrop.y),
      );
      fog.color.lerpColors(twilight, midnight, particles).multiplyScalar(1 - backdrop.x - backdrop.y);
      fog.color.r += polarMist.r * backdrop.x + sunsetMist.r * backdrop.y;
      fog.color.g += polarMist.g * backdrop.x + sunsetMist.g * backdrop.y;
      fog.color.b += polarMist.b * backdrop.x + sunsetMist.b * backdrop.y;
    },
  };
}
