const cleanName = value => (value||'').trim().toLowerCase();
const ownerOf = item => item.owner || 'Unconfirmed';
const placeOf = item => item.place || 'Unconfirmed';

function renderTalent(){
  const query=cleanName($('#find-talent').value);
  const people=new Map(Array.from($('#people').options,o=>[cleanName(o.value),{name:o.value,locations:new Set(),count:0,outfits:[]}]));
  for(const profile of records.person.values()){
    const person=people.get(cleanName(profile.name));
    if(person && profile.city)person.locations.add(profile.city);
  }
  for(const item of items){
    const person=people.get(cleanName(item.person));
    if(!person||item.deletedAt)continue;
    person.count++;
    if(item.site)person.locations.add(item.site);
  }
  for(const look of looks){
    const person=people.get(cleanName(look.talent));
    if(person)person.outfits.push(look);
  }
  const results=[...people.values()].filter(p=>cleanName([p.name,...p.locations].join(' ')).includes(query));
  $('#talent-total').textContent=results.length+(results.length===1?' person':' people');
  $('#directory').innerHTML=results.map(({name,locations,count,outfits})=>{
    const profile=records.person.get(optionId(name));
    const initials=name.split(/\s+/).slice(0,2).map(word=>word[0]).join('').toUpperCase();
    return `<article class="person-card">
      <div class="person-header"><span class="talent-portrait">${esc(initials)}</span>
      <div><h2>${esc(name)}</h2><small>${esc([...locations].join(' · ')||'No location recorded')}</small></div></div>
      <p>${count} ${count===1?'piece':'pieces'} &nbsp; · &nbsp; <button class="look-link" data-looks="${esc(name)}">${outfits.length} saved ${outfits.length===1?'look':'looks'} →</button></p>
      ${outfits.length?`<div class="look-previews">${outfits.slice(0,3).map(look=>`<button data-open-look="${esc(look.id)}">
        <span class="preview-art">${look.pieces.map(p=>items.find(i=>i.id===p.id)).filter(Boolean).slice(0,3).map(i=>`<img src="${art(i)}" alt="">`).join('')}</span>
        <span>${esc(look.name)}<small>${esc(dateText(look.date))}</small></span><span>→</span></button>`).join('')}</div>`:''}
      ${profile?`<button class="text-button profile-edit" data-profile="${esc(profile.id)}">Edit profile</button><button class="delete-record" data-delete-record="${esc(profile.id)}" aria-label="Delete ${esc(name)}">Delete profile</button>`:''}
      <button class="button secondary" data-person="${esc(name)}">Open wardrobe <span aria-hidden="true">→</span></button>
    </article>`;
  }).join('')||'<p class="empty-saved">Use Add talent to create a profile.</p>';
}

function refreshPeople() {
  const names = [...recordNames('person'),...items.filter(i=>!i.deletedAt).map(i=>i.person)];
  const unique = new Map(names.filter(Boolean).map(n=>[cleanName(n), n]));
  $('#people').replaceChildren(...Array.from(unique.values()).sort().map(n=>new Option(n,n)));
  updateLookLink();
  if(view==='talent')renderTalent();
}

