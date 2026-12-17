// Run U²-Net entirely in the browser. Only the mask changes the original pixels.
let segmentation;
async function garmentMask(image){
  if(!segmentation)segmentation=(async()=>{
    await new Promise((resolve,reject)=>{
      const script=document.createElement('script');
      script.src='u2netp.js';script.onload=resolve;script.onerror=reject;document.head.append(script);
    });
    const ort=await import('https://cdn.jsdelivr.net/npm/onnxruntime-web@1.20.1/dist/ort.wasm.min.mjs');
    ort.env.wasm.numThreads=1;
    const bytes=Uint8Array.from(atob(window.garmentModel),c=>c.charCodeAt(0));
    delete window.garmentModel;
    const session=await ort.InferenceSession.create(bytes,{executionProviders:['wasm']});
    return {ort,session};
  })().catch(e=>{segmentation=null;throw e});
  const {ort,session}=await segmentation;
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=320;
  const ctx=canvas.getContext('2d');
  ctx.drawImage(image,0,0,320,320);
  const data=ctx.getImageData(0,0,320,320),pixels=data.data,N=320*320;
  const input=new Float32Array(N*3);
  for(let k=0;k<3;k++)for(let i=0;i<N;i++)
    input[k*N+i]=(pixels[i*4+k]/255-[.485,.456,.406][k])/[.229,.224,.225][k];
  const output=await session.run({[session.inputNames[0]]:new ort.Tensor('float32',input,[1,3,320,320])});
  const mask=output[session.outputNames[0]].data;
  let min=1,max=0;
  for(const p of mask){min=Math.min(p,min);max=Math.max(p,max)}
  if(max-min<.01)throw Error('No clear garment');
  for(let i=0;i<N;i++)pixels[i*4+3]=255*((mask[i]-min)/(max-min));
  ctx.putImageData(data,0,0);
  return canvas;
}

async function cropped(canvas,ctx){
  const {width:w,height:h}=canvas;
  const pixels=ctx.getImageData(0,0,w,h).data;
  let left=w,top=h,right=-1,bottom=-1;
  for(let y=0;y<h;y++)for(let x=0;x<w;x++)if(pixels[(y*w+x)*4+3]>50){
    left=Math.min(left,x);right=Math.max(right,x);top=Math.min(top,y);bottom=Math.max(bottom,y);
  }
  if(right<left)throw Error('Empty mask');
  const out=document.createElement('canvas'),cw=right-left+1,ch=bottom-top+1;
  for(let scale=1;scale>.2;scale*=.8){
    out.width=Math.ceil(cw*scale)+8;out.height=Math.ceil(ch*scale)+8;
    out.getContext('2d').drawImage(canvas,left,top,cw,ch,4,4,out.width-8,out.height-8);
    const blob=await new Promise(resolve=>out.toBlob(resolve,'image/webp',.94));
    if(blob?.size&&blob.size<=1000000)return blob;
  }
  throw Error('Export failed');
}

const defaultCutoff=item=>item.category==='Pants'?85:50;
function thresholdMask(mask,percent){
  const data=mask.getContext('2d').getImageData(0,0,320,320);
  const pixels=data.data;
  for(let i=3;i<pixels.length;i+=4){
    pixels[i-3]=pixels[i-2]=pixels[i-1]=0;
    pixels[i]=255*((pixels[i]/255-percent/100)/.24+.5);
  }
  const layer=document.createElement('canvas');
  layer.width=layer.height=320;
  layer.getContext('2d').putImageData(data,0,0);
  return layer;
}

async function prepareCutout(item){
  const image=new Image();
  image.src=item.photo;
  await image.decode();
  const canvas=document.createElement('canvas');
  const scale=Math.min(1,1200/Math.max(image.width,image.height));
  const w=canvas.width=Math.max(1,Math.round(image.width*scale));
  const h=canvas.height=Math.max(1,Math.round(image.height*scale));
  const ctx=canvas.getContext('2d',{willReadFrequently:true});
  ctx.drawImage(image,0,0,w,h);
  // Keep the existing transparency of product cutouts.
  const pixels=ctx.getImageData(0,0,w,h).data;
  let transparent=0;
  for(let i=3;i<pixels.length;i+=4)if(pixels[i]<10)transparent++;
  const mask=document.createElement('canvas');
  mask.width=w;mask.height=h;
  const paint=mask.getContext('2d');
  if(transparent>w*h*.05){
    paint.fillRect(0,0,w,h);
  }else{
    const layer=thresholdMask(await garmentMask(image),defaultCutoff(item));
    const alpha=layer.getContext('2d').getImageData(0,0,320,320).data;
    let area=0;
    for(let i=3;i<alpha.length;i+=4)if(alpha[i]>50)area++;
    if(area<320*320*.01||area>320*320*.99)throw Error('Unclear garment');
    paint.drawImage(layer,0,0,w,h);
    ctx.globalCompositeOperation='destination-in';
    ctx.drawImage(mask,0,0);
  }
  return {blob:await cropped(canvas,ctx),mask:mask.toDataURL('image/png')};
}

