import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {skirtSolver} from "./cloth.mjs";
function exercise(speed) {
 const cols=144,rows=48,points=[];
 for(let j=0;j<=rows;j++)for(let i=0;i<=cols;i++){
  const v=j/rows,a=i/cols*Math.PI*2,r=15+18*v+2*v*Math.sin(12*a);
  points.push(Math.sin(a)*r,111-79*v,4+Math.cos(a)*r*.82);
 }
 const positions=new Float32Array(points),rest=positions.slice();
 const step=skirtSolver(positions,cols,rows,3);
 const metrics=[];
 for(let t=0;t<210;t++){
  step(t<36?speed/60:0,1/60);
  if([35,42,54,85,209].includes(t)){
   const drops=[];
   for(let k=positions.length-435;k<positions.length;k+=3)drops.push(positions[k+1]-rest[k+1]);
   assert.ok(positions.every(Number.isFinite));
   assert.deepEqual(positions.slice(0,435),rest.slice(0,435));
   metrics.push([Math.max(...drops),Math.max(...drops)-Math.min(...drops)].map(n=>+n.toFixed(2)));
  }
 }
 return metrics;
}
const slow=exercise(.6),fast=exercise(10);
console.log({slow,fast});
assert.ok(fast[0][0]>slow[0][0]+3);
assert.ok(fast[1][1]>1);
assert.ok(fast.at(-1)[1]<.5);

// Exercise the exported panels as well as the synthetic cylinder above.
for(let style=0;style<9;style++){
 const data=readFileSync(new URL('../static/atelier/skirt-'+(style+10)+'.bin',import.meta.url));
 const count=data.readUInt32LE(0);
 assert.equal(count,145*49);
 const rest=Float32Array.from({length:count*3},(_,k)=>data.readInt16LE(4+k*2)*.01);
 const panel=rest.slice(),step=skirtSolver(panel,144,48,style);
 let peak=0,travel=0;
 for(let frame=0;frame<240;frame++){
  step(frame<34?.16:0,1/60,frame<18);
  travel=0;
  for(let i=panel.length-435;i<panel.length;i++){
   travel=Math.max(travel,Math.abs(panel[i]-rest[i]));
  }
  peak=Math.max(peak,travel);
  assert.deepEqual(panel.subarray(0,435),rest.subarray(0,435));
 }
 assert.ok(panel.every(Number.isFinite));
 assert.ok(peak>1 && travel<.55,'Motion and settling for dress '+(style+10));
}
