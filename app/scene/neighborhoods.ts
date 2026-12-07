import * as THREE from "three";
import { pavingGLSL, streetLamps } from "./paving";

type Place = "city" | "villas";
type Surface = "paint" | "brick" | "stone" | "wood" | "slate" | "metal" | "glass" | "lit" | "snow" | "needles";
type Shape = "box" | "post" | "round" | "gable" | "twig";
type Frame = { x: number; z: number; angle: number };

const noise = `
  float rand2(vec2 p) {
    vec3 q = fract(vec3(p.xyx)*.1031);
    q += dot(q,q.yzx+33.33);
    return fract((q.x+q.y)*q.z);
  }
  float noise2(vec2 p) {
    vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
    return mix(mix(rand2(i),rand2(i+vec2(1.,0.)),f.x),mix(rand2(i+vec2(0.,1.)),rand2(i+1.),f.x),f.y);
  }
`;

function finishMaterial(surface: Surface, lights: THREE.Vector3[]) {
  const material = new THREE.MeshStandardMaterial({
    color: 0xffffff, roughness: surface === "glass" ? .24 : surface === "metal" ? .42 : .91,
    metalness: surface === "metal" ? .49 : surface === "glass" ? .32 : .025,
    envMapIntensity: surface === "glass" ? .75 : .23,
  });
  material.customProgramCacheKey = () => "winter-architecture-" + surface;
  material.onBeforeCompile = (shader) => {
    shader.uniforms.windowLights = { value: lights };
    shader.vertexShader = "varying vec3 vSite; varying vec2 vFaceUV;\n" + shader.vertexShader.replace("#include <begin_vertex>", `
      #include <begin_vertex>
      vSite=(modelMatrix*instanceMatrix*vec4(position,1.)).xyz;
      vFaceUV=uv;
    `);
    const finish: Record<Surface, string> = {
      paint: "diffuseColor.rgb*=.89+.15*noise2(p*.84)+.06*noise2(p*9.);",
      brick: `
        vec2 course=p*vec2(2.6,6.8);
        course.x+=mod(floor(course.y),2.)*.5;
        vec2 edge=min(fract(course),1.-fract(course));
        float brick=smoothstep(.016,.055,min(edge.x,edge.y));
        diffuseColor.rgb*=mix(1.09,.77+.31*rand2(floor(course)),brick);
      `,
      stone: `
        vec2 block=p*vec2(.76,2.38); block.x+=mod(floor(block.y),2.)*.5;
        vec2 edge=min(fract(block),1.-fract(block));
        float joint=1.-smoothstep(.002,.027,min(edge.x,edge.y));
        diffuseColor.rgb*=.94+.10*noise2(p*5.)-.18*joint;
      `,
      wood: "diffuseColor.rgb*=.86+.22*noise2(p*vec2(18.,.5))+.055*sin(p.x*67.+noise2(p)*3.);",
      slate: "diffuseColor.rgb*=.90+.08*noise2(p*12.)+.08*smoothstep(.07,.20,fract((p.y+p.x*.035)*4.));",
      metal: "diffuseColor.rgb*=.95+.06*noise2(p*12.);",
      glass: "diffuseColor.rgb*=.53+.68*vFaceUV.y+.15*noise2(vSite.xy*.9);",
      lit: "diffuseColor.rgb*=.76+.25*vFaceUV.y+.08*noise2(vSite.xy);",
      snow: "diffuseColor.rgb*=.94+.065*noise2(p*4.);",
      needles: "diffuseColor.rgb*=.75+.39*noise2(vSite.xz*3.7+vSite.y)+.16*noise2(p*20.);",
    };
    shader.fragmentShader = "uniform vec3 windowLights[12]; varying vec3 vSite; varying vec2 vFaceUV;\n" + noise + shader.fragmentShader.replace("#include <color_fragment>", `
      #include <color_fragment>
      vec3 face=abs(cross(dFdx(vSite),dFdy(vSite)));
      vec2 p=face.y>max(face.x,face.z)?vSite.xz:(face.x>face.z?vSite.zy:vSite.xy);
      ${finish[surface]}
    `);
    // Baked night exposure and local pools keep the exterior cool while the shop
    // spill still wraps sill edges, pilasters, benches and the snow below.
    const nightLighting = surface === "lit" ? `
      float paneU=vFaceUV.x, paneV=vFaceUV.y;
      float recess=smoothstep(0.,.16,min(paneU,1.-paneU))*smoothstep(0.,.22,paneV);
      float lamp=exp(-4.*dot((vFaceUV-vec2(.36,.76))*vec2(1.,1.3),(vFaceUV-vec2(.36,.76))*vec2(1.,1.3)));
      outgoingLight*=vec3(.65,.42,.29)*(.38+.46*recess+.45*lamp);
    ` : `
      float shelter=smoothstep(.05,1.45,vSite.y);
      vec3 ambient=mix(vec3(.078,.11,.17),vec3(.176,.22,.31),shelter);
      float floorGlow=0.;
      for(int i=0;i<12;i++){
        vec3 delta=vSite-windowLights[i];delta.y*=.82;
        floorGlow+=1./(1.+dot(delta,delta)*1.48);
      }
      vec3 indirect=diffuseColor.rgb*vec3(.67,.31,.12)*min(floorGlow,1.5);
      outgoingLight=outgoingLight*ambient+indirect;
      ${surface==="snow" ? "outgoingLight*=1.29;" : ""}
      ${surface==="glass" ? "outgoingLight+=vec3(.010,.020,.029)*pow(vFaceUV.y,1.8);" : ""}
    `;
    shader.fragmentShader=shader.fragmentShader.replace("#include <opaque_fragment>",nightLighting+"\n#include <opaque_fragment>");
    if (surface === "lit") {
      shader.fragmentShader = shader.fragmentShader.replace("#include <emissivemap_fragment>", `
        #include <emissivemap_fragment>
        totalEmissiveRadiance+=diffuseColor.rgb*(.83+.36*vFaceUV.y);
      `);
    }
  };
  return material;
}

