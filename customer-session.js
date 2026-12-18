/* Customer app session enforcement. Never sign out other sessions when this device loses access. */
(()=>{
'use strict';
const current=()=>location.pathname+location.search;
const login=(reason='')=>'/login.html?'+(reason?'reason='+encodeURIComponent(reason)+'&':'')+'next='+encodeURIComponent(current());
const hide=()=>{
 document.documentElement.classList.remove('thc-membership-ready');
 document.documentElement.style.visibility='hidden';
};
let leaving=false;
async function replaceSession(db){
 if(leaving)return; leaving=true;hide();
 window.dispatchEvent(new Event('thc-session-replaced'));
 document.querySelectorAll('video,audio').forEach(m=>{try{m.pause();m.muted=true;}catch(_){}});
 // Local only: never invalidate the newly signed-in device.
 try{await Promise.race([db.auth.signOut({scope:'local'}),new Promise(resolve=>setTimeout(resolve,1000))]);}catch(_){}
 location.replace(login('session_replaced'));
}
async function status(db){
 const {data,error}=await db.rpc('customer_app_access_status');
 if(error)throw error;
 if(!['allowed','membership_required','session_replaced'].includes(data))throw new Error('Invalid access response');
 return data;
}
async function gate(db,initial){
 if(leaving)return false;
 const result=await status(db);
 if(result==='session_replaced'){await replaceSession(db);return false;}
 if(result!=='allowed'){
  if(initial||!leaving){leaving=true;hide();location.replace('/preview.html');}
  return false;
 }
 document.documentElement.style.visibility='';
 document.documentElement.classList.add('thc-membership-ready');
 return true;
}
async function start(db){
 try{
  const {data:{user},error}=await db.auth.getUser();
  if(error||!user){hide();location.replace(login());return false;}
  if(!await gate(db,true))return false;
  let inFlight=false;
  const recheck=async()=>{
   if(leaving||inFlight||document.hidden)return;
   inFlight=true;
   try{await gate(db,false);}
   catch(_){hide();}
   finally{inFlight=false;}
  };
  window.setInterval(recheck,10000);
  window.addEventListener('focus',recheck);
  window.addEventListener('pageshow',recheck);
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)recheck();});
  return true;
 }catch(error){console.error('Membership verification failed',error);hide();location.replace('/preview.html');return false;}
}
window.thcCustomerSession={start,status,replaceSession};
})();
