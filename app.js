let DB=null,last=null;
const $=id=>document.getElementById(id);
const fmt=n=>Number(n).toLocaleString('ja-JP',{maximumFractionDigits:3});
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
fetch('data.json').then(r=>{if(!r.ok)throw Error('data.jsonを読み込めません');return r.json()}).then(d=>{
 DB=d;
 const legacyList=$('items'); if(legacyList){legacyList.innerHTML='';d.items.forEach(n=>{const opt=document.createElement('option');opt.value=n;legacyList.appendChild(opt);});}
 setupProductPicker(d.items);
 $('product').addEventListener('input',()=>{updateRecipes();renderProductMenu();openProductMenu()});
 $('calc').addEventListener('click',calculate);
 $('clock').addEventListener('input',()=>$('clockval').textContent=$('clock').value+'%');
 $('dbinfo').textContent=`レシピ ${d.recipeCount} 件を読み込みました（代替レシピを含む）`;
}).catch(e=>{$('dbinfo').textContent=e.message;$('results').innerHTML='<div class="error">データ読み込みに失敗しました。index.html、app.js、data.jsonを同じ場所に置いてください。</div>'});
function setupProductPicker(items){
 const input=$('product'),menu=$('productMenu'),toggle=$('productToggle');
 const names=[...new Set(items)].sort((a,b)=>a.localeCompare(b,'ja'));
 function draw(){
  const q=input.value.trim().toLocaleLowerCase('ja');
  const filtered=names.filter(n=>!q||n.toLocaleLowerCase('ja').includes(q));
  menu.innerHTML=filtered.length?filtered.map(n=>`<button type="button" class="product-option" role="option" data-name="${esc(n)}">${esc(n)}</button>`).join(''):'<div class="product-empty">該当する製品がありません。</div>';
  menu.querySelectorAll('.product-option').forEach(b=>b.addEventListener('click',()=>{
   input.value=b.dataset.name;updateRecipes();closeProductMenu();
  }));
 }
 window.renderProductMenu=draw;
 window.openProductMenu=()=>{draw();menu.classList.add('open');input.setAttribute('aria-expanded','true')};
 function closeProductMenu(){menu.classList.remove('open');input.setAttribute('aria-expanded','false')}
 toggle.addEventListener('click',()=>menu.classList.contains('open')?closeProductMenu():window.openProductMenu());
 input.addEventListener('focus',()=>{if(input.value)window.openProductMenu()});
 input.addEventListener('keydown',e=>{
  if(e.key==='Escape'){closeProductMenu();return}
  if(e.key==='ArrowDown'){e.preventDefault();window.openProductMenu();menu.querySelector('.product-option')?.focus()}
 });
 menu.addEventListener('keydown',e=>{
  if(e.key==='ArrowDown'){e.preventDefault();(document.activeElement.nextElementSibling||menu.querySelector('.product-option'))?.focus()}
  if(e.key==='ArrowUp'){e.preventDefault();(document.activeElement.previousElementSibling||input).focus()}
 });
 document.addEventListener('click',e=>{if(!e.target.closest('.product-picker'))closeProductMenu()});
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
 const totals={},totalDepth={},raw={},machines={},tree=[],active=new Set();
 function expand(item,n,depth,forcedId=null){
  if(depth>60)throw Error('工程が深すぎます：'+item);
  const opts=choices[item]||[];
  // Respect user selection only for the requested final product; other products use the first available normal recipe.
  let rec=forcedId?opts.find(x=>x.id===forcedId):null;
  if(!rec)rec=opts.find(x=>!x.alternate)||opts[0];
  if(!rec){raw[item]=(raw[item]||0)+n;tree.push({item,n,depth,raw:true});return}
  const cycleKey=rec.id+'|'+item;
  if(active.has(cycleKey)){raw[item]=(raw[item]||0)+n;tree.push({item,n,depth,raw:true,note:'循環回避'});return}
  active.add(cycleKey);
  let cycles=n/rec.out;
  if($('ceil').checked)cycles=Math.ceil(cycles);
  const machineCount=cycles*rec.seconds/(60*clock);
  machines[rec.machine]=(machines[rec.machine]||0)+machineCount;
  totals[item]=(totals[item]||0)+n;
  totalDepth[item]=Math.max(totalDepth[item]??-1,depth);
  tree.push({item,n,depth,raw:false,recipe:rec,cycles});
  for(const ing of rec.inputs)expand(ing.name,cycles*ing.qty,depth+1);
  active.delete(cycleKey);
 }
 try{expand(name,qty,0,selected||null)}catch(e){$('results').innerHTML=`<div class="error">計算エラー：${esc(e.message)}</div>`;return}
 last={raw,totals,totalDepth,machines,tree,qty,clock};render(last);
}
function render(x){
 const raw=Object.entries(x.raw).sort((a,b)=>a[0].localeCompare(b[0],'ja'));
 const mids=Object.entries(x.totals).sort((a,b)=>(x.totalDepth[b[0]]??0)-(x.totalDepth[a[0]]??0));
 const html=`<div class="statgrid"><div class="stat"><small>目標生産速度</small><strong>${fmt(x.qty)} 個/分</strong></div><div class="stat"><small>原材料の種類</small><strong>${raw.length}</strong></div><div class="stat"><small>製造設備の種類</small><strong>${Object.keys(x.machines).length}</strong></div></div>
 <div class="tabs"><button class="tab active" data-tab="materials">必要素材</button><button class="tab" data-tab="machines">製造設備</button><button class="tab" data-tab="process">製造工程</button></div><div id="tabcontent">${materials(raw,mids)}</div>`;
 $('results').innerHTML=html;
 document.querySelectorAll('[data-tab]').forEach(b=>b.onclick=()=>{document.querySelectorAll('[data-tab]').forEach(z=>z.classList.toggle('active',z===b));$('tabcontent').innerHTML=b.dataset.tab==='materials'?materials(raw,mids):b.dataset.tab==='machines'?machineTable(x.machines):processTree(x.tree)});
}
function materials(raw,mid){return `<h3>原材料（採取・採掘など）</h3>${table(['アイテム','必要数量'],raw.map(([n,v])=>[n,fmt(v)+' 個/分']))}<h3>製造する中間素材・製品（原料から完成品への順）</h3>${table(['製造順','アイテム','必要数量'],mid.map(([n,v],i)=>[i+1,n,fmt(v)+' 個/分']))}`}
function machineTable(m){return table(['製造設備','必要台数（理論値）','設置目安'],Object.entries(m).sort((a,b)=>a[0].localeCompare(b[0],'ja')).map(([n,v])=>[n,fmt(v),Math.ceil(v-1e-10)+' 台']))}
function processTree(t){return '<div>'+t.map(x=>`<div class="process" style="margin-left:${Math.min(x.depth,8)*8}px"><b>${esc(x.item)}</b> — ${fmt(x.n)} 個/分 ${x.raw?'<span class="tag">原材料</span>':`<span class="tag">${esc(x.recipe.machine)}</span><div class="hint">${esc(x.recipe.name)}${x.recipe.alternate?'【代替レシピ】':''}：${fmt(x.cycles)} サイクル</div>`}</div>`).join('')+'</div>'}
function table(head,rows){if(!rows.length)return '<p class="hint">該当データはありません。</p>';return `<div class="tablewrap"><table><thead><tr>${head.map(x=>`<th>${x}</th>`).join('')}</tr></thead><tbody>${rows.map(r=>'<tr>'+r.map((v,i)=>`<td class="${i?'num':''}">${esc(String(v))}</td>`).join('')+'</tr>').join('')}</tbody></table></div>`}