async function tryCutout(item){
  let timer;
  try{
    return await Promise.race([prepareCutout(item),new Promise(resolve=>{
      timer=setTimeout(()=>resolve(null),25000);
    })]);
  }catch{return null}
  finally{clearTimeout(timer)}
}

function setupCleanse(){
  const modal=$('#clean-dialog'),canvas=$('#clean-preview'),original=$('#clean-original');
  const ctx=canvas.getContext('2d',{willReadFrequently:true});
  const status=$('#clean-status'),save=$('#clean-save'),tools=$('#brush-tools');
  const cutoff=$('#cutoff'),revert=$('#clean-revert');
  const sourceMenu=$('#mask-source'),trim=$('#trim-top'),zoom=$('#clean-zoom');
  const area=$('#zoom-area'),viewport=$('.checker'),ring=$('#brush-ring');
  const layer=document.createElement('canvas'),base=document.createElement('canvas');
  const paint=layer.getContext('2d'),baseCtx=base.getContext('2d');
  let item,session=0,mode='erase',active=null,states,source,method,autoMask;
  const current=()=>states[method];
  function refreshBase(){
    const {width:w,height:h}=canvas;
    baseCtx.clearRect(0,0,w,h);
    if(method==='outline'){
      baseCtx.save();
      baseCtx.scale(w/360,h/480);
      baseCtx.fill(new Path2D(source.outline),'evenodd');
      baseCtx.restore();
    }else if(method==='saved'){
      baseCtx.drawImage(source.image,0,0,w,h);
    }else{
      const scaled=thresholdMask(autoMask,Number(cutoff.value));
      baseCtx.drawImage(scaled,0,0,w,h);
    }
    baseCtx.clearRect(0,0,w,h*Number(trim.value)/100);
    draw();
  }
  function strokeLine(stroke,points){
    paint.globalCompositeOperation=stroke.mode==='erase'?'destination-out':'source-over';
    paint.lineWidth=stroke.size;paint.lineJoin=paint.lineCap='round';
    paint.beginPath();
    const [x,y]=points[0];
    paint.moveTo(x+.01,y);
    for(const point of points)paint.lineTo(...point);
    paint.stroke();
    paint.globalCompositeOperation='source-over';
  }
  function draw(){
    paint.clearRect(0,0,canvas.width,canvas.height);
    paint.drawImage(base,0,0);
    for(const stroke of current().strokes)strokeLine(stroke,stroke.points);
    composite();
  }
  function composite(){
    const {width:w,height:h}=canvas;
    ctx.clearRect(0,0,w,h);ctx.drawImage(original,0,0,w,h);
    ctx.globalCompositeOperation='destination-in';ctx.drawImage(layer,0,0);
    ctx.globalCompositeOperation='source-over';
    $('#clean-undo').disabled=!current().strokes.length;
    $('#clean-redo').disabled=!current().redo.length;
  }
  function point(event){
    const box=canvas.getBoundingClientRect();
    return [(event.clientX-box.left)*canvas.width/box.width,(event.clientY-box.top)*canvas.height/box.height];
  }
  canvas.onpointerdown=e=>{
    if(active||tools.disabled)return;
    canvas.setPointerCapture(e.pointerId);
    if(mode==='pan'){
      active={mode,x:viewport.scrollLeft+e.clientX,y:viewport.scrollTop+e.clientY};
      return;
    }
    active={mode,points:[point(e)],size:Number($('#brush-size').value)*canvas.width/canvas.getBoundingClientRect().width};
    current().strokes.push(active);
    current().redo=[];
    strokeLine(active,active.points);composite();
  };
  canvas.onpointermove=e=>{
    const box=area.getBoundingClientRect();
    ring.hidden=mode==='pan'||tools.disabled;
    ring.style.left=e.clientX-box.left+'px';ring.style.top=e.clientY-box.top+'px';
    ring.style.width=ring.style.height=$('#brush-size').value+'px';
    if(!active)return;
    if(active.mode==='pan'){
      viewport.scrollTo(active.x-e.clientX,active.y-e.clientY);
      return;
    }
    active.points.push(point(e));
    strokeLine(active,active.points.slice(-2));composite();
  };
  canvas.onpointerleave=()=>ring.hidden=true;
  canvas.onlostpointercapture=()=>active=null;
  for(const b of tools.querySelectorAll('[data-mode]'))b.onclick=()=>{
    mode=b.dataset.mode;
    canvas.style.cursor=mode==='pan'?'grab':'crosshair';
    for(const btn of tools.querySelectorAll('[data-mode]'))btn.setAttribute('aria-pressed',btn===b);
  };
  zoom.oninput=()=>{
    const x=(viewport.scrollLeft+viewport.clientWidth/2)/area.clientWidth;
    const y=(viewport.scrollTop+viewport.clientHeight/2)/area.clientHeight;
    area.style.width=area.style.height=100*zoom.value+'%';
    viewport.scrollTo(x*area.clientWidth-viewport.clientWidth/2,y*area.clientHeight-viewport.clientHeight/2);
  };
  $('#clean-bg').onclick=()=>viewport.classList.toggle('contrast');
  cutoff.oninput=trim.oninput=()=>{
    Object.assign(current(),{cutoff:cutoff.value,trim:trim.value});refreshBase();
  };
  $('#clean-undo').onclick=()=>{const s=current();if(s.strokes.length)s.redo.push(s.strokes.pop());draw()};
  $('#clean-redo').onclick=()=>{const s=current();if(s.redo.length)s.strokes.push(s.redo.pop());draw()};
  const defaults=()=>({strokes:[],redo:[],trim:0,cutoff:defaultCutoff(item)});
  $('#clean-reset').onclick=()=>{states[method]=defaults();selectMask(method)};
  $('#clean-close').onclick=()=>modal.close();
  modal.onclose=()=>{session++;active=null;source=null;autoMask=null;original.removeAttribute('src')};
  async function selectMask(next){
    const run=session,previous=method;
    tools.disabled=save.disabled=true;
    try{
      if(next==='auto'&&!autoMask){
        status.textContent='Removing the background in your browser…';
        const result=await garmentMask(original);
        if(session!==run)return;
        autoMask=result;
      }
      method=next;
      states[method]??=defaults();
      cutoff.value=current().cutoff;trim.value=current().trim;
      $('#edge-label').hidden=method!=='auto';
      refreshBase();
      status.textContent='Zoom and pan for detail. Erase or restore on the right. Save to use the cutout in inventory and on the board.';
      tools.disabled=save.disabled=false;
    }catch{
      if(run!==session)return;
      if(previous){sourceMenu.value=method=previous;tools.disabled=save.disabled=false}
      status.textContent='Preview unavailable. Check your connection and try again.';
    }
  }
  sourceMenu.onchange=()=>selectMask(sourceMenu.value);
  $('#items').addEventListener('click',async e=>{
    if(!e.target.dataset.clean)return;
    item=items.find(i=>i.id===e.target.dataset.clean);
    if(!item?.photo||!cloud)return;
    const run=++session;
    states={};method=null;active=null;autoMask=null;canvas.width=1;
    sourceMenu.replaceChildren();
    save.disabled=tools.disabled=true;
    revert.hidden=!item.cutoutPath;
    $('#clean-name').textContent=item.name;
    status.textContent='Loading original photo…';
    modal.showModal();
    viewport.classList.remove('contrast');
    area.style.width=area.style.height='100%';zoom.value=1;
    tools.querySelector('[data-mode=erase]').onclick();
    try{
      const input=await cloud.editingSource(item);
      if(run!==session)return;
      source=input;
      original.src=source.src;await original.decode();
      if(run!==session)return;
      const scale=Math.min(1,1200/Math.max(original.naturalWidth,original.naturalHeight));
      canvas.width=layer.width=base.width=Math.max(1,Math.round(original.naturalWidth*scale));
      canvas.height=layer.height=base.height=Math.max(1,Math.round(original.naturalHeight*scale));
      if(source.saved){
        input.image=new Image();input.image.src=input.saved;
        await input.image.decode();
        if(run!==session)return;
        sourceMenu.add(new Option('Saved edits','saved'));
      }
      if(source.outline)sourceMenu.add(new Option('Hand-traced outline','outline'));
      sourceMenu.add(new Option('Automatic AI','auto'));
      await selectMask(sourceMenu.value);
    }catch(err){
      if(run===session)status.textContent=err.message==='No editing source'?'Reattach this photo in Edit to enable background removal.':'Preview unavailable. Check your connection and try again.';
    }
  });
  async function commit(remove){
    modal.inert=true;modal.oncancel=e=>e.preventDefault();
    status.textContent='Saving…';
    try{
      const blob=remove?null:await cropped(canvas,ctx);
      if(!remove){
        paint.globalCompositeOperation='source-in';
        paint.fillStyle='black';paint.fillRect(0,0,layer.width,layer.height);
        paint.globalCompositeOperation='source-over';
      }
      await cloud.setCutout(item,blob,remove?null:layer.toDataURL('image/png'));
      if(!remove){
        $('#original-photos').setAttribute('aria-pressed','false');
        rack();
      }
      modal.close();toast(remove?'Original restored.':'Cutout saved to inventory and the outfit board.');
    }catch(err){
      status.textContent=err.message==='Empty mask'?'Restore some of the garment first.':'Could not save. Check your connection and try again.';
    }finally{modal.inert=false;modal.oncancel=null}
  }
  save.onclick=()=>commit(false);
  revert.onclick=()=>{if(confirm('Remove the saved cutout from inventory and the outfit board? The original photo will be used again.'))commit(true)};
}
setupCleanse();
