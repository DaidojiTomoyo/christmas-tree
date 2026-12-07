import * as THREE from "three";

// One travelling front opens the boughs and seats the ornaments, collar, and gifts from foot to tip.
// All meshes share these uniforms, including the light cable and its optical halos.
const growthShader = `
  uniform float assembly;
  uniform float particles;
  varying float solidity;
  float solidAt(vec3 rest) {
    float level = clamp(rest.y / 6.0, 0.0, 1.0);
    float stagger = .018 * sin(rest.x * 5.1 + rest.z * 3.7) + .013 * length(rest.xz);
    float birth = .15 + .67 * level + stagger;
    float growth = smoothstep(birth, birth + .145, assembly);
    float change = .71 * level + stagger;
    return growth * (1.0 - smoothstep(change, change + .23, particles));
  }
`;

export function createFormation(group: THREE.Group) {
  const assembly = { value: 0 };
  const particles = { value: 0 };
  const prepared = new Set<THREE.Material>();

  group.traverse((object) => {
    if (!(object instanceof THREE.Mesh || object instanceof THREE.Points)) return;
    for (const material of [object.material].flat()) {
      if (prepared.has(material)) continue;
      prepared.add(material);

      // Keep pre-existing needle illumination and its program-cache identity.
      const priorCompile = material.onBeforeCompile.bind(material);
      const previousKey = material.customProgramCacheKey();
      material.customProgramCacheKey = () => previousKey + "-tree-formation";
      material.onBeforeCompile = (shader: THREE.WebGLProgramParametersWithUniforms, renderer: THREE.WebGLRenderer) => {
        priorCompile(shader, renderer);
        shader.uniforms.assembly = assembly;
        shader.uniforms.particles = particles;
        if (material instanceof THREE.ShaderMaterial) {
          // Halos are billboarded around the bulb, so use the bulb as their anchor.
          const anchor = object.geometry.hasAttribute("center") ? "center" : "position";
          shader.vertexShader = growthShader + shader.vertexShader.replace("void main() {", `
            void main() {
              solidity = solidAt((modelMatrix * vec4(${anchor}, 1.)).xyz);
          `);
          shader.fragmentShader = "varying float solidity;\n" + shader.fragmentShader.replace(
            /}\s*$/, "gl_FragColor.a *= smoothstep(.68, 1., solidity);\n}",
          );
          return;
        }
        shader.vertexShader = growthShader + shader.vertexShader.replace("#include <project_vertex>", `
          #include <project_vertex>
          solidity = 1.0;
          if (assembly < 1.0 || particles > 0.0) {
            vec4 rest = vec4(transformed, 1.0);
            #ifdef USE_INSTANCING
              rest = instanceMatrix * rest;
            #endif
            rest = modelMatrix * rest;
            solidity = solidAt(rest.xyz);
            float unfurl = 1.0 - solidity;
            float twistWeight = smoothstep(0.46, 0.95, rest.y);
            float angle = unfurl * .58 * twistWeight;
            rest.xz = mat2(cos(angle), -sin(angle), sin(angle), cos(angle)) * rest.xz;
            rest.xz *= 1.0 - mix(.24, .74, twistWeight) * unfurl;
            rest.y = max(0.0, rest.y - mix(.10, .34, twistWeight) * unfurl);
            mvPosition = viewMatrix * rest;
            gl_Position = projectionMatrix * mvPosition;
          }
        `);
        shader.fragmentShader = "varying float solidity;\n" + shader.fragmentShader.replace(
          "#include <opaque_fragment>", `
            if (solidity < .995) {
              float grain = fract(dot(gl_FragCoord.xy, vec2(.75487767, .56984029)));
              if (solidity <= .001 || grain > smoothstep(.02, .80, solidity)) discard;
              float rim = pow(sin(3.14159 * solidity), 1.35);
              outgoingLight += vec3(.68, .29, .065) * rim;
            }
            #include <opaque_fragment>
          `,
        );
      };
    }
  });
  return (built: number, blend: number) => {
    assembly.value = built;
    particles.value = blend;
    group.visible = built > .13 && blend < 1;
  };
}
