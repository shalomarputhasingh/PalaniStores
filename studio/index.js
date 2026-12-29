import {surfaceGrain,instances,softContacts,seams} from './finish.js';
import {menswear,mensAssets,outfit as mensOutfit} from './menswear.js';
import {skirtSolver} from './cloth.mjs';
import * as T from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';


const {sin,cos,PI,pow,abs,max,min} = Math;
const tau = 2*PI;
const clamp=(x,a=0,b=1)=>max(a,min(b,x));
const clothColors=['#650828','#ed9fa6','#191722','#fff9ea','#df1431','#6096c4','#00835e','#bc87d6','#fffaf7'];
const loader=new T.TextureLoader();
const revision=new URL(import.meta.url).search;
const loadMesh=name=>fetch('/static/'+name+'.bin'+revision).then(r=>r.arrayBuffer());
async function texture(name){
 const map=await loader.loadAsync('/static/'+name+'.webp'+revision);
 map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;
 return map;
}
const maps=['face','iris','lashes','hair'];
let femaleAssets;
const data=()=>femaleAssets??=Promise.all([...['figure','iris','lashes','hair'].map(loadMesh),...maps.map(texture)]);
function accessory(group,buffer,map,tint,alpha,roughness){
 const count=new Uint32Array(buffer,0,1)[0];
 const xyz=Float32Array.from(new Int16Array(buffer,4,count*3),x=>x*.01);
 const uv=Float32Array.from(new Int16Array(buffer,4+count*6,count*2),x=>x/30000);
 const indices=new Uint16Array(buffer,4+count*10);
 const geo=new T.BufferGeometry();
 geo.setAttribute('position',new T.BufferAttribute(xyz,3));
 geo.setAttribute('uv',new T.BufferAttribute(uv,2));
 geo.setIndex(new T.BufferAttribute(indices,1));geo.computeVertexNormals();
 const mat=material(tint,0,roughness);
 mat.map=map;mat.alphaTest=alpha;mat.alphaToCoverage=alpha>0;
 return mesh(group,geo,mat);
}
// Bind the face texture to fixed anatomical landmarks in model coordinates.
// Fade the edge of the facial UV island into the skin at the temples and jaw.
function skinSurface(geo,map,male){
 const uv=[],weights=[],stubble=[],pos=geo.attributes.position;
 const landmarks=male?[[155.3,1180],[158.2,996],[159.96,915],[161.1,855],[162.68,740],[163.96,678],[167.44,516],[168.06,492],[168.56,465],[170.3,400],[176.5,140],[180,0]]:[[156,1165],[159,1000],[160.54,928],[161.84,880],[162.92,825],[164,770],[167.65,592],[168.13,564],[168.54,535],[170.15,456],[176.5,148],[180,0]];
 for(let i=0;i<pos.count;i++){
  const x=pos.getX(i),y=pos.getY(i),z=pos.getZ(i);
  const scale=(male?58:55)+clamp((164-y)/2)*6;
  uv.push(.5+x*scale/1254,1-section(landmarks,y,1)/1254);
  // Carry the beard under the jaw and across the cheeks beyond the portrait UV island.
  const jaw=161.2+.62*abs(x)+1.9*clamp((abs(x)-5)/2);
  stubble.push(clamp((jaw-y)/1.35)*clamp((y-154.4)/1.35)*clamp((z-6.4)/2.5));
  weights.push(male?clamp((z-5.6)/4)*clamp((7.5-abs(x))/1.4)*clamp((y-154.6)/1.6)*clamp((177.5-y)/2):clamp((z-8)/4)*clamp((6.7-abs(x))/1.55)*clamp((y-156.1)/1.55)*clamp((177.2-y)/2.5));
 }
 geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
 geo.setAttribute('stubble',new T.Float32BufferAttribute(stubble,1));
 geo.setAttribute('coverage',new T.Float32BufferAttribute(weights,1));
 const mat=material('#ffffff',0,.7);
 mat.customProgramCacheKey=()=>male?'mens-skin':'womens-skin';
 mat.roughnessMap=surfaceGrain();
 mat.map=map;
 mat.onBeforeCompile=shader=>{
  shader.vertexShader='attribute float coverage; attribute float stubble; varying float beard; varying float mask;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n mask=coverage; beard=stubble;');
  shader.fragmentShader='varying float beard; varying float mask;\n'+shader.fragmentShader.replace('#include <map_fragment>',`
   vec3 face=texture2D(map,vMapUv).rgb;
   float width=.315-.115*(1.-smoothstep(.11,.38,vMapUv.y));
   float edge=1.-smoothstep(width-.083,width,abs(vMapUv.x-.5));
   float eyeMask=1.-smoothstep(.4,1.,length(vec2((abs(vMapUv.x-.5)-.14)/.072,(vMapUv.y-${male?'.608':'.55'})/.028)));
   face=mix(face,vec3(.25,.095,.063),eyeMask*.97);
   vec3 baseSkin=vec3(.51,.221,.112);
   ${male?`baseSkin=mix(baseSkin,vec3(.021,.011,.008),beard);
   face*=vec3(.87,.8,.78);`:''}
   diffuseColor.rgb=mix(baseSkin,face,mask*edge);
   // Warm diffuse falloff at grazing angles to soften the skin silhouette.
   float wrap=pow(1.-abs(dot(normalize(vNormal),normalize(vViewPosition))),3.);
   diffuseColor.rgb+=vec3(.054,.011,.006)*wrap;
  `);
 };
 return mat;
}
// Each section of the ponytail trails the head and springs back under gravity.
function hairMotion(hair){
 const pos=hair.geometry.attributes.position,rest=pos.array.slice();
 let swing=0,speed=0;
 return (turn,dt)=>{
  speed-=turn*2.4;
  speed+=(-36*swing-5*speed)*dt;swing=clamp(swing+speed*dt,-.65,.65);
  for(let i=0;i<pos.count;i++){
   const x=rest[3*i],y=rest[3*i+1],z=rest[3*i+2];
   if(z>-3||y>164)continue;
   const f=clamp((164-y)/26),t=swing*f;
   pos.setXYZ(i,x+(164-y)*sin(t),y+(164-y)*(1-cos(t)),z-7*f-.15*abs(t));
  }
  pos.needsUpdate=true;
 };
}
let renderer,env;
function material(color,metalness=.2,roughness=.38){
 return new T.MeshStandardMaterial({color,metalness,roughness,side:T.DoubleSide});
}
function mesh(parent,geo,mat,x=0,y=0,z=0){
 const piece=new T.Mesh(geo,mat);
 piece.position.set(x,y,z);parent.add(piece);return piece;
}
function oval(parent,mat,pos,scale){
 const piece=mesh(parent,new T.SphereGeometry(1,40,24),mat,...pos);
 piece.scale.set(...scale);return piece;
}
function pipe(parent,mat,points,radius){
 const curve=new T.CatmullRomCurve3(points.map(p=>new T.Vector3(...p)));
 return mesh(parent,new T.TubeGeometry(curve,48,radius,10,false),mat);
}
// Parametric panels with shared vertices and UVs running around the figure.
function panel(parent,mat,cols,rows,shape){
 const verts=[],uv=[],index=[];
 for(let j=0;j<=rows;j++)for(let i=0;i<=cols;i++){
  verts.push(...shape(i/cols,j/rows));uv.push(i/cols,1-j/rows);
  if(j<rows&&i<cols){
   const a=j*(cols+1)+i,b=a+cols+1;
   index.push(a,b,a+1,b,b+1,a+1);
  }
 }
 const geo=new T.BufferGeometry();
 geo.setAttribute('position',new T.Float32BufferAttribute(verts,3));
 geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
 geo.setIndex(index);geo.computeVertexNormals();
 return mesh(parent,geo,mat);
}
function character(group,assets,head,male,id){
 const [buffer,eyes,lashes,hair,faceMap,eyeMap,lashMap,hairMap]=assets;
 const count=new Uint32Array(buffer,0,1)[0];
 const xyz=Float32Array.from(new Int16Array(buffer,4,count*3),x=>x*.01);
 const raw=new Uint16Array(buffer,4+count*6),faces=[];
 for(let i=0;i<raw.length;i+=3){
  const y=xyz[3*raw[i]+1];
  if(male){
   const x=abs(xyz[3*raw[i]]);
   const longSleeve=[19,20,21,22,23].includes(id);
   if(y>136||(!longSleeve&&x>19)||(longSleeve&&x>25&&y<91))faces.push(raw[i],raw[i+1],raw[i+2]);
   continue;
  }
  if(head?Math.min(y,xyz[raw[i+1]*3+1],xyz[raw[i+2]*3+1])>154:y>17)faces.push(raw[i],raw[i+1],raw[i+2]);
 }
 const indices=Uint16Array.from(faces);
 // Leave clearance for the inner folds at the thigh.
 for(let i=0;i<xyz.length;i+=3){
  const h=xyz[i+1];
  if(!male&&h>121&&h<139&&abs(xyz[i])<17){
   const inset=clamp((139-h)/3)*clamp((17-abs(xyz[i]))/3);
   xyz[i+2]=5+(xyz[i+2]-5)*(1-.22*inset);
   xyz[i]*=1-.05*inset;
  }
  if(male&&abs(xyz[i])>19&&h>125&&h<146){
   const axis=20.5+(140-h)*.17;
   const inset=clamp((h-125)/5)*clamp((146-h)/5);
   xyz[i]=Math.sign(xyz[i])*(axis+(abs(xyz[i])-axis)*(1-.19*inset));
   xyz[i+2]=1.4+(xyz[i+2]-1.4)*(1-.18*inset);
  }
  if(!male&&h<78&&abs(xyz[i])<20){
   const f=clamp((h-56)/10);
   xyz[i]*=1-.12*f;
   xyz[i+2]=5+(xyz[i+2]-5)*(1-.27*f);
  }
 }
 const geo=new T.BufferGeometry();
 geo.setAttribute('position',new T.BufferAttribute(xyz,3));
 geo.setIndex(new T.BufferAttribute(indices,1));geo.computeVertexNormals();
 const silver=material('#e1e3fa',.95,.2);
 mesh(group,geo,skinSurface(geo,faceMap,male)).name='Skin';
 const boots=material('#1c1a28',.48,.27);
 accessory(group,eyes,eyeMap,'#f3ebe3',.18,.23).name='Brown eyes';
 accessory(group,lashes,lashMap,'#221415',.35,.75).name='Eyelashes';
 const ponytail=accessory(group,hair,hairMap,'#534047',.115,.66);
 ponytail.name=male?'Short hair':'Ponytail';
 if(male){
  ponytail.scale.set(1.065,1.23,1.065);ponytail.position.set(0,-38.17,-.2);
  return ()=>{};
 }
 for(const s of [-1,1]){
  if(!head){
   mesh(group,new T.TorusGeometry(1.85,.25,10,48),silver,s*9.25,161.3,5).rotation.y=.4*s;
   // Sock boots
   panel(group,boots,64,32,(u,v)=>{
    const a=u*tau,h=20*(1-v);
    const flare=clamp((10-h)/7);
    return [s*(9.3+h*.06)+sin(a)*(4.3+1.2*flare),h,3+flare*6.5+cos(a)*(5.2+8*flare)];
   });
   oval(group,boots,[s*9.3,3.2,9.5],[5.6,3.2,13.35]);
   panel(group,material('#211e24',.02,.77),48,4,(u,v)=>[s*9.3+5.8*sin(u*tau),1.8*v,9.5+13.6*cos(u*tau)]).name='Boot sole';
  }
 }
 const moveHair=hairMotion(ponytail);
 if(head)return moveHair;
 const positions=geo.attributes.position,original=xyz.slice();
 const arms=[];
 for(let i=0;i<xyz.length;i+=3){
  const x=xyz[i],y=xyz[i+1];
  if(abs(x)>18&&y>72&&y<143){
   const lever=clamp((143-y)/65)*clamp((abs(x)-18)/6);
   arms.push([i,lever*Math.sign(x)]);
   xyz[i]+=lever*Math.sign(x)*1.3;
  }
 }
 let reach=0;
 return (turn,dt)=>{
  moveHair(turn,dt);
  // Clear the flaring cloth during a turn, then ease back to the resting pose.
  const load=min(1,abs(turn)/max(.001,dt)*.15);
  reach+=(load-reach)*(1-Math.exp(-dt*(load>reach?12:3.8)));
  for(const [i,lever] of arms){
   xyz[i]=original[i]+lever*(1.3+9*reach);
   xyz[i+1]=original[i+1]+abs(lever)*2.3*reach;
  }
  positions.needsUpdate=true;
 };
}
function headphones(group,lilac){
 const metal=new T.MeshPhysicalMaterial({color:lilac?'#cba2ee':'#ebedf4',metalness:.82,roughness:.35,
  roughnessMap:surfaceGrain(),anisotropy:.45,side:T.DoubleSide});
 const pad=material(lilac?'#a277b9':'#6b6874',.07,.75);
 const trim=material('#dfdcff',.94,.16);
 const inset=material('#34313c',.27,.65);
 pad.bumpMap=surfaceGrain();pad.bumpScale=.055;
 const detail=matchMedia('(max-width:600px)').matches?44:72;
 // Fitted headband: soft underside, satin shell, sliding metal yokes.
 for(const [mat,r] of [[pad,9.6],[metal,10.4]]){
  panel(group,mat,80,16,(u,v)=>{
   const a=(u-.5)*2.78;
   return [sin(a)*(r+.16*sin(PI*v)),167.25+(r+3.55+.12*sin(PI*v))*cos(a),5.45+(v-.5)*(2.8+2*cos(a))];
  });
 }
 for(const edge of [-1,1]){
  panel(group,metal,80,3,(u,v)=>{
   const a=(u-.5)*2.78,r=9.6+.8*v;
   return [sin(a)*r,167.25+(r+3.55)*cos(a),5.45+edge*(1.4+cos(a))];
  });
 }
 for(const s of [-1,1]){
  const cup=new T.Group();cup.name=s>0?'Left ear cup':'Right ear cup';group.add(cup);cup.position.set(10.1*s,166,5.4);
  cup.rotation.x=-.18;cup.rotation.z=-s*.12;
  const squircle=x=>Math.sign(x)*pow(abs(x),.78);
  const housing=(x,w,h,d,mat,power)=>panel(cup,mat,detail,24,(u,v)=>{
   const a=tau*u,t=(v-.5)*PI,scale=pow(max(0,cos(t)),power);
   return [(x+w*sin(t))*s,h*squircle(cos(a))*scale,d*squircle(sin(a))*scale];
  });
  housing(-1.16,1.57,5.72,4.72,pad,.24);
  housing(.3,.22,5.78,4.77,trim,.1);
  housing(1.42,1.27,5.98,4.96,metal,.43);
  housing(2.55,.19,4.95,4.04,metal,.32);
  // Fine separation line around the removable metal back plate.
  panel(cup,trim,detail,6,(u,v)=>{
   const a=tau*u,k=1+.009*cos(tau*v);
   return [s*(2.48+.067*sin(tau*v)),5.02*squircle(cos(a))*k,4.11*squircle(sin(a))*k];
  }).name='Bevel';
  const hinge=mesh(cup,new T.CylinderGeometry(.8,.82,.45,24),trim,s*1.65,5.38,-.42);
  hinge.rotation.z=PI/2;hinge.name='Pivot cap';
  pipe(group,trim,[[s*9.5,170.6,5],[s*9.9,172,5.2],[s*9.35,172.75,5.3]],.52);
  if(s>0){
   mesh(cup,new T.CylinderGeometry(.69,.7,.52,48),inset,s*1.4,5.85,1.65).name='Crown gasket';
   mesh(cup,new T.CylinderGeometry(.77,.77,.29,48),metal,s*1.4,6.1,1.65).name='Volume crown';
   const teeth=Array.from({length:36},(_,i)=>[s*1.4+.76*cos(tau*i/36),6.1,1.65+.76*sin(tau*i/36)]);
   instances(cup,'Crown knurling',new T.CylinderGeometry(.04,.04,.22,5),trim,teeth);
  }
  instances(cup,'Microphone grille',new T.SphereGeometry(.075,8,5),inset,Array.from({length:7},(_,i)=>[s*1.48,1.6+i*.23,4.8-i*.095]));
 }
 // High ribbed studio collar.
 const knit=material('#24222e',.1,.6);
 panel(group,knit,180,12,(u,v)=>{
  const a=tau*u,r=7.4+max(0,v-.15)*34+.04*sin(68*a);
  return [(r+v*4)*sin(a),156.5-v*28,4+(r*.68+2.6)*cos(a)];
 });
}
// Cubic profile interpolation for face landmarks and garment cross-sections.
function section(knots,y,k){
 const i=knots.findIndex(t=>y<=t[0]);
 if(i<1)return (i===0?knots[0]:knots.at(-1))[k];
 const a=knots[i-1],b=knots[i];
 const prev=knots[max(i-2,0)],next=knots[min(i+1,knots.length-1)];
 const span=b[0]-a[0],t=(y-a[0])/span;
 const m0=(b[k]-prev[k])/(b[0]-prev[0]);
 const m1=(next[k]-a[k])/(next[0]-a[0]);
 return a[k]+(b[k]-a[k])*t*t*(3-2*t)+span*t*(1-t)*(m0*(1-t)-m1*t);
}
const swatches={};
function fabric(id){
 const name=({13:'floral',15:'denim',18:'eyelet'})[id]||'silk';
 return swatches[name]??=texture(name).then(map=>{
  map.wrapS=map.wrapT=T.MirroredRepeatWrapping;
  map.repeat.set(name==='floral'?3:6,name==='floral'?2:4);
  return map;
 });
}
function garment(group,id,swatch){
 const n=id-10, satin=[0,2,6,7].includes(n);
 const color=[3,5,8].includes(n)?'#fffdfc':clothColors[n];
 const mat=new T.MeshPhysicalMaterial({
  color,side:T.DoubleSide,roughness:satin?.365:.64,metalness:0,
  sheen:satin?.34:.14,sheenRoughness:satin?.32:.72,
  sheenColor:new T.Color(color).lerp(new T.Color('#ffffff'),.2),
  anisotropy:satin?.36:0, map:[3,5,8].includes(n)?swatch:null
 });
 // Height maps are scalar values, unlike the sRGB colour textures.
 mat.bumpMap=swatch.clone();mat.bumpMap.colorSpace=T.NoColorSpace;
 mat.bumpMap.needsUpdate=true;
 mat.bumpScale=n===8?.17:n===5?.07:satin?.021:.025;
 const hem=[32,43,9,39,47,56,4,65,49][n], radius=[25,41,32,42,37,33,36,21,39][n];
 const folds=[9,36,12,16,13,8,12,6,22][n];
 const trim=material(clothColors[n],.32,.42);
 const bodice=[[110,15,10.6,6],[116,14.5,10.4,6.5],[121,15,11,6.8],[129,16.7,13.3,6],[135,17.3,13.65,5],[140,17.6,12.45,4],[146,15,11.5,3],[151,10,8.2,3]];
 const high=[0,1,5,6].includes(n);
 panel(group,mat,144,54,(u,v)=>{
  const a=tau*u,front=cos(a);
  const edge=high?142+3.8*sin(a)**2:138+2*sin(a)**2-1.1*max(0,front)**5;
  const drape=[0,2,6].includes(n)?2.25*pow(max(0,front),4):0;
  const h=110+(edge-drape*.45-110)*(1-v);
  const ripple=satin?.36*sin(h*.66+4*sin(a)+3*cos(a))*sin(v*PI)*pow(abs(sin(a+.68)),3):.16*cos(a*folds);
  const rx=section(bodice,h,1)+ripple,rz=section(bodice,h,2)+ripple+drape*(.42+.3*cos(v*32+3*cos(a)))*Math.exp(-4*v);
  return [sin(a)*rx,h,section(bodice,h,3)+front*rz*(1+.2*sin(a)**2)];
 });
 for(const s of [-1,1]){
  const width=high?5.5:[4,8].includes(n)?5:1.6;
  const strap=new T.CatmullRomCurve3([[134,14],[138,16],[144,12.25],[149.8,4],[151.8,-2],[149,-6.7],[143,-8.5],[138,-8.2],[134,-5.5]].map(([y,z])=>new T.Vector3(0,y,z)));
  panel(group,mat,14,60,(u,v)=>{
   const {y,z}=strap.getPoint(v);
   return [s*(9+(u-.5)*width+1.6*sin(PI*v)),y-(u-.5)*2.2*sin(PI*v),z-.75*(u-.5)];
  });
  if([4,8].includes(n)){
   panel(group,mat,80,28,(u,v)=>{
    const r=5+4*sin(PI*v)**.65+v*(n===4?5:1)+.6*sin(u*tau*12)*v;
    return [s*(17+5*v)+r*sin(u*tau),149-19*v+2*cos(tau*u),3+1.25*r*cos(u*tau)];
   });
  }
 }
 if(n===5){
  const button=new T.CylinderGeometry(.69,.72,.4,20).rotateX(PI/2);
  const locations=Array.from({length:6},(_,i)=>[0,116+5*i,section(bodice,116+5*i,2)+section(bodice,116+5*i,3)+.18]);
  instances(group,'Denim buttons',button,material('#dbc391',.8,.34),locations);
 }
 const skirt=[[hem,radius,radius*.8,4],[73,[1,3,4,5,8].includes(n)?24:21.2,[1,3,4,5,8].includes(n)?18:15,4],[88,21.3,14.6,2.1],[95,19.7,13,2],[103,17.4,12.3,4.7],[111,14.8,10.8,6]];
 const cols=144,rows=48;
 const skirtMesh=panel(group,mat,cols,rows,(u,v)=>{
  const a=tau*u;
  const h=111+(hem-111)*v+v**4*(n===0?6*sin(a):n===4?4*cos(a+1):.9*cos(folds*a));
  const flared=clamp((96-h)/(96-hem));
  const fold=a*folds+.38*sin(3*a+v*4)+.28*sin(5*a-3*v);
  let wave=(.25+flared*(n===1?1.6:2.6))*(cos(fold)+.32*sin(fold*2));
  if(n===7||n===0||n===6)wave+=.7*sin(h*.66+6*sin(a)+4*cos(a))*(1-flared)**2*pow(abs(sin(a+.55)),3);
  if(n===3||n===8)wave+=.46*sin(31*a)*sin(v*3*PI);
  if(n===1)wave+=.48*cos(fold)*(1-v);
  const extra=([1,3,4,5,8].includes(n)?5:1.25)*sin(PI*flared);
  const rx=section(skirt,h,1)+wave+extra,rz=section(skirt,h,2)+wave+extra*.78;
  return [sin(a)*rx,h,section(skirt,h,3)+cos(a)*rz];
 });
 panel(group,trim,128,6,(u,v)=>[sin(tau*u)*(15.7-.3*v),109+4*v,6+cos(tau*u)*(11.45-.25*v)]);
 if(n===4||n===7){
  for(const k of [-1,1])pipe(group,mat,[[14,111,10],[21,112+k*3,9],[22,111+k*4,10],[14,111,10],[20,96,9+k],[23,85,9+k*4]],1.5);
 }
 skirtMesh.name='Simulated skirt';
 const hemline=seams(skirtMesh,cols,rows,n===5?'#ffe4c9':[1,3,7,8].includes(n)?'#988899':'#2b1532',n);
 const geometry=skirtMesh.geometry;
 geometry.boundingSphere=new T.Sphere(new T.Vector3(0,65,4),110);
 const positions=geometry.attributes.position;
 const update=skirtSolver(positions.array,cols,rows,n);
 return (turn,dt,wind)=>{
  update(turn,dt,wind);hemline();
  positions.needsUpdate=true;
  geometry.computeVertexNormals();
 };
}

