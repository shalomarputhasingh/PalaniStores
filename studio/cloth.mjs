// Position-based cloth in centimetres. The waist follows the model, the lower
// skirt is free to move. Solve on a coarse grid and interpolate displacements
// onto the detailed pleats, so increasing fabric detail doesn't slow the solver.
export function skirtSolver(positions, cols, rows, style) {
 const {sqrt,min,max,sin,cos,PI}=Math;
 const ring=48, levels=16, count=ring*(levels+1), stride=cols+1;
 const rest=new Float32Array(count*3), weight=new Float32Array(count);
 const vertices=positions.slice(), ratio=cols/ring, height=rows/levels;
 const index=(i,j)=>j*ring+(i+ring)%ring;
 const links=[];
 const loose=[.88,1,.86,1,.96,.66,.98,.5,.95][style];
 const step=1/144;
 for(let j=0;j<=levels;j++)for(let i=0;i<ring;i++){
  const k=index(i,j),v=(j*height*stride+i*ratio)*3;
  rest[k*3]=vertices[v];rest[k*3+1]=vertices[v+1];rest[k*3+2]=vertices[v+2]-4;
  const mobility=max(0,min(1,(108-rest[k*3+1])/25));
  weight[k]=mobility*(j/levels)**1.6;
 }
 function link(a,b,stiffness){
  if(!weight[a]&&!weight[b])return;
  const m=3*a,n=3*b;
  const length=Math.hypot(rest[m]-rest[n],rest[m+1]-rest[n+1],rest[m+2]-rest[n+2]);
  const fraction=weight[a]/(weight[a]+weight[b]);
  links.push(m,n,length,fraction*stiffness,(1-fraction)*stiffness);
 }
 for(let j=1;j<=levels;j++)for(let i=0;i<ring;i++){
  const a=index(i,j);
  link(a,index(i,j-1),.9);                         // warp
  link(a,index(i+1,j),.82);                       // weft
  for(const side of [-1,1])link(a,index(i+side,j-1),.16); // shear
  link(a,index(i+2,j),.09);                        // bending
  if(j>1)link(a,index(i,j-2),.12);
 }
 const constraints=new Float32Array(links),p=rest.slice(),prev=p.slice();
 let elapsed=0,angle=0,rotation=0,pending=0,clock=0,breeze=0;
 // The hem can fold out of the plane of the broad skirt. This second ring
 // couples bending displacement to adjacent folds with travelling impulses.
 const bend=new Float32Array(ring),rate=bend.slice(),pressure=bend.slice();
 let spinRate=0,lean=0,leanRate=0;
 function edgeForces(velocity){
  clock+=step;
  const accel=(velocity-spinRate)*11;
  spinRate+=accel*step;
  leanRate+=(-36*lean-3.65*leanRate-accel*1.35)*step;
  lean=max(-1,min(1,lean+leanRate*step));
  const gust=breeze*(.62+.24*sin(3.6*clock)+.14*cos(5.3*clock));
  for(let k=0;k<ring;k++){
   const phase=k*2*PI/ring+rotation;
   const next=(k+1)%ring,prev=(k+ring-1)%ring;
   const across=bend[next]+bend[prev]-2*bend[k];
   const folded=sin(3*phase-rotation*1.6)+.48*cos(5*phase-rotation*3.6);
   const inertia=accel*(.7*cos(phase)+.33*sin(2*phase));
   const air=spinRate*Math.abs(spinRate)*(.44*folded+.35*cos(phase));
   const wind=gust*52*(cos(phase)+.66*sin(3*phase+clock*4.6));
   const force=(inertia+air+wind)*loose;
   rate[k]+=step*(force+112*across-52*bend[k]-3.45*rate[k]);
   pressure[k]=gust;
  }
  for(let k=0;k<ring;k++)bend[k]=min(1.6,max(-1.6,bend[k]+rate[k]*step));
 }
 function integrate(turn) {
  const velocity=turn/step, spin=min(12,Math.abs(velocity));
  rotation+=turn;edgeForces(velocity);
  // Air resistance and inertia. Higher angular speed increases centrifugal
  // acceleration quadratically. Slightly uneven loading excites travelling waves.
  for(let k=ring;k<count;k++){
   const w=weight[k],i=k*3;
   if(!w)continue;
   const x=p[i],y=p[i+1],z=p[i+2];
   const vx=(x-prev[i])*.98,vy=(y-prev[i+1])*.98,vz=(z-prev[i+2])*.98;
   const t=-turn*loose*w*.92,c=cos(t),s=sin(t);
   const a=(k%ring)*2*PI/ring+rotation*.32;
   const flutter=sin(a*3+.066*y)+.44*cos(5*a-.14*y);
   const outward=spin*spin*w*loose*(.77+.42*flutter);
   const lift=outward*(9+20*flutter);
   const gust=pressure[k%ring]*w*loose;
   const windLoad=480*gust*(1+.65*sin(4*clock+.15*y));
   const liftWind=gust*(1+cos(a))*230;
   const spring=34+136*(1-w)+70*(1-loose);
   const gravity=981*w;
   const support=max(0,1-max(0,y-rest[i+1])*.15);
   const ux=x*c+z*s,uz=z*c-x*s;
   prev[i]=ux;prev[i+1]=y;prev[i+2]=uz;
   p[i]=ux+vx*c+vz*s+step*step*((rest[i]-ux)*spring+ux*outward+windLoad*cos(rotation));
   p[i+1]=y+vy+step*step*((rest[i+1]-y)*spring+lift+liftWind-gravity);
   p[i+2]=uz+vz*c-vx*s+step*step*((rest[i+2]-uz)*spring+uz*outward+windLoad*sin(rotation));
   // The gathered waist carries the static weight of the hanging skirt.
   p[i+1]+=step*step*gravity*support;
  }
  for(let sweep=0;sweep<2;sweep++){
   for(let l=0;l<constraints.length;l+=5){
    const i=constraints[l],j=constraints[l+1],dx=p[i]-p[j],dy=p[i+1]-p[j+1],dz=p[i+2]-p[j+2];
    const error=1-constraints[l+2]/sqrt(dx*dx+dy*dy+dz*dz+.000001);
    const left=error*constraints[l+3],right=error*constraints[l+4];
    p[i]-=dx*left;p[i+1]-=dy*left;p[i+2]-=dz*left;
    p[j]+=dx*right;p[j+1]+=dy*right;p[j+2]+=dz*right;
   }
   for(let k=ring;k<count;k++){
    const i=3*k,w=weight[k];if(!w)continue;
    // A tapered collision envelope encloses the legs and keeps the hem
    // above the floor. Limit stretch on abrupt pointer jumps.
    const x=p[i],z=p[i+2],r=sqrt(x*x+z*z+.00001);
    const neutral=sqrt(rest[i]**2+rest[i+2]**2);
    const body=1/sqrt((x/18.5)**2+(z/13.2)**2+.00001);
    const limit=1+loose*w*min(.72,32/neutral);
    const scale=min(neutral*limit/r,max(1,min(1,w*4)*body,neutral*(1-.18*w)/r));
    p[i]*=scale;p[i+2]*=scale;
    p[i+1]=min(rest[i+1]+w*loose*(21+3*loose),max(1,rest[i+1]-5*w,p[i+1]));
   }
  }
 }
 // Cache the bilinear weights and particle indices for every render vertex.
 const lookup=new Float32Array(stride*(rows+1)*6);
 for(let y=0;y<=rows;y++)for(let x=0;x<=cols;x++){
  const i=Math.floor(x/ratio),j=Math.min(levels-1,Math.floor(y/height));
  lookup.set([3*index(i,j),3*index(i+1,j),3*index(i,j+1),3*index(i+1,j+1),x/ratio-i,y/height-j],6*(y*stride+x));
 }
 return (turn,dt,wind=false)=>{
  breeze=wind?1:0;
  elapsed+=min(dt,.1);pending+=turn;
  const iterations=Math.floor(elapsed/step);
  if(!iterations)return;
  angle=max(-.104,min(.104,pending/iterations));
  for(let i=0;i<iterations;i++)integrate(angle);
  elapsed-=iterations*step;pending=0;
  for(let v=0,l=0;v<positions.length;v+=3,l+=6){
   const tx=lookup[l+4],ty=lookup[l+5];
   for(let a=0;a<3;a++){
    const i=lookup[l]+a,j=lookup[l+1]+a,k=lookup[l+2]+a,m=lookup[l+3]+a;
    const upper=(p[i]-rest[i])*(1-tx)+(p[j]-rest[j])*tx;
    const lower=(p[k]-rest[k])*(1-tx)+(p[m]-rest[m])*tx;
    positions[v+a]=vertices[v+a]+upper*(1-ty)+lower*ty;
   }
   const k=lookup[l]/3%ring;
   const vHeight=Math.floor(v/(3*stride))/rows;
   const edge=vHeight**3;
   const ripple=(bend[k]*(1-tx)+bend[(k+1)%ring]*tx);
   const f=edge*loose;
   const dx=positions[v],dz=positions[v+2]-4;
   const width=sqrt(dx*dx+dz*dz);
   const dr=f*(ripple*4.2+Math.abs(lean)*3);
   positions[v]+=dr*dx/width+lean*f*6;
   positions[v+2]+=dr*dz/width;
   positions[v+1]=max(1,positions[v+1]+f*(ripple*7+Math.abs(lean)*3));
   if(style===7)positions[v+1]=min(vertices[v+1]+3*edge,positions[v+1]);
  }
 };
}


