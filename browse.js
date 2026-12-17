const facets={person:'Talent',site:'City or studio',subcategory:'Subcategory',brand:'Brand',colorName:'Color',material:'Material',pattern:'Pattern',fit:'Fit',size:'Size'};
let limit=48;
const valuesFor=key=>[...new Set([...recordNames(key),...items.map(i=>i[key]).filter(Boolean)])].sort((a,b)=>a.localeCompare(b,undefined,{numeric:true}));
const allCategories=()=>[...new Set([...categories,...valuesFor('category')])];
const queryIds=['search','scope','ownership','location',...Object.keys(facets).map(k=>'facet-'+k),'min-price','max-price'];
function getQuery(){
  const data={category:filter};
  for(const key of queryIds)data[key]=$('#'+key).value;
  if(data.scope==='person')data.talent=$('#talent').value;
  return data;
}
function applyQuery(query){
  filter=teamCategory(query.category||'All pieces');
  for(const key of queryIds){
    const el=$('#'+key),v=key==='scope'&&['custom','samples'].includes(query[key])?'':query[key]||'';
    if(v&&el.tagName==='SELECT'&&![...el.options].some(o=>o.value===v))el.add(new Option(v,v));
    el.value=v;
  }
  if(cleanName(query.category)==='shoes'&&!query['facet-subcategory'])$('#facet-subcategory').value='Shoes';
  if(query.talent){$('#talent').value=query.talent;$('#talent').onchange()}
  limit=48;
  rack();
}
function clearQuery(){applyQuery({})}
function matchesItem(i,q=getQuery()){
  if(Boolean(i.deletedAt)!==(q.scope==='trash'))return false;
  if(q.category!=='All pieces' && (i.categoryId||optionId(i.category))!==optionId(q.category))return false;
  if(q.ownership&&ownerOf(i)!==q.ownership)return false;
  if(q.location&&placeOf(i)!==q.location)return false;
  if(q.scope==='person'){
    const name=cleanName(q.talent);
    if(!name || (i.talentId!==optionId(name) && cleanName(i.person)!==name))return false;
  }
  if(q.scope==='missing'&&(i.photo||i.photoPath))return false;
  for(const key in facets){
    const value=q['facet-'+key];
    if(!value)continue;
    const id=i[idField(key)];
    if(id){
      const parent=key==='subcategory'?i.categoryId:'';
      if(id!==optionId(value,parent))return false;
    }else if(cleanName(i[key])!==cleanName(value))return false;
  }
  const min=q['min-price'],max=q['max-price'];
  if((min||max)&&(i.price==null||i.price===''||min&&+i.price<+min||max&&+i.price>+max))return false;
  const text=[i.name,i.brand,i.category,i.person,i.site,i.sku,i.price,i.originalCategory,ownerOf(i),placeOf(i),...descriptors.map(k=>i[k])].join(' ').toLowerCase();
  return cleanName(q.search).split(/\s+/).every(term=>text.includes(term));
}
function browseItems(){
  for(const key in facets){
    const el=$('#facet-'+key),current=el.value;
    const values=valuesFor(key);
    if(current&&!values.includes(current))values.push(current);
    if(el.dataset.options!==JSON.stringify(values)){
      el.replaceChildren(new Option(facets[key],''),...values.map(v=>new Option(v,v)));
      el.value=current;
      el.dataset.options=JSON.stringify(values);
    }
  }
  const cats=allCategories();
  $('#category-options').replaceChildren(...cats.slice(1).map(v=>new Option(v,v)));
  refreshOptions();
  $('#filters').innerHTML=cats.map(c=>`<button class="filter ${filter===c?'active':''}" data-category="${esc(c)}" aria-pressed="${filter===c}">${esc(c)}</button>`).join('');
  $('#open-trash').textContent=$('#scope').value==='trash'?'Back to inventory':'Trash ('+items.filter(i=>i.deletedAt).length+')';
  const q=getQuery(),order=$('#order').value;
  const personal=q.scope==='person';
  $('#personal').textContent=personal?'Show all wardrobes':'Show this wardrobe';
  $('#talent-show').textContent=personal&&q.talent?'Assigned pieces':$('#talent').value.trim()?'All wardrobes':'Choose talent';
  const active=queryIds.filter(k=>q[k]);
  const chips=active.map(k=>{
    if(k==='scope'&&personal&&q.talent)return `<button data-remove-filter="scope">Talent · ${esc(q.talent)} ×</button>`;
    const el=$('#'+k);
    const name=facets[k.slice(6)]||({'min-price':'Min $','max-price':'Max $'})[k]||'';
    return `<button data-remove-filter="${k}">${esc(name+' '+(el.selectedOptions?.[0]?.text||q[k]))} ×</button>`;
  });
  if(active.length||filter!=='All pieces')chips.push('<button id="reset-query">Clear all</button>');
  $('#chips').innerHTML=chips.join('');
  const count=active.filter(k=>k!=='search').length;
  $('#refine').textContent=count?'Filters ('+count+')':'Filters';
  const results=items.filter(i=>matchesItem(i,q));
  results.sort((a,b)=>{
    if(order==='new')return Number(b.id.split('-')[1]||0)-Number(a.id.split('-')[1]||0);
    if(order==='name'||order==='brand')return (a[order]||'').localeCompare(b[order]||'');
    if(!a.price||!b.price)return Number(!a.price)-Number(!b.price);
    return (a.price-b.price)*(order==='asc'?1:-1);
  });
  $('#item-count').textContent=results.length+(results.length===1?' piece':' pieces');
  $('#more').hidden=results.length<=limit;
  $('#more').textContent='Show more ('+Math.max(0,results.length-limit)+')';
  const match=read('wardrobe-searches',[]).findIndex(s=>JSON.stringify(s.query)===JSON.stringify(q));
  $('#saved-query').value=match<0?'':String(match);
  $('#forget').hidden=match<0;
  $('#save-query').hidden=match>=0;
  return results.slice(0,limit);
}
function selectedInventory(){
  return items.filter(item=>!item.deletedAt && pieces.some(p=>p.id===item.id));
}

