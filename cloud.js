const firebaseConfig = {
  "projectId": "wardrobe-studio-nb26",
  "appId": "1:885197912384:web:7596bcff713f3734fa22a5",
  "storageBucket": "wardrobe-studio-nb26.firebasestorage.app",
  "apiKey": "AIzaSyCq9wpWXBqZDmLsXAmUIuDIzyFIW6N2alw",
  "authDomain": "wardrobe-studio-nb26.firebaseapp.com",
  "messagingSenderId": "885197912384",
  "projectNumber": "885197912384",
  "version": "2"
};
const statusLabel = $('#sync-status');
function lockSaving(locked) {
  for (const button of document.querySelectorAll('#save,#add-talent,#add-option,#add-item,#item-form [type=submit],.edit-piece,[data-delete]')) button.disabled=locked;
}
const deviceFragment = /^#wardrobe=([A-Za-z0-9_-]{20,128})\.([a-f0-9]{64})$/;

function offerDeviceLink() {
  const panel = $('#join-device');
  panel.hidden = false;
  panel.onsubmit = event => {
    event.preventDefault();
    const field = $('#join-url');
    const fragment = field.value.trim().split('#').pop();
    const hash = '#' + fragment;
    if (!deviceFragment.test(hash)) {
      $('#join-message').textContent = 'Copy the entire link using Device link on your connected computer.';
      return;
    }
    field.value = '';
    history.replaceState(null, '', location.pathname + location.search + hash);
    location.reload();
  };
}

function showLinkError() {
  offerDeviceLink();
  statusLabel.textContent = 'Link unavailable · Request a new device link';
  $('#items').textContent = 'Open the latest device link from the original wardrobe.';
}

// Only the owner and previously approved managers can retrieve the link.
async function setupDeviceLink(db, store, workspaceId) {
  try {
    const config = await db.getDoc(db.doc(store, 'demoConfig', 'wardrobe'));
    if (!config.exists() || config.data().owner !== workspaceId) return;
    const { owner, key } = config.data();
    const dialog = $('#device-dialog');
    const field = $('#device-url');
    const message = $('#device-message');
    $('#device-link').hidden = false;
    $('#device-link').onclick = () => {
      field.value = 'https://wardrobe-iota-seven.vercel.app/#wardrobe=' + owner + '.' + key;
      message.textContent = '';
      dialog.showModal();
      if (typeof qrcode === 'function') {
        const qr = qrcode(0, 'M');
        qr.addData(field.value);
        qr.make();
        $('#device-qr').innerHTML = qr.createSvgTag(4, 16);
      }
    };
    $('#device-close').onclick = () => dialog.close();
    dialog.onclose = () => {
      field.value = '';
      $('#device-qr').replaceChildren();
    };
    $('#device-copy').onclick = async () => {
      try {
        await navigator.clipboard.writeText(field.value);
        message.textContent = 'Copied';
      } catch {
        field.select();
        message.textContent = 'Copy the selected link';
      }
    };
  } catch (error) {
    if (error.code !== 'permission-denied') console.warn('Device link unavailable');
  }
}

window.addEventListener('hashchange', () => {
  if (location.hash.startsWith('#wardrobe=')) location.reload();
});

