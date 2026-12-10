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
    // Hardware Early-Z: render at end of opaque pass (z = 1.0, LEQUAL) so terrain, tree,
    // and indoor parlor walls skip 45%~90% of expensive multi-octave sky fragment shading.
    depthWrite: false,
    depthTest: true,
    depthFunc: THREE.LessEqualDepth,
    toneMapped: false,
    uniforms: {
      uParticles: { value: 0 },
      uAspect: { value: 1 },
      uBackdrop: { value: backdrop },
      uTime: { value: 0 },
      uMotion: { value: 1 },
      uMeteorShower: { value: 0 },
      uFlashEnergy: { value: 0 },
      uFlashColor: { value: new THREE.Color(1.0, 0.76, 0.36) },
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
      uniform float uParticles, uAspect, uTime, uMotion, uMeteorShower, uFlashEnergy;
      uniform vec3 uFlashColor;
      uniform vec2 uBackdrop;
      ${noiseGLSL}

      vec3 stars(vec2 p, float density, float time) {
        vec2 cell = floor(p);
        float chance = hash(cell + 3.1);
        vec2 center = .13 + .74 * vec2(hash(cell + 7.8), hash(cell + 5.7));
        float dist = length(fract(p) - center);
        float aa = max(fwidth(p.y), .007);
        float radius = .009 + .024 * chance;
        float core = (1. - smoothstep(radius - aa * .4, radius + aa * .9, dist))
                   * smoothstep(1. - density, 1., chance);
        float phase = hash(cell + 19.3) * 6.28318;
        float twinkle = mix(1., .58 + .42 * sin(time * (1.3 + 2.4 * hash(cell + 4.9)) + phase), uMotion);
        float temp = hash(cell + 11.7);
        vec3 hue = mix(vec3(.78, .88, 1.0), vec3(1.0, .92, .74), temp);
        return hue * core * twinkle;
      }

      float meteorChannel(vec2 screen, float time, float period, float offset, float seedShift) {
        float shifted = time + offset;
        float cycle = floor(shifted / period);
        float local = mod(shifted, period);
        if (local > 1.05) return 0.;
        float u = local / 1.05;
        vec2 origin = vec2((.14 + .72 * hash(vec2(cycle + seedShift, 1.7))) * uAspect, .82 + .16 * hash(vec2(cycle + seedShift, 4.3)));
        float dirSign = hash(vec2(cycle + seedShift, 9.1)) > .5 ? 1. : -1.;
        vec2 dir = normalize(vec2(dirSign * (.84 + .12 * hash(vec2(cycle, seedShift))), -.44 - .16 * hash(vec2(seedShift, cycle))));
        vec2 head = origin + dir * (u * .42);
        vec2 rel = screen - head;
        float along = dot(rel, -dir);
        float across = abs(dot(rel, vec2(-dir.y, dir.x)));
        float tail = smoothstep(.18, 0., along) * step(0., along);
        float headGlow = exp(-dot(rel, rel) * 14000.) * 1.4;
        float line = exp(-across * 820.) * tail + headGlow;
        float env = sin(u * 3.14159);
        return line * env * 1.3;
      }

      float shootingStar(vec2 screen, float time) {
        if (uMotion < .5 || time <= 0.) return 0.;
        float m = meteorChannel(screen, time, mix(12.0, 3.1, uMeteorShower), 0., 1.0);
        if (uMeteorShower > .5) {
          m += meteorChannel(screen, time, 3.7, 1.3, 17.0);
          m += meteorChannel(screen, time, 4.3, 2.6, 39.0);
        }
        return m;
      }

      vec3 curtain(float longitude, float altitude, float phase, vec3 lowHue, vec3 highHue) {
        float sway = uTime * .068 + phase;
        float folds = noise2(vec2(longitude * 2.1 + phase, sway * .21));
        float hem = .665 + .062 * sin(longitude * 4.1 + sway)
                   + .048 * sin(longitude * 7.2 - sway * .63) + .074 * folds;
        float above = altitude - hem;
        float warp = longitude + .030 * sin(above * 13. + longitude * 4.) + .017 * folds;
        float rays = noise2(vec2(warp * 86., sway * .28)) * .62
                   + noise2(vec2(warp * 218., phase + sway * .12)) * .38;
        float veil = smoothstep(-.026, .016, above)
                   * exp(-max(above, 0.) * (7.8 + 7.5 * folds));
        float seam = exp(-abs(above) * 66.);
        float gaps = .16 + .84 * smoothstep(.15, .84, noise2(vec2(longitude * 2.8, phase + .9)));
        vec3 hue = mix(lowHue, highHue, smoothstep(.022, .165, above) * (.58 + .42 * folds));
        return gaps * (hue * veil * (.30 + 1.35 * rays * rays) + lowHue * .26 * seam);
      }

      void main() {
        vec2 screen = vec2(vUv.x * uAspect, vUv.y);
        vec2 moonUV = vec2(mix(.83, .77, smoothstep(.65, 1.5, uAspect)), .815);
        vec2 moon = (vUv - moonUV) * vec2(uAspect, 1.);
        float lunarDistance = length(moon);
        float dusk = 1. - smoothstep(.42, 1.06, vUv.y);
        vec3 color = mix(vec3(.0016, .0042, .022), vec3(.044, .094, .198), dusk);
        float afterglow = exp(-abs(vUv.y - .565) * 10.5) *
                          (.24 + .76 * smoothstep(.08, .86, vUv.x));
        color += vec3(.138, .048, .028) * afterglow;

        // Subtle winter Milky Way band arching diagonally across the moonlit sky
        vec2 mw = mat2(.82, -.57, .57, .82) * (vUv - vec2(.44, .82));
        float mwBand = exp(-mw.y * mw.y * 34.) * smoothstep(.56, .92, vUv.y);
        float mwDust = noise2(mw * 9.5 + 3.2) * .6 + noise2(mw * 23.) * .4;
        color += vec3(.022, .032, .054) * mwBand * smoothstep(.28, .85, mwDust);

        vec2 wind = screen * vec2(3.1, 21.) + vec2(uTime * .005 * uMotion, 0.);
        float clouds = noise2(wind) * .58 + noise2(wind * 2.37 + 14.) * .29
                     + noise2(wind * 5.1) * .13;
        float cloudBand = exp(-abs(vUv.y - .64 - .068 * sin(screen.x * 2.9)) * 8.6);
        color *= 1. - .26 * cloudBand * smoothstep(.39, .73, clouds);
        color += vec3(.036, .031, .038) * cloudBand * smoothstep(.49, .82, clouds);

        vec3 starlight = stars(screen * 24. + 12.6, .18, uTime)
                       + .48 * stars(screen * 38. + 4.1, .16, uTime)
                       + .26 * stars(screen * 62. + 19.8, .12, uTime);
        float meteor = shootingStar(screen, uTime);
        color += starlight * .62 * smoothstep(.54, .92, vUv.y);
        color += vec3(.88, .94, 1.0) * meteor * smoothstep(.58, .82, vUv.y);
        color *= mix(vec3(1.), vec3(.50, .58, .75), uParticles);

        // Crescent moon, soft inner corona, and delicate atmospheric 22-degree ice halo ring
        color += vec3(.068, .064, .052) * exp(-lunarDistance * 20.);
        color += vec3(.082, .074, .052) * exp(-lunarDistance * 72.);
        float iceRing = exp(-pow((lunarDistance - .082) * 32., 2.)) * .014;
        color += vec3(.42, .56, .74) * iceRing;

        float edge = max(fwidth(moon.y), .0004);
        float disc = 1. - smoothstep(.0125 - edge, .0125 + edge, lunarDistance);
        float occlusion = smoothstep(.0121 - edge, .0121 + edge,
                                     length(moon - vec2(-.0049, .0029)));
        color += disc * vec3(.015, .019, .024);
        color = mix(color, vec3(.97, .89, .70), disc * occlusion);
        color *= 1. - uBackdrop.x - uBackdrop.y;

        if (uBackdrop.x > 0.) {
          vec3 polar = mix(vec3(.0022, .0038, .028), vec3(.014, .084, .118), dusk);
          polar += starlight * .82 * smoothstep(.45, .88, vUv.y);
          polar += vec3(.78, 1.0, .94) * meteor * smoothstep(.52, .80, vUv.y);
          float longitude = (vUv.x - .50) * max(uAspect, 1.06);
          polar += .52 * curtain(longitude * .74 - 1.05, vUv.y + .085, 2.3, vec3(.018, .54, .36), vec3(.42, .12, .68));
          polar += 1.16 * curtain(longitude + .30, vUv.y, .35, vec3(.022, .68, .38), vec3(.34, .10, .62));
          polar += .40 * curtain(longitude * 1.15 - .22, vUv.y - .04, 4.7, vec3(.09, .48, .64), vec3(.58, .15, .54));
          color += polar * uBackdrop.x * mix(1., .82, uParticles);
        }

        if (uBackdrop.y > 0.) {
          vec2 sun = (vUv - vec2(.22, .646)) * vec2(uAspect, 1.);
          float solarDistance = length(sun);
          vec3 zenith = vec3(.024, .026, .098);
          vec3 roseMid = vec3(.62, .22, .22);
          vec3 goldLow = vec3(.90, .44, .16);
          vec3 evening = mix(zenith, roseMid, 1. - smoothstep(.50, 1.06, vUv.y));
          evening = mix(evening, goldLow, exp(-abs(vUv.y - .56) * 7.8) * .68);
          float warmBank = exp(-abs(vUv.y - .585) * 9.2);
          evening += vec3(.38, .165, .036) * warmBank;
          // Emerging twilight stars & optional meteor streaks in the amethyst zenith
          evening += starlight * .42 * smoothstep(.74, .98, vUv.y);
          evening += vec3(1., .92, .78) * meteor * uMeteorShower * smoothstep(.66, .90, vUv.y);
          // Backlit rose-purple cirrus clouds with molten golden lining toward the sun
          float cirrus = smoothstep(.40, .77, clouds) * cloudBand;
          float rimSun = smoothstep(.38, .60, clouds) * (1. - smoothstep(.60, .82, clouds)) * cloudBand;
          float sunNear = exp(-solarDistance * 2.6);
          evening = mix(evening, vec3(.19, .095, .165), cirrus * .68);
          evening += vec3(.98, .52, .18) * rimSun * (.26 + .82 * sunNear);
          evening += vec3(.58, .24, .056) * exp(-solarDistance * 7.4);
          evening += vec3(.36, .16, .042) * exp(-solarDistance * 2.4) * .50;
          float rim = 1. - smoothstep(.021 - edge, .021 + edge, solarDistance);
          evening = mix(evening, vec3(1., .92, .66), rim * (1. - .35 * cirrus));
          color += evening * uBackdrop.y * mix(1., .76, uParticles);
        }

        // Subtle atmospheric sky illumination from live exploding fireworks
        color += uFlashColor * uFlashEnergy * .11 * smoothstep(.42, .94, vUv.y);

        gl_FragColor = vec4(color, 1.);
        #include <colorspace_fragment>
        gl_FragColor.rgb += (hash(gl_FragCoord.xy) - .5) / 255.;
      }
    `,
  });
  const sky = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material);
  sky.frustumCulled = false;
  sky.renderOrder = 1000;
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
  const farHeight = 3.90 + 1.38 * Math.sin(.119 * x + .4) + .64 * Math.sin(.271 * x + .6)
    + .22 * Math.sin(.66 * x);
  const middleHeight = 1.52 + .88 * Math.sin(.139 * x - 1.25) + .35 * Math.sin(.32 * x);
  const valley = 3.8 * THREE.MathUtils.smoothstep(-z, 6, 48);
  return .016 + clearing * (.22 + drift) + rear * farHeight + middle * middleHeight - valley;
}

function createSnowfields(backdrop: THREE.Vector2, snowfall: ReturnType<typeof createSnowfall>, contacts: THREE.DataTexture) {
  // 148x96 retains smooth alpine contours while cutting terrain triangle load by ~74%.
  const terrain = new THREE.PlaneGeometry(250, 128, 148, 96);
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
      uLights: { value: 0 },
      uParticles: { value: 0 },
      uAurora: { value: 0 },
      uFrost: { value: 0 },
      uTime: { value: 0 },
      uTreeColor: { value: new THREE.Color(1.0, 0.54, 0.18) },
      uFlashEnergy: { value: 0 },
      uFlashColor: { value: new THREE.Color(1.0, 0.76, 0.36) },
      uBackdrop: { value: backdrop },
      uSettled: { value: snowfall.texture },
      uSnowpack: snowfall.mean,
      uSite: { value: 0 },
      uVillas: { value: false },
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
      uniform float uLights, uParticles, uAurora, uFrost, uTime, uFlashEnergy;
      uniform vec3 uTreeColor, uFlashColor;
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
        float detailFade = 1. - smoothstep(.008, .042, footprint);
        float crystals = mix(.5, noise2(p * 56. + wind), detailFade);
        float windrows = noise2(vec2(.81 * p.x + .24 * p.y, 3.1 * p.y - .74 * p.x) + 2. * broad);
        float packed = smoothstep(.10, .66, depth);
        float joint = 0.;
        if (uSite > .5 && uSite < 1.5) {
          vec2 t = uVillas ? gardenSlabs(p) : graniteSetts(p);
          vec2 e = min(fract(t), 1. - fract(t));
          float mortar = min(e.x, e.y);
          float aa = clamp(fwidth(mortar), .01, .11);
          joint = 1. - smoothstep(.02 - aa * .45, .075 + aa, mortar);
          if (uVillas) joint *= gardenPath(p, frost);
        }

        // Shallow joints collect the first flakes until powder bridges over them.
        float seed = .52 * (1. - frost) + .28 * (1. - windrows) + .20 * (1. - crystals);
        float load = depth * (.70 + .60 * windrows + .60 * joint * (1. - packed));
        float coat = 1. - exp(-load * (2.8 + 3.6 * (1. - seed)));
        float cover = smoothstep(.035 + .18 * seed, .42 + .29 * seed, load);
        float coverage = clamp(.63 * coat + .57 * cover, 0., 1.);

        vec3 n = normalize(vNormal + vec3((wind - .5) * .042, 0., (broad - .5) * .055));
        float moonWeight = 1. - uBackdrop.x - uBackdrop.y;
        vec3 shadeColor = moonWeight * vec3(.011, .027, .072)
                        + uBackdrop.x * vec3(.012, .028, .068)
                        + uBackdrop.y * vec3(.082, .062, .118);
        vec3 frostColor = moonWeight * vec3(.145, .204, .278)
                        + uBackdrop.x * vec3(.086, .212, .216)
                        + uBackdrop.y * vec3(.52, .318, .248);
        vec3 sunDirection = normalize(vec3(mix(.85, -.85, uBackdrop.y), .24, -.46));
        float light = smoothstep(-.14, .43, dot(n, sunDirection));
        vec3 snow = mix(shadeColor, frostColor, light);
        snow *= .93 + broad * .068 + wind * .034 + frost * .016;
        float sheen = smoothstep(.20, .45, dot(n, normalize(vec3(mix(.8, -.8, uBackdrop.y), .13, -.5))));
        vec3 sheenTint = moonWeight * vec3(.082, .092, .105)
                       + uBackdrop.x * vec3(.048, .12, .115)
                       + uBackdrop.y * vec3(.22, .11, .065);
        snow += sheenTint * sheen;

        // Subtle crisp diamond micro-glints on foreground/midground snow crystals
        vec2 sparkCell = floor(p * 11.5);
        float sparkSeed = hash(sparkCell);
        float sparkDist = length(fract(p * 11.5) - (.2 + .6 * vec2(hash(sparkCell + 5.1), hash(sparkCell + 9.4))));
        float sparkTwinkle = pow(.5 + .5 * sin(uTime * 1.45 + sparkSeed * 84.), 8.0);
        float spark = step(.945, sparkSeed) * (1. - smoothstep(.05, .24, sparkDist))
                    * sparkTwinkle * detailFade * (1. - smoothstep(4., 18., length(p)));
        // Finer secondary glints so the foreground powder reads as crystalline, not matte.
        vec2 fineCell = floor(p * 27.);
        float fineSeed = hash(fineCell + 2.7);
        float fineDist = length(fract(p * 27.) - (.25 + .5 * vec2(hash(fineCell + 1.3), hash(fineCell + 6.6))));
        float fineTwinkle = pow(.5 + .5 * sin(uTime * 2.3 + fineSeed * 131.), 12.0);
        spark += .7 * step(.93, fineSeed) * (1. - smoothstep(.04, .2, fineDist))
               * fineTwinkle * detailFade * (1. - smoothstep(2.5, 11., length(p)));

        float distance = max(-p.y, 0.);
        float mist = smoothstep(10., 85., distance);
        vec3 haze = mix(vec3(.058, .092, .162), vec3(.112, .128, .195),
                        .4 + .6 * smoothstep(-11., 18., p.x));
        haze = haze * moonWeight + uBackdrop.x * vec3(.028, .094, .118)
                                 + uBackdrop.y * vec3(.43, .225, .218);
        float valleyMist = exp(-.50 * abs(vGround.y + 1.5)) * smoothstep(8., 48., distance);
        snow = mix(snow, haze, min(.92, mist * .84 + .24 * valleyMist));
        snow *= mix(vec3(1.), vec3(.40, .49, .65), uParticles);

        // Anchor the solid tree with a soft grounded contact shadow, but dissolve it
        // smoothly for translucent luminous particle trees (keeping a light ice contact for frost).
        vec2 shade = (p - vec2(mix(-.34, .34, uBackdrop.y), .10)) * vec2(.72, .92);
        float radius2 = dot(p, p);
        float solidShadow = 1. - uParticles * (1. - .28 * uFrost);
        float canopyAO = 1. - .46 * solidShadow * exp(-dot(shade, shade) * .78);
        float baseAO = 1. - .58 * solidShadow * exp(-2.4 * radius2);
        snow *= canopyAO * baseAO;

        // Luminous tree bounce light & soft magic center pool for glowing forms
        float bounce = exp(-.34 * radius2) * mix(smoothstep(.04, .58, radius2), 1., uParticles) * (.76 + .24 * wind);
        vec3 warmOrCool = uTreeColor * .32;
        vec3 reflection = mix(warmOrCool, vec3(.055, .21, .24), uAurora);
        reflection = mix(reflection, vec3(.12, .24, .34), uFrost * .65);
        snow += (uLights * 1.38 + .26 * uParticles) * bounce * reflection;

        // Delicate luminous center aura right underneath glowing particle/firefly/crystal trees
        float centerAura = uParticles * exp(-1.10 * radius2) * (.26 + .58 * uLights);
        vec3 auraHue = mix(uTreeColor * .34, vec3(.09, .32, .32), uAurora);
        auraHue = mix(auraHue, vec3(.18, .38, .54), uFrost);
        snow += centerAura * auraHue;
        snow += uFlashColor * uFlashEnergy * .085 * (.5 + .5 * light);

        // Apply snow crystal sparkles boosted by nearby tree light
        vec3 sparkColor = mix(vec3(.65, .78, .92), uTreeColor + vec3(.35), clamp(uLights * exp(-.22 * radius2), 0., 1.));
        snow += sparkColor * spark * (.14 + .24 * light + .42 * uLights * exp(-.24 * radius2));

        // Recover continuous powder normal from the wind field for newly fallen snow,
        // plus broad wind-sculpted dunes so open snowfields carry visible relief.
        float ripples = (.027 * (windrows - .5) + .003 * (frost - .5)) * smoothstep(.015, .5, depth);
        if (uSite < .5) ripples += (.16 * (broad - .5) + .05 * (wind - .5)) * (1. - mist);
        vec3 surface = vec3(p.x, (uSite < .5 ? vGround.y : .13 * depth) + ripples, p.y);
        vec3 layerNormal = normalize(cross(dFdx(surface), dFdy(surface)));
        float relief = dot(layerNormal, sunDirection);
        float scatter = .22 + .78 * smoothstep(-.08, .51, relief);
        vec3 powder = mix(shadeColor * 1.45 + vec3(.024, .031, .044),
                          frostColor * 1.52 + vec3(.062, .076, .086), scatter);
        powder *= .88 + .10 * windrows + .05 * crystals;
        powder *= 1. - .23 * joint * (1. - packed);
        powder += vec3(.055, .068, .082) * smoothstep(.68, .88, crystals) * (.3 + .7 * scatter);
        if (uSite > .5 && uSite < 1.5) {
          for (int i = 0; i < 4; i++) {
            vec2 delta = uLamps[i].xy - p;
            float h = uLamps[i].z * .92;
            vec3 ray = vec3(delta.x, h, delta.y);
            float falloff = h * h / dot(ray, ray);
            powder += vec3(.34, .175, .068) * falloff * falloff * max(0., dot(normalize(ray), layerNormal));
          }
          powder *= texture2D(uContacts, groundUV(p)).r;
        }
        powder = mix(powder, haze, mist * .7) * mix(vec3(1.), vec3(.68, .75, .86), uParticles);
        powder *= (1. - .34 * solidShadow * exp(-dot(shade, shade) * .78))
                * (1. - .42 * solidShadow * exp(-2.4 * radius2));
        powder += (uLights * 1.15 + .22 * uParticles) * bounce * reflection;
        powder += centerAura * auraHue * .85;
        powder += sparkColor * spark * .28;

        snow = uSite > .5 ? powder : mix(snow, powder, coverage);
        if (uSite < .5) {
          // Faint sky reflection: aurora curtains and sunset glow shimmer across the midground snow.
          float reflectBand = smoothstep(5., 22., distance) * (1. - smoothstep(26., 70., distance));
          float drift = .55 + .45 * noise2(vec2(p.x * .09 + uTime * .025, p.y * .05));
          snow += uBackdrop.x * vec3(.010, .085, .060) * reflectBand * drift;
          snow += uBackdrop.y * vec3(.090, .040, .016) * reflectBand * (.6 + .4 * light);
        }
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

// Layered alpine spruce groves frame the distant clearing without crowding the hero tree.
function createDistantPines(random: () => number) {
  const positions: number[] = [];
  const shades: number[] = [];
  const color = new THREE.Color();
  const shadow = new THREE.Color("#253a50");
  const frost = new THREE.Color("#73899f");
  const snowCap = new THREE.Color("#a5b8ca");

  function pine(x: number, z: number, height: number) {
    const ground = snowHeight(x, z) - .06;
    const lean = (random() - .5) * height * .045;
    const whorls = 14;
    const spread = height * (.16 + random() * .06);
    for (let tier = 0; tier < whorls; tier++) {
      const t = (tier + 1) / whorls;
      const reach = spread * (1. - t) ** .78;
      const y = ground + height * (.08 + .92 * t);
      const twist = random() * 2 * Math.PI;
      for (let k = 0; k < 7; k++) {
        const a = twist + (k / 7) * Math.PI * 2;
        const r = reach * (.72 + .42 * random());
        const dx = Math.cos(a) * r, dz = Math.sin(a) * r;
        const tipY = y - (.24 + .14 * random()) * r;
        const stemX = x + lean * t;
        positions.push(
          stemX, y + height * .08, z,
          stemX + dx - dz * .34, tipY + .09 * r, z + dz + dx * .34,
          stemX + dx * 1.12 + dz * .22, tipY, z + dz * 1.12 - dx * .22,
        );
        const litSide = .16 + .24 * (.5 + .5 * Math.cos(a)) + .16 * t + .12 * random();
        color.copy(shadow).lerp(frost, Math.min(1, litSide));
        if (k % 2 === 0 && t > .32) color.lerp(snowCap, .22 * t);
        for (let j = 0; j < 3; j++) shades.push(color.r, color.g, color.b);
      }
    }
  }

  const groves: ReadonlyArray<[number, number, number, number, number]> = [
    [-19, -32, 9, 1.4, 2.2],
    [-11.5, -35, 7, 1.1, 1.9],
    [12.5, -34, 8, 1.2, 2.1],
    [20.5, -36, 9, 1.5, 2.4],
    [-25, -52, 8, 1.9, 3.0],
    [-8, -56, 6, 1.3, 2.1],
    [10, -52, 7, 1.5, 2.3],
    [24, -55, 6, 1.8, 2.8],
  ];
  for (const [center, depth, count, minH, maxH] of groves) {
    for (let i = 0; i < count; i++) {
      pine(
        center + (i - count / 2) * .95 + (random() - .5) * .9,
        depth + (random() - .5) * 3.4,
        minH + (maxH - minH) * random(),
      );
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("color", new THREE.Float32BufferAttribute(shades, 3));
  return new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({
    vertexColors: true,
    side: THREE.DoubleSide,
    toneMapped: false,
  }));
}

export function createWinter(scene: THREE.Scene) {
  let seed = 94527;
  function random() {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return seed / 4294967296;
  }

  const twilight = new THREE.Color("#4e6074");
  const midnight = new THREE.Color("#223247");
  const polarMist = new THREE.Color("#2c545b");
  const sunsetMist = new THREE.Color("#c5858a");
  const fog = new THREE.FogExp2(twilight, .0115);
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
  const builtUniforms = builtSurface.material.uniforms;
  const pines = createDistantPines(random);
  scene.add(sky, ...snowfields, pines, snowfall.flakes);

  const snowAmbient = new THREE.Color();
  const snowNight = new THREE.Color(.79, .89, 1.0);
  const snowPolar = new THREE.Color(.74, .96, .95);
  const snowSunset = new THREE.Color(1.0, .86, .80);
  const flakeLight = new THREE.Color();
  const defaultWarm = new THREE.Color(1.0, .72, .42);
  const warmMixTint = new THREE.Color(1, .95, .86);
  const auroraFlakeTint = new THREE.Color(.46, 1.0, .86);
  const frostFlakeTint = new THREE.Color(.72, .94, 1.0);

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
      surfaceUniforms.uSite.value = builtUniforms.uSite.value = site;
      surfaceUniforms.uVillas.value = builtUniforms.uVillas.value = value === "villas";
      surfaceUniforms.uSettled.value = builtUniforms.uSettled.value = snowfall.texture;
      surfaceUniforms.uSnowpack.value = builtUniforms.uSnowpack.value = snowfall.mean.value;
      if (value === "city" || value === "villas") {
        streetLamps[value].forEach(([x, z, h], i) => {
          surfaceUniforms.uLamps.value[i].set(x, z, h);
          builtUniforms.uLamps.value[i].set(x, z, h);
        });
        const contactTex = place ? prepareContacts(value, place) : noContacts;
        surfaceUniforms.uContacts.value = builtUniforms.uContacts.value = contactTex;
      }
      snowfall.setLocation(value, site);
    },
    update(
      elapsed: number,
      progress: number,
      reducedMotion: boolean,
      particles: number,
      aurora: number,
      frost = 0,
      treeColor: THREE.Color = defaultWarm,
      meteorShower = false,
      flashEnergy = 0,
      flashColor: THREE.Color = defaultWarm,
    ) {
      const dt = Math.max(0, elapsed - lastElapsed);
      lastElapsed = elapsed;
      if (reducedMotion || backdrop.distanceToSquared(targetBackdrop) < .000001) {
        backdrop.copy(targetBackdrop);
      } else {
        backdrop.lerp(targetBackdrop, 1 - Math.exp(-dt * 5.8));
      }

      snowAmbient.copy(snowNight).lerp(snowPolar, backdrop.x * .65).lerp(snowSunset, backdrop.y * .78);
      flakeLight.copy(treeColor).lerp(warmMixTint, .28);
      if (aurora > .01) flakeLight.lerp(auroraFlakeTint, aurora * .85);
      if (frost > .01) flakeLight.lerp(frostFlakeTint, frost * .85);

      snowfall.update(reducedMotion ? 0 : dt, Math.max(progress, particles * .32), flakeLight, snowAmbient);
      sky.material.uniforms.uTime.value = elapsed;
      sky.material.uniforms.uParticles.value = particles;
      sky.material.uniforms.uMotion.value = reducedMotion ? 0 : 1;
      sky.material.uniforms.uMeteorShower.value = meteorShower ? 1 : 0;
      sky.material.uniforms.uFlashEnergy.value = flashEnergy;
      sky.material.uniforms.uFlashColor.value.copy(flashColor);

      for (const u of [surfaceUniforms, builtUniforms]) {
        u.uLights.value = progress;
        u.uParticles.value = particles;
        u.uAurora.value = aurora;
        u.uFrost.value = frost;
        u.uTime.value = elapsed;
        u.uSnowpack.value = snowfall.mean.value;
        u.uBackdrop.value.copy(backdrop);
        u.uTreeColor.value.copy(treeColor);
        u.uFlashEnergy.value = flashEnergy;
        u.uFlashColor.value.copy(flashColor);
      }

      pines.material.color.setRGB(
        (1 - .58 * particles) * (1 + .38 * backdrop.y),
        (1 - .50 * particles) * (1 + .18 * backdrop.x),
        (1 - .36 * particles) * (1 - .18 * backdrop.y),
      );
      fog.color.lerpColors(twilight, midnight, particles).multiplyScalar(1 - backdrop.x - backdrop.y);
      fog.color.r += polarMist.r * backdrop.x + sunsetMist.r * backdrop.y;
      fog.color.g += polarMist.g * backdrop.x + sunsetMist.g * backdrop.y;
      fog.color.b += polarMist.b * backdrop.x + sunsetMist.b * backdrop.y;
    },
  };
}