const descriptors=['subcategory','colorName','material','pattern','fit','size','description'];
const palette={Black:'#202020',White:'#ffffff',Ivory:'#fffaf0',Navy:'#203451',Blue:'#3469ae',Gray:'#888888',Grey:'#888888',Charcoal:'#393c40',Beige:'#d6c4a8',Brown:'#764c36',Camel:'#bc8654',Red:'#bd2032',Burgundy:'#782139',Pink:'#efadbb',Orange:'#ea812c',Yellow:'#eac547',Green:'#39734b',Emerald:'#087f59',Olive:'#727745',Purple:'#763d93',Teal:'#007d80'};
function rack() {
  const result=browseItems();
  const toggle=$('#original-photos');
  const originals=toggle.getAttribute('aria-pressed')==='true';
  toggle.hidden=!items.some(i=>i.cutout);
  toggle.textContent=originals?'Show cutouts':'Show originals';
  $('#items').innerHTML=result.map(i=>{
    const selected=pieces.some(p=>p.id===i.id);
    const price=i.price ? Number(i.price).toLocaleString('en-US',{style:'currency',currency:'USD'}) : '';
    const owner=({Talent:'Talent-owned',Studio:'Studio-owned'})[ownerOf(i)];
    const removed=Boolean(i.deletedAt);
    return `<article class="inventory-card">
    <button class="item ${selected?'selected':''}" data-id="${esc(i.id)}" aria-label="${selected?'Remove':'Add'} ${esc(i.name)}" ${removed?'disabled':'draggable="true"'}>
    <span class="item-image"><img loading="lazy" src="${art(i,originals)}" alt="${esc(i.name)}"><span class="add-badge">${selected?'✓':'＋'}</span>
    <span class="place">${esc(placeOf(i)==='Unconfirmed'?'Location unknown':placeOf(i))}</span></span>
    <span class="item-title">${esc(i.name)}</span>
    <span class="item-meta">${esc([i.brand,price].filter(Boolean).join(' · '))}</span>
    <span class="piece-details">${esc([i.colorName==='Custom'?'':i.colorName,i.subcategory,i.material,i.size&&'Size '+i.size].filter(Boolean).join(' · '))}</span>
    <span class="custody">${esc([i.person,owner,i.site].filter(Boolean).join(' · '))}</span>
    </button>
    ${removed?'':`<button class="assign-piece" data-assign="${esc(i.id)}" aria-label="Assign talent to ${esc(i.name)}">${i.person?'Change talent':'＋ Assign talent'}</button>`}
    ${!removed&&i.photo?`<button class="clean-photo" data-clean="${esc(i.id)}">${i.cutoutPath?'✓ Edit cutout':'✧ Cleanse photo'}</button>`:''}
    <div class="card-actions">
    ${removed?'':`<button class="edit-piece" data-edit-piece="${esc(i.id)}" aria-label="Edit ${esc(i.name)}">${i.photoPath||i.photo?'Edit':'Edit / Add photo'}</button>`}
    <button class="trash-action" data-trash="${esc(i.id)}" aria-label="${removed?'Restore':'Delete'} ${esc(i.name)}">${removed?'Restore':'Delete'}</button>
    ${removed?`<button class="delete-record" data-purge="${esc(i.id)}" aria-label="Delete ${esc(i.name)} forever">Delete forever</button>`:''}</div>
    </article>`;
  }).join('')||'<p class="empty-saved">No matching pieces. Try another filter.</p>';
}

function needsTalent(owner,place){
  return owner==='Talent'||['Home','Office'].includes(place);
}

function openAssignment(id){
  const item=items.find(i=>i.id===id&&!i.deletedAt);
  if(!item||!cloud)return;
  const modal=$('#assignment'),input=$('#assign-person'),form=$('#assign-form');
  const required=needsTalent(ownerOf(item),placeOf(item));
  $('#assign-piece').textContent=item.name;
  $('#assign-error').textContent='';
  $('#unassign').hidden=required||!item.person;
  $('#assign-help').textContent=required
    ? 'A talent name is required for talent-owned or off-site pieces. Use Edit to change ownership or location.'
    : 'Entering a new name creates a talent profile.';
  input.value=item.person||'';
  $('#cancel-assign').onclick=()=>modal.close();
  async function save(person){
    const updated={...item,person};
    form.inert=true;
    modal.oncancel=e=>e.preventDefault();
    try{
      await cloud.write('studio-custom-items',updated);
      Object.assign(item,updated);
      refreshPeople();rack();modal.close();
      toast(person?'Assigned to '+person+'.':'Assignment removed.');
    }catch{
      $('#assign-error').textContent='Could not save the assignment. Please retry.';
    }finally{
      form.inert=false;
      modal.oncancel=null;
    }
  }
  form.onsubmit=e=>{
    e.preventDefault();
    const name=input.value.trim();
    if(!name){input.value='';input.reportValidity();return}
    save(records.person.get(optionId(name))?.name||name);
  };
  $('#unassign').onclick=()=>{if(!required)save('')};
  modal.showModal();
  input.select();
}