// Assemble in each building's local coordinates, then batch across the entire street.
class Architecture {
  readonly group = new THREE.Group();
  frame: Frame = { x: 0, z: 0, angle: 0 };
  readonly glows: { x: number; y: number; z: number; size: number }[] = [];
  readonly pools: THREE.Vector2[] = [];
  readonly lights: THREE.Vector3[] = [];
  readonly shadows: THREE.Vector4[] = [];
  private batches = new Map<string, { shape: Shape; surface: Surface; matrices: THREE.Matrix4[]; colors: THREE.Color[] }>();
  private pose = new THREE.Object3D();
  private parent = new THREE.Matrix4();
  private world = new THREE.Vector3();

  orient(x = 0, z = 0, angle = 0) {
    this.frame = { x, z, angle };
    this.parent.makeRotationY(angle).setPosition(x, 0, z);
  }

  part(shape: Shape, surface: Surface, color: string, x: number, y: number, z: number,
       w: number, h: number, d: number, rx = 0, ry = 0, rz = 0) {
    const key = shape + "/" + surface;
    let batch = this.batches.get(key);
    if (!batch) {
      batch = { shape, surface, matrices: [], colors: [] };
      this.batches.set(key, batch);
    }
    this.pose.position.set(x, y, z);
    this.pose.rotation.set(rx, ry, rz);
    this.pose.scale.set(w, h, d);
    this.pose.updateMatrix();
    batch.matrices.push(new THREE.Matrix4().multiplyMatrices(this.parent, this.pose.matrix));
    batch.colors.push(new THREE.Color(color));
  }

  box(surface: Surface, color: string, x: number, y: number, z: number, w: number, h: number, d: number, rx=0, ry=0, rz=0) {
    this.part("box", surface, color, x, y, z, w, h, d, rx, ry, rz);
  }

