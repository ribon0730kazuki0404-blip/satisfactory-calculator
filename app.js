let DB=null,last=null;
const $=id=>document.getElementById(id);
const fmt=n=>Number(n).toLocaleString('ja-JP',{maximumFractionDigits:3});
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
fetch('data.json')
 .then(r=>{if(!r.ok)throw Error('data.jsonを読み込めません（HTTP '+r.status+'）');return r.json()})
 .then(d=>{
  DB=d;
  buildItemIconMap(d);
  setupProductPicker(d.items||[]);
  $('product').addEventListener('input',()=>{updateRecipes();if($('productMenu').classList.contains('open'))renderProductMenu()});
  $('product').addEventListener('focus',()=>openProductMenu());
  $('calc').addEventListener('click',calculate);
  $('clock').addEventListener('input',()=>$('clockval').textContent=$('clock').value+'%');
  $('dbinfo').textContent=`レシピ ${d.recipeCount||d.recipes.length} 件を読み込みました（代替レシピを含む）`;
  updateRecipes();
 })
 .catch(e=>{
  $('dbinfo').textContent='読み込みエラー：'+e.message;
  $('results').innerHTML='<div class="error">データ読み込みに失敗しました。index.html、app.js、data.jsonを同じ場所に置いてください。<br>'+esc(e.message)+'</div>';
 });