function setupInventory(){
  const form=$('#item-form'), fields=form.elements, dialog=$('#item-dialog');
  let current;
  $('#colorName-options').replaceChildren(...Object.keys(palette).map(name=>new Option(name,name)));
  fields.colorName.oninput=()=>{
    const match=Object.keys(palette).find(name=>cleanName(name)===cleanName(fields.colorName.value));
    if(match) fields.color.value=palette[match];
  };
  $('#find-talent').oninput=renderTalent;
  $('#directory').onclick=e=>{
    const link=e.target.closest('[data-looks]');
    if(link)return showPersonLooks(link.dataset.looks);
    const preview=e.target.closest('[data-open-look]');
    if(preview)return openLook(preview.dataset.openLook);
    const button=e.target.closest('[data-person]');
    if(!button)return;
    const name=button.dataset.person;
    if(editing && cleanName(name)!==cleanName($('#talent').value)){
      if(!confirm('Start a new look for '+name+'? Unsaved edits to the current look will be lost.'))return;
      reset();
    }
    setView('builder');
    applyQuery({scope:'person',talent:name});
    window.scrollTo(0,0);
  };
  setupBrowse();
  refreshPeople();
  for(const id of ['#ownership','#location','#scope']) $(id).onchange=rack;
  $('#talent').oninput=event=>{
    updateLookLink();
    applyQuery(event.target.value.trim()?{scope:'person'}:{});
  };
  $('#talent').onfocus=e=>e.target.select();
  function requirePerson(){
    fields.person.required=needsTalent(fields.owner.value,fields.place.value);
  }
  fields.owner.onchange=fields.place.onchange=requirePerson;
  function open(item){
    current=item;
    form.reset();
    $('#another').hidden=!!item;
    if(!item && filter!=='All pieces') fields.category.value=filter;
    if(!item){
      for(const key of Object.keys(facets)){
        const value=$('#facet-'+key).value;
        if(value)fields.namedItem(key).value=value;
      }
      fields.colorName.oninput();
    }
    $('#form-error').textContent='';
    $('#item-dialog h2').textContent=item?'Edit piece':'Add to the rack';
    form.querySelector('[type=submit]').textContent=item?'Save changes':'Add piece';
    if(item){
      for(const key of ['name','color','brand','category','person','site','sku','price',...descriptors]) fields.namedItem(key).value=item[key]??'';
      if(item.colorName==='Custom') fields.colorName.value='';
      fields.owner.value=ownerOf(item);
      fields.place.value=placeOf(item);
    } else if($('#scope').value==='person'){
      fields.person.value=$('#talent').value;
      // The stylist selects ownership independently of the wardrobe.
    }
    refreshOptions();
    requirePerson();
    dialog.showModal();
    dialog.scrollTop=0;
  }
  $('#add-item').onclick=()=>open(null);
  $('#close-dialog').onclick=()=>dialog.close();
  $('#items').addEventListener('click',e=>{
    if(e.target.dataset.assign)openAssignment(e.target.dataset.assign);
    const id=e.target.dataset.editPiece;
    if(id) open(items.find(i=>i.id===id));
    if(e.target.dataset.trash) toggleTrash(e.target);
    if(e.target.dataset.purge) purgePiece(e.target);
  });
  form.onsubmit=async e=>{
    e.preventDefault();
    const data=Object.fromEntries(new FormData(form));
    const file=data.photo;
    delete data.photo;
    for(const key in data) data[key]=data[key].trim();
    const error=text=>{ $('#form-error').textContent=text;$('#form-error').scrollIntoView({block:'center'}); };
    if(!data.category || cleanName(data.category)==='all pieces')return error('Enter a category name.');
    normalizePiece(data);
    data.category=allCategories().find(c=>cleanName(c)===cleanName(data.category))||data.category;
    if(!data.name) return fields.namedItem('name').focus();
    if(fields.person.required&&!data.person) return fields.person.focus();
    if(data.sku && items.some(i=>i!==current&&cleanName(i.sku)===cleanName(data.sku))) return error('That inventory ID is already in use.');
    if(file.size>1000000 || (file.size&&!['image/jpeg','image/png','image/webp'].includes(file.type))) return error('Choose a JPG, PNG or WebP under 1 MB.');
    const original=current;
    const item={...original,id:original?.id||'custom-'+Date.now(),...data,photo:original?.photo||null};
    if(file.size){
      try{
        item.photo=await new Promise((resolve,reject)=>{
          const reader=new FileReader();
          reader.onload=()=>resolve(reader.result);
          reader.onerror=reject;
          reader.readAsDataURL(file);
        });
      }catch{return error('Could not read this photo.');}
    }
    const next=original?items.map(i=>i===original?item:i):[...items,item];
    const clean=file.size && (!item.photoPath || original?.photo!==item.photo);
    const button=e.submitter||form.querySelector('.primary'),label=button.textContent;
    let warning='';
    dialog.inert=true;
    dialog.oncancel=event=>event.preventDefault();
    try{
      if(clean)button.textContent='Saving and cleaning photo…';
      const prepared=clean && tryCutout(item);
      if(!await writeRecord('studio-custom-items',next,item)) return;
      items=next;
      if(clean){
        try{
          const result=await prepared;
          if(!result)throw Error('Cleanup unavailable');
          await cloud.setCutout(item,result.blob,result.mask);
          $('#original-photos').setAttribute('aria-pressed','false');
        }catch{warning='Original saved. Use Cleanse photo to retry.'}
      }
    }finally{
      button.textContent=label;
      dialog.inert=false;
      dialog.oncancel=null;
    }
    if(!original){
      if(!matchesItem(item))clearQuery();
      $('#order').value='new';
    }
    refreshPeople();rack();board();
    if(view==='catalog')showCatalog();else if(view==='looks'||view==='schedule')saved();
    if(e.submitter?.id==='another'){
      open(null);
      if(warning)$('#form-error').textContent=warning;
      for(const key of ['owner','place','person','site','brand','category'])fields.namedItem(key).value=item[key];
      requirePerson();
      $('#piece-name').focus();
      $('#item-dialog h2').textContent='Saved · Add another piece';
      return;
    }
    dialog.close();
    toast(warning||(original?'Piece updated.':'Piece added to your clothing rack.'));
  };
}