export async function mount(stage,id){
 const head=id===2||id===52,male=menswear(id);
 const [assets,swatch]=await Promise.all([male?mensAssets(id,loadMesh,texture):data(),head||male?null:fabric(id)]);
 if(!stage.isConnected)return;
 if(!renderer){
  renderer=new T.WebGLRenderer({antialias:true,alpha:true});
  const factory=new T.PMREMGenerator(renderer),room=new RoomEnvironment();
  env=factory.fromScene(room,.04);room.dispose();factory.dispose();
  renderer.toneMapping=T.ACESFilmicToneMapping;
  renderer.toneMappingExposure=.92;
  renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFShadowMap;
 }
 const canvas=renderer.domElement;
 const scene=new T.Scene(),camera=new T.OrthographicCamera(-1,1,1,-1,.1,800);
 scene.environment=env.texture;scene.environmentIntensity=.67;
 camera.position.set(0,0,340);
 const root=new T.Group(),model=new T.Group();root.add(model);scene.add(root);
 model.name='Studio model';root.name='Turntable';
 model.position.set(0,head?-165:-90,-5);
 const swing=character(model,assets,head,male,id);
 swing(0,0);
 const outfit=new T.Group();outfit.name=head?'Headphones':male?'Menswear':'Dress';model.add(outfit);
 const simulate=head?headphones(outfit,id===52):male?mensOutfit(outfit,id,assets,{accessory,mesh,pipe,panel,material}):garment(outfit,id,swatch);
 model.traverse(part=>{
  if(!part.isMesh)return;
  part.receiveShadow=true;
  part.castShadow=part.name!=='Eyelashes'&&part.name!=='Brown eyes';
  part.geometry.computeBoundingBox();
 });
 for(const [color,power,xyz] of [[0xfff4ed,1.85,[-3,5,4]],[0xe0d7ff,3,[4,3,-3]],[0xffffff,1.5,[-4,1,-4]]]){
  const light=new T.DirectionalLight(color,power);light.position.set(...xyz).multiplyScalar(42);scene.add(light);
  if(color===0xfff4ed){
   light.castShadow=true;
   const span=head?31:112;
   Object.assign(light.shadow.camera,{left:-span,right:span,bottom:-span,top:span,near:100,far:450});
   light.shadow.camera.updateProjectionMatrix();
   light.shadow.mapSize.set(1024,1024);
   light.shadow.normalBias=head?.045:.18;light.shadow.bias=-.00016;
   light.shadow.intensity=head?.42:.55;
   light.shadow.radius=2;
  }
 }
 if(!head){
  if(male){
   const floor=mesh(model,new T.PlaneGeometry(450,450),new T.ShadowMaterial({opacity:.17}),0,-.15,0);
   floor.rotation.x=-PI/2;floor.receiveShadow=true;
   softContacts(model);
  }else{
  mesh(model,new T.CylinderGeometry(42,43,4,96),material('#c5bdde',.7,.28),0,-2,5).receiveShadow=true;
  softContacts(model);
  mesh(model,new T.TorusGeometry(40.5,.25,12,100),new T.MeshBasicMaterial({color:0xffffff}),0,.1,5).rotation.x=PI/2;
  }
 }
 stage.querySelector('.loading').remove();stage.prepend(canvas);
 canvas.tabIndex=0;canvas.setAttribute('aria-label','3D preview. Drag or use arrow keys to rotate. Scroll or use plus and minus to zoom.');
 let frame=0,last=0,remaining=0,spin=false,drag=null,zoom=1;
 const initial=head?-.78:male?-.105:-.36;
 let coasting=0,flick=0,twirl=0,wind=false;
 let angle=initial,tilt=head?.05:.085,target=angle;
 const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
 function render(now){
  frame=0;
  const dt=clamp((now-last)*.001,.001,.075);last=now;
  if(twirl>0){
   const time=min(twirl,dt);
   target+=PI*(cos((twirl-time)*PI/.86)-cos(twirl*PI/.86));
   twirl-=time;
  }
  if(abs(coasting)>.005){target+=coasting*dt;coasting*=Math.exp(-4.2*dt)}
  if(spin)target+=dt*.6;
  const delta=(target-angle)*(reduced?1:1-Math.exp(-dt*15));
  if(spin||wind||twirl>0||abs(delta)>.01)remaining=3.5;
  angle+=delta;
  root.rotation.set(tilt,angle,0,'XYZ');
  if(remaining>0){swing(delta,dt);simulate?.(delta,dt,wind)}
  renderer.render(scene,camera);
  remaining-=dt;
  if(spin||twirl>0||abs(target-angle)>.001||remaining>0)frame=requestAnimationFrame(render);
 }
 function draw(){
  remaining=3.5;
  if(!frame)frame=requestAnimationFrame(render);
 }
 function resize(){
  const w=stage.clientWidth,h=stage.clientHeight;
  const height=(head?39:220)*max(1,(head?.8:.52)*h/w)/zoom,width=height*w/h;
  renderer.setPixelRatio(min(devicePixelRatio,1.8));renderer.setSize(w,h);
  Object.assign(camera,{left:-width/2,right:width/2,top:height*(head?.53:.445),bottom:-height*(head?.47:.555)});
  camera.updateProjectionMatrix();draw();
 }
 const spinBtn=stage.querySelector('[data-action=spin]');
 function toggle(on){spin=on;spinBtn.setAttribute('aria-pressed',String(on));spinBtn.textContent=on?'Pause':'Auto spin';draw()}
 const stop=()=>{twirl=0;coasting=0;flick=0;toggle(false)};
 spinBtn.onclick=()=>{const on=!spin;stop();toggle(on)};
 const breeze=stage.querySelector('[data-action=wind]');
 breeze.hidden=head;
 breeze.onclick=()=>{wind=!wind;breeze.setAttribute('aria-pressed',String(wind));draw()};
 const twirlButton=stage.querySelector('[data-action=twirl]');
 twirlButton.hidden=head;
 if(male)twirlButton.textContent='Turn';
 twirlButton.onclick=()=>{stop();twirl=.86;draw()};
 stage.querySelector('[data-action=reset]').onclick=()=>{wind=false;breeze.setAttribute('aria-pressed','false');target=angle+(initial-angle)%tau;tilt=head?.05:.085;zoom=1;stop();resize()};
 canvas.onpointerdown=e=>{canvas.setPointerCapture(e.pointerId);drag=e;stop()};
 canvas.onpointermove=e=>{
  if(!drag)return;
  const dx=(e.clientX-drag.clientX)*.015;
  flick=clamp(dx*1000/max(8,e.timeStamp-drag.timeStamp),-14,14);
  target+=dx;
  tilt=clamp(tilt+(e.clientY-drag.clientY)*.006,-.35,.5);
  drag=e;draw();
 };
 canvas.onpointerup=e=>{
  if(!reduced&&drag&&e.timeStamp-drag.timeStamp<90)coasting=flick*.96;
  drag=null;draw();
 };
 canvas.onlostpointercapture=()=>drag=null;
 function magnify(by){zoom=clamp(zoom+by,.82,head?1.5:2.1);resize()}
 canvas.onwheel=e=>{e.preventDefault();magnify(-.001*e.deltaY)};
 canvas.onkeydown=e=>{
  if(e.key==='ArrowRight'||e.key==='ArrowLeft'){e.preventDefault();target+=e.key==='ArrowLeft'?-.35:.35;draw()}
  if(e.key==='+'||e.key==='-')magnify(e.key==='+'?.1:-.1);
 };
 const observer=new ResizeObserver(resize);observer.observe(stage);resize();
 if(!reduced){angle-=.45;remaining=2.1;}
 return ()=>{
  cancelAnimationFrame(frame);observer.disconnect();
  canvas.onpointermove=canvas.onpointerdown=canvas.onpointerup=canvas.onlostpointercapture=canvas.onwheel=canvas.onkeydown=null;
  const grainTexture=surfaceGrain();
  scene.traverse(o=>{if(o.shadow)o.shadow.dispose();if(o.isMesh||o.isLine){if(o.isInstancedMesh)o.dispose();o.geometry.dispose();if(o.material.map?.isCanvasTexture)o.material.map.dispose();if(o.material.bumpMap&&o.material.bumpMap!==grainTexture)o.material.bumpMap.dispose();o.material.dispose()}});
  renderer.renderLists.dispose();canvas.remove();
 };
}