function setupProductPicker(items){
 const input=$('product'),menu=$('productMenu'),toggle=$('productToggle');
 if(!input||!menu||!toggle)throw Error('製品選択欄のHTMLが不足しています。3ファイルを同じ版に置き換えてください。');
 const names=[...new Set(items)].sort((a,b)=>a.localeCompare(b,'ja'));
 function draw(){
  const q=input.value.trim().toLocaleLowerCase('ja');
  const filtered=names.filter(n=>!q||n.toLocaleLowerCase('ja').includes(q));
  menu.replaceChildren();
  if(!filtered.length){const empty=document.createElement('div');empty.className='product-empty';empty.textContent='該当する製品がありません。';menu.appendChild(empty);return}
  filtered.forEach(name=>{
   const option=document.createElement('button');
   option.type='button';option.className='product-option';option.setAttribute('role','option');
   option.textContent=name;
   option.addEventListener('click',()=>{
    input.value=name;
    updateRecipes();
    closeProductMenu();
   });
   menu.appendChild(option);
  });
 }
 window.renderProductMenu=draw;
 window.openProductMenu=()=>{draw();menu.classList.add('open');input.setAttribute('aria-expanded','true')};
 function closeProductMenu(){menu.classList.remove('open');input.setAttribute('aria-expanded','false')}
 toggle.addEventListener('click',e=>{
  e.preventDefault();e.stopPropagation();
  if(menu.classList.contains('open'))closeProductMenu();else window.openProductMenu();
 });
 menu.addEventListener('click',e=>e.stopPropagation());
 document.addEventListener('click',e=>{if(!e.target.closest('.product-picker'))closeProductMenu()});
 input.addEventListener('keydown',e=>{
  if(e.key==='Escape'){closeProductMenu();return}
  if(e.key==='ArrowDown'){e.preventDefault();window.openProductMenu();menu.querySelector('.product-option')?.focus()}
 });
 menu.addEventListener('keydown',e=>{
  const opts=[...menu.querySelectorAll('.product-option')],i=opts.indexOf(document.activeElement);
  if(e.key==='ArrowDown'){e.preventDefault();opts[Math.min(i+1,opts.length-1)]?.focus()}
  if(e.key==='ArrowUp'){e.preventDefault();if(i<=0)input.focus();else opts[i-1].focus()}
 });
}
function recipeOptions(item){return DB.recipes.filter(r=>r.product===item)}
function updateRecipes(){
 const name=$('product').value.trim(),list=recipeOptions(name),sel=$('recipe');sel.innerHTML='';
 if(!list.length){sel.add(new Option('レシピなし（原材料として扱う）',''));return}
 list.forEach((r,i)=>sel.add(new Option(`${r.name}${r.alternate?'【代替】':''} — ${r.machine} / ${r.seconds}秒`,r.id)));
}
function calculate(){
 window.dispatchEvent(new CustomEvent('plan',{detail:null}));
 if(!DB)return;
 const name=$('product').value.trim(),qty=Number($('amount').value),clock=Number($('clock').value)/100;
 if(!name||!qty||qty<=0){$('results').innerHTML='<div class="error">アイテム名と正の生産速度（個/分）を入力してください。</div>';return}
 const selected=$('recipe').value;
 const choices={};DB.recipes.forEach(r=>(choices[r.product]??=[]).push(r));
 const totals={},raw={},machines={},tree=[],edges=[],active=new Set(),productionOrder=[],ordered=new Set();
 function expand(item,n,depth,forcedId=null){
  if(depth>60)throw Error('工程が深すぎます：'+item);
  const opts=choices[item]||[];
  // Respect user selection only for the requested final product; other products use the first available normal recipe.
  let rec=forcedId?opts.find(x=>x.id===forcedId):null;
  if(!rec)rec=opts.find(x=>!x.alternate)||opts[0];
  if(!rec){raw[item]=(raw[item]||0)+n;tree.push({item,n,depth,raw:true});if(!ordered.has(item)){ordered.add(item);productionOrder.push(item)}return}
  const cycleKey=rec.id+'|'+item;
  if(active.has(cycleKey)){raw[item]=(raw[item]||0)+n;tree.push({item,n,depth,raw:true,note:'循環回避'});if(!ordered.has(item)){ordered.add(item);productionOrder.push(item)}return}
  active.add(cycleKey);
  let cycles=n/rec.out;
  if($('ceil').checked)cycles=Math.ceil(cycles);
  const machineCount=cycles*rec.seconds/(60*clock);
  machines[rec.machine]=(machines[rec.machine]||0)+machineCount;
  totals[item]=(totals[item]||0)+n;
  tree.push({item,n,depth,raw:false,recipe:rec,cycles});
  for(const ing of rec.inputs){const need=cycles*ing.qty;edges.push({from:ing.name,to:item,qty:need});expand(ing.name,need,depth+1);}
  active.delete(cycleKey);
  if(!ordered.has(item)){ordered.add(item);productionOrder.push(item)}
 }
 try{expand(name,qty,0,selected||null)}catch(e){$('results').innerHTML=`<div class="error">計算エラー：${esc(e.message)}</div>`;return}
 last={raw,totals,machines,tree,edges,productionOrder,qty,clock};render(last);window.dispatchEvent(new CustomEvent('plan',{detail:last}));
}
// Steam 1.2.6 CommunityResources/Docs/ja.json の mCachedStackSize。SS_FLUID は対象外。
const stackSizes=new Map();
for(const [size,names] of Object.entries({
 0:["アルミナ溶液","イオン燃料","ターボ燃料","ダークマターの残留物","ロケット燃料","励起フォトニック物質","原油","廃重油","水","液体バイオ燃料","溶解シリカ","燃料","硝酸","硫酸","窒素ガス"],
 1:["FICSMAS データカートリッジ 第 14 日","FICSMAS データカートリッジ 第 4 日","FICSMAS データカートリッジ 第 8 日","FICSMAS データカートリッジ 第1日"],
 50:["AI拡張サーバー","FICSMAS リース","FICSMAS ワンダースター","FICSONIUM燃料棒","NobeliskCluster","NobeliskExplosive","NobeliskGas","NobeliskNuke","NobeliskShockwave","ウラン燃料棒","エイリアンのDNAカプセル","ガスフィルター","コンピューター","シンギュラリティセル","スティンガーの遺骸","スピッターの遺骸","スマート・プレート","スーパーコンピューター","ターボ・モーター","ハッチャーの遺骸","プルトニウム燃料棒","ヘビー・モジュラー・フレーム","ホッグの遺骸","マーサー・スフィア","モジュラーエンジン","モジュラー・フレーム","モーター","ヨウ素充填フィルター","圧力変換キューブ","多目的フレームワーク","弾道ワープドライブ","核パスタ","溶融モジュラー・フレーム","無線制御ユニット","熱推進型ロケット","生化学スカルプター","異星のパワーマトリックス","磁界発生装置","紫のパワー・スラッグ","組立指揮システム","自動ワイヤー","自律制御ユニット","青のパワー・スラッグ","黄のパワー・スラッグ"],
 100:["AIリミッター","CrystalShard","FICSITEのインゴット","FICSMAS オーナメント一式","FICSMAS リボン","FICSONIUM","Fireworks Projectile 01","Fireworks Projectile 02","Fireworks Projectile 03","Rebar Explosive","Rebar Spreadshot","Rebar Stunshot","SAM","SAM 変動機","SnowballProjectile","SpikedRebar","アルミのインゴット","ウラン","エイリアンのタンパク質","カテリウムのインゴット","カテリウム鉱石","キャンディケイン","コンクリート被覆型鋼梁","ニューラル量子プロセッサー","ヒートシンク","プルトニウム・ペレット","ボーキサイト","ローター","冷却システム","包装済みアルミナ溶液","包装済みイオン燃料","包装済みロケット燃料","包装済み原油","包装済み廃重油","包装済み水","包装済み液体バイオ燃料","包装済み燃料","包装済み硫酸","包装済み窒素ガス","固定子","圧縮石炭","容器入りターボ燃料","容器入り硝酸","布地","強化鉄板","未加工石英","水晶発振器","活性SAM","無煙火薬","石灰岩","石炭","硫黄","空の容器","空の液体タンク","重ね合わせ発振器","鉄の FICSMAS オーナメント","鉄のインゴット","鉄鉱石","銅の FICSMAS オーナメント","銅のインゴット","銅鉱石","鋼鉄のインゴット","電磁制御棒","高速コネクター"],
 200:["FICSITEの三角板","FICSMAS ギフト","アルクラッド・アルミシート","アルミ筐体","ケーブル","ゴム","シリカ","ダイヤモンド","ダークマターの結晶","バイオマス","バッテリー","プラスチック","合成樹脂","回路基板","固体バイオ燃料","時の結晶","木","石油コークス","石英結晶","菌糸","被覆型ウラン・セル","被覆型プルトニウム・セル","赤い FICSMAS オーナメント","鉄のロッド","鉄板","銅板","鋼梁","鋼管","青いFICSMASオーナメント","黒色火薬"],
 500:["CartridgeChaos","CartridgeSmartProjectile","CartridgeStandard","FICSMAS 本物の雪","FICSMAS 枝木","アルミのスクラップ","ウラン廃棄物","クイックワイヤー","コンクリート","ネジ","プルトニウム廃棄物","ワイヤー","葉","銅粉","非核分裂性ウラン"]
}))for(const name of names)stackSizes.set(name,Number(size));

