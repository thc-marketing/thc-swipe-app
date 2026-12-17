(()=> {
 const URL='https://dvvyqpdaoprzrarotuin.supabase.co';
 const KEY='sb_publishable_Gr1caEBRuLlT-ieg8Ssh1A_DOurj_24';
 if(!window.supabase?.createClient)return;
 const db=window.supabase.createClient(URL,KEY);
 const styles=document.createElement('style');
 styles.textContent=`
 #adminNav button{position:relative}
 #adminNav .admin-tab-badge{display:none;position:absolute;top:5px;right:7px;min-width:17px;height:17px;padding:0 5px;border-radius:99px;background:#f04483;color:#fff;font:800 10px/17px Inter,system-ui,sans-serif;text-align:center;box-shadow:0 0 0 2px #100d13;pointer-events:none}
 #adminNav .admin-tab-badge.show{display:inline-block}
 @media(max-width:560px){#adminNav .admin-tab-badge{top:3px;right:4px}}
 `;
 document.head.append(styles);
 const mapping=[
  {panel:'pendingPanel',key:'posts'},
  {panel:'storyReviewSection',key:'stories'},
  {panel:'livestreamApprovalSection',key:'live'}
 ];
 const badges={};
 for(const item of mapping){
  const button=document.querySelector('#adminNav button[data-panel="'+item.panel+'"]');
  if(!button)continue;
  const badge=document.createElement('span');badge.className='admin-tab-badge';badge.setAttribute('aria-label','Pending notifications');button.append(badge);badges[item.key]=badge;
 }
 async function update(){
  try{
   const {data:{session},error}=await db.auth.getSession();
   if(error||!session)return;
   const {data:admin}=await db.from('creator_admins').select('user_id').eq('user_id',session.user.id).maybeSingle();
   if(!admin)return;
   const results=await Promise.allSettled([
    db.rpc('list_pending_creator_posts'),
    db.from('creator_stories').select('id',{count:'exact',head:true}).eq('status','pending'),
    fetch(URL+'/functions/v1/thc-live-control',{method:'POST',headers:{'Content-Type':'application/json','apikey':KEY,'Authorization':'Bearer '+session.access_token},body:JSON.stringify({action:'list_all'})}).then(async response=>{const data=await response.json();if(!response.ok)throw new Error(data.error||'Livestream approval check failed');return data})
   ]);
   const counts={
    posts:results[0].status==='fulfilled'&&!results[0].value.error?(results[0].value.data||[]).length:null,
    stories:results[1].status==='fulfilled'&&!results[1].value.error?(results[1].value.count||0):null,
    live:results[2].status==='fulfilled'?(results[2].value.requests||[]).filter(x=>x.status==='scheduled'&&!x.approved_at).length:null
   };
   for(const [key,badge] of Object.entries(badges)){
    const value=counts[key];
    if(value===null)continue;
    badge.textContent=value>99?'99+':String(value);
    badge.classList.toggle('show',value>0);
    badge.title=value+' pending '+(key==='live'?'livestream approval':key==='stories'?'story approval':'creator post review')+(value===1?'':'s');
   }
  }catch(error){console.warn('Admin tab notifications could not refresh:',error)}
 }
 update();
 window.setInterval(update,15000);
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)update()});
})();