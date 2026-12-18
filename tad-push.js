/* Tokyo After Dark: opt-in, per-session Web Push. No private message content leaves the app. */
(()=>{
'use strict';
const endpoint='https://dvvyqpdaoprzrarotuin.supabase.co/functions/v1/tad-web-push';
const apiKey='sb_publishable_Gr1caEBRuLlT-ieg8Ssh1A_DOurj_24';
const isNative=()=>!!window.Capacitor?.isNativePlatform?.()||/; wv\)/.test(navigator.userAgent);
const ios=()=>/iPad|iPhone|iPod/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
const standalone=()=>matchMedia('(display-mode: standalone)').matches||navigator.standalone===true;
const available=()=>!isNative()&&'serviceWorker'in navigator&&'PushManager'in window&&'Notification'in window&&(!ios()||standalone());
const decodeKey=s=>Uint8Array.from(atob(s.replace(/-/g,'+').replace(/_/g,'/')+'='.repeat((4-s.length%4)%4)),c=>c.charCodeAt(0));
async function call(db,role,action,data={}){
 const {data:{session},error}=await db.auth.getSession();
 if(error||!session?.access_token)throw Error('Please sign in again.');
 const res=await fetch(endpoint,{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+session.access_token,apikey:apiKey},body:JSON.stringify({role,action,...data}),cache:'no-store'});
 const result=await res.json().catch(()=>({}));
 if(!res.ok)throw Error(result.error||'Notification service unavailable.');
 return result;
}
async function getRegistration(){
 await navigator.serviceWorker.register('/sw.js',{updateViaCache:'none'});
 return navigator.serviceWorker.ready;
}
async function logout(db,role){
 if(!available())return;
 try{
  const reg=await navigator.serviceWorker.getRegistration('/');
  const sub=await reg?.pushManager.getSubscription();
  if(!sub)return;
  // Revoke the browser subscription even if the server has already revoked the old session.
  try{await Promise.race([call(db,role,'unsubscribe',{endpoint:sub.endpoint}),new Promise(r=>setTimeout(r,900))]);}catch{}
  await sub.unsubscribe();
 }catch{}
}
function mount(db,role,host,before=null){
 if(!host||host.querySelector('[data-tad-push]'))return;
 const box=document.createElement('section');box.dataset.tadPush='';box.style.cssText='margin:10px 0;padding:12px 10px;border:1px solid #ffffff20;border-radius:12px;background:#ffffff06;color:inherit';
 const title=document.createElement('strong');title.textContent='Device notifications';title.style.cssText='display:block;font-size:13px;margin-bottom:5px';
 const note=document.createElement('p');note.textContent='Private alerts, even when the app is closed.';note.style.cssText='font-size:12px;line-height:1.5;color:inherit;opacity:.8;margin:0 0 10px';
 const row=document.createElement('div');row.style.cssText='display:flex;flex-wrap:wrap;gap:8px';
 const toggle=document.createElement('button');toggle.type='button';toggle.textContent='Checking…';toggle.disabled=true;toggle.style.cssText='border:1px solid #e9509d88;background:#f04c91;color:#170c15;font-size:12px;font-weight:800;border-radius:9px;padding:9px 11px;min-height:36px';
 const test=document.createElement('button');test.type='button';test.textContent='Send test';test.hidden=true;test.style.cssText='border:1px solid #ffffff30;background:#ffffff0c;color:inherit;font-size:12px;border-radius:9px;padding:9px 11px;min-height:36px';
 const status=document.createElement('p');status.setAttribute('role','status');status.style.cssText='font-size:12px;margin:7px 0 0;line-height:1.45';
 row.append(toggle,test);box.append(title,note,row,status);host.insertBefore(box,before);
 if(!available()){
  row.hidden=true;row.style.display='none';
  status.textContent=isNative()?'Device alerts need a native Android app update.':ios()&&!standalone()?'Install this app on your iPhone or iPad Home Screen first.':'Device alerts are unavailable in this browser.';
  return;
 }
 let registration,applicationServerKey,enabled=false,busy=false,sub;
 function paint(){
  toggle.textContent=enabled?'Turn notifications off':'Enable notifications';
  toggle.disabled=busy||!registration||!applicationServerKey||Notification.permission==='denied';
  test.hidden=!enabled;test.disabled=busy;
  if(Notification.permission==='denied')status.textContent='Notifications are blocked. Allow them in your device or browser settings.';
 }
 async function init(){
  try{
   const [reg,key]=await Promise.all([getRegistration(),call(db,role,'key')]);
   registration=reg;applicationServerKey=decodeKey(key.publicKey);
   sub=await registration.pushManager.getSubscription();
   if(sub){const result=await call(db,role,'status',{endpoint:sub.endpoint});enabled=result.enabled&&Notification.permission==='granted';}
   status.textContent=enabled?'Notifications are enabled on this device.':'Notifications are off on this device.';
  }catch{status.textContent='Could not connect to notifications. Refresh this page to retry.';}
  finally{paint()}
 }
 toggle.onclick=async()=>{
  if(busy)return;busy=true;paint();
  try{
   if(enabled){
    if(sub){await call(db,role,'unsubscribe',{endpoint:sub.endpoint});await sub.unsubscribe();}
    enabled=false;sub=null;status.textContent='Notifications are off on this device.';
   }else{
    const permission=Notification.permission==='granted'?'granted':await Notification.requestPermission();
    if(permission!=='granted'){status.textContent='Permission was not granted.';return;}
    if(sub){await sub.unsubscribe();sub=null;}
    sub=await registration.pushManager.subscribe({userVisibleOnly:true,applicationServerKey});
    try{await call(db,role,'subscribe',{subscription:sub.toJSON()});enabled=true;status.textContent='Notifications are enabled on this device.';}
    catch(e){await sub.unsubscribe().catch(()=>{});sub=null;throw e;}
   }
  }catch(e){status.textContent=e.message||'Could not update notifications. Try again.';}
  finally{busy=false;paint()}
 };
 test.onclick=async()=>{
  if(busy||!sub||!enabled)return;busy=true;paint();
  try{await call(db,role,'test',{endpoint:sub.endpoint});status.textContent='Test queued. Close or minimize the app; allow up to two minutes.';}
  catch(e){status.textContent=e.message||'Could not queue a test.';}
  finally{busy=false;paint()}
 };
 init();
}
window.tadPush={mount,logout};
})();