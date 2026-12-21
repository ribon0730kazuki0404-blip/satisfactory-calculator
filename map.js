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
root.innerHTML=`<h2>資源マップ <small id="countNodes"></small></h2>
<div class="tools"><label>資源<select id="kind"><option value="-1">すべての資源</option><option value="-2">必要な資源のみ</option></select></label>
<label>純度<select id="grade"><option value="-1">すべての純度</option></select></label>
<label>採鉱機<select id="miner"><option value="60">Mk.1</option><option value="120">Mk.2</option><option value="240">Mk.3</option></select></label>
<label>採掘クロック（%）<input type="number" min="1" max="250" value="100" step="any" id="speed"></label></div>
<div class="totals" aria-live="polite"></div>
<div class="tools" role="group" aria-label="マップの表示切り替え"><button id="terrainTab" aria-pressed="true">地形マップ</button><button id="planTab" aria-pressed="false">採掘計画</button><span id="terrainHint">地点の選択・マーカー保存は採掘計画へ</span></div>
<div id="terrainPanel">
<iframe id="terrainFrame" title="Satisfactory ワールド地形マップ（TH.GL）" allowfullscreen referrerpolicy="strict-origin-when-cross-origin"></iframe>
<p class="credit"><a id="terrainLink" href="https://satisfactory.th.gl/ja/maps/World" target="_blank" rel="noopener">Satisfactory Interactive Map</a> by <a href="https://www.th.gl/" target="_blank" rel="noopener">The Hidden Gaming Lair (TH.GL)</a></p>
<div class="notes" id="terrainNote"></div></div>
<div id="plannerPanel" hidden>
<div class="tools"><button id="pin" aria-pressed="false">＋ マーカー設置</button><button id="resetNodes">選択を解除</button><strong id="chosen"></strong></div>
<div class="viewport"><canvas id="world" aria-label="資源マップ。ノードをタップして採掘対象を選択"></canvas><div class="zoom"><button id="larger" aria-label="拡大">＋</button><button id="smaller" aria-label="縮小">−</button><button id="homeView">全体</button></div><output id="coords">X / Y（m）</output></div>
<div id="focusNode" aria-live="polite">ノードをタップで選択・解除。ドラッグで移動、ホイール・ピンチで拡大。</div>
<div id="pinList"></div>
<details><summary id="mediaState">座標グリッド表示 ｜ ローカル画像を読み込む</summary>
<p class="notes">抽出済みの Map_0-0.png ～ Map_1-1.png の4枚と資源アイコンをまとめて選択してください。画像はこのタブ内だけで使用します。</p><input id="media" type="file" multiple accept="image/png"></details></div><div class="legend"></div>
<div class="notes">選択中の全地点に同じクロックを適用。資源井は各衛星、原油は原油抽出機で計算します。水は資源井のみ。搬送上限・副産物の再利用は計算外です。マーカーはこのブラウザーに保存されます。<br>Steam 1.2.6 実測データ ｜ 抽出・照合 <a href="https://github.com/dberlin/SatisfactorySolver/tree/7799107d5a83364c78e696b326d6f43f04bfe400/tools/extract_resource_nodes">SatisfactorySolver</a>（<a href="solver-license.txt">BSD 3-Clause</a>）｜ Satisfactory © Coffee Stain Studios</div>`;
const canvas=el('world'),ctx=canvas.getContext('2d'),kind=el('kind'),grade=el('grade'),speed=el('speed'),chosen=new Set(),images=[],key='satisfactory.pins.v1';
let pins=[],placing=false,need=[],visible=[],w,h,cx=503,cy=0,zoom=1,hover=-1;
try{pins=JSON.parse(localStorage.getItem(key)||'[]').filter(p=>Number.isFinite(p.x)&&Number.isFinite(p.y)&&typeof p.label==='string')}catch{pins=[]}
names.forEach((n,i)=>{kind.add(new Option(n,i));let b=document.createElement('button');b.innerHTML='<i style="background:'+colors[i]+'"></i>'+n;b.onclick=()=>{kind.value=+kind.value===i?-1:i;update()};root.querySelector('.legend').append(b)});
purity.forEach((p,i)=>grade.add(new Option(p,i)));
// TH.GL supports initial filters via URL parameters. Its iframe owns its interactions.
const mapBase='https://satisfactory.th.gl/ja/',frame=el('terrainFrame');
const codes=['LiquidOil','Water','NitrogenGas','OreIron','Coal','OreCopper','Stone','RawQuartz','SAM','OreBauxite','OreGold','Sulfur','OreUranium'];
let terrain=true,previous='',timer;
function syncTerrain(){
 if(!terrain)return;
 const ids=new Set();
 let wells=false;
 for(const i of visible){
  const [t,p,well]=nodes[i];
  if(well)wells=true;
  ids.add(codes[t]+(well?'_Well':['_RP_Inpure','','_RP_Pure'][p]));
 }
 const types=[...ids].sort().join(',');
 el('terrainNote').textContent=(!types?(+kind.value===-2?'必要資源がないため、地形のみ表示します。':'条件に合う地点はありません。'):wells?'資源井は地形上では井戸単位です。衛星の純度・地点は採掘計画で確認できます。':'アイコンで詳細を確認できます。')+' 絞り込みの変更時は地形の表示位置がリセットされます。';
 clearTimeout(timer);
 if(types===previous&&frame.hasAttribute('src'))return;
 timer=setTimeout(()=>{
  const suffix='maps/World?types='+(types||'none');
  frame.src=mapBase+'embed/'+suffix;
  el('terrainLink').href=mapBase+suffix;
  previous=types;
 },120)
}
function view(showTerrain){
 terrain=showTerrain;
 el('terrainPanel').hidden=!terrain;
 el('plannerPanel').hidden=terrain;
 el('terrainHint').hidden=!terrain;
 el('terrainTab').setAttribute('aria-pressed',terrain);
 el('planTab').setAttribute('aria-pressed',!terrain);
 if(terrain)syncTerrain();else clearTimeout(timer)
}
el('terrainTab').onclick=()=>view(true);
el('planTab').onclick=()=>view(false);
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
 syncTerrain();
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
function draw(){
 if(!w)return;
 ctx.clearRect(0,0,w,h);
 if(images.slice(13,17).filter(Boolean).length===4){
 let side=3750*scale();
 for(let i=0;i<4;i++)ctx.drawImage(images[13+i],X(-3247+3750*(i>>1)),Y(-3750+3750*(i%2)),side+.4,side+.4);
 ctx.fillStyle='#08142738';ctx.fillRect(0,0,w,h)
 }
 ctx.font='11px monospace';ctx.fillStyle='#c7d8e7';ctx.lineWidth=1;
 let step=zoom<2?1000:zoom<6?500:zoom<14?200:100;
 for(let i=-4000;i<=4500;i+=step){
 ctx.strokeStyle=i?'#a1bfda30':'#d9f4ff88';ctx.beginPath();ctx.moveTo(X(i),0);ctx.lineTo(X(i),h);ctx.moveTo(0,Y(i));ctx.lineTo(w,Y(i));ctx.stroke();
 ctx.fillText(i,X(i)+3,h-7);ctx.fillText(i,4,Y(i)-4)
 }
 ctx.strokeStyle='#7799af';ctx.strokeRect(X(-3247),Y(-3750),7500*scale(),7500*scale());
 for(let i of visible){
 let [t,p,,a,b]=nodes[i],x=X(a),y=Y(b),r=Math.min(16,3+zoom*1.8);
 if(x<-22||x>w+22||y<-22||y>h+22)continue;
 ctx.beginPath();ctx.arc(x,y,r,0,7);ctx.fillStyle=colors[t];ctx.fill();
 ctx.strokeStyle='#091322';ctx.lineWidth=1.5;ctx.stroke();
 if(images[t])ctx.drawImage(images[t],x-r,y-r,2*r,2*r);
 if(chosen.has(i)||i===hover){ctx.beginPath();ctx.arc(x,y,r+3,0,7);ctx.strokeStyle=chosen.has(i)?'#ffb126':'white';ctx.lineWidth=3;ctx.stroke()}
 if(zoom>=5){ctx.fillStyle='#07111d';ctx.fillRect(x-10,y+r,20,10);ctx.fillStyle='white';ctx.fillText([' I','II','III'][p],x-9,y+r+9)}
 }
 ctx.font='bold 13px sans-serif';for(let {x,y,label} of pins){
 ctx.lineWidth=3;ctx.strokeStyle='#081422';ctx.fillStyle='#ffcc73';ctx.strokeText('⚑ '+label,X(x),Y(y));ctx.fillText('⚑ '+label,X(x),Y(y))}
}
new ResizeObserver(()=>{w=canvas.clientWidth;h=canvas.clientHeight;let d=Math.min(devicePixelRatio,2);canvas.width=w*d;canvas.height=h*d;ctx.setTransform(d,0,0,d,0,0);draw()}).observe(canvas);
function move(x,y){cx=Math.max(-3247,Math.min(4253,x));cy=Math.max(-3750,Math.min(3750,y));draw()}
function magnify(f,x=w/2,y=h/2){let [a,b]=world(x,y);zoom=Math.min(64,Math.max(1,zoom*f));let [u,v]=world(x,y);move(cx+a-u,cy+b-v)}
el('larger').onclick=()=>magnify(1.6);el('smaller').onclick=()=>magnify(1/1.6);el('homeView').onclick=()=>{zoom=1;move(503,0)};
canvas.onwheel=e=>{e.preventDefault();magnify(e.deltaY>0?.81:1.23,e.offsetX,e.offsetY)};
function hit(x,y){
 let best=-1,d=Math.min(21,11+zoom*2);
 for(let i of visible){let n=nodes[i],s=Math.hypot(X(n[3])-x,Y(n[4])-y);if(s<d){d=s;best=i}}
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
el('pin').onclick=()=>{placing=!placing;el('pin').setAttribute('aria-pressed',placing);el('pin').textContent=placing?'地図をタップ（取消）':'＋ マーカー設置'};
const touch=new Map(),distance=()=>{let [a,b]=touch.values();return Math.hypot(a[0]-b[0],a[1]-b[1])};
let origin,drag;
canvas.onpointerdown=e=>{canvas.setPointerCapture(e.pointerId);origin=[e.offsetX,e.offsetY];touch.set(e.pointerId,origin);drag=touch.size>1};
canvas.onpointermove=e=>{
 let x=e.offsetX,y=e.offsetY,[a,b]=world(x,y);el('coords').textContent='X '+Math.round(a)+'  Y '+Math.round(b)+' m';
 let old=touch.get(e.pointerId);
 if(!old){hover=hit(x,y);info(hover);draw();return}
 if(Math.hypot(origin[0]-x,origin[1]-y)>5)drag=true;
 let d=touch.size===2?distance():0;touch.set(e.pointerId,[x,y]);
 if(d){let [u,v]=touch.values();magnify(distance()/d,(u[0]+v[0])/2,(u[1]+v[1])/2)}
 else if(drag)move(cx+(old[0]-x)/scale(),cy+(old[1]-y)/scale())
};
canvas.onpointercancel=e=>{touch.delete(e.pointerId);drag=true};
canvas.onpointerup=e=>{
 touch.delete(e.pointerId);if(drag)return;
 let x=e.offsetX,y=e.offsetY;
 if(placing){let [a,b]=world(x,y);if(a< -3247||a>4253||Math.abs(b)>3750){el('focusNode').textContent='枠内に設置してください';return}
 let label=prompt('マーカー名','拠点 '+(pins.length+1));if(label?.trim()){pins.push({x:Math.round(a),y:Math.round(b),label:label.trim().slice(0,40)});save()}el('pin').click();return}
 let i=hit(x,y);if(i<0)return;
 if(chosen.has(i))chosen.delete(i);else chosen.add(i);hover=i;info(i);update()
};
el('resetNodes').onclick=()=>{chosen.clear();hover=-1;el('focusNode').textContent='選択を解除しました';update()};
for(let field of [kind,grade,speed,el('miner')])field.oninput=()=>{update();info(hover)};
async function media(entries){
 await Promise.all(entries.map(async ([name,url])=>{
 let i=files.indexOf(name.replace(/\.png$/i,''));if(i<0)return;
 let img=new Image();img.src=url;
 try{await img.decode();images[i]=img} catch{} finally{if(url.startsWith('blob:'))URL.revokeObjectURL(url)}
 }));
 el('mediaState').textContent=(images.slice(13).filter(Boolean).length===4?'地形表示中':'座標グリッド表示')+' ｜ アイコン '+images.slice(0,13).filter(Boolean).length+'/13 ｜ 画像を選択';
 draw()
}
el('media').onchange=e=>media([...e.target.files].filter(f=>files.includes(f.name.replace(/\.png$/i,''))).map(f=>[f.name,URL.createObjectURL(f)]));
if(window.offlineImages)media(Object.entries(window.offlineImages));
if(window.offlineImages)view(false);
list();refresh()
}
})();

