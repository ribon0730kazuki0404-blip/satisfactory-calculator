(()=>{
'use strict';
const el=id=>document.getElementById(id),root=el('atlas');
let plan=null,refresh=()=>{};
window.addEventListener('plan',e=>{plan=e.detail;refresh()});
const names=['原油','水','窒素ガス','鉄鉱石','石炭','銅鉱石','石灰岩','未加工石英','SAM','ボーキサイト','カテリウム鉱石','硫黄','ウラン'];
const colors=['#bb93ff','#489cff','#b3eaff','#9caec9','#697584','#ff9067','#ede2c8','#ffbee4','#e157ff','#c75b37','#ffc64a','#f4ff59','#82ee83'];
const files=['LiquidOil_Pipe_512','LiquidWater_Pipe_256','IconDesc_NitrogenGas_256','IconDesc_iron_new_256','IconDesc_CoalOre_256','IconDesc_copper_new_256','Stone_256','IconDesc_QuartzCrystal_256','IconDesc_SameOre_256','IconDesc_Bauxite_256','IconDesc_CateriumOre_256','Sulfur_256','IconDesc_UraniumOre_256','Map_0-0','Map_0-1','Map_1-0','Map_1-1'];
const purity=['低純度','普通','高純度'],fmt=n=>Number(n.toFixed(3)).toLocaleString('ja-JP');
(window.offlineNodes?Promise.resolve(window.offlineNodes):fetch('nodes.json').then(r=>r.json())).then(start).catch(e=>{root.textContent='マップを読み込めませんでした。再読み込みしてください。';console.error(e)});
function start(nodes){
root.innerHTML=`<div class="mapBar"><h2>資源マップ <small id="countNodes"></small></h2><button id="toggleMapTools" aria-controls="mapTools" aria-expanded="true">設定を閉じる</button><button id="fullMap" aria-pressed="false">⛶ 全画面</button></div>
<div id="mapTools">
<div class="tools"><label>資源<select id="kind"><option value="-1">すべての資源</option><option value="-2">必要な資源のみ</option></select></label>
<label>純度<select id="grade"><option value="-1">すべての純度</option></select></label>
<label>採鉱機<select id="miner"><option value="60">Mk.1</option><option value="120">Mk.2</option><option value="240">Mk.3</option></select></label>
<label>採掘クロック（%）<input type="number" min="1" max="250" value="100" step="any" id="speed"></label></div>
<div class="totals" aria-live="polite"></div>
<div class="tools" id="nodeActions"><button id="pin" aria-pressed="false">＋ マーカー設置</button><button id="resetNodes">選択を解除</button><strong id="chosen"></strong></div>
<div class="nodeOptions"><label>アイコンサイズ<select id="nodeSize"><option value="0.82">小さめ</option><option value="1" selected>標準</option><option value="1.2">大きめ</option></select></label><label><input id="spaceNodes" type="checkbox" checked>密集したアイコンを少し離す</label></div>
</div><div class="purityKey"><span><i></i>低純度</span><span><i></i>普通</span><span><i></i>高純度</span><span>✓ 選択中</span><b id="scaleReadout"></b></div>
<div class="mapTip">アイコンの輪は純度を示します。密集地は拡大すると選びやすくなります。</div>
<div class="viewport"><div id="world"><canvas id="land" aria-label="資源マップ。ノードをタップして採掘対象を選択"></canvas></div><div class="zoom"><button id="larger" aria-label="拡大">＋</button><button id="smaller" aria-label="縮小">−</button><button id="homeView">全体</button></div><output id="coords">X / Y（m）</output></div>
<div class="credit">Map rendered by <a href="https://ficsit-atlas.com/" target="_blank" rel="noopener">FICSIT Atlas</a> · アイコンと詳細 <a href="https://satisfactory.th.gl/ja/" target="_blank" rel="noopener">TH.GL</a> · Satisfactory © Coffee Stain Studios <span id="loadStatus">地形を読み込み中…</span></div>
<div id="focusNode" aria-live="polite">タップで選択・解除。ドラッグで移動、ホイール・ピンチで拡大。下のアイコンから資源の詳細を開けます。</div>
<dialog id="markerDialog" aria-labelledby="markerTitle"><form method="dialog"><label id="markerTitle" for="markerText">マーカー名</label><input id="markerText" maxlength="40" required autofocus><div class="tools"><button value="cancel" formnovalidate>キャンセル</button><button value="save" id="saveMarker">保存</button></div></form></dialog><div class="legend"></div><div id="pinList"></div>
<details><summary id="mediaState">表示のカスタマイズ（任意）</summary>
<p class="notes">手元の画像に変更する場合のみ、抽出済みの Map_0-0.png ～ Map_1-1.png の4枚と資源アイコンをまとめて選択してください。画像はこのタブ内だけで使用します。</p><input id="media" type="file" multiple accept="image/png"></details>
<div class="notes">選択中の全地点に同じクロックを適用。資源井は各衛星、原油は原油抽出機で計算します。水は資源井のみ。搬送上限・副産物の再利用は計算外です。マーカーはこのブラウザーに保存されます。<br>Steam 1.2.6 実測データ ｜ 抽出・照合 <a href="https://github.com/dberlin/SatisfactorySolver/tree/7799107d5a83364c78e696b326d6f43f04bfe400/tools/extract_resource_nodes">SatisfactorySolver</a>（<a href="solver-license.txt">BSD 3-Clause</a>）｜ Satisfactory © Coffee Stain Studios</div>`;
// TH.GL 公式のリンク装飾を使用。画像やツールチップはサービス側が描画する。
const itemIds='liquidoil water nitrogengas oreiron coal orecopper stone rawquartz sam orebauxite oregold sulfur oreuranium'.split(' ');
function itemLink(t){
 const link=document.createElement('a');
 link.href='https://satisfactory.th.gl/ja/db/inventory/item_'+itemIds[t];
 link.target='_blank';link.rel='noopener noreferrer';link.draggable=false;
 link.setAttribute('aria-label',names[t]+'の詳細（TH.GL）');
 link.style.setProperty('--resource',colors[t]);
 return link
}
const surface=el('world');
const links=nodes.map(([t,p,well,x,y],i)=>{
 const a=itemLink(t);
 a.className='mapItem';a.tabIndex=-1;a.dataset.node=i;
 a.setAttribute('aria-label',names[t]+' '+purity[p]+' X '+x+' Y '+y);
 a.hidden=true;surface.append(a);return a
});
surface.addEventListener('click',e=>{
 if(e.target.closest('.mapItem')&&!e.ctrlKey&&!e.metaKey&&!e.shiftKey)e.preventDefault()
});
function point(e){const rect=surface.getBoundingClientRect();return [e.clientX-rect.left,e.clientY-rect.top]}
const terrain=new Image();
terrain.onload=()=>{el('loadStatus').textContent='';draw()};
terrain.onerror=()=>{el('loadStatus').textContent='地形を取得できません。座標グリッドを表示しています。'};
terrain.src='terrain.avif';
const canvas=el('land'),ctx=canvas.getContext('2d'),kind=el('kind'),grade=el('grade'),speed=el('speed'),chosen=new Set(),images=[],key='satisfactory.pins.v1';
let pins=[],placing=false,need=[],visible=[],w,h,cx=503,cy=0,zoom=1,hover=-1;
try{pins=JSON.parse(localStorage.getItem(key)||'[]').filter(p=>Number.isFinite(p.x)&&Number.isFinite(p.y)&&typeof p.label==='string')}catch{pins=[]}
names.forEach((n,i)=>{kind.add(new Option(n,i));let b=document.createElement('button');b.textContent=n;b.onclick=()=>{kind.value=+kind.value===i?-1:i;update()};const pair=document.createElement('span');pair.className='resourcePair';pair.append(itemLink(i),b);root.querySelector('.legend').append(pair)});
purity.forEach((p,i)=>grade.add(new Option(p,i)));
function unit(t){return t<3?'m³':'個'}
function rate([t,p,well]){return (well?60:t===0?120:+el('miner').value)*[.5,1,2][p]*Number(speed.value)/100}
refresh=()=>{
 need=names.map(()=>0);
 // Count the first occurrence on each branch to avoid unpacking cycles.
 let skip=Infinity;
 for(const v of plan?.tree||[]){
 if(v.depth>skip)continue;
 skip=Infinity;
 let t=names.indexOf(v.item);
 if(t>=0&&(v.depth||v.raw)){need[t]+=v.n/(t<3?1000:1);skip=v.depth}
 }
 update()
};
function update(){
 visible=[];nodes.forEach(([t,p],i)=>{if((+kind.value===-1||+kind.value===t||(+kind.value===-2&&need[t]))&&(+grade.value===-1||+grade.value===p))visible.push(i)});
 lastScale=-1;if(!visible.includes(hover)){hover=-1;el('coords').textContent='X / Y（m）'}
 el('countNodes').textContent=visible.length+' / '+nodes.length+' 地点';
 el('chosen').textContent=chosen.size+' 地点を選択中';
 let have=names.map(()=>0),ok=speed.value&&speed.validity.valid;
 for(let i of chosen)have[nodes[i][0]]+=rate(nodes[i]);
 let rows=names.map((n,t)=>need[t]||have[t]?'<tr><td>'+n+'（'+unit(t)+'）</td><td>'+fmt(need[t])+'</td><td>'+fmt(have[t])+'</td><td class="'+(need[t]>have[t]?'deficit':'')+'">'+fmt(Math.max(0,need[t]-have[t]))+'</td></tr>':'').join('');
 root.querySelector('.totals').innerHTML=!ok?'クロックを1～250%に設定してください。':rows?'<div class="tablewrap"><table><tr><th>資源</th><th>必要/分</th><th>採掘/分</th><th>不足/分</th></tr>'+rows+'</table></div>':'生産計画を計算すると必要資源がここに表示されます。';
 root.querySelectorAll('.legend button').forEach((b,i)=>b.setAttribute('aria-pressed',+kind.value===i));
 draw()
}
const scale=()=>Math.min(w,h)*zoom/7500,X=x=>(x-cx)*scale()+w/2,Y=y=>(y-cy)*scale()+h/2;
const world=(x,y)=>[cx+(x-w/2)/scale(),cy+(y-h/2)/scale()];
const gradeColors=['#ff6868','#ffdc54','#45edaa'];
let marks=[],lastScale=-1,radius=5,ring=1.5;
const sizeControl=el('nodeSize');
sizeControl.oninput=el('spaceNodes').onchange=()=>{lastScale=-1;hover=-1;draw()};
// Separate symbols in screen pixels only. All coordinates, pins and rates use the original nodes.
function layoutNodes(){
 const s=scale();
 if(lastScale===s)return;
 lastScale=s;
 const span=s*7500;
 radius=Math.min(16,Math.max(2.8,3.35+2.18*Math.log2(span/344)))*Number(sizeControl.value);
 ring=Math.max(1.15,Math.min(2.8,radius*.31));
 const gap=2*(radius+ring)+.65;
 marks=visible.map(i=>{const [t,p,,a,b]=nodes[i];return {i,t,p,a,b,u:a*s,v:b*s}});
 const ids=new Set(visible);
 links.forEach((a,i)=>{if(!ids.has(i))a.hidden=true});
 const ordered=marks.slice();
 // A horizontal sweep avoids comparing distant points. Do not recalculate during panning.
 for(let step=0;step<22&&el('spaceNodes').checked;step++){
  ordered.sort((a,b)=>a.u-b.u);
  let overlap=0;
  for(let k=0;k<ordered.length;k++){
   const a=ordered[k];
   for(let j=k+1;j<ordered.length;j++){
    const b=ordered[j],dx=b.u-a.u,dy=b.v-a.v;
    if(dx>gap)break;
    if(Math.abs(dy)>gap)continue;
    const d=Math.sqrt(dx*dx+dy*dy);
    if(d>=gap)continue;
    overlap=Math.max(overlap,gap-d);
    const push=(gap-d)*.52/(d||1),mx=d?dx*push:gap*.5,my=dy*push;
    a.u-=mx;a.v-=my;b.u+=mx;b.v+=my
   }
  }
  for(const m of marks){
   const du=m.u-m.a*s,dv=m.v-m.b*s,limit=gap*1.45;
   const d=Math.sqrt(du*du+dv*dv);
   if(d>limit){m.u=m.a*s+du*limit/d;m.v=m.b*s+dv*limit/d}
   m.u=Math.max(-3247*s+gap*.55,Math.min(4253*s-gap*.55,m.u))
  }
  if(overlap<.05)break
 }
 el('scaleReadout').textContent=zoom.toFixed(1)+'×'
}
function drawNodes(){
 layoutNodes();
 const r=radius,s=scale(),ox=w/2-cx*s,oy=h/2-cy*s;
 for(const m of marks){
  const {i,t,p}=m,link=links[i];
  const x=m.x=m.u+ox,y=m.y=m.v+oy;
  const outside=x< -28||x>w+28||y< -28||y>h+28;
  const hide=outside||!!images[t];
  if(link.hidden!==hide)link.hidden=hide;
  if(outside)continue;
  if(!images[t]){
   const transform='translate('+(x-12)+'px,'+(y-12)+'px) scale('+(r/12)+')';
   if(m.transform!==transform){link.style.transform=transform;m.transform=transform}
  }
  ctx.beginPath();ctx.arc(x,y,r+ring+.55,0,Math.PI*2);
  ctx.fillStyle='#06111d';ctx.fill();
  ctx.beginPath();ctx.arc(x,y,r+ring/2,0,Math.PI*2);
  ctx.strokeStyle=gradeColors[p];ctx.lineWidth=ring;ctx.stroke();
  if(images[t])ctx.drawImage(images[t],x-r,y-r,2*r,2*r);
  if(r>=11){
   ctx.fillStyle='#071321';ctx.fillRect(x-7,y+r+1,14,6);
   ctx.fillStyle=gradeColors[p];for(let k=0;k<=p;k++)ctx.fillRect(x-1-p*2+k*4,y+r+1,2,4)
  }
 }
 for(const {i,x,y,a,b} of marks){
  const selected=chosen.has(i);
  if(!selected&&hover!==i)continue;
  const rr=r+ring+1.5;
  ctx.beginPath();ctx.arc(x,y,rr,0,Math.PI*2);
  ctx.strokeStyle='#08111f';ctx.lineWidth=3;ctx.stroke();
  ctx.strokeStyle='white';ctx.lineWidth=selected?2:1;ctx.stroke();
  if(selected){
   const u=x+rr*.77,v=y-rr*.77;
   ctx.beginPath();ctx.arc(u,v,4.8,0,Math.PI*2);ctx.fillStyle='white';ctx.fill();
   ctx.beginPath();ctx.moveTo(u-2.7,v);ctx.lineTo(u-1,v+1.8);ctx.lineTo(u+2.7,v-2);
   ctx.lineWidth=1.8;ctx.strokeStyle='#0b2033';ctx.stroke()
  }
  if((hover===i||selected)&&Math.hypot(X(a)-x,Y(b)-y)>rr){
   ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(X(a),Y(b));ctx.strokeStyle='#fff';ctx.lineWidth=1;ctx.stroke();
   ctx.beginPath();ctx.arc(X(a),Y(b),2.5,0,Math.PI*2);ctx.fillStyle='white';ctx.fill()
  }
 }
}
function draw(){
 if(!w)return;
 ctx.clearRect(0,0,w,h);
 if(images.slice(13,17).filter(Boolean).length===4){
 let side=3750*scale();
 for(let i=0;i<4;i++)ctx.drawImage(images[13+i],X(-3247+3750*(i>>1)),Y(-3750+3750*(i%2)),side+.4,side+.4);
 }else if(terrain.naturalWidth){
 // FICSIT Atlas 1.0+ originCm + box minimum, span of cropped render in metres.
 const side=7736.32*scale();
 ctx.drawImage(terrain,X(-3306.55),Y(-3897.46),side,side);
 }
 ctx.fillStyle='#071a2c40';ctx.fillRect(0,0,w,h);
 ctx.font='11px monospace';ctx.fillStyle='#c7d8e7';ctx.lineWidth=1;
 let step=zoom<2?1000:zoom<6?500:zoom<14?200:100;
 for(let i=-4000;i<=4500;i+=step){
 ctx.strokeStyle=i?'#a1bfda30':'#d9f4ff88';ctx.beginPath();ctx.moveTo(X(i),0);ctx.lineTo(X(i),h);ctx.moveTo(0,Y(i));ctx.lineTo(w,Y(i));ctx.stroke();
 ctx.fillText(i,X(i)+3,h-7);ctx.fillText(i,4,Y(i)-4)
 }
 ctx.strokeStyle='#7799af';ctx.strokeRect(X(-3247),Y(-3750),7500*scale(),7500*scale());
 drawNodes();
 ctx.font='bold 13px sans-serif';for(let {x,y,label} of pins){
 ctx.lineWidth=3;ctx.strokeStyle='#081422';ctx.fillStyle='#ffcc73';ctx.strokeText('⚑ '+label,X(x),Y(y));ctx.fillText('⚑ '+label,X(x),Y(y))}
}
new ResizeObserver(()=>{w=canvas.clientWidth;h=canvas.clientHeight;let d=Math.min(devicePixelRatio,2);canvas.width=w*d;canvas.height=h*d;ctx.setTransform(d,0,0,d,0,0);draw()}).observe(canvas);
function move(x,y){hover=-1;el("coords").textContent="X / Y（m）";cx=Math.max(-3247,Math.min(4253,x));cy=Math.max(-3750,Math.min(3750,y));draw()}
function magnify(f,x=w/2,y=h/2){let [a,b]=world(x,y);zoom=Math.min(128,Math.max(1,zoom*f));let [u,v]=world(x,y);move(cx+a-u,cy+b-v)}
el('larger').onclick=()=>magnify(1.6);el('smaller').onclick=()=>magnify(1/1.6);el('homeView').onclick=()=>{zoom=1;move(503,0)};
surface.onpointerleave=()=>{if(!touch.size&&hover!==-1){hover=-1;el('coords').textContent='X / Y（m）';draw()}};
surface.onwheel=e=>{e.preventDefault();magnify(e.deltaY>0?.81:1.23,...point(e))};
function hit(x,y){
 let best=-1,d=Math.max(radius+5,matchMedia('(pointer:coarse)').matches?20:12);
 for(const g of marks){const s=Math.hypot(g.x-x,g.y-y);if(s<d){d=s;best=g.i}}
 return best
}
function info(i){
 if(i<0)return;
 let [t,p,well,x,y,z]=nodes[i];
 el('focusNode').textContent=(chosen.has(i)?'✓ ':'')+names[t]+' ・ '+purity[p]+(well?'（資源井）':'')+' ｜ X '+x+'  Y '+y+'  Z '+z+' m'+(speed.value&&speed.validity.valid?' ｜ '+fmt(rate(nodes[i]))+' '+unit(t)+'/分':'')
}
function list(){
 let box=el('pinList');box.replaceChildren();
 pins.forEach((p,i)=>{let b=document.createElement('button'),del=document.createElement('button');b.textContent='⚑ '+p.label+' ('+p.x+', '+p.y+')';b.onclick=()=>{zoom=6;move(p.x,p.y)};del.textContent='削除';del.onclick=()=>{pins.splice(i,1);save()};box.append(b,del)})
}
function save(){try{localStorage.setItem(key,JSON.stringify(pins))}catch{el('focusNode').textContent='ブラウザーの保存領域を使用できません。'}list();draw()}
el('pin').onclick=()=>{placing=!placing;el('pin').setAttribute('aria-pressed',placing);el('pin').textContent=placing?(expanded?'取消':'設置をキャンセル'):'＋ マーカー設置';el('focusNode').textContent=placing?'設置する位置を地図上でタップしてください。':'ノードをタップで選択・解除。'};
// Keep the whole document in the browser's fullscreen layer so TH.GL tooltips remain available.
const page=document.documentElement,fullButton=el('fullMap'),panelButton=el('toggleMapTools');
const side=el('mapTools'),pinButton=el('pin'),pinList=el('pinList'),legend=root.querySelector('.legend');
const dialog=el('markerDialog'),markerText=el('markerText');
let expanded=false,nativeMap=false,savedScroll=0,pendingPin=null;
function showTools(open){
 root.classList.toggle('panelClosed',!open);
 panelButton.setAttribute('aria-expanded',String(open));
 panelButton.textContent=open?'設定を閉じる':'絞込・採掘';
}
function setExpanded(active){
 if(expanded===active)return;
 expanded=active;
 if(active)savedScroll=window.scrollY;
 root.classList.toggle('expanded',active);
 page.classList.toggle('mapOpen',active);
 for(const node of document.querySelectorAll('body>header,main>.layout,main>.footer'))node.inert=active;
 fullButton.setAttribute('aria-pressed',String(active));
 fullButton.textContent=active?'全画面を終了':'⛶ 全画面';
 showTools(true);
 if(active){
  panelButton.after(pinButton);side.append(pinList,legend);side.scrollTop=0;
 }else{
  el('nodeActions').prepend(pinButton);el('focusNode').after(legend,pinList);
  if(dialog.open)dialog.close();
  if(placing)pinButton.click();
  window.scrollTo(0,savedScroll)
 }
 fullButton.focus({preventScroll:true})
}
function leaveMap(){
 if(nativeMap&&document.fullscreenElement===page)document.exitFullscreen().catch(()=>{});
 nativeMap=false;setExpanded(false)
}
fullButton.onclick=async()=>{
 if(expanded){leaveMap();return}
 setExpanded(true);
 if(document.fullscreenEnabled&&page.requestFullscreen&&!document.fullscreenElement){
  try{await page.requestFullscreen();nativeMap=true;if(!expanded)leaveMap()}catch{/* The fixed viewport remains usable. */}
 }
};
document.addEventListener('fullscreenchange',()=>{
 if(nativeMap&&!document.fullscreenElement){nativeMap=false;setExpanded(false)}
});
document.addEventListener('keydown',e=>{
 if(expanded&&e.key==='Escape'&&!dialog.open&&!document.fullscreenElement)leaveMap()
});
panelButton.onclick=()=>showTools(root.classList.contains('panelClosed'));
markerText.onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing){e.preventDefault();el('saveMarker').click()}};
dialog.onclose=()=>{
 if(dialog.returnValue==='save'&&pendingPin&&markerText.value.trim()){
  pins.push({...pendingPin,label:markerText.value.trim().slice(0,40)});save();
  el('focusNode').textContent='マーカーを保存しました。'
 }
 pendingPin=null
};
const touch=new Map(),distance=()=>{let [a,b]=touch.values();return Math.hypot(a[0]-b[0],a[1]-b[1])};
let origin,drag;
surface.onpointerdown=e=>{if(e.ctrlKey||e.metaKey||e.shiftKey||e.button!==0)return;surface.setPointerCapture(e.pointerId);origin=point(e);touch.set(e.pointerId,origin);drag=touch.size>1};
surface.onpointermove=e=>{
 let [x,y]=point(e),[a,b]=world(x,y);el('coords').textContent='X '+Math.round(a)+'  Y '+Math.round(b)+' m';
 let old=touch.get(e.pointerId);
 if(!old){const i=placing?-1:hit(x,y);if(i>=0)el('coords').textContent=names[nodes[i][0]]+'・'+purity[nodes[i][1]];if(hover!==i){hover=i;info(i);draw()}return}
 if(Math.hypot(origin[0]-x,origin[1]-y)>5)drag=true;
 let d=touch.size===2?distance():0;touch.set(e.pointerId,[x,y]);
 if(d){let [u,v]=touch.values();magnify(distance()/d,(u[0]+v[0])/2,(u[1]+v[1])/2)}
 else if(drag)move(cx+(old[0]-x)/scale(),cy+(old[1]-y)/scale())
};
surface.onpointercancel=e=>{touch.delete(e.pointerId);drag=true};
surface.onpointerup=e=>{
 if(!touch.delete(e.pointerId)||drag)return;
 let [x,y]=point(e);
 if(placing){let [a,b]=world(x,y);if(a< -3247||a>4253||Math.abs(b)>3750){el('focusNode').textContent='枠内に設置してください';return}
 if(expanded){
  pendingPin={x:Math.round(a),y:Math.round(b)};pinButton.click();
  markerText.value='拠点 '+(pins.length+1);dialog.returnValue='';dialog.showModal();markerText.select();return
 }
 let label=prompt('マーカー名','拠点 '+(pins.length+1));el('pin').click();if(label?.trim()){pins.push({x:Math.round(a),y:Math.round(b),label:label.trim().slice(0,40)});save()}return}
 let i=hit(x,y);if(i<0)return;
 if(chosen.has(i))chosen.delete(i);else chosen.add(i);hover=i;update();info(i);el('coords').textContent=names[nodes[i][0]]+'・'+purity[nodes[i][1]]
};
el('resetNodes').onclick=()=>{chosen.clear();hover=-1;el('focusNode').textContent='選択を解除しました';update()};
for(let field of [kind,grade,speed,el('miner')])field.oninput=()=>{update();info(hover)};
async function media(entries){
 await Promise.all(entries.map(async ([name,url])=>{
 let i=files.indexOf(name.replace(/\.png$/i,''));if(i<0)return;
 let img=new Image();img.src=url;
 try{await img.decode();images[i]=img} catch{} finally{if(url.startsWith('blob:'))URL.revokeObjectURL(url)}
 }));
 el('mediaState').textContent=(images.slice(13).filter(Boolean).length===4?'手元の地形を表示中':'標準の地形を表示中')+' ｜ アイコン '+images.slice(0,13).filter(Boolean).length+'/13 ｜ 画像を選択';
 draw()
}
el('media').onchange=e=>media([...e.target.files].filter(f=>files.includes(f.name.replace(/\.png$/i,''))).map(f=>[f.name,URL.createObjectURL(f)]));
if(window.offlineImages)media(Object.entries(window.offlineImages));
list();refresh();window.thglTooltips?.refresh()
}
})();

