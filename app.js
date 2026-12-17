let cloud = null;
const $=s=>document.querySelector(s);
const categories=['All pieces','Accessories','Coat','Dress','Jacket','Other','Pants','Shirt','Skirts','Suits','Sweater','Tie'];
const previousCategories=new Map([['jackets','Jacket'],['tops','Shirt'],['bottoms','Pants'],['dresses','Dress'],['shoes','Accessories']]);
function teamCategory(value,hint=''){
  const key=cleanName(value);
  if(key==='tops'&&/sweater|knit|cardigan|pullover/i.test(hint))return 'Sweater';
  if(key==='bottoms'&&/skirt/i.test(hint))return 'Skirts';
  if(key==='jackets'&&/\bcoat\b|overcoat|raincoat/i.test(hint))return 'Coat';
  return previousCategories.get(key)||categories.find(c=>cleanName(c)===key)||value;
}
function normalizePiece(item){
  const previous=item.category;
  item.category=teamCategory(previous,[item.name,item.subcategory].join(' '));
  if(cleanName(previous)==='shoes'&&!item.subcategory)item.subcategory='Shoes';
};
function read(key,fallback){try{return JSON.parse(localStorage.getItem(key))??fallback}catch{return fallback}}
let items=[],looks=[],pieces=[],filter='All pieces',view='builder',editing=null;
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function art(item,original=false){if(!original&&item.cutout)return esc(item.cutout);// Never substitute a sample illustration while a Firebase photo is loading.
 if(original&&item.photo)return esc(item.photo);
 if(item.photoPath&&!item.photo || !original&&item.cutoutPath&&!item.cutout&&!item.cutoutUnavailable)
   return 'data:image/svg+xml,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="200" height="230"/>');
 if(item.photo)return esc(item.photo);
 const c=item.color;let shape='';
 const line='stroke="#182522" stroke-opacity=".16" stroke-width="1.4" stroke-linejoin="round"';
 if(['Jacket','Coat','Suits'].includes(item.category))shape=`<path d="M74 36 52 46 25 117 48 128 66 87 61 189 137 189 132 87 150 128 173 117 146 46 124 36 102 47Z" fill="${c}" ${line}/><path d="m79 37 22 13-13 58-17-44 12-5-8-6m44-16-18 13 13 58 17-44-12-5 8-6" fill="#ffffff" fill-opacity=".13" ${line}/><path d="M101 97v89m-32-48h23m20 0h20" ${line}/><circle cx="105" cy="121" r="2" fill="#152c2c"/><circle cx="105" cy="146" r="2" fill="#152c2c"/>`;
 if(['Shirt','Sweater'].includes(item.category))shape=item.id==='t1'?`<path d="M76 40 64 45 61 103 65 175Q100 186 135 175L139 103 136 45 124 40Q100 84 76 40" fill="${c}" ${line}/><path d="M76 40q24 44 48 0M74 98l-3 65m53-65 4 65" fill="none" ${line}/>`:`<path d="M75 40 53 50 28 106 51 119 68 88 63 179Q100 187 137 179L132 88 149 119 172 106 147 50 125 40Q100 61 75 40" fill="${c}" ${line}/><path d="M75 40q25 36 50 0M72 168h56" fill="none" ${line}/>${item.id==='t2'?'<path d="M100 56v120m-25-136 12 29 13-13 13 13 12-29" fill="none" '+line+'/>':''}`;
 if(item.category==='Pants')shape=`<path d="M63 36H137L144 187H109L99 83 91 187H56Z" fill="${c}" ${line}/><path d="M63 48h74M100 48v35M70 57l-9 17m69-17 9 17M77 88l-4 91m48-91 5 91" fill="none" ${line}/><path d="M79 36v12m40-12v12" ${line}/>`;
 if(item.category==='Dress')shape=`<path d="M76 26 60 38 55 82 73 89 71 100 48 192Q100 204 152 192L129 100 127 89 145 82 140 38 124 26Q100 59 76 26" fill="${c}" ${line}/><path d="M76 26q24 40 48 0M71 100h58m-46 8-15 77m33-77v83m17-83 14 77" fill="none" ${line}/>`;
 if(item.category==='Accessories'&&(/shoe|heel|loafer|boot|sneaker/i.test(item.subcategory)||['s1','s2'].includes(item.id)))shape=item.id==='s2'?`<path d="M23 139q8-33 39-52l24 15 10 43q-29 29-68 16Z" fill="${c}" ${line}/><path d="M108 144q3-36 26-63l28 9 17 51q-22 31-58 28Z" fill="${c}" ${line}/><path d="m38 131 40-19m42 23 43-25M24 153q34 12 70-9m20 15q31 16 63-12" fill="none" stroke="#c6a37a" stroke-width="3"/>`:`<path d="M20 146Q46 117 66 94L82 124 96 148Q67 173 23 159Z" fill="${c}" ${line}/><path d="m76 155 2 28h8l7-35M113 143q16-43 30-59l17 34 20 25q-21 24-65 12Z" fill="${c}" ${line}/><path d="m163 152 4 31h7l3-39" fill="${c}" ${line}/><path d="M37 143q21-2 34-26m56 24q16-9 20-27" fill="none" stroke="#fff" stroke-opacity=".15" stroke-width="4"/>`;
 if(item.category==='Accessories'&&!shape)shape=`<ellipse cx="66" cy="118" rx="26" ry="42" fill="none" stroke="${c}" stroke-width="10"/><ellipse cx="137" cy="118" rx="26" ry="42" fill="none" stroke="${c}" stroke-width="10"/><ellipse cx="65" cy="116" rx="25" ry="41" fill="none" stroke="#e8d192" stroke-width="2"/><ellipse cx="136" cy="116" rx="25" ry="41" fill="none" stroke="#e8d192" stroke-width="2"/><circle cx="65" cy="72" r="6" fill="${c}"/><circle cx="137" cy="72" r="6" fill="${c}"/>`;
 if(item.category==='Tie')shape=`<path d="M76 24h48l-12 32H88z M88 60h24l15 115-27 29-27-29z" fill="${c}" ${line}/>`;
 if(item.category==='Skirts')shape=`<path d="M60 46h80l36 139Q100 205 24 185Z" fill="${c}" ${line}/><path d="M59 58h82M76 58 57 190M124 58l19 132" ${line} fill="none"/>`;
 if(!shape)shape=`<path d="M40 82 82 40h77v78l-76 76-61-61z" fill="${c}"/><circle cx="137" cy="62" r="9" fill="#fff"/><text x="100" y="216" text-anchor="middle" font-family="sans-serif" font-size="15" fill="#526654">${esc(item.category.slice(0,20))}</text>`;
 return 'data:image/svg+xml;charset=utf-8,'+encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="200" height="230" viewBox="0 0 200 230"><defs><linearGradient id="light"><stop stop-color="white" stop-opacity=".17"/><stop offset=".5" stop-color="white" stop-opacity="0"/><stop offset="1" stop-color="black" stop-opacity=".12"/></linearGradient></defs><g>${shape}</g></svg>`)}
function toast(s){$('#toast').textContent=s;$('#toast').classList.add('visible');clearTimeout(window.toastTimer);window.toastTimer=setTimeout(()=>$('#toast').classList.remove('visible'),3200)}
function persist(key,value){try{localStorage.setItem(key,JSON.stringify(value));return true}catch{toast('Browser storage is unavailable or full. Your changes were not saved.');return false}}
function board(){
  const count=selectedInventory().length;
  document.querySelectorAll('.delete-selected').forEach(button=>{
    button.hidden=!count;
    button.textContent='Delete selected ('+count+')';
  });
  $('#jump').textContent='View board · '+pieces.length;$('#jump').hidden=!pieces.length; $('#empty-board').hidden=pieces.length>0;$('#piece-count').textContent=`${pieces.length} ${pieces.length===1?'piece':'pieces'} selected`;$('#board-pieces').innerHTML=pieces.map(p=>{let i=items.find(i=>i.id===p.id);return `<div class="board-piece" data-id="${esc(p.id)}" style="left:${Number(p.x)}%;top:${Number(p.y)}%" tabindex="0" role="group" aria-label="${esc(i.name)}. Use arrow keys to move."><img src="${art(i)}" alt="${esc(i.name)}"><button class="remove-piece" data-remove="${esc(p.id)}" aria-label="Remove ${esc(i.name)}">×</button></div>`}).join('') }
function add(id,toggle=true){if(!items.some(i=>i.id===id&&!i.deletedAt))return;if(pieces.some(p=>p.id===id)){if(toggle)pieces=pieces.filter(p=>p.id!==id);else return}else{if(pieces.length>=6){toast('Keep your board focused: up to six pieces per look.');return}const coords=[[9,14],[50,12],[12,47],[52,49],[30,27],[4,30]];const [x,y]=coords[pieces.length];pieces.push({id,x,y})}rack();board()}
$('#items').onclick=e=>{let el=e.target.closest('[data-id]');if(el)add(el.dataset.id)};$('#items').ondragstart=e=>{let el=e.target.closest('[data-id]');if(el)e.dataTransfer.setData('text/plain',el.dataset.id)};$('#filters').onclick=e=>{if(e.target.dataset.category){filter=e.target.dataset.category;limit=48;rack()}};$('#search').oninput=()=>{limit=48;rack()};
$('#board').ondragover=e=>e.preventDefault();$('#board').ondrop=e=>{e.preventDefault();let id=e.dataTransfer.getData('text/plain');if(items.some(i=>i.id===id)){add(id,false);let r=$('#board').getBoundingClientRect(),p=pieces.find(p=>p.id===id);if(!p)return;p.x=Math.max(0,Math.min(62,(e.clientX-r.left)/r.width*100-19));p.y=Math.max(7,Math.min(51,(e.clientY-r.top)/r.height*100-20));board()}};
$('#board-pieces').onclick=e=>{let id=e.target.closest('[data-remove]')?.dataset.remove;if(id){pieces=pieces.filter(p=>p.id!==id);rack();board()}};
$('#board-pieces').onpointerdown=e=>{if(e.target.closest('button'))return;const el=e.target.closest('.board-piece');if(!el)return;const p=pieces.find(p=>p.id===el.dataset.id),r=$('#board').getBoundingClientRect(),sx=e.clientX,sy=e.clientY,ox=p.x,oy=p.y;el.setPointerCapture(e.pointerId);el.style.zIndex=10;el.onpointermove=ev=>{p.x=Math.max(0,Math.min(62,ox+(ev.clientX-sx)/r.width*100));p.y=Math.max(7,Math.min(51,oy+(ev.clientY-sy)/r.height*100));el.style.left=p.x+'%';el.style.top=p.y+'%'};el.onpointerup=()=>{el.onpointermove=null;el.style.zIndex=''}};
$('#board-pieces').onkeydown=e=>{const p=pieces.find(p=>p.id===e.target.dataset.id);if(!p)return;const dirs={ArrowLeft:[-2,0],ArrowRight:[2,0],ArrowUp:[0,-2],ArrowDown:[0,2]};if(dirs[e.key]){e.preventDefault();p.x=Math.max(0,Math.min(62,p.x+dirs[e.key][0]));p.y=Math.max(7,Math.min(51,p.y+dirs[e.key][1]));e.target.style.left=p.x+'%';e.target.style.top=p.y+'%'}};
function reset(){pieces=[];editing=null;$('#look-name').value='';$('#notes').value='';$('#air-date').value='';rack();board()}
$('#clear').onclick=()=>{pieces=[];rack();board()};
$('#talent').onchange=()=>{
  const talent=$('#talent').value.trim();
  $('.talent-portrait').textContent=talent?talent.split(/\s+/).slice(0,2).map(s=>s[0]).join('').toUpperCase():'–';
  updateLookLink();rack();
};
$('#save').onclick=async()=>{if(!$('#talent').value.trim()){toast('Enter a talent name first.');return}if(!pieces.length){toast('Add at least one clothing piece to save a look.');return}let name=$('#look-name').value.trim();if(!name){$('#look-name').focus();toast('Give your look a name first.');return}let look={id:editing||'look-'+Date.now(),name,talent:$('#talent').value.trim(),date:$('#air-date').value,notes:$('#notes').value.trim(),pieces:pieces.map(p=>({...p}))};let next=editing?looks.map(l=>l.id===editing?look:l):[look,...looks];if(await writeRecord('studio-looks',next,look)){looks=next;refreshPeople();editing=look.id;$('#look-count').textContent=looks.length;toast('Look saved. Find it in Saved looks.')}};
function dateText(s){return s?new Date(s+'T12:00:00').toLocaleDateString(undefined,{month:'short',day:'numeric',year:'numeric'}):'Air date not set'}
let looksFor='';
function personLooks(name){
  return looks.filter(l=>cleanName(l.talent)===cleanName(name));
}
function updateLookLink(){
  const name=$('#talent').value.trim();
  $('#person-looks').disabled=!name;
  $('#personal').disabled=!name;
  $('#person-looks').textContent='Saved looks ('+personLooks(name).length+')';
}
function showPersonLooks(name){
  setView('looks',name);
  window.scrollTo(0,0);
}
$('#person-looks').onclick=()=>showPersonLooks($('#talent').value.trim());
$('#back-talent').onclick=()=>{
  const name=looksFor;
  setView('talent');
  const link=[...document.querySelectorAll('[data-looks]')].find(b=>cleanName(b.dataset.looks)===cleanName(name));
  if(link)link.focus();
  else window.scrollTo(0,0);
};
function openLook(id){
  const look=looks.find(l=>l.id===id);
  if(!look)return;
  editing=id;
  pieces=look.pieces.map(p=>({...p}));
  $('#look-name').value=look.name;
  $('#notes').value=look.notes;
  $('#air-date').value=look.date;
  applyQuery({scope:'person',talent:look.talent});
  setView('builder');
  rack();board();
  $('#outfit').scrollIntoView({block:'start'});
}
function saved(){
  const list=view==='schedule' ? looks.filter(l=>l.date).sort((a,b)=>a.date.localeCompare(b.date)) : looksFor?personLooks(looksFor):looks;
  $('#back-talent').hidden=!looksFor;
  if(looksFor){
    $('#page-heading').textContent=looksFor+' · Saved looks';
    $('#page-description').textContent='Open a look to style it or build a new one for '+looksFor+'.';
  }
  $('#saved-description').textContent=looksFor?list.length+' saved '+(list.length===1?'look':'looks'):view==='schedule'?'Your saved looks, arranged by air date.':'Your team’s looks, ready for their next moment.';
  $('#saved-grid').innerHTML=list.length?list.map(l=>`<article class="saved-card"><div class="mini-board">${l.pieces.map(p=>items.find(i=>i.id===p.id)).filter(Boolean).map(i=>`<img src="${art(i)}" alt="${esc(i.name)}">`).join('')}</div><h3>${esc(l.name)}</h3><p>${esc(l.talent)}<br>${dateText(l.date)}</p>${l.notes?`<p>${esc(l.notes)}</p>`:''}<div class="actions"><button class="text-button" data-edit="${esc(l.id)}">Open look</button><button class="text-button" data-delete="${esc(l.id)}">Delete</button></div></article>`).join(''):`<div class="empty-saved"><h2>${view==='schedule'?'A little planning goes a long way.':'Your next great look belongs here.'}</h2><p>${view==='schedule'?'Save a look with an air date to start planning.':'Build a look and save it to start your collection.'}</p></div>`}
function setView(v,person=''){looksFor=person;view=v;$('#builder-view').hidden=v!=='builder';$('#saved-view').hidden=!['looks','schedule'].includes(v);$('#catalog-view').hidden=v!=='catalog';$('#talent-view').hidden=v!=='talent';document.querySelectorAll('.nav').forEach(el=>el.classList.toggle('active',el.dataset.view===v));$('#breadcrumb').textContent={builder:'Inventory',talent:'Talent',catalog:'Catalog',looks:'Saved looks',schedule:'Air-date planner'}[v];$('#page-heading').textContent={builder:'Inventory',talent:'Talent',catalog:'Catalog',looks:'Looks worth keeping.',schedule:'Ready for the rundown.'}[v];$('#page-description').textContent={catalog:'Manage the options used in inventory. Select an entry to find matching pieces.',talent:'Create a profile or find a wardrobe by name, city or studio.',builder:'Search the wardrobe and select pieces to build a look.',looks:'A considered collection for every talent and every appearance.',schedule:'Give every on-air moment a look of its own.'}[v];if(v==='catalog')showCatalog();else if(v==='talent')refreshPeople();else if(v!=='builder')saved()}
document.querySelector('nav').onclick=e=>{let b=e.target.closest('[data-view]');if(b)setView(b.dataset.view)};$('#new-look').onclick=()=>{
  if(looksFor){
    $('#talent').value=looksFor;
    $('#talent').onchange();
    clearQuery();
  }
  reset();setView('builder');window.scrollTo(0,0);
};
$('#saved-grid').onclick=async e=>{
  let id=e.target.dataset.edit;
  if(id)return openLook(id);
  id=e.target.dataset.delete;if(id&&confirm('Delete this saved look?')){const next=looks.filter(l=>l.id!==id);if(await writeRecord('studio-looks',next,{id},true)){looks=next;refreshPeople();if(editing===id)editing=null;$('#look-count').textContent=looks.length;saved();toast('Look deleted.')}}};
setupInventory();setupDirectory();
$('#look-count').textContent=looks.length;rack();board();


async function writeRecord(key, list, record, remove=false) {
  if (!cloud) {
    toast('Firebase is not connected. Reload to reconnect before saving.');
    return false;
  }
  const button = key==='studio-custom-items' ? $('#item-form button[type=submit]') : $('#save');
  button.disabled = true;
  if(key==='studio-custom-items')$('#another').disabled=true;
  try {
    await cloud.write(key,record,remove);
    return true;
  } catch {
    const message = 'Could not save to Firebase. Check your connection and access.';
    if ($('#item-dialog').open) $('#form-error').textContent=message;
    else toast(message);
    return false;
  } finally { button.disabled=false;if(key==='studio-custom-items')$('#another').disabled=false; }
}