  beam(surface: Surface, color: string, a: THREE.Vector3, b: THREE.Vector3, width: number, depth=width, tapered=false) {
    const dir = new THREE.Vector3().subVectors(b,a);
    const length = dir.length(), mid = a.clone().lerp(b,.5);
    const q=new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0,1,0),dir.normalize());
    const r=new THREE.Euler().setFromQuaternion(q);
    this.part(tapered?"twig":"box",surface,color,mid.x,mid.y,mid.z,width,length,depth,r.x,r.y,r.z);
  }

  localizedLight(x:number,y:number,z:number) {
    this.lights.push(new THREE.Vector3(x,y,z).applyMatrix4(this.parent));
  }

  shadow(x:number,z:number,rx:number,rz:number) {
    const p=new THREE.Vector3(x,0,z).applyMatrix4(this.parent);
    this.shadows.push(new THREE.Vector4(p.x,p.z,rx,rz));
  }

  glow(x: number, y: number, z: number, size: number, ground=false) {
    this.world.set(x,y,z).applyMatrix4(this.parent);
    this.glows.push({x:this.world.x,y,z:this.world.z,size});
    if (ground) this.localizedLight(x,y,z);
    if (ground) this.pools.push(new THREE.Vector2(this.world.x,this.world.z));
  }

  finish() {
    const triangle = new THREE.Shape();
    triangle.moveTo(-.5,0); triangle.lineTo(.5,0); triangle.lineTo(0,1); triangle.closePath();
    const shapes: Record<Shape,THREE.BufferGeometry> = {
      box: new THREE.BoxGeometry(), post:new THREE.CylinderGeometry(.5,.5,1,10),
      round:new THREE.IcosahedronGeometry(.5,1),
      twig:new THREE.CylinderGeometry(.32,.50,1,7),
      gable:new THREE.ExtrudeGeometry(triangle,{depth:1,bevelEnabled:false}).translate(0,0,-.5),
    };
    const lights=[...this.lights].sort((a,b)=>Math.abs(a.x)-Math.abs(b.x)).slice(0,12);
    while(lights.length<12) lights.push(new THREE.Vector3(0,-1000,0));
    const surfaces = new Map<Surface,THREE.MeshStandardMaterial>();
    for (const {shape,surface,matrices,colors} of this.batches.values()) {
      let material=surfaces.get(surface);
      if (!material) { material=finishMaterial(surface,lights); surfaces.set(surface,material); }
      const mesh=new THREE.InstancedMesh(shapes[shape],material,matrices.length);
      matrices.forEach((matrix,i)=>{mesh.setMatrixAt(i,matrix);mesh.setColorAt(i,colors[i]);});
      this.group.add(mesh);
    }
    if (this.glows.length) {
      const geometry=new THREE.BufferGeometry();
      geometry.setAttribute("position",new THREE.Float32BufferAttribute(this.glows.flatMap(p=>[p.x,p.y,p.z]),3));
      geometry.setAttribute("size",new THREE.Float32BufferAttribute(this.glows.map(p=>p.size),1));
      const material=new THREE.ShaderMaterial({
        transparent:true, depthWrite:false, blending:THREE.AdditiveBlending,
        uniforms:{pixels:{value:720}},
        vertexShader:`attribute float size; uniform float pixels; void main() {
          vec4 eye=modelViewMatrix*vec4(position,1.); gl_Position=projectionMatrix*eye;
          gl_PointSize=clamp(size*pixels*projectionMatrix[1][1]/(-2.*eye.z),1.,108.);
        }`,
        fragmentShader:`void main(){float d=length(gl_PointCoord-.5)*2.;float a=max(0.,exp(-d*d*5.)-exp(-5.));
          gl_FragColor=vec4(1.,.52,.20,.25*a); #include <colorspace_fragment>
        }`.replace("; #include",";\n#include"),
      });
      const glows=new THREE.Points(geometry,material), size=new THREE.Vector2();
      glows.onBeforeRender=renderer=>{material.uniforms.pixels.value=renderer.getDrawingBufferSize(size).y;};
      this.group.add(glows);
    }
    return this.group;
  }
}

function randomGenerator(seed: number) {
  return () => {
    seed = (Math.imul(seed,1664525)+1013904223)>>>0;
    return seed/4294967296;
  };
}

const iron = "#333c40", sill = "#998e7a", ledge = "#b3a594", snow = "#b6c8d3";
const vec = (x:number,y:number,z:number) => new THREE.Vector3(x,y,z);

function windowBay(b:Architecture, x:number, bottom:number, z:number, w:number, h:number, shade:number, cottage=false) {
  const lit = shade > .42;
  const glass = lit ? ["#bc8451","#cb945e","#9d734c","#d3a876"][Math.floor(shade*127)%4] : "#425364";
  const frame = cottage ? "#564135" : "#454844";
  b.box(cottage?"wood":"stone",cottage?"#79634e":sill,x,bottom+h*.5,z+.04,w+.21,h+.20,.12);
  b.box("paint","#24292c",x,bottom+h*.5,z+.112,w+.055,h+.035,.045);
  b.box(lit?"lit":"glass",glass,x,bottom+h*.5,z+.137,w,h,.025);
  // Layered curtains and the occasional lowered blind break the facade grid.
  if (lit) {
    const curtainW=w*(.06+.105*(shade*19%1));
    const curtain=shade>.76?"#a98869":"#786657";
    for (const side of [-1,1]) b.box("paint",curtain,x+side*(w-curtainW)*.5,bottom+h*.50,z+.153,curtainW,h*.99,.018);
    if(shade>.84) b.box("wood","#796b58",x,bottom+h*.87,z+.16,w,.24*h,.02);
  }
  b.box("wood",frame,x,bottom+h*.50,z+.174,.047,h,.036);
  b.box("wood",frame,x,bottom+h*(cottage?.52:.71),z+.176,w,.043,.035);
  b.box("stone",cottage?"#8d8274":ledge,x,bottom-.065,z+.12,w+.31,.10,.29);
  b.box("snow",snow,x,bottom-.006,z+.14,w+.29,.018,.27);
}

