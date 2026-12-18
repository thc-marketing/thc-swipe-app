// Network only: never store private membership content or authentication responses offline.
self.addEventListener('install',()=>self.skipWaiting());
self.addEventListener('activate',event=>event.waitUntil(self.clients.claim()));
self.addEventListener('fetch',event=>{if(event.request.method==='GET'&&event.request.mode==='navigate')event.respondWith(fetch(event.request,{cache:'no-store'}).catch(()=>new Response('Tokyo After Dark requires an internet connection. Please reconnect and try again.',{status:503,headers:{'Content-Type':'text/plain; charset=utf-8','Cache-Control':'no-store'}})));});
// Notification body is always fixed. Only the encrypted role flag is used.
self.addEventListener('push',event=>{
 let role='customer';try{if(event.data?.json()?.role==='creator')role='creator';}catch{}
 const destination=role==='creator'?'/creator-hub.html':'/index.html';
 event.waitUntil(self.registration.showNotification('Tokyo After Dark',{
  body:'You have a new notification. Open the app to view it.',
  tag:'tad-activity-'+role,renotify:false,data:{destination}
 }));
});
self.addEventListener('notificationclick',event=>{
 event.notification.close();
 event.waitUntil((async()=>{
  const creator=event.notification.data?.destination==='/creator-hub.html';
  const dest=creator?'/creator-hub.html':'/index.html';
  const windows=await self.clients.matchAll({type:'window',includeUncontrolled:true});
  const existing=windows.find(client=>{
   const u=new URL(client.url);
   if(u.origin!==self.location.origin)return false;
   return creator?/^\/creator-(hub|messages|live|login)\.html$/.test(u.pathname):/^(\/|\/(index|messages|livestream|browse|profiles|login)\.html)$/.test(u.pathname);
  });
  if(existing){await existing.focus();return;}
  await self.clients.openWindow(dest);
 })());
});
