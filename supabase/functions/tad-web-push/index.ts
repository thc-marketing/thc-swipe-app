import { createClient } from 'npm:@supabase/supabase-js@2.49.4';
import webpush from 'npm:web-push@3.6.7';

const origin='https://thc-swipe-app.thc-girls.workers.dev';
const db=createClient(Deno.env.get('SUPABASE_URL')!,Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,{auth:{persistSession:false,autoRefreshToken:false}});
const cors={'Access-Control-Allow-Origin':origin,'Access-Control-Allow-Methods':'POST, OPTIONS','Access-Control-Allow-Headers':'authorization, apikey, content-type, x-client-info','Vary':'Origin'};
const reply=(data:unknown,status=200)=>new Response(JSON.stringify(data),{status,headers:{...cors,'Content-Type':'application/json','Cache-Control':'no-store'}});
const b64=(bytes:Uint8Array)=>btoa(String.fromCharCode(...bytes)).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
const decode=(s:string)=>atob(s.replace(/-/g,'+').replace(/_/g,'/')+'='.repeat((4-s.length%4)%4));
const uuid=(v:unknown)=>typeof v==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
const allowedEndpoint=(value:unknown)=>{
 if(typeof value!=='string'||value.length>2048||value.length<20)return false;
 try{const u=new URL(value),h=u.hostname.toLowerCase();return u.protocol==='https:'&&!u.port&&!u.username&&!u.password&&!u.hash&&(h==='fcm.googleapis.com'||h==='updates.push.services.mozilla.com'||h==='web.push.apple.com'||h.endsWith('.push.apple.com')||h.endsWith('.notify.windows.com'));}catch{return false;}
};
const safeEqual=(a:string,b:string)=>{if(a.length!==b.length)return false;let n=0;for(let i=0;i<a.length;i++)n|=a.charCodeAt(i)^b.charCodeAt(i);return n===0;};
async function settings(){
 let {data,error}=await db.from('tad_push_settings').select('dispatch_secret,vapid_public,vapid_private').eq('id',1).single();
 if(error||!data)throw new Error('Settings unavailable');
 if(!data.vapid_public||!data.vapid_private){
  const keys=webpush.generateVAPIDKeys();
  const {error:writeError}=await db.from('tad_push_settings').update({vapid_public:keys.publicKey,vapid_private:keys.privateKey}).eq('id',1).is('vapid_public',null);
  if(writeError)throw new Error('Key initialization failed');
  const refreshed=await db.from('tad_push_settings').select('dispatch_secret,vapid_public,vapid_private').eq('id',1).single();
  if(refreshed.error||!refreshed.data?.vapid_public||!refreshed.data?.vapid_private)throw new Error('Key unavailable');
  data=refreshed.data;
 }
 return data;
}
async function eligible(user:string,session:string,role:string,aal2:boolean){
 const {data,error}=await db.rpc('tad_push_eligible',{p_user:user,p_session:session,p_role:role,p_aal2:aal2});
 if(error)throw new Error('Access check unavailable');
 return data===true;
}
function details(row:any,key:any){
 if(!allowedEndpoint(row.endpoint))throw new Error('Unsupported push endpoint');
 return webpush.generateRequestDetails({endpoint:row.endpoint,keys:{p256dh:row.p256dh,auth:row.auth_key}},JSON.stringify({role:row.app_role==='creator'?'creator':'customer'}),{TTL:300,urgency:'normal',topic:'tad-activity',contentEncoding:'aes128gcm',vapidDetails:{subject:origin,publicKey:key.vapid_public,privateKey:key.vapid_private}});
}
async function send(row:any,key:any){
 const d=details(row,key);
 const response=await fetch(d.endpoint,{method:'POST',headers:d.headers,body:d.body,redirect:'error',signal:AbortSignal.timeout(8000)});
 await response.body?.cancel();return response.status;
}
async function dispatch(key:any){
 const {data,error}=await db.rpc('tad_push_claim');
 if(error)throw new Error('Queue unavailable');
 const result={claimed:data?.length||0,sent:0,expired:0,retry:0,rejected:0,failed:0};
 async function finish(row:any,kind:string){
  let q=db.from('tad_push_subscriptions').update(kind==='sent'?{pending_at:null,claimed_at:null,attempts:0,last_sent_at:new Date().toISOString()}:{pending_at:null,claimed_at:null,attempts:0}).eq('id',row.id).eq('session_id',row.session_id).eq('claimed_at',row.claimed_at).eq('pending_at',row.pending_at);
  const done=await q.select('id');
  if(done.error)throw new Error('Queue finish failed');
  if(!done.data?.length){const r=await db.from('tad_push_subscriptions').update(kind==='sent'?{claimed_at:null,last_sent_at:new Date().toISOString()}:{claimed_at:null}).eq('id',row.id).eq('session_id',row.session_id).eq('claimed_at',row.claimed_at);if(r.error)throw new Error('Queue release failed');}
 }
 async function work(row:any){
  try{
   if(!await eligible(row.user_id,row.session_id,row.app_role,row.aal2)){await finish(row,'rejected');result.rejected++;return;}
   // Re-read the claimed row to reject re-registration or unsubscribe before send.
   const current=await db.from('tad_push_subscriptions').select('id').eq('id',row.id).eq('session_id',row.session_id).eq('claimed_at',row.claimed_at).maybeSingle();
   if(current.error)throw new Error('Claim check failed');
   if(!current.data)return;
   const status=await send(row,key);
   if(status>=200&&status<300){await finish(row,'sent');result.sent++;}
   else if(status===404||status===410){const r=await db.from('tad_push_subscriptions').delete().eq('id',row.id).eq('session_id',row.session_id).eq('claimed_at',row.claimed_at);if(r.error)throw new Error('Expired subscription cleanup failed');result.expired++;}
   else if(status===429||status>=500){const r=await db.from('tad_push_subscriptions').update({claimed_at:null}).eq('id',row.id).eq('session_id',row.session_id).eq('claimed_at',row.claimed_at);if(r.error)throw new Error('Retry failed');result.retry++;}
   else {await finish(row,'failed');result.failed++;}
  }catch{await db.from('tad_push_subscriptions').update({claimed_at:null}).eq('id',row.id).eq('session_id',row.session_id).eq('claimed_at',row.claimed_at);result.retry++;}
 }
 for(let i=0;i<(data||[]).length;i+=10)await Promise.all(data.slice(i,i+10).map(work));
 console.log('Push dispatch summary',result);
 return result;
}
Deno.serve(async req=>{
 if(req.method==='OPTIONS')return new Response(null,{status:204,headers:cors});
 if(req.method!=='POST')return reply({error:'POST required'},405);
 try{
  // Only the database scheduler has the randomly generated internal dispatch credential.
  const internal=req.headers.get('x-tad-push-dispatch');
  if(internal){
   const body=await req.json().catch(()=>({}));
   const [stamp,signature,...extra]=internal.split('.');
   if(extra.length||!/^\d{10}$/.test(stamp||'')||!(/^[a-f0-9]{64}$/.test(signature||''))||Math.abs(Date.now()/1000-Number(stamp))>120||!['health','dispatch'].includes(body.action))return reply({error:'Unauthorized'},401);
   const s=await db.from('tad_push_settings').select('dispatch_secret').eq('id',1).single();
   if(s.error||!s.data)return reply({error:'Unauthorized'},401);
   const signingKey=await crypto.subtle.importKey('raw',new TextEncoder().encode(s.data.dispatch_secret),{name:'HMAC',hash:'SHA-256'},false,['sign']);
   const expected=Array.from(new Uint8Array(await crypto.subtle.sign('HMAC',signingKey,new TextEncoder().encode(stamp+':'+body.action))),x=>x.toString(16).padStart(2,'0')).join('');
   if(!safeEqual(signature,expected))return reply({error:'Unauthorized'},401);
   const key=await settings();
   if(body.action==='health'){
    const sample=webpush.generateVAPIDKeys();
    const d=details({endpoint:'https://fcm.googleapis.com/fcm/send/tad-local-health',p256dh:sample.publicKey,auth_key:b64(crypto.getRandomValues(new Uint8Array(16))),app_role:'creator'},key);
    return reply({ready:!!(d.body&&d.headers.Authorization),encryption:'aes128gcm',deliveryTest:'not sent'});
   }
   if(body.action!=='dispatch')return reply({error:'Invalid action'},400);
   return reply(await dispatch(key));
  }
  if(req.headers.get('origin')!==origin)return reply({error:'Unauthorized origin'},403);
  const auth=req.headers.get('authorization')||'';
  const token=auth.startsWith('Bearer ')?auth.slice(7):'';
  if(!token||token.length>10000)return reply({error:'Sign in required'},401);
  const {data:identity,error:authError}=await db.auth.getUser(token);
  if(authError||!identity.user)return reply({error:'Sign in required'},401);
  let claims;try{claims=JSON.parse(decode(token.split('.')[1]||''));}catch{return reply({error:'Invalid session'},401);}
  const user=identity.user.id,session=claims.session_id,aal2=claims.aal==='aal2';
  if(!uuid(session)||claims.sub!==user||claims.role!=='authenticated')return reply({error:'Invalid session'},401);
  if(Number(req.headers.get('content-length')||0)>8192)return reply({error:'Request too large'},413);
  const raw=await req.text();if(raw.length>8192)return reply({error:'Request too large'},413);
  const body=JSON.parse(raw),role=body.role;
  if(!['creator','customer'].includes(role))return reply({error:'Invalid app'},400);
  if(!await eligible(user,session,role,aal2))return reply({error:'Session or access no longer valid'},403);
  if(body.action==='key'){const key=await settings();return reply({publicKey:key.vapid_public});}
  const own=()=>db.from('tad_push_subscriptions').select('id,endpoint,last_sent_at,pending_at,attempts').eq('user_id',user).eq('app_role',role).eq('session_id',session);
  if(body.action==='status'){
   const {data,error}=await own().maybeSingle();if(error)throw error;
   return reply({enabled:!!(data&&data.endpoint===body.endpoint),lastSentAt:data&&data.endpoint===body.endpoint?data.last_sent_at:null});
  }
  if(body.action==='subscribe'){
   const s=body.subscription||{},k=s.keys||{};
   if(!allowedEndpoint(s.endpoint)||typeof k.p256dh!=='string'||!(/^[A-Za-z0-9_-]{87}$/.test(k.p256dh))||typeof k.auth!=='string'||!(/^[A-Za-z0-9_-]{22}$/.test(k.auth)))return reply({error:'Invalid push subscription'},400);
   if(decode(k.p256dh).charCodeAt(0)!==4)return reply({error:'Invalid push key'},400);
   const existing=await own().maybeSingle();if(existing.error)throw existing.error;
   if(existing.data?.endpoint===s.endpoint)return reply({enabled:true});
   const {error}=await db.from('tad_push_subscriptions').upsert({user_id:user,session_id:session,app_role:role,aal2,endpoint:s.endpoint,p256dh:k.p256dh,auth_key:k.auth,enabled_at:new Date().toISOString(),pending_at:null,claimed_at:null,attempts:0,last_sent_at:null},{onConflict:'user_id,app_role'});
   if(error)return reply({error:'Could not register this browser. Turn notifications off and try again.'},409);
   return reply({enabled:true});
  }
  if(body.action==='unsubscribe'){
   const {error}=await db.from('tad_push_subscriptions').delete().eq('user_id',user).eq('session_id',session).eq('app_role',role).eq('endpoint',body.endpoint||'');
   if(error)throw error;return reply({enabled:false});
  }
  if(body.action==='test'){
   const {data,error}=await own().maybeSingle();if(error)throw error;
   if(!data||data.endpoint!==body.endpoint)return reply({error:'Enable notifications first'},409);
   if((data.pending_at&&Date.now()-Date.parse(data.pending_at)<15*60*1000&&data.attempts<3)||(data.last_sent_at&&Date.now()-Date.parse(data.last_sent_at)<60000))return reply({error:'A notification was recently queued. Please wait a minute.'},429);
   const reset=db.from('tad_push_subscriptions').update({pending_at:new Date().toISOString(),attempts:0,claimed_at:null}).eq('id',data.id).eq('session_id',session);const {error:q}=await (data.pending_at?reset.eq('pending_at',data.pending_at):reset.is('pending_at',null));
   if(q)throw q;return reply({queued:true});
  }
  return reply({error:'Invalid action'},400);
 }catch(e){console.error('Push request failed',e instanceof Error?e.name:'database error');return reply({error:'Notification service temporarily unavailable'},500);}
});
