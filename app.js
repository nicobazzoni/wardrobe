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
let activePiece = null;
const pieceScale = $('#piece-scale');
const clip = (n, min, max) => Math.min(max, Math.max(min, n));

function layoutPiece(piece, x = piece.x, y = piece.y) {
  // Keep the whole piece between the board heading and footer at any scale.
  const scale = clip(Number(piece.scale) || 100, 25, 180);
  const width = 38 * scale / 100;
  const height = 45 * scale / 100;
  const left = clip(Number(x) || 0, 0, 100 - width);
  const top = clip(Number(y) || 0, 7, 96 - height);
  return { left, top, width, height, scale };
}

function pieceStyle(box) {
  return `left:${box.left}%;top:${box.top}%;width:${box.width}%;height:${box.height}%`;
}

function lookPreview(look) {
  return look.pieces.map(piece => {
    const item = items.find(i => i.id === piece.id);
    if (!item) return '';
    return `<img src="${art(item)}" alt="${esc(item.name)}" style="${pieceStyle(layoutPiece(piece))}">`;
  }).join('');
}

function positionPiece(piece, element, x, y) {
  const box = layoutPiece(piece, x, y);
  piece.x = box.left;
  piece.y = box.top;
  element.style.cssText = pieceStyle(box);
}

function selectBoardPiece(id) {
  const selected = pieces.find(p => p.id === id) || pieces[pieces.length - 1];
  activePiece = selected?.id;
  $('#size-tools').hidden = !selected;
  if (!selected) return;
  $('#size-piece').value = selected.id;
  const { scale } = layoutPiece(selected);
  pieceScale.value = scale;
  $('#size-value').textContent = scale + '%';
  $('#shrink').disabled = scale <= 25;
  $('#grow').disabled = scale >= 180;
  for (const el of document.querySelectorAll('.board-piece')) {
    el.classList.toggle('active-piece', el.dataset.id === selected.id);
  }
}

function resizePiece(value) {
  const piece = pieces.find(p => p.id === activePiece);
  const el = $('.board-piece.active-piece');
  if (!piece || !el) return;
  const before = layoutPiece(piece);
  piece.scale = clip(value, 25, 180);
  const after = layoutPiece(piece);
  positionPiece(piece, el,
    before.left + (before.width - after.width) / 2,
    before.top + (before.height - after.height) / 2);
  selectBoardPiece(piece.id);
}

$('#size-piece').onchange = event => selectBoardPiece(event.target.value);
pieceScale.oninput = () => resizePiece(pieceScale.valueAsNumber);
$('#shrink').onclick = () => resizePiece(pieceScale.valueAsNumber - 10);
$('#grow').onclick = () => resizePiece(pieceScale.valueAsNumber + 10);

function board() {
  const count = selectedInventory().length;
  document.querySelectorAll('.delete-selected').forEach(button => {
    button.hidden = !count;
    button.textContent = 'Move to Trash (' + count + ')';
  });
  $('#jump').textContent = 'View board · ' + pieces.length;
  $('#jump').hidden = !pieces.length;
  $('#empty-board').hidden = pieces.length > 0;
  $('#piece-count').textContent = pieces.length + (pieces.length === 1 ? ' piece' : ' pieces') + ' selected';
  const options = [];
  $('#board-pieces').innerHTML = pieces.map(piece => {
    const item = items.find(i => i.id === piece.id);
    if (!item) return '';
    options.push(new Option(item.name, item.id));
    return `<div class="board-piece" data-id="${esc(piece.id)}"
      style="${pieceStyle(layoutPiece(piece))}" tabindex="0" role="group"
      aria-label="${esc(item.name)}. Use arrow keys to move.">
      <img src="${art(item)}" alt="${esc(item.name)}">
      <button class="remove-piece" data-remove="${esc(piece.id)}" title="Remove from board" aria-label="Remove ${esc(item.name)} from board">×</button>
    </div>`;
  }).join('');
  $('#size-piece').replaceChildren(...options);
  selectBoardPiece(activePiece);
}

