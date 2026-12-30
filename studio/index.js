import {surfaceGrain,instances,softContacts,seams} from './finish.js';
import {menswear,mensAssets,outfit as mensOutfit} from './menswear.js';
import {skirtSolver} from './cloth.mjs';
import * as T from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';


const {sin,cos,PI,pow,abs,max,min} = Math;
const tau = 2*PI;
const clamp=(x,a=0,b=1)=>max(a,min(b,x));
const clothColors=['#77132b','#eea2ae','#201d24','#fff7dc','#bd1634','#7892ac','#00644b','#b488d4','#fffaf6'];
const loader=new T.TextureLoader();
const revision=new URL(import.meta.url).search;
const atelierMesh=name=>fetch('/static/atelier/'+name+'.bin'+revision).then(r=>{
 if(!r.ok)throw new Error('Missing Blender mesh '+name);
 return r.arrayBuffer();
});
const loadMesh=name=>['m-figure','m-coiffure','m-groom','m-iris','m-jeans','m-tee'].includes(name)
 ?atelierMesh(name):fetch('/static/'+name+'.bin'+revision).then(r=>r.arrayBuffer());
async function texture(name){
 const map=await loader.loadAsync('/static/'+name+'.webp'+revision);
 map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;
 return map;
}
let femaleAssets;
const data=()=>femaleAssets??=Promise.all(['figure','iris','groom','coiffure','shoes'].map(atelierMesh));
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
// The Blender meshes carry sculpted relief and linear vertex pigment.
// No face image or alpha cutout is needed at profile angles.
function sculptPart(parent,name,buffer,roughness){
 const count=new DataView(buffer).getUint32(0,true);
 const geo=new T.BufferGeometry();
 const xyz=Float32Array.from(new Int16Array(buffer,4,count*3),x=>x*.01);
 geo.setAttribute('position',new T.BufferAttribute(xyz,3));
 geo.setAttribute('color',new T.BufferAttribute(new Uint8Array(buffer,4+count*10,count*4),4,true));
 geo.setIndex(new T.BufferAttribute(new Uint16Array(buffer,4+count*14),1));
 geo.computeVertexNormals();
 const mat=new T.MeshStandardMaterial({vertexColors:true,roughness,side:T.DoubleSide});
 if(name==='Skin'){
  mat.onBeforeCompile=shader=>{
   shader.fragmentShader=shader.fragmentShader.replace('#include <color_fragment>',`
    #include <color_fragment>
    float rim=pow(1.-abs(dot(normalize(vNormal),normalize(vViewPosition))),3.);
    diffuseColor.rgb+=vec3(.044,.009,.005)*rim;
   `);
  };
 }
 const part=mesh(parent,geo,mat);part.name=name;
 return part;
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
   if(z>-5||y>164)continue;
   const f=clamp((164-y)/26),t=swing*f;
   pos.setXYZ(i,x+(164-y)*sin(t),y+(164-y)*(1-cos(t)),z-.15*abs(t));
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
 const [buffer,eyes,hairs,hair]=assets;
 const skin=sculptPart(group,'Skin',buffer,.59);
 const geo=skin.geometry,xyz=geo.attributes.position.array;
 const raw=geo.index.array,faces=[];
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
 geo.setIndex(faces);
 const silver=material('#e1e3fa',.95,.2);
 sculptPart(group,'Brown eyes',eyes,.21);
 sculptPart(group,'Facial hair',hairs,.7);
 const ponytail=sculptPart(group,male?'Swept hair':'Ponytail',hair,.6);
 if(male)return ()=>{};
 if(!head){
  for(const s of [-1,1]){
   oval(group,silver,[s*7.89,163.84,6.43],[.24,.26,.29]).name='Earring stud';
   mesh(group,new T.TorusGeometry(1.42,.16,10,48),silver,s*7.89,162.27,6.43).rotation.y=.4*s;
  }
  accessory(group,assets[4],null,'#211b23',0,.33).name='Calfskin boots';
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
   xyz[i]+=lever*Math.sign(x)*.6;
  }
 }
 let reach=0;
 return (turn,dt)=>{
  moveHair(turn,dt);
  // Clear the flaring cloth during a turn, then ease back to the resting pose.
  const load=min(1,abs(turn)/max(.001,dt)*.15);
  reach+=(load-reach)*(1-Math.exp(-dt*(load>reach?12:3.8)));
  for(const [i,lever] of arms){
   xyz[i]=original[i]+lever*(.6+9*reach);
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
 for(const [mat,r] of [[pad,9.95],[metal,10.75]]){
  panel(group,mat,80,16,(u,v)=>{
   const a=(u-.5)*2.78;
   return [sin(a)*(r+.16*sin(PI*v)),167.25+(r+2.74+.12*sin(PI*v))*cos(a),5.45+(v-.5)*(2.8+2*cos(a))];
  });
 }
 for(const edge of [-1,1]){
  panel(group,metal,80,3,(u,v)=>{
   const a=(u-.5)*2.78,r=9.95+.8*v;
   return [sin(a)*r,167.25+(r+2.74)*cos(a),5.45+edge*(1.4+cos(a))];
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
const swatches={};
function fabric(id){
 const name=({13:'floral',15:'denim',18:'eyelet'})[id]||'silk';
 return swatches[name]??=texture(name).then(map=>{
  map.wrapS=map.wrapT=T.MirroredRepeatWrapping;
  map.repeat.set(name==='floral'?3:6,name==='floral'?2:4);
  return map;
 });
}
function garment(group,id,[swatch,upper,lower]){
 const n=id-10, satin=[0,2,6,7].includes(n);
 const color=[3,5,8].includes(n)?'#fffdfc':clothColors[n];
 const mat=new T.MeshPhysicalMaterial({
  color,side:T.DoubleSide,roughness:satin?.412:.64,metalness:0,
  specularIntensity:satin?.59:.36,sheen:satin?.14:.1,sheenRoughness:satin?.32:.72,
  sheenColor:new T.Color(color).lerp(new T.Color('#ffffff'),.2),
  anisotropy:satin?.36:0, map:[3,5,8].includes(n)?swatch:null
 });
 // Height maps are scalar values, unlike the sRGB colour textures.
 mat.bumpMap=swatch.clone();mat.bumpMap.colorSpace=T.NoColorSpace;
 mat.bumpMap.needsUpdate=true;
 mat.bumpScale=n===8?.17:n===5?.07:satin?.021:.025;
 const clothMesh=(buffer,name)=>{
  const part=accessory(group,buffer,null,color,0,.5);
  part.material.dispose();part.material=mat;part.name=name;
  return part;
 };
 clothMesh(upper,'Bodice and facings');
 const skirtMesh=clothMesh(lower,'Simulated skirt');
 const cols=144,rows=48;
 if(n===5){
  const button=new T.CylinderGeometry(.69,.72,.4,20).rotateX(PI/2);
  const locations=[17.42,17.87,18.56,18.73,17.69,15.85,14.6].map((z,i)=>{
   const y=116+4.5*i;
   return [2.25*(1-T.MathUtils.smoothstep(y,97,149))-.52*T.MathUtils.smoothstep(y,109,142),y,z];
  });
  instances(group,'Denim buttons',button,material('#dbc391',.8,.34),locations);
 }
 if(n===4||n===7){
  for(const k of [-1,1])pipe(group,mat,[[15,111,12],[21,112+k*3,12],[22,111+k*4,12],[15,111,12],[21,98,11+k],[23,86,10+k*2]],1.14);
 }
 skirtMesh.name='Simulated skirt';
 const hemline=seams(skirtMesh,cols,rows,n===5?'#ffe4c9':[1,3,7,8].includes(n)?'#988899':'#2b1532',n);
 const geometry=skirtMesh.geometry;
 geometry.boundingSphere=new T.Sphere(new T.Vector3(0,65,4),110);
 const positions=geometry.attributes.position;
 // A UV split closes the skirt at the front. Average the two normals to avoid
 // a line of reflected light breaking up the fabric during motion.
 function smoothJoin(){
  const normals=geometry.attributes.normal;
  const merged=new T.Vector3();
  for(let row=0;row<=rows;row++){
   const start=row*(cols+1),end=start+cols;
   merged.set(normals.getX(start)+normals.getX(end),
    normals.getY(start)+normals.getY(end),normals.getZ(start)+normals.getZ(end)).normalize();
   normals.setXYZ(start,merged.x,merged.y,merged.z);normals.setXYZ(end,merged.x,merged.y,merged.z);
  }
 }
 smoothJoin();
 const update=skirtSolver(positions.array,cols,rows,n);
 return (turn,dt,wind)=>{
  update(turn,dt,wind);hemline();
  positions.needsUpdate=true;
  geometry.computeVertexNormals();smoothJoin();
 };
}

export async function mount(stage,id){
 const head=id===2||id===52,male=menswear(id);
 const [assets,swatch]=await Promise.all([male?mensAssets(id,loadMesh,texture):data(),head||male?null:Promise.all([fabric(id),atelierMesh('bodice-'+id),atelierMesh('skirt-'+id)])]);
 if(!stage.isConnected)return;
 if(!renderer){
  renderer=new T.WebGLRenderer({antialias:true,alpha:true});
  const factory=new T.PMREMGenerator(renderer),room=new RoomEnvironment();
  env=factory.fromScene(room,.04);room.dispose();factory.dispose();
  renderer.toneMapping=T.ACESFilmicToneMapping;
  renderer.toneMappingExposure=.92;
  renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFShadowMap;
 }
 stage.classList.toggle('lookbook',!head);
 const canvas=renderer.domElement;
 const tools=document.createElement('div');
 tools.className='sculpt-tools';
 const portraitButton=document.createElement('button');
 const clayButton=document.createElement('button');
 portraitButton.textContent='Portrait';
 clayButton.textContent='Clay';
 clayButton.setAttribute('aria-pressed','false');
 if(!head)tools.append(portraitButton);
 tools.append(clayButton);
 stage.append(tools);
 const scene=new T.Scene(),camera=new T.OrthographicCamera(-1,1,1,-1,.1,800);
 scene.environment=env.texture;scene.environmentIntensity=.47;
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
  part.castShadow=part.name!=='Facial hair'&&part.name!=='Brown eyes';
  part.geometry.computeBoundingBox();
 });
 // Match the broad, warm studio key, cool bounce, strip rim and hair light.
 for(const [color,power,xyz] of [[0xfff4ed,2.22,[-3.2,3.9,4.6]],[0xd8e6ff,.86,[3,1.5,4]],[0xffe3c9,2.45,[3.4,2.4,-3]],[0xe5eeff,1.75,[-1,4,-2]]]){
  const light=new T.DirectionalLight(color,power);light.position.set(...xyz).multiplyScalar(42);scene.add(light);
  if(color===0xfff4ed){
   light.castShadow=true;
   const span=head?31:112;
   Object.assign(light.shadow.camera,{left:-span,right:span,bottom:-span,top:span,near:100,far:450});
   light.shadow.camera.updateProjectionMatrix();
   light.shadow.mapSize.set(1024,1024);
   light.shadow.normalBias=head?.045:.18;light.shadow.bias=-.00016;
   light.shadow.intensity=head?.42:.55;
   light.shadow.radius=3.5;
  }
 }
 if(!head){
  const floor=mesh(model,new T.PlaneGeometry(520,520),new T.ShadowMaterial({opacity:.19}),0,-.15,0);
  floor.rotation.x=-PI/2;floor.receiveShadow=true;
  softContacts(model);
 }
 stage.querySelector('.loading').remove();stage.prepend(canvas);
 canvas.tabIndex=0;canvas.setAttribute('aria-label','3D preview. Drag or use arrow keys to rotate. Scroll or use plus and minus to zoom.');
 let frame=0,last=0,remaining=0,spin=false,drag=null,zoom=1;
 let portrait=head;
 const initial=head?-.55:male?-.18:-.25;
 let coasting=0,flick=0,twirl=0,wind=false;
 let angle=initial,tilt=head?-.045:.026,target=angle;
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
  const height=(portrait?41:220)*max(1,(portrait?.79:.52)*h/w)/zoom,width=height*w/h;
  renderer.setPixelRatio(min(devicePixelRatio,1.8));renderer.setSize(w,h);
  Object.assign(camera,{left:-width/2,right:width/2,top:height*(portrait?.53:.445),bottom:-height*(portrait?.47:.555)});
  camera.updateProjectionMatrix();draw();
 }
 const originalMaterials=new Map();
 const clay=new T.MeshStandardMaterial({color:'#c2a995',roughness:.74,side:T.DoubleSide});
 model.traverse(part=>{
  if(part.isMesh&&!part.material.isShadowMaterial&&!part.material.transparent)
   originalMaterials.set(part,part.material);
 });
 function setClay(active){
  clayButton.setAttribute('aria-pressed',String(active));
  for(const [part,material] of originalMaterials)part.material=active?clay:material;
 }
 clayButton.onclick=()=>{
  setClay(clayButton.getAttribute('aria-pressed')!=='true');
  draw();
 };
 function framePortrait(value){
  portrait=value;zoom=1;tilt=value?-.042:.026;
  model.position.y=value?-165:-90;
  portraitButton.textContent=value?'Full look':'Portrait';
  resize();
 }
 portraitButton.onclick=()=>framePortrait(!portrait);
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
 stage.querySelector('[data-action=reset]').onclick=()=>{wind=false;breeze.setAttribute('aria-pressed','false');target=angle+(initial-angle)%tau;stop();setClay(false);framePortrait(head)};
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
 function magnify(by){zoom=clamp(zoom+by,.82,portrait?1.5:2.1);resize()}
 canvas.onwheel=e=>{e.preventDefault();magnify(-.001*e.deltaY)};
 canvas.onkeydown=e=>{
  if(e.key==='ArrowRight'||e.key==='ArrowLeft'){e.preventDefault();target+=e.key==='ArrowLeft'?-.35:.35;draw()}
  if(e.key==='+'||e.key==='-')magnify(e.key==='+'?.1:-.1);
 };
 const observer=new ResizeObserver(resize);observer.observe(stage);resize();
 if(!reduced){angle-=.45;remaining=2.1;}
 return ()=>{
  cancelAnimationFrame(frame);observer.disconnect();setClay(false);clay.dispose();tools.remove();
  canvas.onpointermove=canvas.onpointerdown=canvas.onpointerup=canvas.onlostpointercapture=canvas.onwheel=canvas.onkeydown=null;
  const grainTexture=surfaceGrain();
  scene.traverse(o=>{if(o.shadow)o.shadow.dispose();if(o.isMesh||o.isLine){if(o.isInstancedMesh)o.dispose();o.geometry.dispose();if(o.material.map?.isCanvasTexture)o.material.map.dispose();if(o.material.bumpMap&&o.material.bumpMap!==grainTexture)o.material.bumpMap.dispose();o.material.dispose()}});
  renderer.renderLists.dispose();canvas.remove();
 };
}
