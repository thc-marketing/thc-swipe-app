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
 .thc-install-card{box-sizing:border-box;position:relative;margin:16px auto;padding:12px 14px;border:1px solid #59404e;border-radius:14px;background:radial-gradient(ellipse at 0 0,#3c203840 0%,transparent 55%),linear-gradient(145deg,#19121e,#110e16);box-shadow:0 14px 40px #0004,inset 0 1px 0 #ffffff0d;color:#fff8fc;max-width:560px;width:100%;text-align:left}
 .thc-install-card::before{content:"";position:absolute;top:0;left:14px;right:14px;height:1px;background:linear-gradient(90deg,transparent,#e67fa681,transparent);pointer-events:none}
 .thc-install-card h2{font-size:15px;font-weight:750;letter-spacing:-.025em;line-height:1.3;margin:0 0 9px;color:#fff8fc;text-transform:none}
 .thc-install-card .thc-install-options{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,154px),1fr));gap:8px}
 .thc-install-card .thc-install-option{min-width:0}
 .thc-install-card .thc-install-action{appearance:none;display:flex;align-items:center;gap:8px;min-width:0;min-height:58px;width:100%;box-sizing:border-box;padding:8px 9px;border:1px solid #7f3c5a;border-radius:10px;background:radial-gradient(ellipse at 0 0,#56304a80,transparent 78%),linear-gradient(140deg,#291926,#211421);color:#fff8fc!important;font-family:inherit;font-size:15px;font-weight:700;line-height:1.25;text-align:left;text-decoration:none;white-space:normal;text-transform:none;letter-spacing:normal;cursor:pointer;box-shadow:inset 0 1px 0 #ffffff09;transition:background .2s,border-color .2s,box-shadow .2s,transform .2s}
 .thc-install-card .thc-install-action.ios{background:linear-gradient(145deg,#29232e,#1c1721);border-color:#504452}
 .thc-install-card .thc-install-mark{flex:0 0 32px;width:32px;height:32px;display:grid;place-items:center;border-radius:8px;border:1px solid #ffffff19;background:#ffffff08;color:#b8efd0}
 .thc-install-card .ios .thc-install-mark{color:#fff8fc}
 .thc-install-card .thc-platform-logo{display:block;width:21px;height:21px;fill:currentColor}
 .thc-install-card .thc-install-copy{display:flex;flex:1 1 auto;min-width:0;flex-direction:column;align-items:flex-start;gap:2px;text-align:left}
 .thc-install-card .thc-platform-name{display:block;color:#fff8fc;font-size:13px;font-weight:750;letter-spacing:-.02em;line-height:1.2;overflow-wrap:anywhere}
 .thc-install-card .thc-install-note{display:block;color:#d2becb;font-size:11px;font-weight:500;line-height:1.4;margin:0;letter-spacing:normal;text-transform:none;overflow-wrap:anywhere}
 .thc-install-card .thc-install-arrow{flex:0 0 14px;width:14px;height:14px;color:#f598c1}
 .thc-install-card .ios .thc-install-arrow{color:#c2b5c9}
 .thc-install-card .thc-install-action:disabled,.thc-install-card .thc-install-desktop:disabled{cursor:not-allowed;opacity:.6}
 .thc-install-card .thc-install-desktop{appearance:none;display:flex;align-items:center;justify-content:center;gap:7px;width:100%;min-height:44px;box-sizing:border-box;margin:7px 0 0;padding:4px 6px 0;background:none;border:0;border-top:1px solid #ffffff14;border-radius:0;font-family:inherit;font-size:13px;line-height:1.35;color:#f2aece!important;font-weight:650;cursor:pointer;text-transform:none;letter-spacing:normal;text-decoration:none;text-align:center;white-space:normal}
 .thc-install-card .thc-desktop-icon{width:15px;height:15px;flex:0 0 15px}
 .thc-install-card .thc-install-desktop .thc-install-arrow{width:15px;height:15px;flex-basis:15px}
 .thc-install-card .thc-install-status:not(:empty){margin:7px auto 0;text-align:center}
 .thc-install-card .thc-install-action:focus-visible,.thc-install-card .thc-install-desktop:focus-visible{outline:2px solid #ffd0e5;outline-offset:3px}
 @media(hover:hover){.thc-install-card .thc-install-action:not(:disabled):hover{transform:translateY(-2px);border-color:#dd82ae;box-shadow:0 7px 20px #d8588d1f}.thc-install-card .ios:not(:disabled):hover{border-color:#b7a1b8;box-shadow:0 7px 18px #0004}.thc-install-card .thc-install-desktop:not(:disabled):hover{color:#fff8fc!important}}
 .thc-install-dialog{width:min(420px,calc(100% - 32px));box-sizing:border-box;border:1px solid #68515e;border-radius:20px;padding:24px;background:linear-gradient(145deg,#241a27,#18121c);color:#fff8fc;box-shadow:0 20px 60px #0009}
 .thc-install-dialog::backdrop{background:#000b}
 .thc-install-dialog h2{font-size:20px;letter-spacing:-.025em;margin:0 0 12px}
 .thc-install-dialog p,.thc-install-dialog ol{font-size:14px;line-height:1.6;color:#eee3eb}
 .thc-install-dialog ol{padding-left:22px}
 .thc-install-dialog button{width:100%;margin-top:12px;padding:12px 16px;border:0;border-radius:10px;background:#f24d98;color:#190d16;font-weight:800}
 @media(max-width:430px){.thc-install-card{padding:10px;border-radius:12px}.thc-install-card h2{font-size:14px;margin-bottom:8px}.thc-install-card .thc-install-options{gap:6px;grid-template-columns:repeat(auto-fit,minmax(min(100%,145px),1fr))}.thc-install-card .thc-install-action{min-height:56px;padding:7px;gap:6px}.thc-install-card .thc-install-mark{width:29px;height:29px;flex-basis:29px}.thc-install-card .thc-platform-logo{width:19px;height:19px}.thc-install-card .thc-install-action .thc-install-arrow{display:none}}
 @media(prefers-reduced-motion:reduce){.thc-install-card .thc-install-action{transition:none}}
 `;
 document.head.append(style);
 const card=document.createElement('section');card.className='thc-install-card';
 card.setAttribute('aria-label','Install Tokyo After Dark');
 // Platform logo paths: Simple Icons (simple-icons/simple-icons); brand marks belong to their owners.
 card.innerHTML='<h2>Get Tokyo After Dark</h2><div class="thc-install-options"><div class="thc-install-option" id="thc-android-option"><button class="thc-install-action" id="thc-android-install" type="button" aria-label="Download Android APK"><span class="thc-install-mark"><svg class="thc-platform-logo" viewBox="0 0 24 24" aria-hidden="true" focusable="false" fill="currentColor"><path d="M18.4395 5.5586c-.675 1.1664-1.352 2.3318-2.0274 3.498-.0366-.0155-.0742-.0286-.1113-.043-1.8249-.6957-3.484-.8-4.42-.787-1.8551.0185-3.3544.4643-4.2597.8203-.084-.1494-1.7526-3.021-2.0215-3.4864a1.1451 1.1451 0 0 0-.1406-.1914c-.3312-.364-.9054-.4859-1.379-.203-.475.282-.7136.9361-.3886 1.5019 1.9466 3.3696-.0966-.2158 1.9473 3.3593.0172.031-.4946.2642-1.3926 1.0177C2.8987 12.176.452 14.772 0 18.9902h24c-.119-1.1108-.3686-2.099-.7461-3.0683-.7438-1.9118-1.8435-3.2928-2.7402-4.1836a12.1048 12.1048 0 0 0-2.1309-1.6875c.6594-1.122 1.312-2.2559 1.9649-3.3848.2077-.3615.1886-.7956-.0079-1.1191a1.1001 1.1001 0 0 0-.8515-.5332c-.5225-.0536-.9392.3128-1.0488.5449zm-.0391 8.461c.3944.5926.324 1.3306-.1563 1.6503-.4799.3197-1.188.0985-1.582-.4941-.3944-.5927-.324-1.3307.1563-1.6504.4727-.315 1.1812-.1086 1.582.4941zM7.207 13.5273c.4803.3197.5506 1.0577.1563 1.6504-.394.5926-1.1038.8138-1.584.4941-.48-.3197-.5503-1.0577-.1563-1.6504.4008-.6021 1.1087-.8106 1.584-.4941z"/></svg></span><span class="thc-install-copy"><span class="thc-platform-name">Android</span><span class="thc-install-note" id="thc-android-note"></span></span><svg class="thc-install-arrow" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M12 3v12m-4-4 4 4 4-4M5 17v3h14v-3"/></svg></button></div><div class="thc-install-option"><button class="thc-install-action ios" id="thc-ios-install" type="button" aria-label="Install for iPhone / iPad"><span class="thc-install-mark"><svg class="thc-platform-logo" viewBox="0 0 24 24" aria-hidden="true" focusable="false" fill="currentColor"><path d="M12.152 6.896c-.948 0-2.415-1.078-3.96-1.04-2.04.027-3.91 1.183-4.961 3.014-2.117 3.675-.546 9.103 1.519 12.09 1.013 1.454 2.208 3.09 3.792 3.039 1.52-.065 2.09-.987 3.935-.987 1.831 0 2.35.987 3.96.948 1.637-.026 2.676-1.48 3.676-2.948 1.156-1.688 1.636-3.325 1.662-3.415-.039-.013-3.182-1.221-3.22-4.857-.026-3.04 2.48-4.494 2.597-4.559-1.429-2.09-3.623-2.324-4.39-2.376-2-.156-3.675 1.09-4.61 1.09zM15.53 3.83c.843-1.012 1.4-2.427 1.245-3.83-1.207.052-2.662.805-3.532 1.818-.78.896-1.454 2.338-1.273 3.714 1.338.104 2.715-.688 3.559-1.701"/></svg></span><span class="thc-install-copy"><span class="thc-platform-name">iPhone / iPad</span><span class="thc-install-note">Install with Safari</span></span><svg class="thc-install-arrow" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M9 18l6-6-6-6"/></svg></button></div></div>';
 const androidButton=card.querySelector('#thc-android-install');
 const androidNote=card.querySelector('#thc-android-note');
 if(androidApkUrl){
  androidButton.addEventListener('click',()=>{window.location.assign(androidApkUrl);});
  androidNote.textContent='Download signed APK';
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
  const desktop=document.createElement('button');desktop.type='button';desktop.className='thc-install-desktop';desktop.innerHTML='<svg class="thc-desktop-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><rect x="3" y="4" width="18" height="13" rx="2"/><path d="M12 17v4m-4 0h8"/></svg><span>Install on this computer</span><svg class="thc-install-arrow" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M9 18l6-6-6-6"/></svg>';
  const status=document.createElement('span');status.className='thc-install-note thc-install-status';status.setAttribute('role','status');status.style.textAlign='center';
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