async function deleteSelection(){
  const selected=selectedInventory();
  if(!cloud||!selected.length)return;
  const names=selected.map(item=>'• '+item.name).join('\n');
  if(!confirm('Move these pieces from inventory to Trash?\n\n'+names+'\n\nSaved looks will keep them. You can restore them from Trash.'))return;
  const ids=selected.map(item=>item.id);
  const deletedAt=Date.now();
  const buttons=document.querySelectorAll('.delete-selected');
  buttons.forEach(b=>b.disabled=true);
  try{
    await cloud.trashSelected(ids,deletedAt);
    for(const item of items)if(ids.includes(item.id))item.deletedAt=deletedAt;
    pieces=pieces.filter(p=>!ids.includes(p.id));
    rack();board();
    toast(ids.length+(ids.length===1?' piece':' pieces')+' moved to Trash.');
  }catch{
    toast('Could not move selection to Trash. Try again.');
  }finally{buttons.forEach(b=>b.disabled=false)}
}

function setupBrowse(){
  document.querySelectorAll('.delete-selected').forEach(button=>button.onclick=deleteSelection);
  $('#facets').innerHTML=Object.entries(facets).map(([key,label])=>`<select id="facet-${key}" aria-label="Filter by ${label}"></select>`).join('')+
  '<input id="min-price" type="number" min="0" placeholder="Min $" aria-label="Minimum price"><input id="max-price" type="number" min="0" placeholder="Max $" aria-label="Maximum price">';
  $('#refine').onclick=()=>{
    const box=$('#refinements');
    box.hidden=!box.hidden;
    $('#refine').setAttribute('aria-expanded',!box.hidden);
  };
  $('#facets').oninput=()=>{limit=48;rack()};
  $('#open-trash').onclick=()=>applyQuery($('#scope').value==='trash'?{}:{scope:'trash'});
  $('#order').onchange=rack;
  $('#personal').onclick=()=>applyQuery($('#scope').value==='person'?{}:{scope:'person'});
  $('#chips').onclick=e=>{
    if(e.target.id==='reset-query')clearQuery();
    else if(e.target.dataset.removeFilter){$('#'+e.target.dataset.removeFilter).value='';rack()}
  };
  $('#more').onclick=()=>{limit+=48;rack()};
  $('#original-photos').onclick=event=>{
    const toggle=event.currentTarget;
    toggle.setAttribute('aria-pressed',toggle.getAttribute('aria-pressed')!=='true');
    rack();
  };
  $('#layout').onclick=()=>$('#layout').textContent=$('#items').classList.toggle('list')?'Grid view':'List view';
  $('#jump').onclick=()=>$('#outfit').scrollIntoView();
  document.addEventListener('keydown',e=>{
    if(e.key==='/'&&view==='builder'&&!$('dialog[open]')&&!e.target.matches('input,textarea,select')){
      e.preventDefault();$('#search').focus();$('#search').select();
    }
  });
  function menu(){
    $('#saved-query').replaceChildren(new Option('Saved searches',''),...read('wardrobe-searches',[]).map((s,index)=>new Option(s.name,String(index))));
  }
  menu();
  $('#saved-query').onchange=e=>applyQuery(read('wardrobe-searches',[])[e.target.value]?.query||{});
  $('#save-query').onclick=()=>{
    const name=prompt('Name this search')?.trim();
    if(!name)return;
    const list=read('wardrobe-searches',[]);
    if(list.some(s=>cleanName(s.name)===cleanName(name)))return toast('That search name is already in use.');
    if(persist('wardrobe-searches',[...list,{name,query:getQuery()}])){menu();rack();toast('Search saved in this browser.')}
  };
  $('#forget').onclick=()=>{
    const list=read('wardrobe-searches',[]);
    list.splice(Number($('#saved-query').value),1);
    if(persist('wardrobe-searches',list)){menu();rack()}
  };
}
async function toggleTrash(button){
  const item=items.find(i=>i.id===button.dataset.trash);
  if(!item||!cloud)return;
  const restoring=!!item.deletedAt;
  if(!restoring&&!confirm('Move “'+item.name+'” to Trash? Saved looks will keep this piece. You can restore it under Filters → Trash.'))return;
  button.disabled=true;
  const updated={...item,deletedAt:restoring?null:Date.now()};
  try{
    await cloud.write('studio-custom-items',updated);
    Object.assign(item,updated);
    if(!restoring)pieces=pieces.filter(p=>p.id!==item.id);
    rack();board();
    toast(restoring?'Piece restored.':'Moved to Trash.');
  }catch{button.disabled=false;toast('Could not update this piece. Try again.')}
}

async function purgePiece(button){
  const item=items.find(i=>i.id===button.dataset.purge);
  if(!cloud||!item?.deletedAt)return;
  const affected=looks.filter(l=>l.pieces.some(p=>p.id===item.id));
  if(affected.length)return alert('Remove this piece from these saved looks first: '+affected.map(l=>l.name).join(', '));
  if(!confirm('Permanently delete “'+item.name+'” and its photo? This cannot be undone.'))return;
  button.disabled=true;
  try{
    await cloud.purge(item);
    items=items.filter(i=>i.id!==item.id);
    pieces=pieces.filter(p=>p.id!==item.id);
    rack();board();toast('Piece permanently deleted.');
  }catch(err){
    button.disabled=false;
    alert(err.code==='in-use'?'A saved look uses this piece. Reload to see the latest changes.':'Deletion did not finish. Reload before trying again.');
  }
}
