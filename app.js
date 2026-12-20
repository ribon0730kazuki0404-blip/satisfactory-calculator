let DB=null,last=null;
const $=id=>document.getElementById(id);
const fmt=n=>Number(n).toLocaleString('ja-JP',{maximumFractionDigits:3});
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
fetch('data.json')
 .then(r=>{if(!r.ok)throw Error('data.jsonを読み込めません（HTTP '+r.status+'）');return r.json()})
 .then(d=>{
  DB=d;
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
 if(!DB)return;
 const name=$('product').value.trim(),qty=Number($('amount').value),clock=Number($('clock').value)/100;
 if(!name||!qty||qty<=0){$('results').innerHTML='<div class="error">アイテム名と正の生産速度（個/分）を入力してください。</div>';return}
 const selected=$('recipe').value;
 const choices={};DB.recipes.forEach(r=>(choices[r.product]??=[]).push(r));
 const totals={},raw={},machines={},tree=[],active=new Set(),productionOrder=[],ordered=new Set();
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
  for(const ing of rec.inputs)expand(ing.name,cycles*ing.qty,depth+1);
  active.delete(cycleKey);
  if(!ordered.has(item)){ordered.add(item);productionOrder.push(item)}
 }
 try{expand(name,qty,0,selected||null)}catch(e){$('results').innerHTML=`<div class="error">計算エラー：${esc(e.message)}</div>`;return}
 last={raw,totals,machines,tree,productionOrder,qty,clock};render(last);
}
function render(x){
 const raw=Object.entries(x.raw);
 const mids=x.productionOrder.map(n=>[n,(x.raw[n]||0)+(x.totals[n]||0)]);
 const html=`<div class="statgrid"><div class="stat"><small>目標生産速度</small><strong>${fmt(x.qty)} 個/分</strong></div><div class="stat"><small>原材料の種類</small><strong>${raw.length}</strong></div><div class="stat"><small>製造設備の種類</small><strong>${Object.keys(x.machines).length}</strong></div></div>
 <div class="tabs"><button class="tab active" data-tab="materials">必要素材</button><button class="tab" data-tab="machines">製造設備</button><button class="tab" data-tab="process">製造工程</button></div><div id="tabcontent">${materials(raw,mids)}</div>`;
 $('results').innerHTML=html;
 document.querySelectorAll('[data-tab]').forEach(b=>b.onclick=()=>{document.querySelectorAll('[data-tab]').forEach(z=>z.classList.toggle('active',z===b));$('tabcontent').innerHTML=b.dataset.tab==='materials'?materials(raw,mids):b.dataset.tab==='machines'?machineTable(x.machines):processTree(x.tree)});
}
function materials(raw,mid){return `<h3>必要素材・製造順（鉱石から完成品まで）</h3>${table(['順番','区分','アイテム','必要数量'],mid.map(([n,v],i)=>[i+1,(raw.some(([r])=>r===n)?'採掘・採取':'製造'),n,fmt(v)+' 個/分']))}`}
function machineTable(m){return table(['製造設備','必要台数（理論値）','設置目安'],Object.entries(m).sort((a,b)=>a[0].localeCompare(b[0],'ja')).map(([n,v])=>[n,fmt(v),Math.ceil(v-1e-10)+' 台']))}
function processTree(t){return '<div>'+t.map(x=>`<div class="process" style="margin-left:${Math.min(x.depth,8)*8}px"><b>${esc(x.item)}</b> — ${fmt(x.n)} 個/分 ${x.raw?'<span class="tag">原材料</span>':`<span class="tag">${esc(x.recipe.machine)}</span><div class="hint">${esc(x.recipe.name)}${x.recipe.alternate?'【代替レシピ】':''}：${fmt(x.cycles)} サイクル</div>`}</div>`).join('')+'</div>'}
function table(head,rows){if(!rows.length)return '<p class="hint">該当データはありません。</p>';return `<div class="tablewrap"><table><thead><tr>${head.map(x=>`<th>${x}</th>`).join('')}</tr></thead><tbody>${rows.map(r=>'<tr>'+r.map((v,i)=>`<td class="${i?'num':''}">${esc(String(v))}</td>`).join('')+'</tr>').join('')}</tbody></table></div>`}