function stackInfo(name,qty){
 const size=stackSizes.get(name);
 if(!size||!Number.isFinite(qty)||qty<0)return null;
 const units=Math.round(qty*1000)/1000;
 const full=Math.floor(units/size),rest=units-full*size;
 const ratio=qty/size;
 const rate=ratio>0&&ratio<0.001?'0.001 未満':fmt(ratio);
 const parts=full===0?rate+' スタック':rest>0?fmt(full)+'スタック＋'+fmt(rest)+'個':fmt(full)+'スタック';
 return {size,rate,parts};
}
function stackLine(name,qty){
 const s=stackInfo(name,qty);
 if(!s)return stackSizes.get(name)===0?'<span class="stack-note">液体・気体は換算対象外</span>':'';
 return '<span class="stack-note">'+s.rate+' スタック/分</span><span class="stack-detail">1スタック＝'+s.size+'個</span>';
}
function materialQty(name,qty){
 const s=stackInfo(name,qty);
 const base=fmt(qty)+' 個/分';
 return base+(s?'\n'+s.parts+'（1分間）\n1スタック＝'+s.size+'個':stackSizes.get(name)===0?'\nスタック対象外':'');
}
function render(x){
 const raw=Object.entries(x.raw);
 const mids=x.productionOrder.map(n=>[n,(x.raw[n]||0)+(x.totals[n]||0)]);
 const html=`<div class="statgrid"><div class="stat"><small>目標生産速度</small><strong>${fmt(x.qty)} 個/分</strong>${stackLine(x.tree[0]?.item,x.qty)}</div><div class="stat"><small>原材料の種類</small><strong>${raw.length}</strong></div><div class="stat"><small>製造設備の種類</small><strong>${Object.keys(x.machines).length}</strong></div></div>
 <div class="tabs" id="resultTabs">
  <button type="button" class="tab active" data-tab="materials">必要素材</button>
  <button type="button" class="tab" data-tab="machines">製造設備</button>
  <button type="button" class="tab" data-tab="process">製造工程</button>
  <button type="button" class="tab" data-tab="flow">フローチャート</button>
 </div>
 <div id="tabcontent">${materials(raw,mids)}</div>`;
 $('results').innerHTML=html;
 const tabs=$('resultTabs');
 tabs.querySelectorAll('.tab').forEach(b=>{
  b.addEventListener('click',()=>{
   tabs.querySelectorAll('.tab').forEach(z=>z.classList.toggle('active',z===b));
   const content=b.dataset.tab==='materials'?materials(raw,mids):
    b.dataset.tab==='machines'?machineTable(x.machines):
    b.dataset.tab==='process'?processTree(x.tree):
    flowChart(x);
   $('tabcontent').innerHTML=content;
   $('tabcontent').querySelectorAll('.flow-icon img').forEach(img=>{
    img.addEventListener('error',()=>{
     const holder=img.parentElement;
     if(holder&&!holder.querySelector('.icon-fallback'))holder.innerHTML=`<span class="icon-fallback">${flowIcon(img.alt)}</span>`;
    },{once:true});
   });
  });
 });
}
function materials(raw,mid){return `<h3>必要素材・製造順（鉱石から完成品まで）</h3><div class="material-stacks">${table(['順番','区分','アイテム','必要数量'],mid.map(([n,v],i)=>[i+1,(raw.some(([r])=>r===n)?'採掘・採取':'製造'),n,materialQty(n,v)]))}</div>`}
function machineTable(m){return table(['製造設備','必要台数（理論値）','設置目安'],Object.entries(m).sort((a,b)=>a[0].localeCompare(b[0],'ja')).map(([n,v])=>[n,fmt(v),Math.ceil(v-1e-10)+' 台']))}
function processTree(t){return '<div>'+t.map(x=>`<div class="process" style="margin-left:${Math.min(x.depth,8)*8}px"><b>${esc(x.item)}</b> — ${fmt(x.n)} 個/分 ${stackLine(x.item,x.n)} ${x.raw?'<span class="tag">原材料</span>':`<span class="tag">${esc(x.recipe.machine)}</span><div class="hint">${esc(x.recipe.name)}${x.recipe.alternate?'【代替レシピ】':''}：${fmt(x.cycles)} サイクル</div>`}</div>`).join('')+'</div>'}
// アイテム名からゲーム内アイコンのクラスIDを引けるようにする。
const itemIconIds=new Map();
function buildItemIconMap(db){
 itemIconIds.clear();
 (db.recipes||[]).forEach(r=>{
  if(r.productId)itemIconIds.set(r.product,r.productId);
  (r.inputs||[]).forEach(i=>{if(i.id&&i.name&&!itemIconIds.has(i.name))itemIconIds.set(i.name,i.id)});
  (r.outputs||[]).forEach(o=>{if(o.id&&o.name&&!itemIconIds.has(o.name))itemIconIds.set(o.name,o.id)});
 });
}
function flowIconMarkup(name){
 const id=itemIconIds.get(name);
 if(!id)return `<span class="icon-fallback">${flowIcon(name)}</span>`;
 const classId=id.endsWith('_C')?id:id+'_C';
 const url=`https://raw.githubusercontent.com/Albis0/ficsit_planner/main/public/icons/${encodeURIComponent(classId)}.webp`;
 return `<img src="${url}" alt="${esc(name)}" loading="lazy" referrerpolicy="no-referrer">`;
}
function flowIcon(name){
 const s=name.toLowerCase();
 if(/鉱石|石炭|石灰岩|硫黄|ボーキサイト|ウラン|サム鉱石|鉄鉱石|銅鉱石/.test(name))return '⛏️';
 if(/インゴット/.test(name))return '🪙';
 if(/ネジ|ロッド|プレート|板|ビーム|パイプ|ワイヤー|ケーブル/.test(name))return '🔩';
 if(/燃料|石油|ガス|ターボ/.test(name))return '🛢️';
 if(/コンクリート|石英|結晶|シリカ/.test(name))return '💎';
 if(/回路|コンピューター|基板|サーバー|AI/.test(name))return '💻';
 if(/鋼|鉄|銅|アルミ/.test(name))return '⚙️';
 if(/水|蒸気/.test(name))return '💧';
 if(/ゴム|プラスチック/.test(name))return '🧪';
 return '📦';
}
function flowChart(x){
 // x.tree is an expanded recipe tree. Do not group by item name:
 // each occurrence represents a separate use in a specific recipe branch.
 const items=x.tree||[];
 if(!items.length)return '<p class="hint">フローチャートに表示する工程がありません。</p>';
 const nodes=[],links=[],stack=[];
 items.forEach((t,i)=>{
  const depth=Math.max(0,Number(t.depth)||0);
  stack.length=depth;
  const parent=depth>0?stack[depth-1]:null;
  nodes.push({id:i,item:t.item,n:Number(t.n)||0,depth,raw:!!t.raw,recipe:t.recipe||null});
  stack[depth]=i;
  if(parent!==null&&parent!==undefined)links.push({from:i,to:parent});
 });
 const counts={};
 nodes.forEach(n=>counts[n.item]=(counts[n.item]||0)+1);
 const occurrence={};
 nodes.forEach(n=>{occurrence[n.id]=(occurrence[n.item]=(occurrence[n.item]||0)+1)});
 const maxDepth=Math.max(...nodes.map(n=>n.depth),0);
 const layers=Array.from({length:maxDepth+1},()=>[]);
 nodes.forEach(n=>layers[maxDepth-n.depth].push(n));
 const nodeW=200,nodeH=226,gapX=62,gapY=22,pad=28;
 const maxRows=Math.max(...layers.map(a=>a.length),1);
 const width=pad*2+layers.length*nodeW+(layers.length-1)*gapX;
 const height=pad*2+maxRows*(nodeH+gapY);
 const coords={};
 layers.forEach((arr,col)=>arr.forEach((n,row)=>{
  coords[n.id]={x:pad+col*(nodeW+gapX),y:pad+row*(nodeH+gapY)};
 }));
 const paths=links.map(e=>{
  const a=coords[e.from],b=coords[e.to];
  const x1=a.x+nodeW,y1=a.y+nodeH/2,x2=b.x,y2=b.y+nodeH/2;
  const bend=Math.max(28,(x2-x1)*.48);
  return `<path class="flow-arrow" d="M ${x1} ${y1} C ${x1+bend} ${y1}, ${x2-bend} ${y2}, ${x2-8} ${y2}"/><path class="flow-arrowhead" d="M ${x2-9} ${y2-5} L ${x2} ${y2} L ${x2-9} ${y2+5} Z"/>`;
 }).join('');
 const cards=nodes.map(n=>{
  const p=coords[n.id],idx=occurrence[n.id],total=counts[n.item];
  const repeated=total>1?`<div class="flow-stage">使用箇所 ${idx} / ${total}</div>`:'';
  const st=stackInfo(n.item,n.n);
  const stage=n.raw?'採掘・採取':(n.recipe?esc(n.recipe.machine):'製造');
  return `<div class="flow-node" data-node-id="${n.id}" style="left:${p.x}px;top:${p.y}px"><div class="flow-icon">${flowIconMarkup(n.item)}</div><div class="flow-name">${esc(n.item)}</div><div class="flow-qty">${fmt(n.n)} 個/分</div>${stackLine(n.item,n.n)}${st&&n.n>=st.size&&Math.round(n.n*1000)%(st.size*1000)?`<div class="stack-parts">${st.parts}</div>`:''}<div class="flow-stage">${stage}</div>${repeated}</div>`;
 }).join('');
 return `<div class="flow-legend"><span>⛏️ 原材料</span><span>📦 中間素材・製品</span><span>→ 製造の流れ</span></div><p class="hint">同じ素材が複数の製造工程で使われる場合、工程ごとに別カードで表示します。各カードの数量はその工程だけで消費する量です。</p><div class="flow-scroll"><div class="flow-canvas" style="width:${width}px;height:${height}px"><svg class="flow-svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" aria-hidden="true">${paths}</svg>${cards}</div></div>`;
}
function table(head,rows){if(!rows.length)return '<p class="hint">該当データはありません。</p>';return `<div class="tablewrap"><table><thead><tr>${head.map(x=>`<th>${x}</th>`).join('')}</tr></thead><tbody>${rows.map(r=>'<tr>'+r.map((v,i)=>`<td class="${i?'num':''}">${esc(String(v))}</td>`).join('')+'</tr>').join('')}</tbody></table></div>`}
