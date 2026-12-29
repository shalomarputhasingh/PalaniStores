const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];
const svg = (name, cls='') => '<svg aria-hidden="true" class="'+cls+'"><use href="#'+name+'"/></svg>';
const esc = str => String(str).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const money = value => '₹'+value.toLocaleString('en-IN');
const catalog = JSON.parse($('#catalog').textContent);
const item = id => catalog.find(p=>p.id===Number(id));
const sample = n => catalog.find(p=>p.sample===n);
const dress = p => p.sample>=10 && p.sample<=18;
const audio = p => [2,52].includes(p.sample);
const men = p => [4,6,7,19,20,21,22,23,25,26,27,55].includes(p.sample);
const canTry = p => audio(p)||dress(p)||men(p);
const assetRevision=new URL(document.currentScript.src).search;
const panel=$('#panel');
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
const hero=$('#hero');
const slides=[
 ['New collection','Wear the','Future.','Next-gen fashion, electronics & mobiles.','Fashion','#6839ef','#e7dcff',[[2,75,34],[1,57,75]],'Aero Puffer Jacket and Orbit Max headphones'],
 ['Audio collection','Feel the','Sound.','Headphones, speakers & everyday tech.','Electronics','#00709b','#dcf4ff',[[2,64,58]],'Silver Orbit Max headphones'],
 ['Mobile collection','Capture','More.','Explore the latest phones and foldables.','Mobiles','#b84621','#ffe3d8',[[3,66,54]],'Nova Pro Max in sand titanium']
];
let slide=0, category='All', expanded=false, limit=8, drawer='', teardown, modalVersion=0;
function points(){
 const pic=$('.campaign'), w=pic.clientWidth, h=pic.clientHeight;
 const actual=Math.max(w,h*2.6);
 const offset=(actual-w)*(matchMedia("(max-width:700px)").matches?.71:.64);
 $('#spots').innerHTML=slides[slide][7].map(([n,x,y],index)=>{
  const p=sample(n);
  if(!p)return '';
  const left=actual*x/100-offset;
  const top=pic.offsetTop+h*y/100;
  if(left<20||left>w-20)return '';
  return `<button class="spot ${index===slides[slide][7].length-1?'featured':''}" style="top:${top}px;left:${left}px" data-id="${p.id}" aria-label="Shop ${esc(p.name)}">${svg('plus')}<span class="tag"><span><b>${esc(p.name)}</b>${money(p.price)}</span>${svg('up')}</span></button>`;
 }).join('');
}
new ResizeObserver(points).observe(hero);
function changeSlide(direction){
 slide=(slide+direction+slides.length)%slides.length;
 const [label,line,accent,desc,,color,mobile,,alt]=slides[slide];
 const pic=$('.campaign');
 pic.srcset='/static/images/hero'+slide+'-sm.webp 1280w, /static/images/hero'+slide+'.webp 2022w';
 pic.src='/static/images/hero'+slide+'.webp';pic.alt=alt;
 hero.style.setProperty('--accent',color);hero.style.setProperty('--mobile',mobile);
 $('.kicker span').textContent=label;
 $('h1').innerHTML=line+'<br><em>'+accent+'</em>';
 $('.story p').textContent=desc;
 $('.progress strong').textContent='0'+(slide+1);
 $('.progress b').style.transform='translateX('+slide*100+'%)';
 if(!reduced.matches){
  pic.animate([{opacity:.4,transform:'scale(1.04)'}, {opacity:1,transform:'scale(1)'}],{duration:520,easing:'ease-out'});
  $('.story').animate([{opacity:0,transform:'translateY(12px)'},{opacity:1,transform:'none'}],{duration:430});
 }
 points();
}
let swipe;
hero.ontouchstart=e=>swipe=e.touches[0];
hero.ontouchend=e=>{
 const t=e.changedTouches[0],dx=t.clientX-swipe.clientX;
 if(Math.abs(dx)>60 && Math.abs(dx)>Math.abs(t.clientY-swipe.clientY))changeSlide(dx<0?1:-1);
};
function read(key){
 try {const val=JSON.parse(localStorage.getItem(key));return Array.isArray(val)?val:[]} catch{return []}
}
let wishes=read('ps-wishlist').filter(item);
let bag=read('ps-bag').filter(l=>l&&item(l.id)&&l.qty>0&&l.qty<=99&&(item(l.id).sizes.length?item(l.id).sizes.includes(l.size):!l.size));
function sync(){
 try{localStorage.setItem('ps-wishlist',JSON.stringify(wishes));localStorage.setItem('ps-bag',JSON.stringify(bag))}catch{}
 $('#count').textContent=bag.reduce((sum,l)=>sum+l.qty,0);
 $('#wish-dot').hidden=!wishes.length;
 $$('[data-wish]').forEach(el=>{
  const on=wishes.includes(+el.dataset.wish);
  el.classList.toggle('saved',on);el.setAttribute('aria-pressed',String(on));
 });
}
const favorite=p=>`<button class="favorite" data-wish="${p.id}" aria-label="Save ${esc(p.name)} to wishlist">${svg('heart')}</button>`;
const photo=(p,i=0)=>`<span class="photo ${p.photos[i].startsWith('/static/')?'sample':''}"><img loading="lazy" decoding="async" src="${esc(p.photos[i])}" alt="${esc(p.name)}"></span>`;
function tile(p,i){
 return `<article class="tile" style="animation-delay:${Math.min(i,7)*35}ms">
 <button class="tile-main" data-id="${p.id}">${photo(p)}
 ${p.badge?'<span class="badge '+(p.badge==='Bestseller'?'dark':'')+'">'+esc(p.badge)+'</span>':''}
 <strong>${esc(p.name)}</strong><span>${money(p.price)}</span></button>
 ${favorite(p)}
 ${canTry(p)?`<button class="badge try" data-try="${p.id}">${svg('cube')} 3D View</button>`:''}
 <button class="add" aria-label="Add ${esc(p.name)} to bag" data-quick="${p.id}">${svg('plus')}</button></article>`;
}
const featured=[1,2,3,55,11,8,38,10,4,28,19,9,16,31,12,40,5,7,32,13,37,24,30,42,14];
function render(append=false){
 let list=catalog.filter(p=>category==='All'||p.category===category);
 const sort=$('#sort').value;
 const rank=p=>p.sample===null?-1:featured.indexOf(p.sample)<0?100:featured.indexOf(p.sample);
 list.sort((a,b)=>sort==='low'?a.price-b.price:sort==='high'?b.price-a.price:sort==='new'?b.id-a.id:rank(a)-rank(b));
 $('.collection h2 span').textContent=!expanded?'Trending Now':category==='All'?'All Products':category;
 $('.collection h2 svg').style.display=expanded?'none':'';
 $('.all').hidden=expanded;$('#sort').hidden=!expanded;
 $$('[data-filter]').forEach(el=>{el.classList.toggle('selected',el.dataset.filter===category);el.setAttribute('aria-pressed',String(el.dataset.filter===category))});
 $$('nav>*').forEach(el=>el.classList.toggle('active',(el.dataset.cat||(!el.dataset.action?'All':''))===category));
 if(!append)$('#grid').innerHTML='';
 $('#grid').insertAdjacentHTML('beforeend',list.slice($('#grid').childElementCount,limit).map(tile).join(''));
 if(!list.length)$('#grid').innerHTML='<div class="empty">No products available in this collection.</div>';
 $('#more').hidden=limit>=list.length;sync();
}
function browse(cat,full=true,scroll=true){
 panel.close();category=cat;expanded=full;limit=full?16:8;
 $('#sort').value='';render();
 if(scroll)$('#products').scrollIntoView({behavior:reduced.matches?'instant':'smooth'});
}
$('#sort').onchange=()=>render();
const closeButton='<button class="icon dismiss" data-action="close" aria-label="Close">'+svg('close')+'</button>';
function cleanup(){
 modalVersion++;
 if(teardown)teardown();teardown=null;
}
panel.onclose=()=>{if(!panel.open){cleanup();drawer='';panel.innerHTML=''}};
panel.addEventListener('click',e=>{
 if(e.target!==panel)return;
 const r=panel.getBoundingClientRect();
 if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)panel.close();
});
function show(html,cls=''){
 cleanup();panel.className=cls;panel.innerHTML=html;
 if(!panel.open)panel.showModal();
 panel.scrollTop=0;sync();
}
function side(title,html,kind){
 drawer=kind;
 show('<div class="dialog-top"><h2 id="title">'+title+'</h2>'+closeButton+'</div>'+html,'drawer');
}
const empty=(title,desc)=>'<div class="empty"><h3>'+title+'</h3><p>'+desc+'</p><button class="primary" data-action="all">Browse products '+svg('arrow')+'</button></div>';
function listing(p,action=''){
 return `<div class="row"><button data-id="${p.id}">${photo(p)}<span><b>${esc(p.name)}</b><small>${money(p.price)}</small></span></button>${action}</div>`;
}
function wishlist(){
 side('Wishlist',wishes.length?wishes.map(id=>listing(item(id),'<button class="icon" data-wish="'+id+'" aria-label="Remove from wishlist">'+svg('close')+'</button>')).join(''):empty('Your wishlist is empty','Tap a heart to save a favourite.'),'wishlist');
}
function search(){
 side('Search','<input id="searchbox" type="search" placeholder="Search products or collections" aria-label="Search products"><div id="results"></div>','search');
 const box=$('#searchbox');
 box.oninput=()=>{
  const q=box.value.toLowerCase().trim().replace(/dresses/g,'dress').replace(/phones?/g,'phone');
  const list=catalog.filter(p=>q.split(/\s+/).every(w=>[p.name,p.category,p.description,dress(p)?'dress':men(p)?'men mens men’s menswear':'',p.category==='Mobiles'?'phone':''].join(' ').toLowerCase().includes(w)));
  $('#results').innerHTML=list.map(p=>listing(p)).join('')||'<div class="empty">No matches. Try “dress” or “phone”.</div>';
 };
 box.oninput();box.focus();
}
function add(p,size=''){
 let line=bag.find(l=>l.id===p.id&&l.size===size);
 if(line)line.qty=Math.min(99,line.qty+1);else bag.push({id:p.id,qty:1,size});
 showBag();
}
function showBag(){
 const total=bag.reduce((sum,l)=>sum+item(l.id).price*l.qty,0);
 const html=bag.map(({id,qty,size},i)=>{
  const p=item(id);
  return `<div class="row"><button data-id="${id}" style="width:auto">${photo(p)}</button><div style="flex:1"><b>${esc(p.name)}</b><small>${money(p.price*qty)} ${size?' · '+esc(size):''}</small><div class="quantity"><button data-qty="-1" data-line="${i}" aria-label="Decrease quantity">${svg('minus')}</button>${qty}<button data-qty="1" data-line="${i}" aria-label="Increase quantity" ${qty>=99?'disabled':''}>${svg('plus')}</button></div></div><button class="icon" data-line="${i}" data-qty="-99" aria-label="Remove item">${svg('close')}</button></div>`;
 }).join('');
 side('Shopping bag',!bag.length?empty('Nothing in your bag yet','Add an item to get started.'):html+`<div class="summary"><div class="actions"><b>Subtotal</b><b>${money(total)}</b></div><button data-action="checkout" class="primary">Checkout ${svg('arrow')}</button><small>Demo store · No payment or delivery.</small></div>`,'bag');
}
function checkout(){
 const sum=bag.reduce((s,l)=>s+l.qty*item(l.id).price,0);
 side('Demo checkout',bag.map(l=>'<div class="row"><span style="flex:1">'+esc(item(l.id).name)+' '+esc(l.size)+' × '+l.qty+'</span>'+money(l.qty*item(l.id).price)+'</div>').join('')+
 '<div class="summary"><div class="actions"><b>Total</b><b>'+money(sum)+'</b></div><button data-action="place" class="primary">Place demo order</button><small>This saves a sample order in the store dashboard. No payment or delivery.</small><p class="error" role="alert"></p></div><button data-action="bag">Edit bag</button>','checkout');
}
async function place(){
 const btn=$('[data-action=place]');btn.disabled=true;btn.textContent='Placing order…';
 const version=modalVersion;
 const selection=bag.map(l=>({...l,price:item(l.id).price}));
 try{
  const res=await fetch('/checkout/',{method:'POST',headers:{'X-CSRFToken':$('[name=csrfmiddlewaretoken]').value,'Content-Type':'application/json'},body:JSON.stringify(selection)});
  const data=await res.json();
  if(!res.ok)throw Error(data.error);
  for(const old of selection){
   const current=bag.find(l=>old.id===l.id&&old.size===l.size);
   if(current)current.qty-=old.qty;
  }
  bag=bag.filter(l=>l.qty>0);sync();
  if(version===modalVersion)side('Order complete',empty('Thanks for visiting!','Demo order '+esc(data.order)+' · '+money(data.total)),'success');
 }catch(e){
  if(version===modalVersion){$('.error').textContent=e.message||'Could not place order. Try again.';btn.disabled=false;btn.textContent='Try again'}
 }
}
function detail(p,studio=false,still=false,size=''){
 const fashion=dress(p)||men(p);
 still=still&&fashion;
 drawer='';
 const variants=studio?catalog.filter(audio(p)?audio:men(p)?men:dress):[];
 if(men(p))variants.sort((a,b)=>(b.sample===55)-(a.sample===55));
 const selected=p.sizes.includes(size)?size:p.sizes.includes('M')?'M':p.sizes[0]||'';
 const url='/static/looks/'+p.sample+'.webp'+assetRevision;
 const preview=still?`<div class="stage editorial" style="--still:url('${url}')">
 <button class="zoom-photo" aria-label="Zoom outfit" aria-pressed="false"><img src="${url}" alt="${esc(p.name)} on a model"></button>
 ${p.sample===55?'<div class="viewer-tools"><button data-angle="55" aria-pressed="true">Front</button><button data-angle="55-back" aria-pressed="false">Back</button></div>':''}</div>`:studio?`<div class="stage ${men(p)?'mens-stage':''}"><div class="loading">Loading 3D Studio…</div><div class="viewer-tools"><button data-action="spin" aria-pressed="false">Auto spin</button><button data-action="twirl">Twirl</button><button data-action="wind" aria-pressed="false">Breeze</button><span>Drag to rotate</span><button data-action="reset">Reset</button></div></div>`:
  `<div class="preview">${photo(p)}${p.photos.length>1?'<div class="thumbs">'+p.photos.map((url,i)=>'<button data-photo="'+i+'" class="'+(!i?'selected':'')+'"><img alt="View photo '+(i+1)+'" src="'+esc(url)+'"></button>').join('')+'</div>':''}</div>`;
 const studios=studio?`<div class="tabs"><button data-action="dresses" class="${dress(p)?'chosen':''}">Dresses</button><button data-action="men" class="${men(p)?'chosen':''}">Men’s</button><button data-action="audio" class="${audio(p)?'chosen':''}">Headphones</button></div>
 <div class="looks">${variants.map(v=>`<button title="${esc(v.name)}" class="option-photo ${v===p?'selected':''}" data-try="${v.id}">${photo(v)}</button>`).join('')}</div>`:'';
 show(`<div class="floating">${closeButton}</div><div class="detail">${preview}<div class="copy">
 <div class="kicker">${studio?'3D Studio':p.category}</div>${studios}
 ${fashion&&studio?`<div class="modes"><button data-model="${p.id}" aria-pressed="${still}">On model</button><button data-try="${p.id}" data-live aria-pressed="${!still}">${svg('cube')} 3D view</button></div>`:''}
 <h2 id="title">${esc(p.name)}</h2><div class="price">${money(p.price)}</div>
 ${studio?'':'<p>'+esc(p.description)+'</p>'}
 ${p.sizes.length?'<p>Size</p><div class="options">'+p.sizes.map(s=>'<button data-size="'+esc(s)+'" class="'+(s===selected?'selected':'')+'">'+esc(s)+'</button>').join('')+'</div>':''}
 <div class="actions"><button class="primary" data-add="${p.id}">${svg('bag')} Add to bag</button>${favorite(p)}</div>
 ${fashion&&!studio?`<button class="outline" data-model="${p.id}">See on model</button>`:''}
 ${canTry(p)?'<button class="outline" '+(studio?'data-id':'data-try')+'="'+p.id+'">'+(studio?'View product details':svg('cube')+' View in 3D Studio')+'</button>':''}
 </div></div>`,studio?'showroom':'');
 if(studio){
  const current=panel.querySelector('.option-photo.selected'),strip=$('.looks');
  strip.scrollLeft=current.offsetLeft-strip.offsetLeft-(strip.clientWidth-current.offsetWidth)/2;
  strip.scrollTop=current.offsetTop-strip.offsetTop-(strip.clientHeight-current.offsetHeight)/2;
 }
 if(still){
  const zoom=$('.zoom-photo');
  zoom.onclick=event=>{
   const bounds=zoom.getBoundingClientRect();
   zoom.style.setProperty('--focus',event.detail?100*(event.clientY-bounds.top)/bounds.height+'%':'35%');
   zoom.setAttribute('aria-pressed',zoom.getAttribute('aria-pressed')!=='true');
  };
  zoom.onpointermove=event=>{
   if(event.pointerType==='mouse'&&zoom.getAttribute('aria-pressed')==='true')
    zoom.style.setProperty('--focus',100*(event.clientY-zoom.getBoundingClientRect().top)/zoom.clientHeight+'%');
  };
 }else if(studio)loadStudio(p);
}
async function loadStudio(p){
 const version=modalVersion;
 try{
  const module=await import('./studio.js'+assetRevision);
  if(version!==modalVersion)return;
  const dispose=await module.mount($('.stage'),p.sample);
  if(version===modalVersion)teardown=dispose;else dispose?.();
 }catch(error){
  console.error(error);
  if(version===modalVersion)$('.stage').innerHTML=photo(p)+'<p>3D unavailable. Enable WebGL and try again.</p>';
 }
}
function studio(test=canTry){
 const p=(test===men&&sample(55))||catalog.find(test);
 if(p)detail(p,true,!!$('.editorial'));else side('3D Studio',empty('No looks available','Explore the full collection.'),'empty');
}
function menu(){
 side('Palani Stores','<div class="menu">'+$('nav').innerHTML+'</div>','menu');
}
const actions={menu,search,bag:showBag,wishlist,checkout,place,close:()=>panel.close(),studio:()=>studio(dress),dresses:()=>studio(dress),men:()=>studio(men),audio:()=>studio(audio),all:()=>browse(category),shop:()=>browse(slide?slides[slide][4]:'All'),more:()=>{limit+=12;render(true)}};
document.addEventListener('click',event=>{
 const btn=event.target.closest('button');if(!btn)return;
 const d=btn.dataset;
 if(actions[d.action])actions[d.action]();
 else if(d.cat)browse(d.cat);
 else if(d.filter)browse(d.filter,expanded,false);
 else if(d.slide)changeSlide(+d.slide);
 else if(d.angle){
  const url='/static/looks/'+d.angle+'.webp'+assetRevision;
  $('.zoom-photo img').src=url;
  $('.editorial').style.setProperty('--still','url("'+url+'")');
  $$('.editorial [data-angle]').forEach(b=>b.setAttribute('aria-pressed',b===btn));
 }else if(d.id||d.try||d.model){
  const p=item(d.id||d.try||d.model);
  const size=String(p.id)===$('[data-add]')?.dataset.add?$('.options .selected')?.dataset.size:'';
  detail(p,!d.id,!!d.model||(!d.id&&d.live===undefined&&!!$('.editorial')),size);
 }
 else if(d.size){$('.options .selected').classList.remove('selected');btn.classList.add('selected')}
 else if(d.photo){
  const img=$('.preview>.photo img');img.src=btn.querySelector('img').src;img.parentElement.classList.toggle('sample',img.src.includes('/static/'));
  $('.thumbs .selected').classList.remove('selected');btn.classList.add('selected');
 }
 else if(d.add)add(item(d.add),$('.options .selected')?.dataset.size||'');
 else if(d.quick){const p=item(d.quick);p.sizes.length?detail(p):add(p)}
 else if(d.qty){
  const y=panel.scrollTop;bag[+d.line].qty+=Number(d.qty);bag=bag.filter(l=>l.qty>0);showBag();panel.scrollTop=y;
 }
 else if(d.wish){
  const id=+d.wish;wishes=wishes.includes(id)?wishes.filter(n=>n!==id):[...wishes,id];
  if(drawer==='wishlist')wishlist();sync();
 }
});
render();
const openLook=()=>{
 const route=location.hash.slice(1);
 if(route==='menswear')studio(men);
 else if(route==='dresses')studio(dress);
 else if(/^(look|model)-\d+$/.test(route)){
  const p=sample(Number(route.split('-')[1]));
  if(p&&canTry(p))detail(p,true,route.startsWith('model-'));
 }
};
window.addEventListener('hashchange',openLook);
openLook();
