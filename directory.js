const groups={
  person:'talent', category:'categories', subcategory:'subcategories', brand:'brands',
  colorName:'colors', material:'materials', pattern:'patterns', fit:'fits', size:'sizes', site:'locations'
};
const idField=key=>({person:'talentId',colorName:'colorId',site:'locationId'})[key]||key+'Id';
const records=Object.fromEntries(Object.keys(groups).map(key=>[key,new Map()]));
const sortedRecords=key=>[...records[key].values()].sort((a,b)=>a.name.localeCompare(b.name,undefined,{numeric:true}));
const recordNames=key=>sortedRecords(key).map(r=>r.name);
const optionId=(name,parent='')=>{
  const bytes=new TextEncoder().encode(cleanName(name).normalize('NFC'));
  return parent+'-'+btoa(String.fromCharCode(...bytes)).replaceAll('/','_').replaceAll('+','-').replaceAll('=','');
};
function installDirectory(db,store,collection){
  const ref=(key,id)=>db.doc(collection(groups[key]),id);
  function stage(pending,key,value,parentId=''){
    const name=value?.trim();
    if(!name)return null;
    const id=optionId(name,parentId);
    const path=groups[key]+'/'+id;
    if(records[key].has(id))return records[key].get(id);
    if(!pending.has(path))pending.set(path,{key,id,name,...(parentId?{parentId}:{})});
    return pending.get(path);
  }
  function link(pending,record,look){
    const patch={};
    for(const key of look?['person']:Object.keys(groups)){
      const name=record[look?'talent':key];
      const row=stage(pending,key,name,key==='subcategory'?patch.categoryId:'');
      patch[idField(key)]=row?.id||null;
    }
    return patch;
  }
  async function flush(pending){
    const rows=[...pending.values()];
    for(let n=0;n<rows.length;n+=400){
      const batch=db.writeBatch(store);
      const chunk=rows.slice(n,n+400);
      for(const {key,id,...data} of chunk)batch.set(ref(key,id),data,{merge:true});
      await batch.commit();
      for(const {key,...row} of chunk)records[key].set(row.id,row);
    }
  }
  async function initialize(garments,outfits){
    await Promise.all(Object.keys(groups).map(async key=>{
      const snapshot=await db.getDocsFromServer(collection(groups[key]));
      for(const doc of snapshot.docs)records[key].set(doc.id,{id:doc.id,...doc.data()});
    }));
    const pending=new Map(),updates=[];
    if(!records.category.size){

      for(const key of ['colorName','material','pattern','fit']){
        for(const opt of $('#'+key+'-options').options)stage(pending,key,opt.value);
      }
    }
    // Retain previous directory documents for older clients, but show the team's names.
    const previousParents=new Map();
    for(const [id,entry] of records.category){
      if(previousCategories.has(cleanName(entry.name))){
        previousParents.set(id,entry.name);
        records.category.delete(id);
      }
    }
    for(const name of categories.slice(1))stage(pending,'category',name);
    for(const [id,entry] of records.subcategory){
      const previous=previousParents.get(entry.parentId);
      if(!previous)continue;
      const parent=teamCategory(previous,entry.name);
      stage(pending,'subcategory',entry.name,optionId(parent));
      records.subcategory.delete(id);
    }
    for(const [list,group] of [[garments,'pieces'],[outfits,'looks']]){
      for(const record of list){
        const before=record.category;
        if(group==='pieces')normalizePiece(record);
        const patch=link(pending,record,group==='looks');
        if(group==='pieces'&&before!==record.category){
          patch.originalCategory=before;
          patch.category=record.category;
          if(record.subcategory)patch.subcategory=record.subcategory;
        }
        if(Object.keys(patch).some(k=>patch[k]!==record[k])){
          updates.push([db.doc(collection(group),record.id),patch]);
          Object.assign(record,patch);
        }
      }
    }
    await flush(pending);
    for(let n=0;n<updates.length;n+=400){
      const batch=db.writeBatch(store);
      for(const [doc,patch] of updates.slice(n,n+400))batch.update(doc,patch);
      await batch.commit();
    }
  }
  async function connect(record,look){
    if(!look)normalizePiece(record);
    const pending=new Map();
    const patch=link(pending,record,look);
    await flush(pending);
    Object.assign(record,patch);
    refreshOptions();
  }
  async function save(key,data,original){
    const id=optionId(data.name,data.parentId);
    const target=ref(key,id);
    const renaming=key==='person'&&original&&original.name!==data.name;
    const links=[];
    if(renaming){
      for(const [group,field] of [['pieces','person'],['looks','talent']]){
        const result=await db.getDocsFromServer(db.query(collection(group),db.where('talentId','==',original.id)));
        for(const doc of result.docs)links.push({ref:doc.ref,field});
      }
    }
    await db.runTransaction(store,async tx=>{
      const current=await tx.get(target);
      if(current.exists()&&original?.id!==id)throw Error('This name already exists.');
      if(original){
        const old=original.id===id?current:await tx.get(ref(key,original.id));
        if(!old.exists()||old.data().name!==original.name)throw Error('Profile changed. Reload and try again.');
        const snapshots=await Promise.all(links.map(link=>tx.get(link.ref)));
        snapshots.forEach((snap,index)=>{
          if(snap.data()?.talentId===original.id){
            tx.update(snap.ref,{talentId:id,[links[index].field]:data.name});
          }
        });
        if(original.id!==id)tx.delete(old.ref);
      }
      tx.set(target,data,{merge:true});
    });
    if(original)records[key].delete(original.id);
    records[key].set(id,{id,...data});
    if(renaming)refreshRenamedTalent(original,id,data.name);
  }
  async function remove(key,id){
    const dependencies=[['pieces',idField(key)]];
    if(key==='person')dependencies.push(['looks','talentId']);
    if(key==='category')dependencies.push(['subcategories','parentId']);
    for(const [group,field] of dependencies){
      const found=await db.getDocsFromServer(db.query(collection(group),db.where(field,'==',id),db.limit(1)));
      if(!found.empty)throw Error('Still linked to '+group+'. Check Trash and reload for recent changes.');
    }
    await db.deleteDoc(ref(key,id));
    records[key].delete(id);
  }
  return {initialize,connect,save,remove};
}
function refreshOptions(){
  for(const key of ['brand','site','size','colorName','material','pattern','fit']){
    const list=$('#'+key+'-options');
    if(cloud||records[key].size)list.replaceChildren(...recordNames(key).map(name=>new Option(name,name)));
  }
  const category=$('[name=category]').value;
  const subs=sortedRecords('subcategory').filter(r=>r.parentId===optionId(category));
  $('#subtypes').replaceChildren(...subs.map(r=>new Option(r.name,r.name)));
}
function showCatalog(){
  const key=$('#catalog-kind').value;
  const query=cleanName($('#catalog-search').value);
  const counts=new Map();
  for(const item of items){
    if(item.deletedAt)continue;
    const id=item[idField(key)];
    counts.set(id,(counts.get(id)||0)+1);
  }
  const entries=sortedRecords(key).filter(r=>cleanName(r.name+' '+(records.category.get(r.parentId)?.name||'')).includes(query));
  $('#catalog-list').innerHTML=entries.map(row=>{
    const parent=records.category.get(row.parentId);
    const count=counts.get(row.id)||0;
    return `<article class="catalog-row"><button class="catalog-entry" data-option="${esc(row.id)}"><strong>${esc(row.name)}</strong>
      <small>${parent?esc(parent.name)+' · ':''}${count} ${count===1?'piece':'pieces'} →</small></button>
      ${key==='category'&&categories.includes(row.name)?'<small class="core-category">Team</small>':`<button class="delete-record" data-delete-record="${esc(row.id)}" aria-label="Delete ${esc(row.name)}">Delete</button>`}</article>`;
  }).join('')||'<p>No matching entries. Add one to make it available in inventory.</p>';
}
function setupDirectory(){
  const form=$('#record-form'),dialog=$('#record-dialog'),kind=$('#catalog-kind');
  for(const [key,label] of Object.entries({category:'Categories',subcategory:'Subcategories',brand:'Brands',colorName:'Colors',material:'Materials',pattern:'Patterns',fit:'Fits',size:'Sizes',site:'Locations'})){
    kind.add(new Option(label,key));
  }
  kind.onchange=()=>{$('#catalog-search').value='';showCatalog()};
  $('#catalog-search').oninput=showCatalog;
  $('#catalog-list').onclick=e=>{
    const button=e.target.closest('[data-option]');
    if(!button)return;
    const key=kind.value,row=records[key].get(button.dataset.option);
    const query=key==='category'?{category:row.name}:{['facet-'+key]:row.name};
    if(row.parentId)query.category=records.category.get(row.parentId).name;
    setView('builder');applyQuery(query);window.scrollTo(0,0);
  };
  for(const el of [$('#catalog-list'),$('#directory')]){
    el.addEventListener('click',e=>{
      if(e.target.dataset.deleteRecord)deleteEntry(el.id==='directory'?'person':kind.value,e.target);
    });
  }
  let key,editing;
  function open(type,row){
    key=type;editing=row;
    form.reset();
    $('#record-error').textContent='';
    const person=key==='person';
    $('#record-title').textContent=person?(editing?'Edit talent':'Add talent'):'Add '+(facets[key]||'category').toLowerCase();
    $('#record-parent-label').hidden=key!=='subcategory';
    $('#record-parent').replaceChildren(...sortedRecords('category').map(c=>new Option(c.name,c.id)));
    $('#profile-fields').hidden=!person;
    $('#record-name').readOnly=false;
    $('#record-name').maxLength=({category:50,subcategory:60,person:80,site:80,brand:50,size:30})[key]||100;
    $('#record-name').value=row?.name||'';
    $('#record-city').value=row?.city||'';
    $('#record-notes').value=row?.notes||'';
    dialog.showModal();
  }
  $('#add-talent').onclick=()=>open('person');
  $('#add-option').onclick=()=>open(kind.value);
  $('#directory').addEventListener('click',e=>{
    const id=e.target.closest('[data-profile]')?.dataset.profile;
    if(id)open('person',records.person.get(id));
  });
  $('[name=category]').addEventListener('input',refreshOptions);
  $('#cancel-record').onclick=()=>dialog.close();
  form.onsubmit=async e=>{
    e.preventDefault();
    const data={name:$('#record-name').value.trim()};
    if(!data.name||key==='category'&&cleanName(data.name)==='all pieces'){
      $('#record-error').textContent='Enter a valid name.';return;
    }
    if(key==='category')data.name=teamCategory(data.name);
    if(key==='person')Object.assign(data,{city:$('#record-city').value.trim(),notes:$('#record-notes').value.trim()});
    if(key==='subcategory')data.parentId=$('#record-parent').value;
    form.inert=true;
    dialog.oncancel=event=>event.preventDefault();
    try{
      await cloud.directory.save(key,data,editing);
      if(key==='person')$('#find-talent').value='';else $('#catalog-search').value='';
      refreshOptions();refreshPeople();rack();showCatalog();
      dialog.close();toast(data.name+' saved.');
    }catch(err){
      $('#record-error').textContent=['This name already exists.','Profile changed. Reload and try again.'].includes(err.message)?err.message:'Could not save. Check your connection and retry.';
    }finally{form.inert=false;dialog.oncancel=null}
  };
}