const letterPaths: Record<string,string[]> = {
  A:["00 12 20","05 15"], B:["00 02 12 21 11 01","11 20 10 00"],
  C:["22 12 02 00 20"], E:["22 02 00 20","01 11"], F:["00 02 22","01 11"],
  I:["00 02"], L:["02 00 20"], P:["00 02 12 21 11 01"], R:["00 02 12 21 11 01","11 20"],
  T:["02 22","12 10"],
};
function fascia(b:Architecture, word:string,x:number,y:number,z:number,h:number) {
  const advance=h*.81, first=x-(word.length-1)*advance*.5;
  for(let k=0;k<word.length;k++) {
    for(const path of letterPaths[word[k]]??[]) {
      const coords=path.split(" ").map(pair=>vec(first+k*advance+(Number(pair[0])-1)*h*.27,
        y+((pair[1]==="5"?.9:Number(pair[1]))-1)*h*.5,z));
      for(let i=1;i<coords.length;i++) b.beam("metal","#cbb48c",coords[i-1],coords[i],h*.057,h*.04);
    }
  }
}

function shop(b:Architecture,x:number,z:number,width:number,accent:string,word:string) {
  const h=2.54;
  b.box("wood",accent,x,h*.5,z+.15,width-.17,h,.29);
  b.localizedLight(x-width*.27,1.42,z+.45);
  b.localizedLight(x+width*.27,1.42,z+.45);
  for(const side of [-1,1]) {
    const cx=x+side*width*.272,w=width*.303;
    b.box("wood","#c3a77c",cx,1.12,z+.305,w+.105,1.76,.065);
    const dark=word==="ATELIER" && side>0;
    b.box(dark?"glass":"lit",dark?"#526774":side<0?"#c99a66":"#af8966",cx,1.12,z+.344,w,1.67,.035);
    if(!dark) {
      const shadeX=cx+(side>0?.17:-.12)*w;
      b.box("metal","#483d36",shadeX,1.87,z+.363,.018,.34,.025);
      b.part("round","metal","#7c6146",shadeX,1.65,z+.369,.34,.18,.032);
      b.box("lit","#ffe0a0",shadeX,1.58,z+.388,.20,.03,.016);
      b.glow(shadeX,1.57,z+.40,.32);
    }
    for(const fraction of [-.31,0,.31]) b.box("wood",accent,cx+w*fraction,1.1,z+.374,.034,1.7,.029);
    b.box("wood",accent,cx,1.70,z+.375,w,.038,.031);
    b.box("wood",accent,cx,.42,z+.38,w,.038,.042);
    // Shelves and book spines behind the glass.
    b.box("wood","#6a513d",cx,.72,z+.363,w*.91,.047,.027);
    for(let j=0;j<6;j++) {
      const itemH=.13+.12*Math.abs(Math.sin(j*3.14+cx*1.3+j*.47));
      b.box("paint",["#826c50","#555949","#74564c"][j%3],cx+(j-2.5)*w*.139,.74+itemH*.5,z+.357,w*.079,itemH,.024);
    }
    b.box("wood","#524b3e",cx,.15,z+.32,w,.16,.07);
  }
  const dw=width*.147;
  b.box("wood","#343631",x,1.04,z+.315,dw,2.03,.052);
  b.box("lit","#9b7856",x,1.43,z+.35,dw*.76,.92,.028);
  b.box("metal","#c5a56e",x+dw*.35,.91,z+.376,.026,.17,.03);
  b.box("wood",accent,x,2.29,z+.333,width-.26,.40,.10);
  fascia(b,word,x,2.29,z+.397,.19);
  if(word==="CAFE" || word==="ATELIER"){
    const aw=width*.86,az=z+.58;
    b.box("wood",accent,x,2.18,az,aw,.079,.79,.18);
    for(let j=0;j<12;j++) b.box("paint",j%2?"#766c5a":accent,x+(j-5.5)*aw/12,2.196,az,aw/12,.071,.77,.18);
    b.box("wood",accent,x,2.047,z+.96,aw,.11,.035);
  }
  b.box("metal","#635b4d",x,2.53,z+.357,width-.09,.06,.21);
}

