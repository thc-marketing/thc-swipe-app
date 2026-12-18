(()=>{
'use strict';
// Native Android already provides the installed experience; do not show web-install controls.
const nativeAndroid=window.Capacitor?.isNativePlatform?.()===true && window.Capacitor?.getPlatform?.()==='android';
if(nativeAndroid){
  if('serviceWorker' in navigator)navigator.serviceWorker.getRegistrations().then(regs=>Promise.all(regs.filter(r=>r.scope===location.origin+'/').map(r=>r.unregister()))).catch(console.warn);
  document.documentElement.classList.add('thc-standalone');
  return;
}
// Verified production APK; hosted as a same-origin download.
const androidApkUrl='/downloads/tokyo-after-dark.apk';
const ios=/iPhone|iPad|iPod/i.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
const android=/Android/i.test(navigator.userAgent);
const standalone=()=>matchMedia('(display-mode: standalone)').matches||navigator.standalone===true;
let deferredPrompt=null;
window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();if(!android&&!ios)deferredPrompt=e;});
if('serviceWorker' in navigator)navigator.serviceWorker.register('/sw.js').catch(console.warn);
function init(){
 if(standalone()){document.documentElement.classList.add('thc-standalone');return;}
 const style=document.createElement('style');
 style.textContent=`
 .thc-install-card{box-sizing:border-box;margin:20px auto;padding:16px;border:1px solid #ffffff20;border-radius:16px;background:#17101c;color:#fff8fc;max-width:580px;width:100%;text-align:left}
 .thc-install-card h2{font-size:16px;line-height:1.3;margin:0 0 12px;color:#fff8fc}
 .thc-install-options{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}
 .thc-install-option{min-width:0;display:flex;flex-direction:column;gap:5px}
 .thc-install-action{display:flex;align-items:center;justify-content:center;min-height:48px;width:100%;box-sizing:border-box;padding:11px 10px;border:1px solid #f24d98;border-radius:10px;background:linear-gradient(110deg,#f66bab,#e83f8d);color:#190d16!important;font-size:13px;font-weight:800;line-height:1.3;text-align:center;text-decoration:none;white-space:normal;text-transform:none;letter-spacing:normal;cursor:pointer}
 .thc-install-action.ios{background:#211925;color:#fff8fc!important;border-color:#ffffff35}
 .thc-install-action:disabled{cursor:not-allowed;opacity:.65}
 .thc-install-note{display:block;color:#c6b5c3;font-size:11px;line-height:1.4;margin:0}
 .thc-install-desktop{display:block;margin:12px auto 0;background:none;border:0;padding:4px;font-size:12px;text-decoration:underline;color:#ff91c2!important;font-weight:600;cursor:pointer;text-transform:none;letter-spacing:normal}
 .thc-install-dialog{width:min(420px,calc(100% - 32px));box-sizing:border-box;border:1px solid #ffffff30;border-radius:20px;padding:24px;background:#211925;color:#fff8fc}
 .thc-install-dialog::backdrop{background:#000b}
 .thc-install-dialog h2{font-size:20px;margin:0 0 12px}
 .thc-install-dialog p,.thc-install-dialog ol{font-size:14px;line-height:1.6;color:#eee3eb}
 .thc-install-dialog ol{padding-left:22px}
 .thc-install-dialog button{width:100%;margin-top:12px;padding:12px 16px;border:0;border-radius:10px;background:#f24d98;color:#190d16;font-weight:800}
 @media(max-width:360px){.thc-install-options{grid-template-columns:1fr}}
 `;
 document.head.append(style);
 const card=document.createElement('section');card.className='thc-install-card';
 card.setAttribute('aria-label','Install Tokyo After Dark');
 card.innerHTML='<h2>Get Tokyo After Dark</h2><div class="thc-install-options"><div class="thc-install-option" id="thc-android-option"><button class="thc-install-action" id="thc-android-install" type="button">Download Android APK</button><span class="thc-install-note" id="thc-android-note"></span></div><div class="thc-install-option"><button class="thc-install-action ios" id="thc-ios-install" type="button">Install for iPhone / iPad</button><span class="thc-install-note">Safari web app · no App Store needed</span></div></div>';
 const androidButton=card.querySelector('#thc-android-install');
 const androidNote=card.querySelector('#thc-android-note');
 if(androidApkUrl){
  androidButton.addEventListener('click',()=>{window.location.assign(androidApkUrl);});
  androidNote.textContent='Signed Android app (.apk)';
 }else{
  androidButton.disabled=true;
  androidNote.textContent='APK download not available yet.';
 }
 const dialog=document.createElement('dialog');dialog.className='thc-install-dialog';
 dialog.innerHTML='<h2 id="thc-install-title"></h2><div id="thc-install-instructions"></div><form method="dialog"><button>Got it</button></form>';
 dialog.setAttribute('aria-labelledby','thc-install-title');document.body.append(dialog);
 const show=(title,html)=>{
  dialog.querySelector('h2').textContent=title;
  dialog.querySelector('#thc-install-instructions').innerHTML=html;
  if(typeof dialog.showModal==='function')dialog.showModal();else alert(dialog.querySelector('#thc-install-instructions').textContent);
 };
 card.querySelector('#thc-ios-install').addEventListener('click',()=>show('Install on iPhone / iPad','<ol><li>Open Tokyo After Dark in Safari on your iPhone or iPad.</li><li>Tap the Share button or Page Menu → Share.</li><li>Choose Add to Home Screen.</li><li>Enable Open as Web App if shown, then tap Add.</li></ol>'));
 // Desktop: trigger the browser-controlled install directly. No instruction dialog.
 if(!android&&!ios){
  const desktop=document.createElement('button');desktop.type='button';desktop.className='thc-install-desktop';desktop.textContent='Install on this computer';
  const status=document.createElement('span');status.className='thc-install-note';status.setAttribute('role','status');status.style.textAlign='center';
  desktop.addEventListener('click',async()=>{
   if(desktop.disabled)return;
   desktop.disabled=true;status.textContent='';
   try{
    // The modern Web Install API works without waiting for beforeinstallprompt.
    // The no-argument form installs the current site's manifest.
    if(typeof navigator.install==='function'){
     await navigator.install();
     card.remove();
    }else if(deferredPrompt){
     const prompt=deferredPrompt;deferredPrompt=null;
     await prompt.prompt();
     const result=await prompt.userChoice;
     if(result.outcome==='accepted')card.remove();
    }else{
     status.textContent='Direct installation requires a supported version of Chrome or Edge.';
    }
   }catch(error){
    // Canceling the browser's confirmation isn't a failure and needs no popup.
    if(error?.name!=='AbortError'){
     console.warn('Desktop install unavailable',error);
     status.textContent='Installation is unavailable in this browser. Try an updated Chrome or Edge.';
    }
   }finally{desktop.disabled=false;}
  });
  card.append(desktop,status);
 }
 const hero=document.querySelector('.thc-home-hero');
 if(hero)hero.insertAdjacentElement('afterend',card);
 else (document.querySelector('.panel')||document.querySelector('main')||document.body).append(card);
 window.addEventListener('appinstalled',()=>{card.remove();if(dialog.open)dialog.close();});
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init);else init();
})();