async function deleteEntry(key,button){
  const id=button.dataset.deleteRecord;
  const row=records[key].get(id);
  if(!row||!cloud)return;
  const linked=items.filter(i=>i[idField(key)]===id);
  const usage=[
    ...linked.map(i=>i.name+(i.deletedAt?' (Trash)':'')),
    ...(key==='person'?looks.filter(l=>l.talentId===id).map(l=>l.name):[]),
    ...(key==='category'?sortedRecords('subcategory').filter(r=>r.parentId===id).map(r=>r.name):[])
  ];
  if(usage.length)return alert('“'+row.name+'” is still used by '+usage.slice(0,5).join(', ')+(usage.length>5?' and others':'')+'. Remove those links first.');
  if(!confirm('Permanently delete “'+row.name+'”? This cannot be undone.'))return;
  button.disabled=true;
  try{
    await cloud.directory.remove(key,id);
    if(key==='person'&&cleanName($('#talent').value)===cleanName(row.name)){
      $('#talent').value='';$('#talent').onchange();
    }
    clearQuery();refreshPeople();showCatalog();toast(row.name+' deleted.');
  }catch(error){
    button.disabled=false;
    alert(error.message.startsWith('Still linked')?error.message:'Could not delete this entry. Reload and try again.');
  }
}

function refreshRenamedTalent(original,id,name){
  const matches=value=>cleanName(value)===cleanName(original.name);
  for(const [rows,field] of [[items,'person'],[looks,'talent']]){
    for(const row of rows){
      if(row.talentId===original.id||(!row.talentId&&matches(row[field]))){
        row.talentId=id;
        row[field]=name;
      }
    }
  }
  if(matches($('#talent').value)){
    $('#talent').value=name;
    $('#talent').onchange();
  }
  const facet=$('#facet-person');
  if(matches(facet.value)){
    facet.add(new Option(name,name));
    facet.value=name;
  }
  const searches=read('wardrobe-searches',[]);
  let changed=false;
  for(const search of searches){
    for(const field of ['talent','facet-person']){
      if(matches(search.query[field])){
        search.query[field]=name;
        changed=true;
      }
    }
  }
  if(changed)persist('wardrobe-searches',searches);
}