function add(id, toggle = true) {
  if (!items.some(i => i.id === id && !i.deletedAt)) return;
  if (pieces.some(p => p.id === id)) {
    if (!toggle) return;
    pieces = pieces.filter(p => p.id !== id);
  } else {
    if (pieces.length >= 6) return toast('Keep your board focused: up to six pieces per look.');
    const positions = [[9, 14], [50, 12], [12, 47], [52, 49], [30, 27], [4, 30]];
    const [x, y] = positions[pieces.length];
    activePiece = id;
    pieces.push({ id, x, y, scale: 100 });
  }
  rack();
  board();
}

$('#items').onclick=e=>{let el=e.target.closest('[data-id]');if(el)add(el.dataset.id)};$('#items').ondragstart=e=>{let el=e.target.closest('[data-id]');if(el)e.dataTransfer.setData('text/plain',el.dataset.id)};$('#filters').onclick=e=>{if(e.target.dataset.category){filter=e.target.dataset.category;limit=48;rack()}};$('#search').oninput=()=>{limit=48;rack()};
$('#board').ondragover = event => event.preventDefault();
$('#board').ondrop = event => {
  event.preventDefault();
  const id = event.dataTransfer.getData('text/plain');
  add(id, false);
  const piece = pieces.find(p => p.id === id);
  if (!piece) return;
  selectBoardPiece(id);
  const rect = $('#board').getBoundingClientRect();
  const box = layoutPiece(piece);
  positionPiece(piece, $('.board-piece.active-piece'),
    (event.clientX - rect.left) / rect.width * 100 - box.width / 2,
    (event.clientY - rect.top) / rect.height * 100 - box.height / 2);
};

const boardPieces = $('#board-pieces');
boardPieces.onclick = event => {
  const id = event.target.closest('[data-remove]')?.dataset.remove;
  if (!id) return;
  pieces = pieces.filter(p => p.id !== id);
  rack();
  board();
};
boardPieces.onfocusin = event => {
  const el = event.target.closest('.board-piece');
  if (el) selectBoardPiece(el.dataset.id);
};
boardPieces.onpointerdown = event => {
  if (event.target.closest('button')) return;
  const el = event.target.closest('.board-piece');
  if (!el) return;
  selectBoardPiece(el.dataset.id);
  const piece = pieces.find(p => p.id === activePiece);
  const rect = $('#board').getBoundingClientRect();
  const start = layoutPiece(piece);
  el.setPointerCapture(event.pointerId);
  el.onpointermove = move => {
    positionPiece(piece, el,
      start.left + (move.clientX - event.clientX) / rect.width * 100,
      start.top + (move.clientY - event.clientY) / rect.height * 100);
  };
  el.onlostpointercapture = () => { el.onpointermove = null; };
};
boardPieces.onkeydown = event => {
  const piece = pieces.find(p => p.id === event.target.dataset.id);
  if (!piece) return;
  const directions = { ArrowLeft: [-2, 0], ArrowRight: [2, 0], ArrowUp: [0, -2], ArrowDown: [0, 2] };
  const step = directions[event.key];
  if (!step) return;
  event.preventDefault();
  positionPiece(piece, event.target, piece.x + step[0], piece.y + step[1]);
};
function reset(){pieces=[];editing=null;$('#look-name').value='';$('#notes').value='';$('#air-date').value='';rack();board()}
$('#clear').onclick=()=>{pieces=[];rack();board()};
$('#talent').onchange=()=>{
  const talent=$('#talent').value.trim();
  $('.talent-portrait').textContent=talent?talent.split(/\s+/).slice(0,2).map(s=>s[0]).join('').toUpperCase():'–';
  syncLookTalent();
  updateLookLink();rack();
};
const lookTalent = $('#look-talent');
const newTalent = $('#new-look-talent');

function syncLookTalent() {
  const name = $('#talent').value.trim();
  const names = Array.from($('#people').options, option => option.value);
  const matched = names.find(n => cleanName(n) === cleanName(name));
  if (name && !matched) names.push(name);
  const create = new Option('+ Add new talent', '');
  create.dataset.create = 'true';
  lookTalent.replaceChildren(
    new Option('Choose talent', ''),
    ...names.map(n => new Option(n, n)),
    create
  );
  lookTalent.value = matched || name;
  $('#new-talent-row').hidden = true;
  newTalent.value = '';
}

