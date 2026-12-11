(()=> {
  const SUPABASE_URL='https://lsnovkbiyrmjvbfbvold.supabase.co';
  const SUPABASE_KEY='sb_publishable_lqJIutZiKTbpCr-SqrTPPw_rlR43QhO';
  if(!window.supabase?.createClient || document.getElementById('thcAdminNotice'))return;
  const db=window.supabase.createClient(SUPABASE_URL,SUPABASE_KEY);
  const style=document.createElement('style');
  style.textContent=`
  #thcAdminNotice{position:fixed;right:22px;bottom:22px;z-index:99999;font:14px/1.4 Inter,system-ui,sans-serif}
  #thcAdminNoticeToggle{position:relative;display:flex;align-items:center;gap:9px;padding:13px 16px;border:1px solid #f24d9880;border-radius:999px;background:linear-gradient(120deg,#f66bab,#e83f8d);color:#190d16;font-weight:850;box-shadow:0 8px 30px #0009;cursor:pointer}
  #thcAdminNoticeCount{display:none;min-width:22px;height:22px;padding:2px 6px;border-radius:99px;background:#171019;color:#fff;font-size:12px;text-align:center}
  #thcAdminNoticeCount.show{display:inline-block}
  #thcAdminNoticePanel{display:none;position:absolute;right:0;bottom:58px;width:min(340px,calc(100vw - 28px));max-height:60vh;overflow:auto;padding:14px;border:1px solid #493447;border-radius:16px;background:#17121b;color:#fff8fc;box-shadow:0 12px 42px #000b}
  #thcAdminNoticePanel.open{display:block}
  #thcAdminNoticePanel h3{margin:0 0 10px;font-size:16px}
  .thc-notice-row{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:11px 0;border-top:1px solid #ffffff18;color:#fff8fc;text-decoration:none}
  .thc-notice-row small{display:block;color:#b8aab7}
  .thc-notice-pill{min-width:25px;padding:4px 8px;text-align:center;border-radius:99px;background:#f24d98;color:#190d16;font-weight:900}
  #thcAdminNoticeFoot{margin-top:10px;color:#b8aab7;font-size:11px}
  @media(max-width:520px){#thcAdminNotice{right:14px;bottom:14px}#thcAdminNoticeToggle{padding:12px 14px}}
  `;
  document.head.append(style);
  const wrap=document.createElement('div');wrap.id='thcAdminNotice';
  wrap.innerHTML='<div id="thcAdminNoticePanel" role="dialog" aria-label="Admin notifications"><h3>Admin notifications</h3><div id="thcAdminNoticeRows">Checking requests…</div><div id="thcAdminNoticeFoot">Updates automatically every 15 seconds.</div></div><button id="thcAdminNoticeToggle" type="button" aria-expanded="false"><span aria-hidden="true">🔔</span> Notifications <span id="thcAdminNoticeCount">0</span></button>';
  document.body.append(wrap);
  const panel=wrap.querySelector('#thcAdminNoticePanel'),toggle=wrap.querySelector('#thcAdminNoticeToggle'),rows=wrap.querySelector('#thcAdminNoticeRows'),count=wrap.querySelector('#thcAdminNoticeCount');
  toggle.addEventListener('click',()=>{const open=panel.classList.toggle('open');toggle.setAttribute('aria-expanded',String(open))});
  document.addEventListener('click',e=>{if(!wrap.contains(e.target)){panel.classList.remove('open');toggle.setAttribute('aria-expanded','false')}});
  const items=[
    {key:'live',label:'Livestream approvals',panel:'livestreamApprovalSection'},
    {key:'stories',label:'Stories awaiting approval',panel:'storyReviewSection'},
    {key:'posts',label:'Creator posts awaiting review',panel:'pendingPanel'}
  ];
  async function refresh(){
    try{
      const {data:{session},error:sessionError}=await db.auth.getSession();
      if(sessionError)throw sessionError;
      if(!session){wrap.style.display='none';return}
      const {data:admin,error:adminError}=await db.from('creator_admins').select('user_id').eq('user_id',session.user.id).maybeSingle();
      if(adminError)throw adminError;
      if(!admin){wrap.style.display='none';return}
      wrap.style.display='';
      const [liveResult,storyResult,postResult]=await Promise.allSettled([
        fetch(SUPABASE_URL+'/functions/v1/thc-live-control',{method:'POST',headers:{'Content-Type':'application/json','apikey':SUPABASE_KEY,'Authorization':'Bearer '+session.access_token},body:JSON.stringify({action:'list_all'})}).then(async r=>{const j=await r.json();if(!r.ok)throw new Error(j.error||'Livestream request failed');return j}),
        db.from('creator_stories').select('id',{count:'exact',head:true}).eq('status','pending'),
        db.rpc('list_pending_creator_posts')
      ]);
      const values={live:0,stories:0,posts:0};
      if(liveResult.status==='fulfilled')values.live=(liveResult.value.requests||[]).filter(x=>x.status==='scheduled'&&!x.approved_at).length;
      if(storyResult.status==='fulfilled'&&!storyResult.value.error)values.stories=storyResult.value.count||0;
      if(postResult.status==='fulfilled'&&!postResult.value.error)values.posts=postResult.value.data?.length||0;
      const total=Object.values(values).reduce((a,b)=>a+b,0);
      count.textContent=total>99?'99+':String(total);count.classList.toggle('show',total>0);
      rows.replaceChildren();
      let hasError=false;
      for(const item of items){
        const n=values[item.key],a=document.createElement('a');a.className='thc-notice-row';a.href='./creator-admin.html?panel='+encodeURIComponent(item.panel);a.target='_top';
        const label=document.createElement('span');label.textContent=item.label;
        const sub=document.createElement('small');sub.textContent=n? n+' waiting for your review':'No pending requests';
        label.append(sub);const pill=document.createElement('span');pill.className='thc-notice-pill';pill.textContent=n;a.append(label,pill);rows.append(a);
      }
      [liveResult,storyResult,postResult].forEach((r,i)=>{if(r.status==='rejected'||(r.status==='fulfilled'&&r.value?.error))hasError=true});
      const foot=wrap.querySelector('#thcAdminNoticeFoot');foot.textContent=hasError?'Some request counts could not be refreshed. Open the admin review page to check.':'Updates automatically every 15 seconds.';
    }catch(e){rows.textContent='Notifications unavailable: '+(e.message||String(e))}
  }
  refresh();
  window.setInterval(refresh,15000);
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)refresh()});
})();