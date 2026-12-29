import * as T from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

// A complete outfit accompanies each catalog piece. The selected piece is
// always the one listed in the shopping panel.
const looks = {
  55: ['tee',     '#682739', '#1b304c'],
  4:  ['tee',     '#414048', '#292830'],
  6:  ['tee',     '#373942', '#ece3d4'],
  7:  ['polo',    '#1c4192', '#313744'],
  19: ['sweater', '#424145', '#24283b'],
  20: ['shirt',   '#c4a988', '#303541'],
  21: ['jacket',  '#7994a9', '#303948'],
  22: ['sweater', '#ffefd6', '#202537'],
  23: ['jacket',  '#575d3e', '#292933'],
  25: ['tee',     '#f8f6ed', '#365574'],
  26: ['tee',     '#bfbdc3', '#23222a'],
  27: ['tee',     '#f6f4f2', '#344356']
};
export const menswear = id => Object.hasOwn(looks,id);

const cache = new Map();
function asset(key,load){
 if(!cache.has(key))cache.set(key,load().catch(error=>{cache.delete(key);throw error}));
 return cache.get(key);
}

export async function mensAssets(id,loadMesh,texture){
 const [top]=looks[id];
 const geometry=name=>asset(name+'.bin',()=>loadMesh('m-'+name));
 const image=name=>asset(name+'.webp',async()=>{
  const map=await texture(name);
  if(name.endsWith('-ao')||name.endsWith('-n'))map.colorSpace=T.NoColorSpace;
  return map;
 });
 return Promise.all([
  ...['figure','iris','lashes','hair'].map(geometry),
  ...['m-beard','iris','lashes','m-hair'].map(image),
  geometry('shoe'),image('m-shoe'),geometry('jeans'),image('m-jeans'),
  geometry(top),image('m-'+top+'-ao'),image('m-'+top+'-n'),
  image('m-tee-n'),image('m-tee-ao')
 ]);
}

// Integrate spring displacement down the torso and legs. Inertia twists the
// hem on a turn, and a breeze loads the exposed panels. Collar and feet stay put.
function drape(mesh,kind,id){
 const pos=mesh.geometry.attributes.position,rest=pos.array.slice();
 const trouser=kind==='jeans',jacket=kind==='jacket';
 const grip=new Float32Array(pos.count),phase=new Float32Array(pos.count);
 const stiffness=jacket?130:trouser?105:75;
 const clamp=x=>Math.min(1,Math.max(0,x));
 for(let i=0;i<pos.count;i++){
  const x=pos.getX(i),y=pos.getY(i),z=pos.getZ(i);
  grip[i]=trouser?clamp((85-y)/65)*clamp((y-6)/12):
    clamp((135-y)/39)**2*clamp((25-Math.abs(x))/5);
  phase[i]=Math.atan2(x,z-1);
 }
 let angle=0,speed=0,lift=0,up=0,clock=0;
 return (turn,dt,breeze)=>{
  const steps=Math.ceil(dt*120),h=dt/steps;
  for(let i=0;i<steps;i++){
   clock+=h;
   speed+=h*(-stiffness*angle-5*speed)-turn*1.45/steps;
   angle=T.MathUtils.clamp(angle+speed*h,-.34,.34);
   const force=Math.min(14,Math.abs(turn)/dt);
   up+=h*(force*force*.94-76*lift-6*up);
   lift+=up*h;
  }
  const wind=breeze?Math.sin(clock*4.2)+.55*Math.cos(clock*7.1):0;
  for(let i=0;i<pos.count;i++){
   const w=grip[i];if(!w)continue;
   const x=rest[3*i],y=rest[3*i+1],z=rest[3*i+2],a=phase[i];
   const ripple=Math.sin(a*4+.14*y+3*angle);
   const twist=angle*w*(trouser?.25:jacket?.55:.94);
   const r=(.36*lift+Math.abs(angle)*2.8+wind*.53)*w*(1+.58*ripple);
   const offset=trouser?Math.sign(x)*11:0;
   pos.setXYZ(i,offset+(x-offset)*Math.cos(twist)+z*Math.sin(twist)+r*Math.sin(a)+wind*w,
    y+w*(lift*(1+.6*ripple)+1.1*wind*ripple),z*Math.cos(twist)-(x-offset)*Math.sin(twist)+r*Math.cos(a));
  }
  pos.needsUpdate=true;
  mesh.geometry.computeVertexNormals();
 };
}

