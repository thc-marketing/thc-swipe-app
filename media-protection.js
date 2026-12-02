/* Discourage casual media saving. This is not DRM and cannot prevent screenshots, devtools, or network downloads. */
(()=> {
  const mediaSelector='img,video,picture';
  document.addEventListener('contextmenu',event=>{
    if(event.target instanceof Element && event.target.closest(mediaSelector)){
      event.preventDefault();
      event.stopPropagation();
      if(event.stopImmediatePropagation)event.stopImmediatePropagation();
    }
  },true);
  document.addEventListener('dragstart',event=>{
    if(event.target instanceof Element && event.target.closest(mediaSelector)){
      event.preventDefault();
    }
  },true);
  const secureImage=img=>{
    img.setAttribute('draggable','false');
    img.style.webkitTouchCallout='none';
    img.style.webkitUserSelect='none';
    img.style.userSelect='none';
    img.style.webkitUserDrag='none';
  };
  document.querySelectorAll('img').forEach(secureImage);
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
        else if(node instanceof HTMLImageElement)secureImage(node);
        else if(node instanceof Element){
          node.querySelectorAll('video').forEach(secureVideo);
          node.querySelectorAll('img').forEach(secureImage);
        }
      }
    }
  }).observe(document.documentElement,{childList:true,subtree:true});
  document.addEventListener('DOMContentLoaded',()=>{
    document.querySelectorAll('img').forEach(img=>img.setAttribute('draggable','false'));
  });
})();