function cityBuilding(b:Architecture,x:number,z:number,angle:number,w:number,h:number,floors:number,color:string,accent:string,
                      word:string,random:()=>number,brick=false) {
  b.orient(x,z,angle);
  const d=4.7, surface=brick?"brick":"stone";
  b.shadow(0,0,w*.53,1.05);
  b.box(surface,color,0,h*.5,-d*.5,w,h,d);
  shop(b,0,0,w,accent,word);
  for(const side of [-1,1]) {
    for(let y=2.71;y<h-.18;y+=.49) b.box("stone",sill,side*(w*.5-.16),y,.03,.32,.43,.09);
  }
  const floorH=(h-2.68)/floors;
  const columns=w>7.2?4:3;
  for(let floor=0;floor<floors;floor++) {
    const bottom=2.96+floorH*floor;
    if(floor===0||floor===floors-1) b.box("stone",sill,0,bottom-.18,.04,w+.09,.11,.18);
    for(let col=0;col<columns;col++) {
      const winX=(col+.5-columns*.5)*(w-.59)/columns;
      windowBay(b,winX,bottom,.02,Math.min(1.07,(w-.7)/columns*.59),Math.min(1.59,floorH*.73),random());
      if(floor===0 || (floor===floors-1 && !brick)) {
        const bw=Math.min(1.58,w/columns*.78);
        b.box("stone",sill,winX,bottom-.12,.25,bw,.12,.49);
        b.box("metal",iron,winX,bottom+.45,.45,bw,.044,.048);
        b.box("metal",iron,winX,bottom+.054,.45,bw,.035,.035);
        for(let bar=0;bar<8;bar++) b.box("metal",iron,winX+bw*(bar/7-.5),bottom+.25,.45,.022,.43,.023);
      }
    }
  }
  b.box("stone",sill,0,h-.10,-d*.5,w+.21,.17,d+.16);
  b.box("stone",ledge,0,h+.065,-d*.5,w+.35,.16,d+.29);
  b.box("slate","#414a52",0,h+.64,-d*.47,w-.16,1.12,d*.74);
  b.box("slate","#53606b",0,h+.64,-.28,w+.18,1.35,.13,-.35);
  b.box("snow",snow,0,h+1.24,-d*.46,w-.13,.065,d*.78);
  for(let j=0;j<columns-1;j++){
    const dx=(j-(columns-2)*.5)*(w-.4)/columns;
    b.box("metal","#454d50",dx,h+.48,-.075,.74,.85,.49);
    b.box("glass","#647383",dx,h+.47,.189,.43,.54,.04);
    b.part("gable","slate","#29383e",dx,h+.86,-.045,.94,.30,.64);
  }
  for(const side of [-1,1]){
    const cx=side*(w*.39);
    b.box("brick","#745751",cx,h+1.35,-1.63,.54,.91,.55);
    b.box("stone",sill,cx,h+1.82,-1.63,.65,.11,.67);
    b.part("post","brick","#875e50",cx,h+2.01,-1.63,.24,.29,.24);
  }
  for(const side of [-1,1]){
    b.orient(x+side*Math.cos(angle)*w*.5,z-side*Math.sin(angle)*w*.5,angle+side*Math.PI/2);
    for(const distance of [1.10,3.43]){
      for(let floor=0;floor<floors;floor++)
        windowBay(b,side*distance,2.96+floor*floorH,0,.78,Math.min(1.50,floorH*.73),random());
    }
  }
}

function pitchedRoof(b:Architecture,x:number,base:number,z:number,w:number,d:number,rise:number,wall:string) {
  b.part("gable","wood",wall,x,base,z,w,rise,d);
  const half=w*.5+.24, run=rise+.13, angle=Math.atan2(run,half), length=Math.hypot(half,run);
  for(const side of [-1,1]){
    const rotation=-side*angle,cx=x+side*half*.5,cy=base+rise-run*.5;
    b.box("wood","#4c423c",cx,cy,z,length,.20,d+.55,0,0,rotation);
    b.box("slate","#505760",cx,cy+.103,z,length+.025,.076,d+.62,0,0,rotation);
    b.box("snow","#b2c1cc",cx,cy+.163,z,length-.025,.059,d+.61,0,0,rotation);
    b.box("metal","#505152",x+side*half,base-.14,z,.077,.084,d+.54);
  }
}

