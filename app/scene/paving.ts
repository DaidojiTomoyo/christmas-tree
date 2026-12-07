// Positions also drive the pools of warm light in freshly fallen snow.
export const streetLamps = {
  city: [[-4.50, -5.80, 3.90], [5.13, -8.70, 3.95], [-8.62, -11.10, 3.68], [4.35, -18.02, 3.50]],
  villas: [[-3.17, -7.31, 1.58], [3.18, -11.27, 1.58], [-7.68, -10.74, 1.50], [10.60, -9.43, 1.50]],
} as const;

// The powder and the paving share the exact same mortar lines.
export const pavingGLSL = `
  vec2 graniteSetts(vec2 p) {
    vec2 t = mat2(.94,.34,-.34,.94) * p * vec2(2.8, 5.5);
    t.x += .5 * mod(floor(t.y), 2.);
    return t;
  }
  vec2 gardenSlabs(vec2 p) {
    vec2 t = p * vec2(1.23, 2.08);
    t.x += .5 * mod(floor(t.y), 2.);
    return t;
  }
  float gardenPath(vec2 p, float grit) {
    float center = 1.32 * sin(p.y*.17 + .65) - .085*p.y;
    return 1. - smoothstep(1.48, 1.74, abs(p.x-center) + .09*grit);
  }
`;
