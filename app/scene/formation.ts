import * as THREE from "three";

// One travelling front opens the boughs and seats the ornaments from foot to tip.
// All meshes share these uniforms, including the light cable and its optical halos.
const growthShader = `
  uniform float assembly;
  uniform float particles;
  varying float solidity;
  float solidAt(vec3 rest) {
    float level = clamp(rest.y / 6.0, 0.0, 1.0);
    float stagger = .016 * sin(rest.x * 5.1 + rest.z * 3.7) + .012 * length(rest.xz);
    float birth = .17 + .66 * level + stagger;
    float growth = smoothstep(birth, birth + .14, assembly);
    float change = .72 * level + stagger;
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
            /}\s*$/, "gl_FragColor.a *= smoothstep(.72, 1., solidity);\n}",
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
            float angle = unfurl * .55;
            rest.xz = mat2(cos(angle), -sin(angle), sin(angle), cos(angle)) * rest.xz;
            rest.xz *= 1.0 - .75 * unfurl;
            rest.y -= .32 * unfurl;
            mvPosition = viewMatrix * rest;
            gl_Position = projectionMatrix * mvPosition;
          }
        `);
        shader.fragmentShader = "varying float solidity;\n" + shader.fragmentShader.replace(
          "#include <opaque_fragment>", `
            if (solidity < .995) {
              float grain = fract(dot(gl_FragCoord.xy, vec2(.75487767, .56984029)));
              if (solidity <= .001 || grain > smoothstep(.02, .81, solidity)) discard;
              outgoingLight += vec3(.42, .14, .025) * sin(3.14159 * solidity);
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
    group.visible = built > .14 && blend < 1;
  };
}