function cabin(b:Architecture,x:number,z:number,angle:number,w:number,plaster:string,wood:string,random:()=>number) {
  b.orient(x,z,angle);
  const deep=4.65, eave=3.75, ridge=2.32;
  b.shadow(0,.2,w*.52,.96);
  b.box("stone","#766e64",0,.27,-deep*.5,w+.08,.54,deep+.06);
  b.box("paint",plaster,0,eave*.5+.20,-deep*.5,w,eave-.40,deep);
  pitchedRoof(b,0,eave,-deep*.5,w,deep,ridge,wood);
  // Exposed timber framing below the gable, with rafters set back under the roof.
  b.box("wood",wood,0,eave-.2,.046,w,.17,.14);
  b.box("wood",wood,0,eave+.74,.066,.16,1.48,.16);
  for(const edge of [-1,1]){
    b.box("wood",wood,edge*(w*.5-.1),eave*.5,.06,.17,eave,.17);
    b.beam("wood",wood,vec(edge*.38,eave+.04,.069),vec(edge*(w*.34),eave+.59,.069),.11,.12);
  }
  windowBay(b,0,eave+.35,.07,1.23,.95,.88,true);
  const porchX=w*.15, pw=2.36, pd=1.10;
  b.box("wood",wood,porchX,1.13,.083,.93,2.24,.14);
  b.box("wood","#494036",porchX,1.14,.17,.73,2.06,.07);
  b.box("lit","#a88662",porchX,1.60,.215,.50,.66,.025);
  b.box("wood",wood,porchX,1.60,.245,.035,.66,.03);
  b.box("metal","#b29b72",porchX+.26,1.04,.245,.045,.16,.043);
  b.box("stone","#787a77",porchX,.13,.64,pw,.24,pd+.29);
  b.box("stone","#878781",porchX,.06,1.47,pw+.12,.12,.39);
  for(const side of [-1,1]) {
    const sx=porchX+side*(pw*.5-.12);
    b.box("stone","#77756d",sx,.37,pd,.30,.54,.29);
    b.box("wood",wood,sx,1.43,pd,.16,1.65,.17);
    b.beam("wood",wood,vec(sx,1.85,pd),vec(sx-side*.30,2.23,pd),.095,.10);
  }
  pitchedRoof(b,porchX,2.16,.42,pw+.22,1.76,.79,wood);
  const leftX=-w*.27, rightX=w*.37;
  windowBay(b,leftX,.99,.025,1.33,1.48,.73+random()*.23,true);
  windowBay(b,rightX,1.08,.025,.68,1.20,random()*.49+.35,true);
  for(const side of [-1,1]){
    b.box("wood","#535b56",leftX+side*.91,1.72,.095,.31,1.54,.09);
    for(let slat=0;slat<7;slat++) b.box("wood","#63706a",leftX+side*.91,1.12+slat*.19,.153,.27,.052,.038);
  }
  b.box("brick","#7c685b",-w*.29,eave+1.70,-2.52,.79,2.15,.75);
  b.box("stone","#6c6a61",-w*.29,eave+2.79,-2.52,.94,.13,.89);
  b.box("snow",snow,-w*.29,eave+2.88,-2.52,.94,.05,.89);
  // Side wing and a second roofline give each house a legible ground plan.
  const wx=-w*.66;
  b.box("wood",wood,wx,1.22,-1.95,w*.37,2.40,3.15);
  pitchedRoof(b,wx,2.4,-1.95,w*.39,3.22,.88,wood);
  windowBay(b,wx,.88,-.34,.90,.92,.68,true);
  b.box("metal","#433f37",porchX-.61,1.81,.27,.17,.28,.19);
  b.box("lit","#ffba67",porchX-.61,1.81,.378,.10,.17,.025);
  b.glow(porchX-.61,1.81,.40,.75,true);
  b.localizedLight(leftX,1.63,.27);
  // Wrap the return wall under the eave, including paired side windows.
  const sideX=x+Math.cos(angle)*w*.5, sideZ=z-Math.sin(angle)*w*.5;
  b.orient(sideX,sideZ,angle+Math.PI/2);
  for(const localX of [1.24,3.42]) windowBay(b,localX,1.04,.015,.81,1.27,.31+random()*.62,true);
  b.box("wood",wood,deep*.5,eave-.11,.01,deep,.14,.12);
}

function streetLamp(b:Architecture,x:number,z:number,height:number) {
  b.orient(x,z);
  const post=height*.82;
  b.shadow(0,0,.37,.30);
  b.part("post","metal",iron,0,.13,0,.45,.26,.45);
  b.part("post","metal","#454d4d",0,.34,0,.25,.30,.25);
  b.part("post","metal",iron,0,post*.5+.12,0,.095,post-.20,.095);
  for(const [y,w] of [[.54,.18],[post*.83,.15],[post-.05,.21]]) b.part("post","metal",iron,0,y,0,w,.11,w);
  const lightH=height-post;
  b.box("metal",iron,0,post+.015,0,.31,.10,.31);
  b.box("lit","#ffd68c",0,post+lightH*.46,0,.25,lightH*.68,.25);
  for(const sx of [-1,1]) for(const sz of [-1,1]){
    b.beam("metal",iron,vec(sx*.12,post+.045,sz*.12),vec(sx*.179,post+lightH*.8,sz*.179),.031);
  }
  b.box("metal",iron,0,post+lightH*.81,0,.43,.077,.43);
  b.part("round","metal","#4b4d49",0,post+lightH*.88,0,.46,.22,.46);
  b.part("post","metal",iron,0,height+.021,0,.065,.13,.065);
  b.glow(0,post+lightH*.45,.19,1.05,true);
}