async function connectWardrobe(){
  lockSaving(true);
  const sdk = name => import('https://www.gstatic.com/firebasejs/11.10.0/firebase-'+name+'.js');
  const [core,accounts,db,files]=await Promise.all(['app','auth','firestore-lite','storage'].map(sdk));
  statusLabel.textContent = 'Connecting to Firebase…';
  const app=core.initializeApp(firebaseConfig);
  const auth=accounts.getAuth(app);
  await auth.authStateReady();
  const user=auth.currentUser || (await accounts.signInAnonymously(auth)).user;
  const store=db.getFirestore(app);
  const storage=files.getStorage(app);
  const { claims } = await user.getIdTokenResult(true);
  const access = db.doc(store, 'wardrobeAccess', user.uid);
  const incoming = location.hash.match(deviceFragment);
  let workspaceId = claims.wardrobeWorkspace || user.uid;

  if (location.hash.startsWith('#wardrobe=')) {
    if (!incoming) return showLinkError();
    const [, owner, key] = incoming;
    if (owner !== workspaceId) {
      try {
        // Rules verify the key before granting this browser access.
        statusLabel.textContent = 'Connecting this device…';
        await db.setDoc(access, { owner, key });
        workspaceId = owner;
      } catch (error) {
        if (error.code === 'permission-denied') return showLinkError();
        throw error;
      }
    }
    history.replaceState(null, '', location.pathname + location.search);
  } else if (!claims.wardrobeWorkspace) {
    const saved = await db.getDoc(access);
    if (saved.exists()) workspaceId = saved.data().owner;
  }

  const shared = workspaceId !== user.uid;
  const root = db.doc(store, 'workspaces', workspaceId);
  $('#workspace-mode').textContent =
    (shared ? 'Shared wardrobe · ' : 'Wardrobe · ') + workspaceId.slice(0, 6);
  const collection=name=>db.collection(root,name);
  const reference=(name,id)=>db.doc(collection(name),id);
  const directory=installDirectory(db,store,collection);
  async function write(key,record,remove=false){
    if(!remove)await directory.connect(record,key==='studio-looks');
    if(key==='studio-looks'){
      const doc=reference('looks',record.id);
      return remove?db.deleteDoc(doc):db.setDoc(doc,record);
    }
    const {photo,cutout,cutoutUnavailable,...piece}=record;
    const old=items.find(i=>i.id===piece.id);
    const upload=photo && (!piece.photoPath || old?.photo!==photo);
    if(upload){
      piece.photoPath=root.path+'/pieces/'+piece.id+'/'+crypto.randomUUID();
      await files.uploadString(files.ref(storage,piece.photoPath),photo,'data_url');
    }
    try {
      const batch=db.writeBatch(store);
      if(upload){
        delete piece.cutoutPath;
        batch.delete(reference('cutoutMasks',piece.id));
        const [header,body]=photo.split(',');
        batch.set(reference('editingSources',piece.id),{
          path:piece.photoPath,type:header.slice(5,-7),bytes:db.Bytes.fromBase64String(body)
        });
      }
      batch.set(reference('pieces',piece.id),piece);
      await batch.commit();
    } catch(e) {
      if(upload && e.code==='permission-denied') await files.deleteObject(files.ref(storage,piece.photoPath)).catch(()=>{});
      throw e;
    }
    if(upload){
      record.photoPath=piece.photoPath;
      delete record.cutoutPath;
      delete record.cutout;
      if(old?.cutoutPath)files.deleteObject(files.ref(storage,old.cutoutPath)).catch(()=>toast('Previous cutout could not be removed.'));
      if(old?.photoPath && old.photoPath!==piece.photoPath)
        files.deleteObject(files.ref(storage,old.photoPath)).catch(()=>toast('Previous photo could not be removed.'));
    }
  }
  statusLabel.textContent='Loading wardrobe…';
  const workspace = await db.getDoc(root).catch(error => {
    if (shared && error.code === 'permission-denied') return null;
    throw error;
  });
  if (!workspace) return showLinkError();
  if (!workspace.exists()) {
    if (shared) throw Error('Shared wardrobe unavailable');
    await db.setDoc(root, { mode: 'demo' });
  }
  const [inventory,outfits]=await Promise.all([
    db.getDocs(collection('pieces')),
    db.getDocs(collection('looks'))
  ]);
  const garments=inventory.docs.map(d=>d.data());
  const savedLooks=outfits.docs.map(d=>d.data());
  garments.sort((a,b)=>(a.position??Infinity)-(b.position??Infinity));
  statusLabel.textContent = 'Loading catalog…';
  await directory.initialize(garments,savedLooks);
  items=garments;
  looks=savedLooks.sort((a,b)=>b.id.localeCompare(a.id));
  async function purge(item){
    const target=reference('pieces',item.id);
    const [snap,currentLooks]=await Promise.all([db.getDoc(target),db.getDocs(collection('looks'))]);
    if(!snap.exists()||!snap.data().deletedAt)throw Error('Piece is no longer in Trash');
    if(currentLooks.docs.some(d=>d.data().pieces.some(p=>p.id===item.id))){
      throw Object.assign(Error('In use'),{code:'in-use'});
    }
    for(const path of [snap.data().photoPath,snap.data().cutoutPath].filter(Boolean)){
      if(!path.startsWith(target.path+'/'))throw Error('Unexpected photo path');
      try{await files.deleteObject(files.ref(storage,path))}
      catch(e){if(e.code!=='storage/object-not-found')throw e}
    }
    const batch=db.writeBatch(store);
    batch.delete(reference('editingSources',item.id));
    batch.delete(reference('cutoutMasks',item.id));
    batch.delete(target);
    await batch.commit();
  }
  async function trashSelected(ids,deletedAt){
    const batch=db.writeBatch(store);
    for(const id of ids)batch.update(reference('pieces',id),{deletedAt});
    await batch.commit();
  }
  async function editingSource(item){
    const [source,mask]=await Promise.all([
      db.getDoc(reference('editingSources',item.id)),
      item.cutoutPath?db.getDoc(reference('cutoutMasks',item.id)):null
    ]);
    const copy=source.data(),saved=mask?.data();
    if(!copy||copy.path!==item.photoPath)throw Error('No editing source');
    return {
      src:'data:'+copy.type+';base64,'+copy.bytes.toBase64(),
      outline:copy.outline,
      saved:saved && saved.path===item.cutoutPath?'data:image/png;base64,'+saved.bytes.toBase64():null
    };
  }
  async function setCutout(item,blob,mask){
    const target=reference('pieces',item.id);
    const old=item.cutoutPath||null;
    const path=blob?target.path+'/'+crypto.randomUUID():null;
    let url=null;
    if(path){
      const obj=files.ref(storage,path);
      await files.uploadBytes(obj,blob,{contentType:blob.type});
      url=await files.getDownloadURL(obj);
    }
    try{
      await db.runTransaction(store,async tx=>{
        const current=(await tx.get(target)).data();
        if(current?.photoPath!==item.photoPath || (current?.cutoutPath||null)!==old)throw Error('Photo changed');
        tx.update(target,{cutoutPath:path||db.deleteField()});
        const maskRef=reference('cutoutMasks',item.id);
        if(path)tx.set(maskRef,{path,bytes:db.Bytes.fromBase64String(mask.split(',')[1])});
        else tx.delete(maskRef);
      });
    }catch(err){
      if(path)await files.deleteObject(files.ref(storage,path)).catch(()=>{});
      throw err;
    }
    if(path){item.cutoutPath=path;item.cutout=url}
    else {delete item.cutoutPath;delete item.cutout}
    if(old)files.deleteObject(files.ref(storage,old)).catch(()=>toast('Previous cutout could not be removed.'));
    render();
  }
  cloud={write,directory,purge,trashSelected,editingSource,setCutout};
  function render(){
    refreshPeople();rack();board();
    $('#look-count').textContent=looks.length;
    if(view==='catalog')showCatalog();else if(view==='looks'||view==='schedule')saved();
  }
  render();
  lockSaving(false);
  statusLabel.textContent = shared ? 'Shared wardrobe connected' : 'Firebase connected';
  if (claims.wardrobeWorkspace || workspaceId === user.uid) {
    setupDeviceLink(db, store, workspaceId);
  }
  if (!shared && !garments.length && !savedLooks.length) {
    statusLabel.textContent = 'Connected · Empty wardrobe';
    offerDeviceLink();
  }

  let failed=0;
  await Promise.all(garments.flatMap(item=>['photo','cutout'].map(async key=>{
    const field=key+'Path',path=item[field];
    if(!path||item[key])return;
    const current=()=>items.find(i=>i.id===item.id&&i[field]===path);
    try{
      const url=await files.getDownloadURL(files.ref(storage,path));
      const live=current();
      if(live)live[key]=url;
    }catch{
      failed++;
      const live=current();
      if(live&&key==='cutout')live.cutoutUnavailable=true;
    }
  })));
  render();
  if(failed)statusLabel.textContent='Some photos unavailable · Reload';
}
connectWardrobe().catch(error=>{
  console.error('Wardrobe connection failed',error.code||error.message);
  statusLabel.textContent='Firebase offline · Reload to retry';
  toast('Could not load the wardrobe. Check your connection and reload.');
});
