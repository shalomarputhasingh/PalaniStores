import * as T from 'three';

// Reuse a monochrome grain field. It modulates roughness, never the base colour.
let grain;
export function surfaceGrain(){
 if(grain)return grain;
 let seed=13;
 const pixels=new Uint8Array(256*256*4);
 for(let i=0;i<pixels.length;i+=4){
  seed=(Math.imul(seed,1664525)+1013904223)>>>0;
  pixels.fill(201+(seed>>>27),i,i+3);pixels[i+3]=255;
 }
 grain=new T.DataTexture(pixels,256,256);
 grain.wrapS=grain.wrapT=T.RepeatWrapping;grain.repeat.set(3,3);
 grain.magFilter=T.LinearFilter;grain.minFilter=T.LinearMipMapLinearFilter;
 grain.generateMipmaps=true;grain.anisotropy=4;grain.needsUpdate=true;
 return grain;
}

export function instances(group,name,geometry,material,locations){
 const batch=new T.InstancedMesh(geometry,material,locations.length);
 batch.name=name;
 locations.forEach(([x,y,z],i)=>batch.setMatrixAt(i,new T.Matrix4().makeTranslation(x,y,z)));
 batch.computeBoundingSphere();
 group.add(batch);
 return batch;
}

export function softContacts(group){
 const c=document.createElement('canvas');c.width=c.height=128;
 const ctx=c.getContext('2d'),g=ctx.createRadialGradient(64,64,0,64,64,64);
 g.addColorStop(0,'#221f35b8');g.addColorStop(.6,'#221f3566');g.addColorStop(1,'#221f3500');
 ctx.fillStyle=g;ctx.fillRect(0,0,128,128);
 const shadow=new T.MeshBasicMaterial({map:new T.CanvasTexture(c),depthWrite:false,transparent:true});
 instances(group,'Boot contact shadows',new T.PlaneGeometry(21,42).rotateX(-Math.PI/2),shadow,[[-9,.065,9],[9,.065,9]]);
}

// Follow the actual moving rows of the skirt, including the turned-up hem
// and two side seams. Draw them together to avoid a call per stitch.
export function seams(skirt,cols,rows,shade,style){
 const stride=cols+1,from=[],to=[];
 const lines=[rows,rows-1];
 if(style===3)lines.push(19,34);
 for(const row of lines){
  for(let i=0;i<cols;i++){
   if(row===rows-1&&i%2)continue;
   from.push(row*stride+i);to.push(row*stride+i+1);
  }
 }
 for(const u of [cols/4,cols*.75]){
  for(let j=0;j<rows;j++){
   from.push(j*stride+u);to.push((j+1)*stride+u);
  }
 }
 const geom=new T.BufferGeometry(),positions=new T.BufferAttribute(new Float32Array(from.length*6),3);
 geom.setAttribute('position',positions);
 const material=new T.LineBasicMaterial({color:shade,transparent:true,opacity:style===5?.8:.42});
 const geometry=skirt.geometry,line=new T.LineSegments(geom,material);
 line.name='Hem stitching and panel seams';skirt.add(line);
 geom.boundingSphere=new T.Sphere(new T.Vector3(0,64,3),100);
 function update(){
  const xyz=geometry.attributes.position.array;
  for(let i=0;i<from.length;i++){
   for(let side=0;side<2;side++){
    const ref=side?to[i]:from[i],k=2*i+side;
    const p=ref*3;
    positions.setXYZ(k,xyz[p]*1.004,xyz[p+1]+.08,xyz[p+2]*1.005);
   }
  }
  positions.needsUpdate=true;
 }
 update();
 return update;
}