lookTalent.onchange = () => {
  const creating = Boolean(lookTalent.selectedOptions[0]?.dataset.create);
  $('#talent').value = lookTalent.value;
  $('#talent').onchange();
  if (creating) {
    lookTalent.selectedIndex = lookTalent.options.length - 1;
    $('#new-talent-row').hidden = false;
    newTalent.focus();
  }
};
newTalent.oninput = () => {
  $('#talent').value = newTalent.value;
  updateLookLink();
};

$('#save').onclick = async () => {
  const talent = $('#talent').value.trim();
  if (!talent) {
    const field = $('#new-talent-row').hidden ? lookTalent : newTalent;
    field.focus();
    field.scrollIntoView({ block: 'center' });
    field.setCustomValidity('Choose or add talent for this look.');
    field.reportValidity();
    return;
  }
  if (!pieces.length) return toast('Add at least one clothing piece to save a look.');
  const name = $('#look-name').value.trim();
  if (!name) {
    $('#look-name').focus();
    return toast('Give your look a name first.');
  }

  const original = looks.find(l => l.id === editing);
  const copy = original && cleanName(original.talent) !== cleanName(talent);
  if (copy && !confirm('Save this as a new look for ' + talent + '? The original look will stay with ' + original.talent + '.')) return;
  const look = {
    id: original && !copy ? editing : 'look-' + Date.now(),
    name, talent,
    date: $('#air-date').value,
    notes: $('#notes').value.trim(),
    pieces: pieces.map(p => ({ ...p }))
  };
  const next = original && !copy ? looks.map(l => l.id === editing ? look : l) : [look, ...looks];
  if (await writeRecord('studio-looks', next, look)) {
    looks = next;
    editing = look.id;
    refreshPeople();
    $('#talent').onchange();
    $('#look-count').textContent = looks.length;
    toast('Look saved for ' + talent + '.');
  }
};
function dateText(s){return s?new Date(s+'T12:00:00').toLocaleDateString(undefined,{month:'short',day:'numeric',year:'numeric'}):'Air date not set'}
let looksFor='';
function personLooks(name){
  return looks.filter(l=>cleanName(l.talent)===cleanName(name));
}
function updateLookLink(){
  lookTalent.setCustomValidity('');
  newTalent.setCustomValidity('');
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
  $('#saved-grid').innerHTML=list.length?list.map(l=>`<article class="saved-card"><div class="mini-board">${lookPreview(l)}</div><h3>${esc(l.name)}</h3><p>${esc(l.talent)}<br>${dateText(l.date)}</p>${l.notes?`<p>${esc(l.notes)}</p>`:''}<div class="actions"><button class="text-button" data-edit="${esc(l.id)}">Open look</button><button class="text-button" data-delete="${esc(l.id)}">Delete</button></div></article>`).join(''):`<div class="empty-saved"><h2>${view==='schedule'?'A little planning goes a long way.':'Your next great look belongs here.'}</h2><p>${view==='schedule'?'Save a look with an air date to start planning.':'Build a look and save it to start your collection.'}</p></div>`}
function setView(v,person=''){looksFor=person;view=v;$('#builder-view').hidden=v!=='builder';$('#saved-view').hidden=!['looks','schedule'].includes(v);$('#catalog-view').hidden=v!=='catalog';$('#talent-view').hidden=v!=='talent';document.querySelectorAll('.nav').forEach(el=>el.classList.toggle('active',el.dataset.view===v));$('#breadcrumb').textContent={builder:'Inventory',talent:'Talent',catalog:'Catalog',looks:'Saved looks',schedule:'Air-date planner'}[v];$('#page-heading').textContent={builder:'Inventory',talent:'Talent',catalog:'Catalog',looks:'Looks worth keeping.',schedule:'Ready for the rundown.'}[v];$('#page-description').textContent={catalog:'Manage the options used in inventory. Select an entry to find matching pieces.',talent:'Create a profile or find a wardrobe by name, city or studio.',builder:'Search the wardrobe and select pieces to build a look.',looks:'A considered collection for every talent and every appearance.',schedule:'Give every on-air moment a look of its own.'}[v];if(v==='catalog')showCatalog();else if(v==='talent')refreshPeople();else if(v!=='builder')saved()}
document.querySelector('nav').onclick=e=>{let b=e.target.closest('[data-view]');if(b)setView(b.dataset.view)};$('#new-look').onclick=()=>{
  if(looksFor){
    applyQuery({scope:'person',talent:looksFor});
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
