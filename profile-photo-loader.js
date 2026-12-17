/* Load profile covers from the member-only companion gallery, not failed external hotlinks. */
(() => {
  'use strict';
  if (window.__thcProfileCoversLoaded) return;
  window.__thcProfileCoversLoaded = true;
  const BASE = 'https://dvvyqpdaoprzrarotuin.supabase.co';
  const KEY = 'sb_publishable_Gr1caEBRuLlT-ieg8Ssh1A_DOurj_24';
  let db, directoryPromise, active = 0, pausedUntil = 0, timer;
  const queue = [], observed = new Map(), scheduled = new WeakMap(), coverCache = new Map(), objectUrls = new Set();
  function galleryPath(value, id) {
    try {
      const u = new URL(value, BASE);
      if (u.origin !== BASE) return null;
      const m = u.pathname.match(/^\/storage\/v1\/object\/(?:public|sign|authenticated)\/companion-gallery\/(.+)$/);
      if (!m) return null;
      const path = decodeURIComponent(m[1]);
      if (path.split('/')[0] !== String(id) || path.split('/').some(x => !x || x === '.' || x === '..' || x.includes('\\'))) return null;
      return path;
    } catch (_) { return null; }
  }
  function externalCover(src) {
    try {
      const u = new URL(src, location.href);
      if (u.protocol !== 'https:' || !['hentaitokyo.com','www.hentaitokyo.com'].includes(u.hostname)) return null;
      return u.pathname.match(/^\/common_img\/cp\/(\d+)\//)?.[1] || null;
    } catch (_) { return null; }
  }
  async function directory() {
    if (!directoryPromise) directoryPromise = (async () => {
      if (window.__thcMembershipGate && !(await window.__thcMembershipGate)) return new Map();
      if (window.__thcAuthReady) await window.__thcAuthReady;
      db = window.__thcMembershipDb || window.thcSupabase || window.supabase?.createClient(BASE, KEY);
      if (!db?.auth) return new Map();
      const {data:{session}} = await db.auth.getSession();
      if (!session) return new Map();
      const {data,error} = await db.from('companion_profiles').select('id,photo_url,photos').eq('is_published',true).eq('is_active',true);
      if (error) throw error;
      return new Map((data || []).map(p => [String(p.id), {original:p.photo_url, paths:[...new Set((Array.isArray(p.photos) ? p.photos : []).map(v => galleryPath(v,p.id)).filter(Boolean))]}]));
    })().catch(error => { console.warn('Profile cover directory unavailable',error); directoryPromise = null; return new Map(); });
    return directoryPromise;
  }
  async function secureCover(id, paths) {
    if (coverCache.has(id)) return coverCache.get(id);
    const pending = (async () => {
      const {data:{session}} = await db.auth.getSession();
      if (!session) return null;
      for (const path of paths.slice(0,3)) {
        const url = BASE + '/functions/v1/thc-private-media?bucket=companion-gallery&path=' + encodeURIComponent(path);
        const r=await fetch(url,{headers:{Authorization:'Bearer '+session.access_token,apikey:KEY},cache:'no-store'});
        if (r.status === 429) {
          pausedUntil = Date.now() + (Number(r.headers.get('Retry-After')) || 60)*1000;
          return null;
        }
        if (r.status === 401 || r.status === 403) return null;
        if (!r.ok) continue;
        const blob=await r.blob();
        if (!blob.type.startsWith('image/')) continue;
        const objectUrl=URL.createObjectURL(blob);
        objectUrls.add(objectUrl);
        return objectUrl;
      }
      return null;
    })().catch(error => { console.warn('Private profile image unavailable',error); return null; });
    coverCache.set(id,pending);
    pending.then(value=>{if(!value&&coverCache.get(id)===pending)coverCache.delete(id);});
    return pending;
  }
  async function replace(job) {
    const {img,src,id}=job;
    if (!img.isConnected || img.getAttribute('src')!==src) return;
    const record=(await directory()).get(id);
    // Do not replace a gallery slide with a different photo: only the imported cover is eligible.
    if (!record || !record.paths.length || new URL(src, location.href).href!==new URL(record.original,location.href).href) return;
    const url=await secureCover(id,record.paths);
    if (!url || !img.isConnected || img.getAttribute('src')!==src) return;
    if (img.style.display==='none' && img.complete && !img.naturalWidth) img.style.removeProperty('display');
    img.src=url;
  }
  function drain() {
    if (pausedUntil>Date.now()) {
      if (!timer) timer=setTimeout(()=>{timer=null;drain();},pausedUntil-Date.now());
      return;
    }
    while(active<4 && queue.length) {
      const job=queue.shift();
      if (!job.img.isConnected || job.img.getAttribute('src')!==job.src) continue;
      active++;
      replace(job).catch(error=>console.warn('Profile cover failed',error)).finally(()=>{active--;drain();});
    }
  }
  const observer = 'IntersectionObserver' in window ? new IntersectionObserver(entries=>{
    for(const entry of entries) if(entry.isIntersecting){
      const jobs=observed.get(entry.target)||[];
      observed.delete(entry.target);observer.unobserve(entry.target);
      for(const job of jobs)queue.push(job);
    }
    drain();
  },{rootMargin:'240px'}) : null;
  function watch(img) {
    if (!(img instanceof HTMLImageElement)) return;
    const src=img.getAttribute('src'),id=externalCover(src);
    if(!id || scheduled.get(img)===src) return;
    scheduled.set(img,src);
    const job={img,src,id};
    // Observe the card rather than the image, since existing error handlers hide failed images.
    const target=img.parentElement || img;
    if(observer){
      if(!observed.has(target)){observed.set(target,[]);observer.observe(target);}
      observed.get(target).push(job);
    }else{queue.push(job);drain();}
  }
  function scan(node) {
    if(node instanceof HTMLImageElement) watch(node);
    else if (node instanceof Element) node.querySelectorAll('img').forEach(watch);
  }
  document.querySelectorAll('img').forEach(watch);
  new MutationObserver(records=>{
    for(const record of records){
      if(record.type==='attributes')watch(record.target);
      else for(const n of record.addedNodes)scan(n);
    }
  }).observe(document.documentElement,{childList:true,subtree:true,attributes:true,attributeFilter:['src']});
  window.addEventListener('pagehide',event=>{
    if(event.persisted) return;
    objectUrls.forEach(url=>URL.revokeObjectURL(url));
    objectUrls.clear();
  });
})();
