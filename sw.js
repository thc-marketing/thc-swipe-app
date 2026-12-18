// Network only: never store private membership content or authentication responses offline.
self.addEventListener('install',()=>self.skipWaiting());
self.addEventListener('activate',event=>event.waitUntil(self.clients.claim()));
self.addEventListener('fetch',event=>{if(event.request.method==='GET'&&event.request.mode==='navigate')event.respondWith(fetch(event.request,{cache:'no-store'}).catch(()=>new Response('Tokyo After Dark requires an internet connection. Please reconnect and try again.',{status:503,headers:{'Content-Type':'text/plain; charset=utf-8','Cache-Control':'no-store'}})));});

 // Privacy-preserving web push: never render sender names, message bodies or remote URLs.
 self.addEventListener('push',event=>{
   event.waitUntil(self.registration.showNotification('Tokyo After Dark',{
     body:'You have a new notification. Open the app to view it.',
     tag:'tad-activity',
     renotify:false,
     data:{destination:'/login.html'}
   }));
 });
 self.addEventListener('notificationclick',event=>{
   event.notification.close();
   event.waitUntil((async()=>{
     const windows=await self.clients.matchAll({type:'window',includeUncontrolled:true});
     const existing=windows.find(client=>new URL(client.url).origin===self.location.origin && !/creator-|admin/.test(new URL(client.url).pathname));
     if(existing){await existing.focus();return;}
     await self.clients.openWindow('/login.html');
   })());
 });
