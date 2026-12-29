self.addEventListener('install',()=>self.skipWaiting());
self.addEventListener('activate',e=>e.waitUntil(self.clients.claim()));
// Device notifications are shown only after a player opts in on this device.
self.addEventListener('push',e=>{
 let data;try{data=e.data.json()}catch{return}
 if(data?.type!=='friend-online')return;
 e.waitUntil(self.registration.showNotification('Garbage Rummy',{body:String(data.body||'A friend is online and would like to play.').slice(0,180),icon:'/icon-192.png',badge:'/icon-192.png',tag:'gr-friend-online-'+String(data.tag||'friend').slice(0,40),data:{url:'/?friends=1'}}));
});
self.addEventListener('notificationclick',e=>{
 e.notification.close();
 e.waitUntil((async()=>{
  const url=new URL('/?friends=1',self.location.origin).href,clients=await self.clients.matchAll({type:'window',includeUncontrolled:true});
  const client=clients.find(c=>new URL(c.url).origin===self.location.origin);
  if(client){await client.focus();client.postMessage({type:'gr-open-friends'});return}
  await self.clients.openWindow(url);
 })());
});
