(()=>{
'use strict';
// Native Android uses the WebView directly, not the PWA installation lifecycle.
const nativeAndroid=window.Capacitor?.isNativePlatform?.()===true && window.Capacitor?.getPlatform?.()==='android';
if(nativeAndroid){
  if('serviceWorker' in navigator)navigator.serviceWorker.getRegistrations().then(regs=>Promise.all(regs.filter(r=>r.scope===location.origin+'/').map(r=>r.unregister()))).catch(console.warn);
  document.documentElement.classList.add('thc-standalone');
  return;
}
let deferredPrompt=null;
const standalone=()=>matchMedia('(display-mode: standalone)').matches||navigator.standalone===true;
window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();deferredPrompt=e;});
if('serviceWorker' in navigator)navigator.serviceWorker.register('/sw.js').catch(console.warn);
function init(){
if(standalone()){document.documentElement.classList.add('thc-standalone');return;}
const style=document.createElement('style');
style.textContent='.thc-install-card{margin:20px auto;padding:16px;border:1px solid #e8c17b55;border-radius:16px;background:#17101c;color:#fff8fc;max-width:420px;text-align:left}.thc-install-card p{font-size:13px;line-height:1.5;margin:8px 0;color:#c6b5c3}.thc-install-card button,.thc-install-dialog button{padding:12px 16px;border:1px solid #e8c17b;border-radius:10px;background:#e8c17b;color:#17101c;font:inherit;font-weight:700;cursor:pointer}.thc-install-dialog{width:min(420px,calc(100% - 32px));box-sizing:border-box;border:1px solid #e8c17b66;border-radius:20px;padding:24px;background:#211925;color:#fff8fc;font:inherit}.thc-install-dialog::backdrop{background:#000b}.thc-install-dialog p{line-height:1.6}.thc-install-dialog button{width:100%;margin-top:12px}';
document.head.append(style);
const card=document.createElement('section');card.className='thc-install-card';card.innerHTML='<strong>Tokyo After Dark app</strong><p>Install Tokyo After Dark on your device for quick access in its own app window.</p><button type="button">Install Tokyo After Dark app</button>';
const dialog=document.createElement('dialog');dialog.className='thc-install-dialog';dialog.innerHTML='<h2>Install Tokyo After Dark</h2><p class="thc-install-instructions"></p><form method="dialog"><button>Got it</button></form>';
document.body.append(dialog);
const host=document.querySelector('.panel')||document.querySelector('main')||document.body;host.append(card);
card.querySelector('button').addEventListener('click',async()=>{
if(deferredPrompt){const p=deferredPrompt;deferredPrompt=null;try{await p.prompt();const result=await p.userChoice;if(result.outcome==='accepted')card.remove();return;}catch(e){console.warn(e);}}
const ios=/iPhone|iPad|iPod/i.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
const android=/Android/i.test(navigator.userAgent);
dialog.querySelector('p').textContent=ios?'Open this page in Safari. Tap Share, choose Add to Home Screen, enable Open as Web App if shown, then tap Add.':android?'Open this page in Chrome. Tap the three-dot menu, choose Install app or Add to Home screen, then confirm.':'In Chrome or Edge, open the browser menu and look for Install app. On supported Mac versions, Safari also offers File → Add to Dock. If installation is unavailable, try an updated supported browser.';
if(typeof dialog.showModal==='function')dialog.showModal();else alert(dialog.querySelector('p').textContent);
});
window.addEventListener('appinstalled',()=>{card.remove();if(dialog.open)dialog.close();});
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init);else init();
})();