function seat(b:Architecture,x:number,z:number,angle:number) {
  b.orient(x,z,angle);
  b.shadow(0,.01,1.05,.46);
  for(const end of [-1,1]) {
    const bx=end*.75;
    b.box("metal",iron,bx,.24,0,.064,.45,.38);
    b.box("metal",iron,bx,.70,-.18,.052,.59,.057,.10);
    b.box("metal",iron,bx,.59,0,.045,.044,.44);
  }
  for(let j=0;j<4;j++) b.box("wood","#816c52",0,.44,j*.112-.16,1.86,.061,.088);
  for(let j=0;j<3;j++) b.box("wood","#82735b",0,.62+j*.119,-.20,1.86,.085,.047,.10);
  b.box("snow",snow,0,.93,-.20,1.83,.025,.052,.10);
}

function bareTree(b:Architecture,x:number,z:number,h:number,random:()=>number) {
  b.orient(x,z,random()*6);
  const bark="#524c48";
  const trunk=vec(.035*h,h*.76,.045*h);
  b.shadow(0,0,h*.13,h*.12);
  b.beam("wood",bark,vec(0,.015,0),trunk,h*.035,h*.034,true);
  function branch(a:THREE.Vector3,angle:number,len:number,spread:number,order:number) {
    const end=vec(a.x+Math.cos(angle)*len*spread,a.y+len*(.78+.2*random()),a.z+Math.sin(angle)*len*spread);
    b.beam("wood",bark,a,end,len*(order>=2?.057:order===1?.037:.021),len*(order>=2?.052:order===1?.035:.02),true);
    if(order===0) return;
    branch(end,angle+.25+random()*.7,len*(.53+.14*random()),spread+.10,order-1);
    branch(a.clone().lerp(end,.64),angle-.36-random()*.86,len*(.49+.12*random()),spread+.19,order-1);
  }
  for(let i=0;i<12;i++){
    const t=.48+i*.045+random()*.02;
    branch(trunk.clone().multiplyScalar(t),i*2.40,h*(.21+(1-t)*.14),.72+random()*.42,3);
  }
}

function hedge(b:Architecture,x:number,z:number,len:number,angle:number,random:()=>number) {
  b.orient(x,z,angle);
  const n=Math.max(3,Math.round(len/.61));
  b.box("needles","#34483e",0,.32,0,len+.51,.47,.66);
  b.shadow(0,0,len*.55,.58);
  for(let i=0;i<n;i++){
    const px=(i/(n-1)-.5)*len;
    const h=.67+.13*random();
    b.part("round","needles","#3f524a",px,h*.52,0,.94,h,.79,0,random()*2,0);
    b.part("round","snow","#a5b6ba",px,h*.81+.023,-.034,.76,.12,.56,0,random()*2,0);
  }
}