export function outfit(group,id,assets,{accessory,mesh,pipe,panel,material}){
 const [kind,color,denim]=looks[id];
 const [shoes,shoeMap,jeans,jeanMap,top,occlusion,normal,jeanNormal,jeanAO]=assets.slice(8);
 const shoe=accessory(group,shoes,shoeMap,'#fffdfa',0,.56);
 shoe.name='Court sneakers';
 if(id===55){
  shoe.material.onBeforeCompile=shader=>{
   shader.vertexShader='varying vec3 point;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\npoint=position;');
   shader.fragmentShader='varying vec3 point;\n'+shader.fragmentShader.replace('#include <map_fragment>',`
    #include <map_fragment>
    float depth=point.z-sign(point.x)*3.9;
    if(point.y>3.1 && depth<16.7){
     diffuseColor.rgb*=vec3(.029,.06,.142);
     float lace=abs(fract(.59*depth+.16*abs(point.x))-0.5);
     if(depth>6. && depth<15. && abs(abs(point.x)-11.)<2.8 && point.y>5. && lace<.13)diffuseColor.rgb=vec3(.82);
    }
   `);
  };
 }
 const pants=accessory(group,jeans,jeanMap,denim,0,.84);
 pants.name='Trousers';
 pants.material.normalMap=jeanNormal;
 pants.material.normalScale.set(.62,.62);
 pants.material.aoMap=jeanAO;
 pants.material.aoMapIntensity=.54;
 pants.material.customProgramCacheKey=()=>id===55?'faded-denim':'classic-denim';
 pants.material.onBeforeCompile=shader=>{
  shader.vertexShader='varying vec3 point;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\npoint=position;');
  shader.fragmentShader='varying vec3 point;\n'+shader.fragmentShader.replace('#include <map_fragment>',`
   vec3 sampleColor=texture2D(map,vMapUv).rgb;
   float fade=dot(sampleColor,vec3(.24,.57,.19));
   ${id===55?`
   float wash=smoothstep(2.,11.,point.z)*(.42+.55*exp(-pow(abs(point.y-66.)/20.,2.)));
   diffuseColor.rgb*=.27+2.7*fade;
   diffuseColor.rgb+=vec3(.088,.105,.123)*wash*sqrt(fade);
   `:'diffuseColor.rgb*=.56+1.6*fade;'} 
  `);
 };
 const shirt=accessory(group,top,occlusion,color,0,.76);
 shirt.name=kind;shirt.material.customProgramCacheKey=()=>`look-${id}`;shirt.material.normalMap=normal;shirt.material.normalScale.set(.58,.58);
 shirt.material.onBeforeCompile=shader=>{
  shader.vertexShader='varying vec3 point;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\npoint=position;');
  shader.fragmentShader='varying vec3 point;\n'+shader.fragmentShader.replace('#include <map_fragment>',`
   float lightness=texture2D(map,vMapUv).r;
   diffuseColor.rgb*=mix(.36,1.,lightness);
   float x=point.x,y=point.y;
   ${id===55?`
   vec2 yarn=floor(vMapUv*vec2(630.,1540.));
   vec3 noise=fract(yarn.xyx*.1031);
   noise+=dot(noise,noise.yzx+33.33);
   float strand=fract((noise.x+noise.y)*noise.z);
   diffuseColor.rgb*=.90+.19*strand;
   diffuseColor.rgb+=.011*pow(strand,8.);
   `:''}
   ${id===22?`if(mod(y-96.,21.)<10.4)diffuseColor.rgb=vec3(.014,.023,.064)*lightness;`:''}
   ${id===7?`float stripe=abs(x)+.46*(y-134.);
   if(stripe>24.&&stripe<28.&&mod(stripe-24.,2.35)<1.5)diffuseColor.rgb=vec3(.93)*lightness;`:''}
   ${id===4?`if(point.z>8.&&abs(x)<11.5){
    float d=abs(y-131.-.36*abs(x)-1.23*sin(x*.93));
    if(d<.65||abs(d-1.4)<.16)diffuseColor.rgb=vec3(.7)*lightness;
   }`:''}
   ${id===27?`if(point.z>7.&&abs(x)<16.&&y>110.&&y<142.){
    float band=min(abs(y-125.-.44*x),abs(x-1.-.3*(y-124.)));
    if (band<2.1+.54*sin(x*5.+y*6.))diffuseColor.rgb=vec3(.014,.084,.45)*lightness;
   }`:''}
  `);
 };
 // Distinguish relaxed denim, cargos and the boxy tee from tailored shapes.
 const cargo=id===6||id===26;
 const p=pants.geometry.attributes.position;
 for(let i=0;i<p.count;i++){
  const x=p.getX(i),y=p.getY(i),z=p.getZ(i),axis=Math.sign(x)*10.9;
  const width=(cargo||id===25?.31:id===55?-.042:.06)*Math.min(1,Math.max(0,(86-y)/41));
  p.setXYZ(i,axis+(x-axis)*(1+width),y,z*(1+width*.86));
 }
 const s=shirt.geometry.attributes.position;
 for(let i=0;i<s.count;i++){
  const x=s.getX(i),y=s.getY(i),z=s.getZ(i);
  const f=Math.min(1,Math.max(0,(143-y)/36))*Math.min(1,Math.max(0,(27-Math.abs(x))/6));
  if(id===55){
   // Lower the centre of the bound neck and carry its edge forward over the chest.
   const drop=5.2*Math.max(0,1-Math.abs(x)/6.7)*T.MathUtils.smoothstep(y,137,148)*T.MathUtils.smoothstep(z,3,6.5);
   const fold=Math.exp(-(((y-101)/8)**2))*(.33*Math.sin(y*1.53+x*.28)+.41*Math.sin(y*.89-x*.38));
   s.setXYZ(i,x*(1-.015*f)+fold*x/19,y-drop+1.35*f,z+.39*drop+fold*z/14);
   continue;
  }
  const loosen=kind==='tee'?.13:kind==='jacket'?.045:.085;
  s.setXYZ(i,x*(1+loosen*f),y-(kind==='tee'?2:0)*f,z*(1+.11*f));
 }
 const edging=material(color,0,.86),stitch=material('#b6b4ad',.28,.51);
 const bound=[];
 function attach(piece,geometry){
  const p=geometry.attributes.position,point=piece.position;
  let nearest=0,distance=Infinity;
  for(let i=0;i<p.count;i++){
   const ds=(point.x-p.getX(i))**2+(point.y-p.getY(i))**2+(point.z-p.getZ(i))**2;
   if(ds<distance){distance=ds;nearest=i}
  }
  bound.push([piece,p,nearest,new T.Vector3().fromBufferAttribute(p,nearest).sub(point)]);
 }
 if(id===20){
  const button=material('#4b3927',.16,.54);
  const disc=new T.CylinderGeometry(.62,.65,.3,20).rotateX(Math.PI/2);
  for(const [y,z] of [[137,15.8],[129,16.65],[121,16.95],[113,17.4],[105,17.5],[97,17.4]]){
   const stud=mesh(group,disc,button,.12,y,z);stud.name='Button';attach(stud,shirt.geometry);
  }
 }
 if(id===19){
  panel(group,edging,64,24,(u,v)=>{
   const a=u*2*Math.PI;
   return [Math.sin(a)*(9+6*Math.sin(Math.PI*v)),156-19*v-4*Math.cos(a),-7+Math.cos(a)*(8+v*3)];
  }).name='Folded hood';
  for(const side of [-1,1])pipe(group,stitch,[[side*6,150,10],[side*5,143,14],[side*5.4,131,18]],.27);
  pipe(group,stitch,[[0,147,9.8],[0,136,15.5],[0,129,16.2],[0,119,15.6],[0,105,16],[0,95.5,16.4]],.23);
 }
 if(id===22||id===7){
  const collar=material(id===22?'#fffbeb':'#162e65',0,.74);
  panel(group,collar,72,12,(u,v)=>{
   const a=.055+(2*Math.PI-.11)*u;
   const front=Math.max(0,Math.cos(a)),tip=Math.exp(-((Math.abs(Math.sin(a))-.46)**2)/.08);
   return [Math.sin(a)*(7.4+4.6*v),154.8-4.8*v-(5+5*v*tip)*front,1.7+Math.cos(a)*(7+4*v)];
  }).name='Rib collar';
 }
 if(cargo){
  const canvas=material(denim,0,.92);
  const thread=material(id===6?'#a9987d':'#47464f',.05,.85);
  for(const side of [-1,1]){
   for(const [y,h,w,depth] of [[64,15.5,5.8,13],[69,4.6,6.8,13.5]]){
    const flap=mesh(group,new RoundedBoxGeometry(w,h,depth,3,.9),canvas,side*18.9,y,1.75);
    flap.name='Cargo pocket';flap.rotation.z=-side*.055;flap.rotation.y=side*-.25;
    attach(flap,pants.geometry);
   }
   const snap=mesh(group,new T.CylinderGeometry(.52,.52,.3,12),thread,side*22.35,68.5,3);
   snap.rotation.z=Math.PI/2;attach(snap,pants.geometry);
  }
 }
 // Transfer weight onto one leg, bringing the opposite foot forward.
 // Deform skin, clothing and footwear together before storing the spring rest pose.
 if(id===55)group.parent.traverse(part=>{
  if(!part.isMesh||part.isInstancedMesh||part.material.isShadowMaterial)return;
  const pos=part.geometry.attributes.position;
  for(let i=0;i<pos.count;i++){
   const x=pos.getX(i),y=pos.getY(i),z=pos.getZ(i);
   const hip=T.MathUtils.smoothstep(y,8,82)*(1-T.MathUtils.smoothstep(y,99,154));
   const stride=(1-T.MathUtils.smoothstep(y,8,80))*Math.sign(x);
   const arm=T.MathUtils.smoothstep(Math.abs(x),21,28)*(1-T.MathUtils.smoothstep(y,76,119));
   const lean=T.MathUtils.smoothstep(y,100,145);
   pos.setXYZ(i,x+2.15*hip-3.8*arm*Math.sign(x),y-.04*x*lean,z+stride*3.9+arm*(2.4+1.1*Math.sign(x)));
  }
  pos.needsUpdate=true;part.geometry.computeVertexNormals();
 });
 const hem=drape(shirt,kind,id),legs=drape(pants,'jeans',id);
 return (turn,dt,wind)=>{hem(turn,dt,wind);legs(turn,dt,wind);for(const [piece,points,i,offset] of bound)piece.position.fromBufferAttribute(points,i).sub(offset)};
}
