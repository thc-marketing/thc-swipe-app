/* THC browser media hardening.
   Best-effort deterrence only: browser pages cannot reliably detect or block OS screenshots/screen recordings. */
(()=> {
  if(window.__thcMediaProtectionInstalled)return;
  window.__thcMediaProtectionInstalled=true;
  const mediaSelector='img,video,picture';
  const isMediaTarget=target=>target instanceof Element && !!target.closest(mediaSelector);

  const printStyle=document.createElement('style');
  printStyle.textContent='@media print{html,body{background:#000!important}body>*{display:none!important}#thc-privacy-shield{display:block!important}}';
  (document.head||document.documentElement).appendChild(printStyle);

  // Discourage common browser save/copy actions on displayed media.
  document.addEventListener('contextmenu',event=>{
    if(isMediaTarget(event.target)){event.preventDefault();event.stopPropagation();}
  },true);
  document.addEventListener('dragstart',event=>{
    if(isMediaTarget(event.target))event.preventDefault();
  },true);
  document.addEventListener('selectstart',event=>{
    if(isMediaTarget(event.target))event.preventDefault();
  },true);
  document.addEventListener('keydown',event=>{
    const key=(event.key||'').toLowerCase();
    const mod=event.ctrlKey||event.metaKey;
    const saveOrPrint=mod&&(key==='s'||key==='p');
    const devtools=event.key==='F12'||(mod&&event.shiftKey&&['i','j','c'].includes(key));
    if(saveOrPrint||devtools){event.preventDefault();event.stopPropagation();}
  },true);
  window.addEventListener('beforeprint',()=>document.documentElement.classList.add('thc-print-blocked'));
  window.addEventListener('afterprint',()=>document.documentElement.classList.remove('thc-print-blocked'));

  const secureImage=img=>{
    img.setAttribute('draggable','false');
    img.setAttribute('decoding','async');
    img.style.webkitTouchCallout='none';
    img.style.webkitUserSelect='none';
    img.style.userSelect='none';
    img.style.webkitUserDrag='none';
  };
  const secureVideo=video=>{
    video.setAttribute('controlsList','nodownload noremoteplayback');
    video.setAttribute('disablePictureInPicture','');
    video.setAttribute('playsinline','');
    video.setAttribute('draggable','false');
    video.disablePictureInPicture=true;
  };
  const secureNode=node=>{
    if(node instanceof HTMLVideoElement)secureVideo(node);
    else if(node instanceof HTMLImageElement)secureImage(node);
    else if(node instanceof Element){node.querySelectorAll('img').forEach(secureImage);node.querySelectorAll('video').forEach(secureVideo);}
  };
  document.querySelectorAll('img,video').forEach(secureNode);
  new MutationObserver(records=>{
    for(const record of records)for(const node of record.addedNodes)secureNode(node);
  }).observe(document.documentElement,{childList:true,subtree:true});

  // Hide media while the tab/app is backgrounded. This is NOT screen-recording detection.
  const shield=document.createElement('div');
  shield.id='thc-privacy-shield';
  shield.setAttribute('aria-hidden','true');
  shield.style.cssText='position:fixed;inset:0;z-index:2147483647;background:#000;display:none;pointer-events:none;';
  (document.body||document.documentElement).appendChild(shield);
  const setBackgrounded=hidden=>{
    shield.style.display=hidden?'block':'none';
    document.documentElement.classList.toggle('thc-page-backgrounded',hidden);
    if(hidden)document.querySelectorAll('video').forEach(video=>{try{video.pause()}catch(_){}});
  };
  document.addEventListener('visibilitychange',()=>setBackgrounded(document.visibilityState==='hidden'));
  window.addEventListener('pagehide',()=>setBackgrounded(true));
  window.addEventListener('pageshow',()=>setBackgrounded(document.visibilityState==='hidden'));
})();