function makeGround(place:Place,pools:THREE.Vector2[],shadows:THREE.Vector4[]) {
  const geometry=new THREE.PlaneGeometry(145,128);
  geometry.rotateX(-Math.PI/2);geometry.translate(0,-.002,-43);
  const material=new THREE.ShaderMaterial({
    fog:true, uniforms:THREE.UniformsUtils.merge([THREE.UniformsLib.fog,{
      lamps:{value:pools.slice(0,10)}, count:{value:Math.min(pools.length,10)},
      occluders:{value:shadows.slice(0,24)}, occluderCount:{value:Math.min(shadows.length,24)},
    }]),
    vertexShader:`varying vec2 vGround;
      #include <fog_pars_vertex>
      void main(){
        vec4 mvPosition=modelViewMatrix*vec4(position,1.);vGround=position.xz;
        gl_Position=projectionMatrix*mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader:`varying vec2 vGround;uniform vec2 lamps[10]; uniform int count;uniform vec4 occluders[24];uniform int occluderCount;
      #include <fog_pars_fragment>
      ${noise}
      ${pavingGLSL}
      void main(){
        vec2 p=vGround;float n=noise2(p*.75);float grit=noise2(p*19.);
        ${place==="city"?`
          // Individual granite setts follow the two herringbone axes of the square.
          vec2 tiled=graniteSetts(p);
          vec2 f=fract(tiled),d=min(f,1.-f);
          float seamDist=min(d.x,d.y);float aa=clamp(fwidth(seamDist),.015,.14);
          float face=smoothstep(.018-aa*.3,.06+aa,seamDist);
          float tone=.62+.35*rand2(floor(tiled))+.12*grit;
          vec3 stone=mix(vec3(.051,.062,.072),vec3(.147,.162,.17)*tone,face);
          float sweep=smoothstep(.43,.75,noise2(p*.35+7.)*.72+.28*n);
          vec3 color=mix(stone,vec3(.26,.31,.34),sweep*(.42+.22*grit));
          float border=min(abs(abs(p.x)-3.2),abs(abs(p.x)-3.35));
          color=mix(color,vec3(.19,.19,.18),1.-smoothstep(.015,.065,border));
        `:`
          float path=gardenPath(p,grit);
          vec2 slab=gardenSlabs(p);
          vec2 f=fract(slab),d=min(f,1.-f);
          float joint=1.-smoothstep(.015,.075,min(d.x,d.y));
          vec3 pathColor=vec3(.155,.154,.151)*(.78+.20*rand2(floor(slab))+.13*grit-.24*joint);
          vec3 bank=mix(vec3(.17,.221,.233),vec3(.26,.307,.328),n*.77+grit*.15);
          vec3 color=mix(bank,pathColor,path*.83);
        `}
        color*=vec3(.26,.34,.47);
        for(int i=0;i<24;i++){if(i>=occluderCount)break;vec4 o=occluders[i];
          vec2 q=(p-o.xy)/o.zw;color*=1.-.66*exp(-dot(q,q)*2.1);}
        float under=exp(-dot(p*vec2(.88,1.12),p*vec2(.88,1.12))*1.43);
        color*=1.-.57*under;
        for(int i=0;i<10;i++){if(i>=count)break;vec2 delta=p-lamps[i];
          color+=vec3(.081,.046,.020)*exp(-dot(delta,delta)*.49)*(.83+.17*n);}
        gl_FragColor=vec4(color,1.);
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`,
  });
  while(material.uniforms.lamps.value.length<10)material.uniforms.lamps.value.push(new THREE.Vector2());
  while(material.uniforms.occluders.value.length<24)material.uniforms.occluders.value.push(new THREE.Vector4());
  return new THREE.Mesh(geometry,material);
}

export function createNeighborhood(kind:Place): THREE.Group {
  const b=new Architecture(), random=randomGenerator(kind==="city"?371831:181409);
  b.orient();
  if(kind==="city"){
    cityBuilding(b,-7.0,-18.9,-.19,7.1,8.9,3,"#8c8173","#384f4b","CAFE",random);
    cityBuilding(b,.15,-21.9,.34,7.38,8.12,2,"#a19580","#563f40","LIBRAIRIE",random);
    cityBuilding(b,9.1,-20.2,-.44,6.57,9.10,3,"#856c5f","#374b53","ATELIER",random,true);
    cityBuilding(b,-13.3,-12.7,.53,5.89,8.25,2,"#907568","#5c4745","EPICERIE",random,true);
    cityBuilding(b,16.3,-16.7,-.58,6.9,8.5,3,"#827c70","#485953","CAFE",random);
    cityBuilding(b,5.22,-36.4,-.24,6.25,10.7,3,"#796f63","#63534d","ATELIER",random);
    cityBuilding(b,-21,-10.4,.49,8.85,10.2,3,"#82766c","#484740","CAFE",random);
    cityBuilding(b,23,-12,-.5,8.29,9.89,3,"#8a786d","#574b43","ATELIER",random);
    for (const [x, z, height] of streetLamps.city) streetLamp(b,x,z,height);
    seat(b,-5.35,-5.38,.30);seat(b,6.28,-7.93,-.32);
    bareTree(b,-9.3,-9.0,6.55,random);bareTree(b,7.20,-11.82,5.82,random);
    bareTree(b,-18,-6.87,6.65,random);bareTree(b,14.32,-8.51,6.90,random);
  }else{
    cabin(b,-3.86,-15.8,-.54,5.63,"#a49d89","#776256",random);
    cabin(b,5.31,-18.9,.45,6.10,"#a79882","#6a5548",random);
    cabin(b,-14.76,-22.6,.24,6.36,"#978f7b","#695748",random);
    cabin(b,13.62,-14.21,-.37,5.94,"#aaa08c","#736050",random);
    cabin(b,.49,-34.57,.10,5.76,"#918778","#645446",random);
    for(const [x,z,len,angle] of [[-4.43,-8.3,3.13,.1],[5.42,-11,3.42,-.1],[-10.2,-8.6,4.8,.58],[12,-9.22,5.32,-.68]]){
      hedge(b,x,z,len,angle,random);
    }
    bareTree(b,-8.5,-9.69,5.17,random);bareTree(b,7.94,-10.79,6.0,random);
    bareTree(b,1.03,-23.31,5.32,random);
    for (const [x, z, height] of streetLamps.villas) streetLamp(b,x,z,height);
  }
  const group=b.finish();
  group.add(makeGround(kind,b.pools,b.shadows));
  group.userData.snowContacts = b.shadows;
  group.name=kind==="city"?"Old town square":"Hillside houses";
  return group;
}
