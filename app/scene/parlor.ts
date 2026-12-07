import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";

const roomPosition = `
  varying vec3 roomPoint;
  float grain(vec2 p) {
    vec3 q = fract(p.xyx * vec3(.1031, .1030, .0973));
    q += dot(q, q.yzx + 33.33);
    return fract((q.x + q.y) * q.z);
  }
`;

function surface(color: string, pattern: string, roughness = .8) {
  const material = new THREE.MeshStandardMaterial({ color, roughness });
  material.customProgramCacheKey = () => pattern;
  material.onBeforeCompile = shader => {
    shader.vertexShader = "varying vec3 roomPoint;\n" + shader.vertexShader.replace(
      "#include <worldpos_vertex>", "#include <worldpos_vertex>\nroomPoint = (modelMatrix * vec4(transformed, 1.)).xyz;",
    );
    shader.fragmentShader = roomPosition + shader.fragmentShader.replace(
      "#include <color_fragment>", "#include <color_fragment>\n" + pattern,
    );
  };
  return material;
}

function fireplaceGlow() {
  const material = new THREE.ShaderMaterial({
    uniforms: { fireTime: { value: 0 } }, transparent: true, depthWrite: false,
    blending: THREE.AdditiveBlending, toneMapped: false,
    vertexShader: `varying vec2 vUv; void main() {
      vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
    }`,
    fragmentShader: `varying vec2 vUv; uniform float fireTime;
      void main() {
        float x = vUv.x * 2. - 1., y = vUv.y;
        float heat = 0.;
        for (int i = 0; i < 9; ++i) {
          float k = float(i), phase = fireTime * (1.3 + .15 * sin(k)) + k * 2.4;
          float height = .48 + .19 * sin(phase * 1.3) + .16 * sin(k * 4.34);
          float u = y / height;
          float centre = -.77 + k * .19 + .09 * sin(phase + u * 5.) * u;
          float width = (.06 + .065 * sin(k * 4.1 + .5) * sin(k * 4.1 + .5)) * (1. - .78 * min(1., u));
          heat += exp(-pow((x - centre) / width, 2.)) * (1. - smoothstep(.46, 1., u));
        }
        vec3 fire = mix(vec3(.99,.105,.009), vec3(1.,.77,.25), clamp(heat - .17,0.,1.));
        float edge = smoothstep(0.,.075,y) * (1. - smoothstep(.88,1.,abs(x)));
        gl_FragColor = vec4(fire, edge * min(.97, heat));
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1.55, 1.08), material);
  mesh.position.set(-2.65, 1.03, -3.86);
  return mesh;
}

export function createParlor() {
  const group = new THREE.Group();
  group.name = "Fireside drawing room";
  const standard = (color: string, roughness = .8, metalness = 0) =>
    new THREE.MeshStandardMaterial({ color, roughness, metalness });
  const oak = surface("#63442f", `
    float fibres = sin(roomPoint.y * 36. + roomPoint.x * 4. + sin(roomPoint.z * 13.));
    diffuseColor.rgb *= .87 + .10 * fibres + .08 * grain(floor(roomPoint.xy * 45.));
  `);
  const floor = surface("#755440", `
    vec2 p = mat2(.9397, .342, -.342, .9397) * roomPoint.xz;
    float row = floor(p.x / .27);
    vec2 cell = vec2(p.x / .27, (p.y + grain(vec2(row,5.)) * 2.8) / 2.7);
    vec2 edges = min(fract(cell), 1. - fract(cell));
    float seam = smoothstep(0., .014, min(edges.x, edges.y * 10.));
    float fibres = sin(p.x * 157. + sin(p.y * 4.2) + 6. * sin(9. * p.x + p.y * .85));
    diffuseColor.rgb *= (.72 + .23 * grain(floor(cell)) + .055 * fibres) * (.58 + .42 * seam);
    diffuseColor.rgb *= 1. - .48 * exp(-dot(roomPoint.xz,roomPoint.xz) * .62);
    diffuseColor.rgb *= .64 + .36 * smoothstep(-4.35,-2.1,roomPoint.z);
  `, .55);
  const plaster = surface("#586759", `
    float pool = exp(-length((roomPoint.xy - vec2(-2.65,1.45)) * vec2(.55,.52)));
    diffuseColor.rgb *= (.94 + .08 * grain(floor(roomPoint.xy * 95.))) * (.72 + .26 * smoothstep(0.,4.,roomPoint.y));
    diffuseColor.rgb += vec3(.085,.026,.004) * pool;
  `);
  const paint = surface("#3e5145", `
    float side = smoothstep(.02,.62,abs(roomPoint.x+2.65));
    diffuseColor.rgb *= (.81+.18*side) * (.79+.2*smoothstep(.4,3.8,roomPoint.y));
  `), shadowPaint = standard("#29362f");
  const mould = standard("#818774"), cornice = standard("#bdb49d");
  const bronze = standard("#514437", .4, .52), brass = standard("#b19260", .35, .66);
  const stone = surface("#b0a391", `
    float vein = sin(roomPoint.x * 6.8 + roomPoint.y * 5. + 2.5*sin(roomPoint.y * 3.6 + roomPoint.x * 2.));
    diffuseColor.rgb *= .91 + .09 * smoothstep(.0,.28,abs(vein)) + .045 * grain(floor(roomPoint.xy * 70.));
  `, .57);
  const firebrick = standard("#241b19"), castIron = standard("#211e1c", .57, .24);
  const rug = surface("#6e3d36", `
    vec2 r = roomPoint.xz - vec2(0.,.55);
    vec2 border = vec2(3.45, 2.4) - abs(r);
    float edge = min(border.x,border.y);
    float braid = smoothstep(.02,.033,edge) * (1.-smoothstep(.047,.061,edge))
      + smoothstep(.15,.167,edge)*(1.-smoothstep(.18,.20,edge));
    float diamonds = abs(fract(r.x*2.)-.5) + abs(fract(r.y*2.)-.5);
    float motif = smoothstep(.19,.23,diamonds)*(1.-smoothstep(.25,.29,diamonds));
    diffuseColor.rgb = mix(diffuseColor.rgb,vec3(.31,.198,.102),clamp(.78*braid+.22*motif,0.,1.));
    diffuseColor.rgb *= (.90+.10*grain(floor(r*160.))) * (1.-.66*exp(-dot(r+vec2(0.,.55),r+vec2(0.,.55))*.85));
  `);
  const velvet = standard("#495649", .98);
  const linen = surface("#bfac91", `diffuseColor.rgb *= .94 + .065 * grain(floor(roomPoint.xy * 120.));`);
  linen.side = THREE.DoubleSide;
  const batches = new Map<THREE.Material, THREE.BufferGeometry[]>();
  const transform = new THREE.Object3D();
  const cube = new THREE.BoxGeometry(1, 1, 1);
  function place(source: THREE.BufferGeometry, material: THREE.Material, x: number, y: number, z: number,
    width = 1, height = 1, depth = 1, ry = 0, rz = 0) {
    transform.position.set(x, y, z);
    transform.rotation.set(0, ry, rz);
    transform.scale.set(width, height, depth);
    transform.updateMatrix();
    const geometry = source.index ? source.toNonIndexed() : source.clone();
    geometry.applyMatrix4(transform.matrix);
    if (!batches.has(material)) batches.set(material, []);
    batches.get(material)!.push(geometry);
  }
  function box(mat: THREE.Material, x: number, y: number, z: number, w: number, h: number, d: number, ry = 0) {
    place(cube, mat, x, y, z, w, h, d, ry);
  }

  // Leave a true opening behind the French casement, including its sill and reveal.
  const left = .45, right = 4.95, sill = 1.04, lintel = 5.92, wallZ = -4.48;
  box(floor, 0, -.085, 4.3, 48, .15, 17.8);
  box(rug, 0, .002, .55, 6.9, .017, 4.8);
  box(plaster, (-24 + left) / 2, 4.7, wallZ, left + 24, 9.4, .24);
  box(plaster, (24 + right) / 2, 4.7, wallZ, 24 - right, 9.4, .24);
  box(plaster, (left + right) / 2, sill / 2, wallZ, right - left, sill, .24);
  box(plaster, (left + right) / 2, (lintel + 9.4) / 2, wallZ, right - left, 9.4 - lintel, .24);
  box(cornice, 0, 7.34, 3.6, 48, .18, 17);
  for (const [y,h,d] of [[7.12,.15,.28],[7.23,.10,.40],[7.30,.07,.53]]) box(cornice,0,y,wallZ,48,h,d);

  for (const [a,b] of [[-23,left],[right,23]]) {
    box(paint,(a+b)/2,.90,-4.305,b-a,1.8,.10);
    box(oak,(a+b)/2,.13,-4.23,b-a,.26,.15);
    box(mould,(a+b)/2,1.85,-4.23,b-a,.085,.17);
    for (let x = a+.12; x+1.13 < b; x+=1.44) {
      for (const dx of [0,1.13]) box(mould,x+dx,1.03,-4.232,.037,1.22,.045);
      for (const y of [.42,1.64]) box(mould,x+.565,y,-4.232,1.15,.037,.045);
    }
  }
  const jamb = shadowPaint;
  for (const x of [left,right]) box(paint,x,(sill+lintel)/2,-4.33,.18,lintel-sill+.18,.32);
  for (const y of [sill,lintel]) box(paint,(left+right)/2,y,-4.33,right-left+.26,.16,.32);
  box(oak,(left+right)/2,sill-.06,-4.24,right-left+.40,.13,.54);
  for (let i=1;i<4;i++) box(jamb,left+(right-left)*i/4,(sill+lintel)/2,-4.38,i===2?.09:.048,lintel-sill,.105);
  for (let i=1;i<4;i++) box(jamb,(left+right)/2,sill+(lintel-sill)*i/4,-4.38,right-left,.048,.10);
  box(brass,2.77,3.12,-4.29,.035,.20,.06);
  const rod = new THREE.CylinderGeometry(1,1,1,16);
  place(rod,bronze,2.71,6.18,-4.03,.041,5.54,.041,0,Math.PI/2);
  for (const [x,w] of [[.57,.61],[4.88,.84]]) {
    const cloth = new THREE.PlaneGeometry(1,1,72,14);
    const attr = cloth.getAttribute("position");
    for (let i=0;i<attr.count;i++) {
      const u=attr.getX(i)+.5,v=attr.getY(i)+.5;
      const fold=Math.cos(u*Math.PI*12);
      attr.setXYZ(i,(u-.5)*w*(1+.19*(1-v)),.1+v*6.03+.027*fold*(1-v),.10*fold+.035*Math.cos(u*12.+v*3.));
    }
    cloth.computeVertexNormals();
    place(cloth,linen,x,0,-3.99);
    cloth.dispose();
  }

  // Cast-iron firebox, limestone jambs, inner bevel, and a projecting mantel shelf.
  const chimneyX=-2.65;
  box(paint,chimneyX,3.62,-4.20,3.6,7.22,.39);
  box(stone,chimneyX,.115,-3.45,3.96,.23,1.56);
  box(firebrick,chimneyX,1.14,-3.99,2.20,1.98,.16);
  for(const x of [chimneyX-1.31,chimneyX+1.31]) {
    box(stone,x,1.14,-3.83,.56,2.0,.56);
    box(stone,x,.39,-3.72,.68,.33,.70);
    box(stone,x,1.91,-3.70,.72,.24,.68);
    box(stone,x,2.03,-3.65,.76,.09,.77);
  }
  for(const x of [chimneyX-.94,chimneyX+.94]) box(castIron,x,1.06,-3.89,.14,1.56,.20);
  box(castIron,chimneyX,1.82,-3.89,2.02,.20,.20);
  box(stone,chimneyX,2.21,-3.83,3.45,.35,.61);
  box(stone,chimneyX,2.43,-3.79,3.70,.12,.70);
  box(stone,chimneyX,2.55,-3.77,3.92,.16,.85);
  const fire = fireplaceGlow();
  group.add(fire);
  const embers = new THREE.MeshStandardMaterial({color:0x421f16,emissive:0xb5340d,emissiveIntensity:.28,roughness:.97});
  for(let i=0;i<6;i++) place(rod,i%2?firebrick:embers,chimneyX+(i-2.5)*.097,.37+i%3*.08,-3.88+i%2*.14,.080,1.48,.11,(i%2-.5)*.65,Math.PI/2-.12*(i%3));
  const hearthLight = new THREE.PointLight(0xffa25d,17,8,2);
  hearthLight.position.set(chimneyX,1.13,-2.95);
  const lighting = new THREE.Group();
  lighting.add(hearthLight);

  function arch(width:number, height:number) {
    const r=width/2, s=new THREE.Shape();
    s.moveTo(-r,0); s.lineTo(r,0); s.lineTo(r,height-r);
    s.absarc(0,height-r,r,0,Math.PI,false); s.lineTo(-r,0);
    return new THREE.ShapeGeometry(s,36);
  }
  const mirror = surface("#8d8171", `
    vec3 ray = reflect(normalize(roomPoint-cameraPosition),vec3(0.,0.,1.));
    vec2 reflected = roomPoint.xy + ray.xy * (12. / max(.23,ray.z));
    vec2 win = (reflected - vec2(-5.8,4.9)) / vec2(2.8,2.7);
    float frame = 1. - smoothstep(.9,1.,max(abs(win.x),abs(win.y)));
    vec2 paneDist = abs(fract((win+1.)*vec2(2.,1.5))-.5);
    float panes = 1.-smoothstep(.44,.49,max(paneDist.x,paneDist.y));
    diffuseColor.rgb *= .51 + .23*smoothstep(1.5,6.,reflected.y);
    diffuseColor.rgb += vec3(.043,.082,.13)*panes*frame;
  `, .37);
  mirror.metalness = .48;
  for(const [w,h,z,m] of [[2.16,2.73,-3.975,bronze],[2.08,2.68,-3.964,brass],[1.98,2.62,-3.95,mirror]] as const) {
    const g=arch(w,h); place(g,m,chimneyX,2.77+(2.16-w)*.5,z); g.dispose();
  }
  const candle = standard("#dec9a5"), waxLight = new THREE.MeshBasicMaterial({color:0xffe5a7});
  const sphere = new THREE.SphereGeometry(1,16,12);
  for (const [x,h] of [[-4.01,.46],[-3.77,.32],[-1.35,.43]]) {
    place(rod,brass,x,2.68,-3.73,.12,.075,.12);
    place(rod,brass,x,2.83,-3.73,.028,.28,.028);
    place(rod,candle,x,2.98+h/2,-3.73,.045,h,.045);
    place(sphere,waxLight,x,3.005+h,-3.73,.021,.053,.021);
  }

  // Built-in shelves, a reading settee, and a brass lamp set the room's scale.
  const books=[standard("#64423b"),standard("#495346"),standard("#584f44"),standard("#38454b"),standard("#988366")];
  box(shadowPaint,-6.69,3.0,-4.12,3.66,5.95,.45);
  for(const x of [-8.45,-6.72,-4.92]) box(oak,x,3.0,-3.83,.12,5.9,.58);
  for(let row=0;row<5;row++) {
    const base=1.18+row*.96;
    box(oak,-6.69,base,-3.83,3.64,.11,.67);
    for(let j=0;j<15;j++) {
      if((row*7+j*3)%11<3||j===7)continue;
      const h=.49+.25*(.5+.5*Math.sin(row*13+j*5.1)),x=-8.28+j*.216;
      box(books[(j+row*2)%books.length],x,base+.055+h/2,-3.72,.14+(j%3)*.019,h,.30);
      box(brass,x,base+.17,-3.563,.104,.014,.012);
    }
  }
  const soft = new RoundedBoxGeometry(1,1,1,3,.18);
  place(soft,velvet,-6.13,.70,-1.78,3.25,.56,1.44);
  place(soft,velvet,-6.13,1.34,-2.31,3.28,1.21,.49);
  for(const x of [-7.62,-4.64]) place(soft,velvet,x,1.02,-1.76,.33,.77,1.52);
  for(const x of [-7.0,-5.34]) place(soft,velvet,x,1.024,-1.68,1.47,.23,1.14);
  for(const x of [-7.39,-4.87]) for(const z of [-2.23,-1.21]) place(rod,oak,x,.25,z,.08,.42,.07);
  const sideX=4.78;
  place(rod,oak,sideX,1.25,-2.42,.65,.12,.65);
  place(rod,oak,sideX,.68,-2.42,.105,1.1,.105);
  place(rod,bronze,sideX,.13,-2.42,.45,.15,.45);
  place(rod,brass,sideX,1.39,-2.42,.25,.13,.25);
  place(rod,brass,sideX,1.92,-2.42,.044,1.0,.044);
  const shade = new THREE.CylinderGeometry(.35,.56,.72,48,1,false);
  const lampshade = new THREE.MeshStandardMaterial({color:0xe5cba1,emissive:0xffb974, emissiveIntensity:.44,roughness:.95});
  place(shade,lampshade,sideX,2.55,-2.42);
  const readingLight=new THREE.PointLight(0xffcd91,10,7,2);
  readingLight.position.set(sideX,2.31,-2.39); lighting.add(readingLight);
  const roomLight = new THREE.SpotLight(0xffdaaf, 95, 19, 1.12, .88, 2);
  roomLight.position.set(-4.9, 5.35, 2.6);
  roomLight.target.position.set(-1.15, 1.35, -3.55);
  roomLight.castShadow = true;
  roomLight.shadow.mapSize.set(1024, 1024);
  roomLight.shadow.bias = -.0003;
  roomLight.shadow.normalBias = .024;
  roomLight.shadow.radius = 2;
  lighting.add(roomLight, roomLight.target);

  // A real garden seen between the mullions. Its ground receives the outdoor snow.
  const garden = standard("#74868e");
  box(garden,0,-.09,-26,60,.08,43);
  const gardenWall=standard("#555e61"), cap=standard("#a4aeb0");
  box(gardenWall,3,.55,-12.8,37,1.20,.50); box(cap,3,1.20,-12.8,37,.10,.68);
  const trunk=standard("#3f3e38"), limbs=new THREE.CylinderGeometry(.48,1,1,7);
  const start=new THREE.Vector3(),end=new THREE.Vector3(),up=new THREE.Vector3(0,1,0);
  const twig = new THREE.Object3D();
  function branch(a:THREE.Vector3,b:THREE.Vector3,r:number) {
    const axis=b.clone().sub(a);
    twig.position.copy(a).lerp(b,.5);
    twig.scale.set(r,axis.length(),r);
    twig.quaternion.setFromUnitVectors(up,axis.normalize());
    twig.updateMatrix();
    const g=limbs.toNonIndexed().applyMatrix4(twig.matrix);
    if(!batches.has(trunk)) batches.set(trunk,[]);
    batches.get(trunk)!.push(g);
  }
  for(const [x,z,h] of [[3.7,-13.7,5.8],[8.3,-10.6,4.9],[-1.5,-17.2,5.4]]) {
    start.set(x,0,z); end.set(x+.22,h*.79,z+.2);branch(start,end,.115);
    for(let j=0;j<13;j++){
      const a=j*2.399,h0=h*(.32+.035*j), l=(1-j/20)*1.62;
      start.set(x+.12,h0,z+.12);end.set(start.x+Math.cos(a)*l,h0+l*1.26,start.z+Math.sin(a)*l);
      branch(start,end,.053*(1-j/23));
      const mid=start.clone().lerp(end,.60);
      for(const d of [-1,1]) branch(mid,new THREE.Vector3(end.x+d*.33,end.y+.51,end.z+d*.38),.022);
    }
  }
  for(const [material,parts] of batches) {
    const geometry=mergeGeometries(parts);
    if (geometry) {
      const mesh = new THREE.Mesh(geometry, material);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      group.add(mesh);
    }
    for(const part of parts)part.dispose();
  }
  for(const geometry of [cube,rod,sphere,soft,shade,limbs]) geometry.dispose();
  const lamps = [hearthLight, readingLight, roomLight].map(light => ({ light, intensity: light.intensity }));
  return {
    group, lighting, shadow: roomLight.shadow,
    setLightLevel(level: number) {
      lighting.visible = level > 0;
      for (const lamp of lamps) lamp.light.intensity = lamp.intensity * level;
    },
    update(time: number) { fire.material.uniforms.fireTime.value = time; },
  };
}
