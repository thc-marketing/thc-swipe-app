/* Discourage casual media saving. This is not DRM and cannot prevent screenshots, devtools, or network downloads. */
(()=> {
  const mediaSelector='img,video,picture';
  document.addEventListener('contextmenu',event=>{
    if(event.target instanceof Element && event.target.closest(mediaSelector)){
      event.preventDefault();
    }
  },true);
  document.addEventListener('dragstart',event=>{
    if(event.target instanceof Element && event.target.closest(mediaSelector)){
      event.preventDefault();
    }
  },true);
  const secureVideo=video=>{
    video.setAttribute('controlsList','nodownload noremoteplayback');
    video.setAttribute('disablePictureInPicture','');
    video.setAttribute('playsinline','');
    video.setAttribute('draggable','false');
  };
  document.querySelectorAll('video').forEach(secureVideo);
  new MutationObserver(records=>{
    for(const record of records){
      for(const node of record.addedNodes){
        if(node instanceof HTMLVideoElement)secureVideo(node);
        else if(node instanceof Element)node.querySelectorAll('video').forEach(secureVideo);
      }
    }
  }).observe(document.documentElement,{childList:true,subtree:true});
  document.addEventListener('DOMContentLoaded',()=>{
    document.querySelectorAll('img').forEach(img=>img.setAttribute('draggable','false'));
  });
})();
