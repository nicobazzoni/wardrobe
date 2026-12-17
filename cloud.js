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
async function connectWardrobe(){
  lockSaving(true);
  const sdk = name => import('https://www.gstatic.com/firebasejs/11.10.0/firebase-'+name+'.js');
  const [core,accounts,db,files]=await Promise.all(['app','auth','firestore','storage'].map(sdk));
  const app=core.initializeApp(firebaseConfig);
  const auth=accounts.getAuth(app);
  await auth.authStateReady();
  const user=auth.currentUser || (await accounts.signInAnonymously(auth)).user;
  const store=db.getFirestore(app);
  const storage=files.getStorage(app);
  // Refresh on startup so a newly approved browser can join on reload.
  // The workspace comes from Firebase, never from the URL or local settings.
  const { claims } = await user.getIdTokenResult(true);
  const workspaceId = claims.wardrobeWorkspace || user.uid;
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
  const workspace=await db.getDocFromServer(root);
  if (!workspace.exists()) {
    if (shared) throw Error('Shared wardrobe unavailable');
    await db.setDoc(root, { mode: 'demo' });
  }
  const [inventory,outfits]=await Promise.all([
    db.getDocsFromServer(collection('pieces')),
    db.getDocsFromServer(collection('looks'))
  ]);
  const garments=inventory.docs.map(d=>d.data());
  const savedLooks=outfits.docs.map(d=>d.data());
  garments.sort((a,b)=>(a.position??Infinity)-(b.position??Infinity));
  await directory.initialize(garments,savedLooks);
  items=garments;
  looks=savedLooks.sort((a,b)=>b.id.localeCompare(a.id));
  async function purge(item){
    const target=reference('pieces',item.id);
    const [snap,currentLooks]=await Promise.all([db.getDocFromServer(target),db.getDocsFromServer(collection('looks'))]);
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
  statusLabel.textContent='Firebase connected';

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
  toast('Cloud unavailable. Local copies are unchanged.');
});
