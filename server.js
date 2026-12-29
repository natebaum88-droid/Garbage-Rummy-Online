const http=require('http'),fs=require('fs'),path=require('path');
const WebSocket=require('ws');
const {createGame}=require('./game-engine'),GRBots=require('./bot-ai');
// Retain compact, public-action learning between online games. Set BOT_MEMORY_STORE to a durable path on your host.
const botStore=process.env.BOT_MEMORY_STORE||path.join(__dirname,'bot-learning.json');
let learned={};try{learned=JSON.parse(fs.readFileSync(botStore,'utf8'))}catch{}
let botWriteTimer=null,botData=null;
const botMemory=GRBots.createMemory(learned,data=>{botData=data;if(botWriteTimer)return;botWriteTimer=setTimeout(()=>{botWriteTimer=null;try{const tmp=botStore+'.tmp';fs.writeFileSync(tmp,JSON.stringify(botData),{mode:0o600});fs.renameSync(tmp,botStore)}catch(e){console.warn('Bot learning could not be saved:',e.message)}},250);botWriteTimer.unref()});
const GAME_PROTOCOL=2;
const PORT=Number(process.env.PORT||3000),rooms=new Map();
const types={'/':'text/html; charset=utf-8','/index.html':'text/html; charset=utf-8','/voice.js':'application/javascript','/sw.js':'application/javascript','/manifest.webmanifest':'application/manifest+json','/icon.svg':'image/svg+xml','/icon-192.png':'image/png','/icon-512.png':'image/png'};
const crypto=require('crypto'),WebPush=require('./web-push'),pushConfig=WebPush.config();
const profiles=new Map(), sessions=new Map(), invites=new Map(), parties=new Map(), partyOf=new Map();
const closedRoomCodes=new Map();
// Private, time-limited friend requests. They are independent of the current
// room so an accepted next-game plan survives both players leaving that room.
const playRequests=new Map(),playJoinTickets=new Map();
const online=id=>Date.now()-(sessions.get(id)||0)<45000;
function playerRoom(id){
 for(const r of rooms.values())if([...r.clients].some(w=>validPlayer(r,w)&&w.friendIdentity===id))return r;
 return null;
}
function currentGame(r){return r?.game.snapshot(r.hostKey)?.statsGameId||null}
function canJoinRequest(q){
 const r=q.room;
 if(!r||rooms.get(r.code)!==r||playerRoom(q.to)!==r||playerRoom(q.from)||profiles.get(q.from)?.inGame||!validPlayer(r,r.host)||q.gameId&&currentGame(r)!==q.gameId)return false;
 const state=r.game.publicState();
 return state.ph==='lobby'?state.players.length<16:['ready','play','end'].includes(state.ph)&&state.players.some(p=>p.bot);
}
function availableForNext(id){return online(id)&&!profiles.get(id)?.inGame&&!playerRoom(id)}
function cleanPlayRequests(){
 const now=Date.now();
 for(const [key,q] of playRequests){
  if(q.expires<=now||!mutualFriends(q.from,q.to)){playRequests.delete(key);continue}
  if(['pending','host','join'].includes(q.state)&&q.room&&(!rooms.has(q.room.code)||rooms.get(q.room.code)!==q.room||q.gameId&&currentGame(q.room)!==q.gameId)){
   if(q.state==='pending'){q.room=null;q.gameId=null}else{q.state='closed';q.expires=now+600000}
  }
 }
 for(const [key,t] of playJoinTickets)if(t.expires<=now||!playRequests.has(t.request.id)||t.request.state!=='join')playJoinTickets.delete(key);
}
function newPlayRequest(from,to){
 const room=playerRoom(to);
 const q={id:crypto.randomUUID(),from,to,room,gameId:currentGame(room),created:Date.now(),expires:Date.now()+600000,state:'pending'};
 playRequests.set(q.id,q);return q;
}
function closePlayRequest(q){q.state='closed';q.expires=Date.now()+600000}
function approvePlayRequest(q){
 if(!canJoinRequest(q))return false;
 q.state='join';q.expires=Date.now()+120000;return true;
}
function playRequestsFor(id){
 return [...playRequests.values()].filter(q=>q.from===id||q.to===id||q.state==='host'&&q.room?.host.friendIdentity===id).map(q=>{
  const role=q.from===id?'from':q.to===id?'to':'host',other=profiles.get(role==='from'?q.to:q.from);
  return {id:q.id,role,state:q.state,name:other?.name||'Friend',avatar:other?.avatar,friendName:profiles.get(q.to)?.name||'Friend',
   friendId:role==='from'?q.to:q.from,canJoin:['pending','host','join'].includes(q.state)&&canJoinRequest(q),readyNext:q.state==='next'&&availableForNext(q.from)&&availableForNext(q.to)};
 });
}
function nextParty(q,host){
 if(q.state!=='next'||![q.from,q.to].includes(host)||!availableForNext(q.from)||!availableForNext(q.to))return 'Both players must finish their current games and be online.';
 const members=[q.from,q.to];
 if(members.some(x=>partyOf.has(x)))return 'Leave your existing game group before starting the next game.';
 const group={id:crypto.randomUUID(),members,accepted:[],host,launched:true,launchedAt:Date.now()};
 do{group.code=crypto.randomBytes(4).toString('hex')}while(rooms.has('rummy-'+group.code)||roomWasEnded('rummy-'+group.code));
 parties.set(group.id,group);for(const x of members)partyOf.set(x,group.id);
 q.state='launched';q.expires=Date.now()+600000;return null;
}
function markRoomEnded(code){
 closedRoomCodes.delete(code);closedRoomCodes.set(code,Date.now()+86400000);
 while(closedRoomCodes.size>10000)closedRoomCodes.delete(closedRoomCodes.keys().next().value);
}
function roomWasEnded(code){
 const until=closedRoomCodes.get(code);if(!until)return false;
 if(until<=Date.now()){closedRoomCodes.delete(code);return false}return true;
}
function retireParty(group){
 if(!group)return;
 if(group.launched&&group.code&&!rooms.has('rummy-'+group.code))markRoomEnded('rummy-'+group.code);
 for(const member of group.members)if(partyOf.get(member)===group.id)partyOf.delete(member);
 for(const [key,invite] of invites)if(invite.party===group.id)invites.delete(key);
 parties.delete(group.id);
}
function retireRoomParty(roomCode){
 const code=String(roomCode||'').replace(/^rummy-/,'');
 for(const group of [...parties.values()])if(group.launched&&group.code===code)retireParty(group);
}
function endRoom(r,reason){
 if(!r||rooms.get(r.code)!==r)return;
 rooms.delete(r.code);markRoomEnded(r.code);retireRoomParty(r.code);
 for(const peer of [...r.clients]){send(peer,{type:'event',event:'room-ended',data:{reason}});peer.close()}
}
function leavePartyMember(group,id){
 if(!group)return;
 group.members=group.members.filter(x=>x!==id);
 group.accepted=group.accepted.filter(v=>v.from!==id);
 if(partyOf.get(id)===group.id)partyOf.delete(id);
 for(const [key,invite] of invites)if(invite.party===group.id&&(invite.from===id||invite.to===id))invites.delete(key);
 if(!group.members.length)retireParty(group);
}
// Scope cancellation to the exact launch being abandoned. A late request
// can never close a new group or room the same user has since created.
function cancelPartyLaunch(id,code){
 const group=parties.get(partyOf.get(id));
 if(!group?.launched||typeof code!=='string'||group.code!==code)return false;
 if(group.host===id){
  const r=rooms.get('rummy-'+code);if(r)endRoom(r,'The host canceled the game.');else retireParty(group);
 }else leavePartyMember(group,id);
 return true;
}
// Spectating is authorized through accepted friends, never a public room code.
const watchTickets=new Map();
function mutualFriends(a,b){return a!==b&&!!profiles.get(a)?.friends.includes(b)&&!!profiles.get(b)?.friends.includes(a)}
function activeFriendRoom(id,onlyRoom){
 for(const r of onlyRoom?[onlyRoom]:rooms.values()){
  if(!r.allowSpectators||!r.publicState)continue;
  if([...r.clients].some(w=>!w.spectator&&w.readyState===WebSocket.OPEN&&w.friendIdentity===id&&r.playerKeys.has(w.identity)))return r;
 }
 return null;
}
function watchAllowed(ticket,r){return !!ticket&&ticket.expires>Date.now()&&ticket.room===r&&rooms.get(r.code)===r&&mutualFriends(ticket.viewer,ticket.friend)&&!!activeFriendRoom(ticket.friend,r)}
function recheckWatchers(r){for(const w of r.clients)if(w.spectator&&w.watchGrant&&!watchAllowed(w.watchGrant,r)){send(w,{type:'event',event:'spectator-ended',data:{reason:'Your friend’s game is no longer available to spectate.'}});w.close(1000,'Spectating ended')}}
function bindFriendConnection(proof,id){if(typeof proof!=='string'||!/^[a-f0-9]{64}$/.test(proof))return;for(const r of rooms.values())for(const w of r.clients)if(!w.spectator&&w.readyState===WebSocket.OPEN&&w.presenceProof===proof){w.friendIdentity=id;return}}

const db=process.env.SUPABASE_SERVICE_ROLE_KEY;
const grSupabaseBase='https://yyqsuopqndafiblicngm.supabase.co',grPublishableKey='sb_publishable_M_PmLfJsieuM1l-dOapWLQ_nn0oogmT';
const dbUrl=grSupabaseBase+'/rest/v1/gr_social_snapshot';
const dbHeaders={apikey:db,Authorization:"Bearer "+db,"Content-Type":"application/json"};
async function loadCloud(){if(!db)throw Error("Configure SUPABASE_SERVICE_ROLE_KEY");const r=await fetch(dbUrl+"?id=eq.1&select=data",{headers:dbHeaders});if(!r.ok)throw Error("Social database unavailable");const rows=await r.json();if(rows.length){profiles.clear();for(const p of rows[0].data)profiles.set(p.id,p)}else await saveCloud()}
async function saveCloud(){const r=await fetch(dbUrl,{method:"POST",headers:{...dbHeaders,Prefer:"resolution=merge-duplicates"},body:JSON.stringify({id:1,data:[...profiles.values()]})});if(!r.ok)throw Error("Social database write failed")}
// A username can request mail to its owner's saved inbox. Only the server
// handles the lookup. No address, profile or lookup result goes to the caller.
const recoveryWindows=new Map();
const recoverySalt=crypto.randomBytes(32);
function recoveryAllowed(kind,raw,cap,windowMs){
 const now=Date.now();
 for(const [key,slot] of recoveryWindows)if(slot.until<=now)recoveryWindows.delete(key);
 const key=crypto.createHmac('sha256',recoverySalt).update(kind+'|'+raw).digest('hex');
 let slot=recoveryWindows.get(key);
 if(!slot){
  if(recoveryWindows.size>=2000)return false;
  slot={n:0,until:now+windowMs};recoveryWindows.set(key,slot);
 }
 return ++slot.n<=cap;
}
async function recoveryLookup(route){
 const r=await fetch(grSupabaseBase+route,{headers:dbHeaders,signal:AbortSignal.timeout(8000),redirect:'error'});
 if(r.status===404)return null;
 if(!r.ok)throw Error('lookup');
 return r.json();
}
async function sendAccountReminder(handle){
 // Exact username match. A generated friend code works only on a linked account.
 const q=new URLSearchParams({username:'eq.'+handle,select:'id',limit:'2'});
 const rows=await recoveryLookup('/rest/v1/profiles?'+q);
 if(!Array.isArray(rows)||rows.length>1)return;
 let id=rows[0]?.id;
 if(!id&&/^[0-9a-f]{12}$/.test(handle)){
  const snapshot=await recoveryLookup('/rest/v1/gr_social_snapshot?id=eq.1&select=data');
  const list=snapshot?.[0]?.data;
  if(!Array.isArray(list))return;
  const matches=list.filter(p=>!p.username&&p.accountId&&String(p.id).slice(0,12).toLowerCase()===handle);
  if(matches.length!==1)return;
  id=matches[0].accountId;
 }
 if(!/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(id||''))return;
 const user=await recoveryLookup('/auth/v1/admin/users/'+id);
 if(user?.id!==id||!user.email||!user.email_confirmed_at||user.deleted_at||user.is_anonymous)return;
 if(!recoveryAllowed('owner',id,1,60000))return;
 // Use the normal Supabase recovery email. The destination is Supabase's configured
 // Site URL, never a host, return URL or email supplied with this request.
 const r=await fetch(grSupabaseBase+'/auth/v1/recover',{
  method:'POST',headers:{apikey:grPublishableKey,'Content-Type':'application/json'},
  body:JSON.stringify({email:user.email}),signal:AbortSignal.timeout(12000),redirect:'error'
 });
 if(!r.ok&&r.status!==429)throw Error('delivery');
}
async function requestAccountReminder(req,res){
 const reply=status=>{res.writeHead(status,{'Content-Type':'application/json','Cache-Control':'no-store'});res.end(status===202?'{"accepted":true}':'{}')};
 if(req.method!=='POST')return reply(405);
 if(req.headers['sec-fetch-site']==='cross-site')return reply(403);
 if(!/^application\/json(?:\s*;|$)/i.test(req.headers['content-type']||''))return reply(415);
 if(!db)return reply(503);
 let handle='';
 try{
  let raw='';
  for await(const part of req){raw+=part;if(raw.length>512)return reply(413)}
  const data=JSON.parse(raw);
  if(typeof data?.username==='string')handle=data.username.trim().toLowerCase();
 }catch{return reply(400)}
 if(!/^[a-z0-9_]{3,24}$/.test(handle))return reply(400);
 // Render's proxy adds the connecting address at the right-hand end.
 const forwarded=process.env.RENDER==='true'&&String(req.headers['x-forwarded-for']||'').split(',').at(-1).trim();
 const ip=forwarded||req.socket.remoteAddress||'unknown';
 if(!recoveryAllowed('ip',ip,10,15*60000))return reply(429);
 const allowed=recoveryAllowed('handle',handle,1,60000)&&recoveryAllowed('app','all',40,5*60000);
 reply(202);
 // Mask account existence, duplicates and provider errors, including their timing.
 if(allowed)setImmediate(()=>sendAccountReminder(handle).catch(()=>console.warn('Account recovery could not complete. Check the Auth and mail settings.')));
}

let socialQueue=Promise.resolve(),loaded=false;
const store=process.env.SOCIAL_STORE||path.join(__dirname,'social-data.json');
try{for(const p of JSON.parse(fs.readFileSync(store,'utf8')))profiles.set(p.id,p)}catch(e){if(e.code!=='ENOENT')console.error('Social storage:',e.message)}
function save(){fs.writeFileSync(store+'.tmp',JSON.stringify([...profiles.values()]));fs.renameSync(store+'.tmp',store)}
async function social(req,res){
 const reply=(status,data)=>{res.writeHead(status,{'Content-Type':'application/json','Cache-Control':'no-store'});res.end(JSON.stringify(data))};
 try{
 if(req.method!=='POST')return reply(405,{});
 if(!loaded){await loadCloud();loaded=true}
 let raw='';for await(const chunk of req){raw+=chunk;if(raw.length>24576)return reply(413,{})}
 const d=JSON.parse(raw), token=d.token;
 if(typeof token!=='string'||!/^[a-f0-9]{64}$/.test(token))return reply(400,{error:'Invalid identity'});
 let account=null;
 if(d.accessToken){
 const base=grSupabaseBase;
 const headers={apikey:grPublishableKey,Authorization:'Bearer '+d.accessToken};
 const u=await fetch(base+'/auth/v1/user',{headers});if(!u.ok)return reply(401,{error:'Please sign in again.'});
 const user=await u.json();
 const r=await fetch(base+'/rest/v1/profiles?id=eq.'+encodeURIComponent(user.id)+'&select=username,display_name',{headers});
 if(!r.ok)return reply(403,{error:'Could not read your account profile.'});
 const rows=await r.json();account={id:user.id,...rows[0]};
 }
 const browserId=crypto.createHash('sha256').update(token).digest('hex');const linked=account&&[...profiles.values()].find(q=>q.accountId===account.id);const id=linked?.id||browserId;let p=profiles.get(id);
 if(!p){if(d.action!=='presence')return reply(403,{});p={id,name:'Player',friends:[],requests:[]};profiles.set(id,p);save()}
 if(p.accountId&&p.accountId!==account?.id)return reply(401,{error:'Sign in to your linked account.'});
 if(account){if([...profiles.values()].some(q=>q!==p&&q.accountId===account.id))return reply(409,{error:'This account is linked to another browser identity.'});p.accountId=account.id;p.username=account.username||null;save()}
 if(d.action==='presence'){const name=String(account?.display_name||d.name||'').trim().slice(0,24);if(name&&name!==p.name){p.name=name;save()}}
 if(d.action==='presence'||['requestPlay','respondPlay','claimPlay','startNextGame','cancelPlay'].includes(d.action)){sessions.set(id,Date.now());p.inGame=d.gameStatus==='game';bindFriendConnection(d.connectionProof,id)}
 if(d.action==='avatar'){if(!account)return reply(401,{error:'Sign in to upload a profile picture.'});if(typeof d.target!=='string'||d.target.length>12000||!/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(d.target))return reply(400,{error:'Invalid picture.'});p.avatar=d.target;save()}
 const code=q=>q.username||q.id.slice(0,12).toUpperCase();
 const matches=d.action==='requestCode'?[...profiles.values()].filter(q=>code(q).toLowerCase()===String(d.target||'').trim().toLowerCase()):[];
 const other=d.action==='requestCode'?(matches.length===1?matches[0]:null):profiles.get(d.target);
 if(d.action==='requestCode'&&(!other||other===p))return reply(400,{error:'Friend code not found or is your own code.'});
 if(other&&other!==p){if(['request','requestCode'].includes(d.action)&&!p.friends.includes(other.id)&&!other.requests.includes(id)){other.requests.push(id);save()}
 if(d.action==='accept'&&p.requests.includes(other.id)){p.requests=p.requests.filter(x=>x!==other.id);other.requests=other.requests.filter(x=>x!==id);if(!p.friends.includes(other.id))p.friends.push(other.id);if(!other.friends.includes(id))other.friends.push(id);save()}
 if(d.action==='decline'){p.requests=p.requests.filter(x=>x!==other.id);save()}
 if(d.action==='remove'){p.friends=p.friends.filter(x=>x!==other.id);other.friends=other.friends.filter(x=>x!==id);save()}}
 for(const [key,v] of invites)if(Date.now()-v.created>600000)invites.delete(key);
 cleanPlayRequests();let playJoin=null,nudgeResult=null;
 if(d.action==='pushSubscribe'){
  if(!pushConfig)return reply(503,{error:'Device notifications are not configured on the game server.'});
  const sub=WebPush.subscription(d.subscription);
  if(!sub)return reply(400,{error:'This browser push subscription is invalid.'});
  // A device belongs to the currently consenting identity only.
  for(const q of profiles.values())q.pushDevices=(q.pushDevices||[]).filter(x=>x.endpoint!==sub.endpoint);
  p.pushDevices=[...(p.pushDevices||[]),sub].slice(-5);save();
 }
 if(d.action==='pushUnsubscribe'){
  p.pushDevices=(p.pushDevices||[]).filter(x=>x.endpoint!==d.endpoint);save();
 }
 if(d.action==='notifyOnline'){
  if(!other||!mutualFriends(id,other.id))return reply(403,{error:'Only accepted friends can be notified.'});
  const now=Date.now();p.sentNudges=(p.sentNudges||[]).filter(x=>now-x.at<8000);
  const latest=p.sentNudges.filter(x=>x.to===other.id).reduce((at,x)=>Math.max(at,x.at),-Infinity);
  const retrySeconds=Math.ceil((8000-(now-latest))/1000);
  if(retrySeconds>0)return reply(429,{error:'Please wait '+retrySeconds+' second'+(retrySeconds===1?'':'s')+' before notifying this friend again.'});
  p.sentNudges.push({to:other.id,at:now});
  other.nudges=(other.nudges||[]).filter(x=>x.from!==id&&x.expires>now);
  other.nudges.push({id:crypto.randomUUID(),from:id,expires:now+86400000});other.nudges=other.nudges.slice(-30);save();
  const devices=other.pushDevices||[],body=p.name+' is online and would like to play Garbage Rummy.';
  const results=pushConfig?await Promise.all(devices.map(sub=>WebPush.send(pushConfig,sub,{type:'friend-online',body,tag:id.slice(0,24)}))):[];
  other.pushDevices=devices.filter((_,i)=>!results[i]?.expired);save();
  nudgeResult={accepted:results.filter(r=>r.accepted).length}; // provider acceptance is not delivery
 }
 if(d.action==='dismissNudge'){p.nudges=(p.nudges||[]).filter(x=>x.id!==d.target);save()}
 if(d.action==='requestPlay'){
  if(!other||!mutualFriends(id,other.id)||!online(other.id)||!(other.inGame||playerRoom(other.id)))return reply(409,{error:'Your friend is no longer in a game.'});
  if([...playRequests.values()].some(q=>q.from===id&&q.to===other.id&&['pending','host','join','next'].includes(q.state)))return reply(409,{error:'You already have a request with this friend.'});
  if([...playRequests.values()].some(q=>q.from===id&&q.to===other.id&&Date.now()-q.created<60000))return reply(429,{error:'Please wait before requesting again.'});
  if([...playRequests.values()].filter(q=>q.from===id&&['pending','host','join','next'].includes(q.state)).length>=10)return reply(429,{error:'Too many pending game requests.'});
  newPlayRequest(id,other.id);
 }
 if(d.action==='respondPlay'){
  const q=playRequests.get(d.target),choice=d.choice;
  if(!q)return reply(409,{error:'This request has expired.'});
  const recipient=q.to===id&&q.state==='pending';
  const host=q.state==='host'&&q.room?.host.friendIdentity===id&&validPlayer(q.room,q.room.host);
  if(!recipient&&!host)return reply(403,{error:'This request is not yours to answer.'});
  if(choice==='disregard')closePlayRequest(q);
  else if(choice==='next'&&recipient){q.state='next';q.expires=Date.now()+14400000}
  else if(choice==='join'){
   if(!canJoinRequest(q))return reply(409,{error:'Joining now is unavailable. Ask to play the next game instead.'});
   if(host||q.room.host.friendIdentity===id)approvePlayRequest(q);
   else if(q.room.host.friendIdentity){q.state='host';q.expires=Date.now()+180000}
   else return reply(409,{error:'The host must be online and connected to Friends.'});
  }else return reply(400,{error:'Invalid response.'});
 }
 if(d.action==='cancelPlay'){
  const q=playRequests.get(d.target);if(!q||![q.from,q.to].includes(id))return reply(403,{error:'Request not found.'});closePlayRequest(q);
 }
 if(d.action==='claimPlay'){
  const q=playRequests.get(d.target);
  if(!q||q.from!==id||q.state!=='join'||!canJoinRequest(q)||!/^[a-f0-9]{16}$/.test(d.seatKey||''))return reply(409,{error:'The approved seat is no longer available.'});
  for(const [k,t] of playJoinTickets)if(t.request===q)playJoinTickets.delete(k);
  const ticket=crypto.randomBytes(32).toString('hex');playJoinTickets.set(ticket,{request:q,seat:d.seatKey,expires:Math.min(q.expires,Date.now()+60000)});
  playJoin={ticket,code:q.room.code.slice(6)};
 }
 if(d.action==='startNextGame'){
  const q=playRequests.get(d.target);if(!q||![q.from,q.to].includes(id))return reply(403,{error:'Request not found.'});
  const error=nextParty(q,id);if(error)return reply(409,{error});
 }
 let party=parties.get(partyOf.get(id));
 if(d.action==='invite'){
  if(!other||!p.friends.includes(other.id)||!other.friends.includes(id))return reply(403,{error:'Only accepted friends can be invited.'});
  if(party?.launched)return reply(409,{error:'Game already launching.'});
  if(!party){party={id:crypto.randomUUID(),members:[id],accepted:[],host:id};parties.set(party.id,party);partyOf.set(id,party.id)}
  if(party.members.includes(other.id))return reply(409,{error:'Already in group.'});
  const key=id+':'+other.id;invites.set(key,{key,from:id,to:other.id,party:party.id,created:Date.now()});
 }
 if(d.action==='acceptInvite'){
  const v=invites.get(d.target), group=parties.get(v?.party);
  if(!v||v.to!==id||!group||group.launched||!p.friends.includes(v.from))return reply(409,{error:'Invitation expired.'});
  if(party&&party!==group)return reply(409,{error:'Leave your current group first.'});
  if(!group.members.includes(id)){if(group.members.length>=16)return reply(409,{error:'Group full.'});group.members.push(id);group.accepted.push({from:v.from,seq:group.accepted.length});partyOf.set(id,group.id)}
  party=group;invites.delete(v.key);
 }
 if(d.action==='dismissInvite'){const v=invites.get(d.target);if(v?.to===id)invites.delete(d.target)}
 if(d.action==='cancelLaunch'){cancelPartyLaunch(id,d.target);party=parties.get(partyOf.get(id))}
 if(d.action==='leaveParty'&&party){
  if(party.launched&&party.host===id)cancelPartyLaunch(id,party.code);
  else leavePartyMember(party,id);
  party=null;
 }
 if(party&&!party.launched){const rank=x=>party.accepted.filter(v=>v.from===x);party.host=[...party.members].sort((a,b)=>rank(b).length-rank(a).length||(rank(a)[0]?.seq??Infinity)-(rank(b)[0]?.seq??Infinity))[0];}
 if(d.action==='launchParty'){if(!party||party.host!==id||party.launched)return reply(403,{error:'Only elected host can start.'});party.launched=true;party.launchedAt=Date.now();do{party.code=crypto.randomBytes(4).toString('hex')}while(rooms.has('rummy-'+party.code)||roomWasEnded('rummy-'+party.code))}
 let spectate=null;
 if(d.action==='spectate'){
  if(!other||!mutualFriends(id,other.id))return reply(403,{error:'You can only spectate accepted friends.'});
  const r=activeFriendRoom(other.id);if(!r)return reply(409,{error:'This friend is not in a watchable game. The host must allow spectators.'});
  for(const [key,t] of watchTickets)if(t.expires<=Date.now()||rooms.get(t.room.code)!==t.room)watchTickets.delete(key);
  const ticket=crypto.randomBytes(32).toString('hex');watchTickets.set(ticket,{viewer:id,friend:other.id,room:r,expires:Date.now()+86400000});spectate={ticket,name:other.name};
 }
 const incomingInvites=[...invites.values()].filter(v=>v.to===id&&p.friends.includes(v.from)&&!parties.get(v.party)?.launched).map(v=>({key:v.key,name:profiles.get(v.from)?.name||'Friend',avatar:profiles.get(v.from)?.avatar}));
 const groupInfo=party?{id:party.id,host:party.host===id,members:party.members.map(x=>profiles.get(x)?.name||'Player'),hostName:profiles.get(party.host)?.name,code:party.code,ready:!!rooms.get('rummy-'+party.code)}:null;
 const players=[...profiles.values()].filter(q=>q!==p&&(Date.now()-(sessions.get(q.id)||0)<45000||p.friends.includes(q.id)||p.requests.includes(q.id)||q.requests.includes(id))).map(q=>({id:q.id,name:q.name,avatar:q.avatar,online:Date.now()-(sessions.get(q.id)||0)<45000,inGame:Date.now()-(sessions.get(q.id)||0)<45000&&!!q.inGame,friend:p.friends.includes(q.id),canSpectate:mutualFriends(id,q.id)&&!!activeFriendRoom(q.id),incoming:p.requests.includes(q.id),pending:q.requests.includes(id)}));await saveCloud();reply(200,{players,invites:incomingInvites,friendCode:code(p),name:p.name,avatar:p.avatar,party:groupInfo,spectate,playRequests:playRequestsFor(id),playJoin,pushPublicKey:pushConfig?.publicKey||null,nudges:(p.nudges||[]).filter(x=>x.expires>Date.now()&&mutualFriends(id,x.from)).map(x=>({id:x.id,name:profiles.get(x.from)?.name||'Friend',friendId:x.from})),nudgeResult}); for(const r of rooms.values()){voicePolicies(r);recheckWatchers(r)}
 }catch(e){console.error(e.message);reply(500,{error:'Social service unavailable'})}
}
types['/icon-maskable-512.png']='image/png';
types['/apple-touch-icon.png']='image/png';
types['/favicon-32.png']='image/png';
types['/bot-ai.js']='application/javascript';
types['/comms.js']='application/javascript';
types['/spectator.js']='application/javascript';
types['/account.js']='application/javascript';
types['/social.js']='application/javascript';
types['/livingroom.png']='image/png';types['/house.js']='application/javascript';
const server=http.createServer((req,res)=>{
 const pathname=new URL(req.url,'http://localhost').pathname;
 if(pathname==='/api/ice'){let iceServers=[{urls:'stun:stun.l.google.com:19302'}];try{if(process.env.TURN_URL&&process.env.TURN_SECRET){const username=Math.floor(Date.now()/1000+3600)+':rummy';iceServers.push({urls:process.env.TURN_URL.split(','),username,credential:crypto.createHmac('sha1',process.env.TURN_SECRET).update(username).digest('base64')})}}catch{};res.writeHead(200,{'Content-Type':'application/json','Cache-Control':'no-store'});return res.end(JSON.stringify({iceServers}))}
 if(pathname==='/api/account-reminder'){void requestAccountReminder(req,res).catch(()=>{if(!res.headersSent)res.writeHead(500);res.end()});return}
 if(pathname==='/api/social'){socialQueue=socialQueue.then(()=>social(req,res)).catch(console.error);return}
 const file=pathname==='/'?'index.html':pathname.slice(1);
 if(!Object.hasOwn(types,pathname)){res.writeHead(404);return res.end('Not found')}
 fs.readFile(path.join(__dirname,file),(err,data)=>{if(err){res.writeHead(404);return res.end('Not found')};res.writeHead(200,{'Content-Type':types[pathname],'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});res.end(data)});
});
const wss=new WebSocket.Server({server,path:'/ws'});
function send(ws,obj){if(ws?.readyState!==WebSocket.OPEN)return false;try{ws.send(JSON.stringify(obj));return true}catch{return false}}
function sendGameState(r,w,sync=null){
 if(w.spectator||!r.game)return;
 const state=r.game.snapshot(w.identity);if(!state)return;
 const connected=[...r.clients].filter(p=>validPlayer(r,p)).map(p=>p.identity);
 send(w,{type:'event',event:'st',data:{to:w.identity,state,connected,allowSpectators:r.allowSpectators,serverTime:Date.now(),sync}});
}
function publishRoom(r){
 if(rooms.get(r.code)!==r)return;
 const keys=r.game.keys,changed=keys.length!==r.playerKeys.size||keys.some(k=>!r.playerKeys.has(k));
 r.playerKeys=new Set(keys);
 r.publicState=r.allowSpectators?publicSnapshot(r.game.publicState()):null;
 for(const w of r.clients){if(!w.spectator)sendGameState(r,w);else if(r.publicState&&watchAllowed(w.watchGrant,r))send(w,{type:'event',event:'spectator-state',data:r.publicState})}
 if(changed){updateComms(r);recheckWatchers(r)}
}
function rememberAction(r,key,id){
 let ids=r.actionIds.get(key);if(!ids){ids=new Set();r.actionIds.set(key,ids)}
 if(ids.has(id))return false;
 ids.add(id);if(ids.size>64)ids.delete(ids.values().next().value);return true;
}
function gameAction(r,w,d){
 const id=d?.id;
 if(typeof id!=='string'||!/^[a-f0-9-]{36}$/i.test(id)){return send(w,{type:'event',event:'action-result',data:{id:null,error:'Refresh the game to use the new multiplayer connection.'}})}
 let error=null;
 if(rememberAction(r,w.identity,id)){try{error=r.game.action(w.identity,d)}catch(e){console.error('Game action:',e.message);error='The game could not apply that move. Please try again.'}}
 sendGameState(r,w);
 send(w,{type:'event',event:'action-result',data:{id,error}});
}
function validPlayer(r,w){return !!w&&!w.spectator&&r.playerKeys.has(w.identity)&&w.readyState===WebSocket.OPEN}
function pairGrant(r,a,b){const spec=a.spectator?a:b,player=a.spectator?b:a;if(a.spectator===b.spectator||!validPlayer(r,player)||!watchAllowed(spec.watchGrant,r))return null;return spec.permissions?.get(player.identity)||null}
function updateComms(r){for(const w of r.clients){const peers=[];for(const p of r.clients){if(p===w||p.readyState!==WebSocket.OPEN)continue;const g=pairGrant(r,w,p);if(g&&(g.chat||g.voice))peers.push({id:p.identity,name:p.spectator?profiles.get(p.watchGrant.viewer)?.name||'Spectator':r.publicState?.players.find(q=>q.key===p.identity)?.name||'Player',...g})}send(w,{type:'event',event:'spectator-peers',data:peers})}voicePolicies(r)}
function specEvent(r,w,m){const d=m.data||{},sendEvent=(p,event,data)=>send(p,{type:'event',event,data}),err=text=>sendEvent(w,'spectator-notice',{text});
 if(m.event==='spectator-comm-request'||m.event==='spectator-join-request'){
  if(!w.spectator||!watchAllowed(w.watchGrant,r)||!['ready','play','end'].includes(r.publicState?.ph))return;
  if(Date.now()-(w.lastRequest||0)<3000)return err('Please wait before sending another request.');w.lastRequest=Date.now();
  const join=m.event==='spectator-join-request',target=join?r.host:[...r.clients].find(p=>validPlayer(r,p)&&p.identity===d.target);
  if(!target||!validPlayer(r,target)||join&&(!r.publicState.players.some(p=>p.bot)||[...r.clients].some(p=>validPlayer(r,p)&&p.friendIdentity===w.watchGrant.viewer)))return err('No available player or bot seat.');
  if(!join&&pairGrant(r,w,target))return err('Communication is already approved.');
  r.requests??=new Map();for(const [k,v] of r.requests)if(v.until<Date.now()||v.from.readyState!==WebSocket.OPEN)r.requests.delete(k);if([...r.requests.values()].some(v=>v.from===w&&v.target===target&&v.join===join))return err('Request already pending.');
  const id=crypto.randomUUID(),profile=profiles.get(w.watchGrant.viewer);r.requests.set(id,{from:w,target,join,until:Date.now()+60000});sendEvent(target,'spectator-request',{id,join,name:profile?.name||'Spectator'});return err('Request sent.');
 }
 if(m.event==='spectator-response'){
  const q=r.requests?.get(d.id);if(!q||q.target!==w||!validPlayer(r,w))return;r.requests.delete(d.id);const v=q.from;if(q.until<Date.now()||v.readyState!==WebSocket.OPEN||!v.spectator||!watchAllowed(v.watchGrant,r))return err('Request expired.');
  if(q.join){
   if(w.identity!==r.hostKey||d.accept!==true)return sendEvent(v,'spectator-notice',{text:'Join request declined.'});
   const profile=profiles.get(v.watchGrant.viewer),viewer=v.watchGrant.viewer;
   if(!r.game.promote(v.identity,profile?.name||'Friend',profile?.avatar||null))return sendEvent(v,'spectator-notice',{text:'No bot seat available.'});
   v.spectator=false;v.friendIdentity=viewer;v.watchGrant=null;v.permissions=null;v.voicePrefs=null;
   r.playerKeys.add(v.identity);sendEvent(v,'spectator-promoted',{code:r.code.slice(6),presenceProof:v.presenceProof});updateComms(r);publishRoom(r);return;
  }
  const g={voice:d.voice===true,chat:d.chat===true};if(!g.voice&&!g.chat)return sendEvent(v,'spectator-notice',{text:'Communication request declined.'});v.permissions??=new Map();v.permissions.set(w.identity,g);updateComms(r);return sendEvent(v,'spectator-notice',{text:'Communication approved.'});
 }
 if(m.event==='spectator-revoke'){const p=[...r.clients].find(p=>p.identity===d.target);if(!p)return;const spec=w.spectator?w:p,player=w.spectator?p:w;if(spec.spectator&&!player.spectator){spec.permissions?.delete(player.identity);updateComms(r)}return}
 if(m.event==='spectator-chat'){const p=[...r.clients].find(p=>p.identity===d.target);if(!p||!pairGrant(r,w,p)?.chat||typeof d.text!=='string'||!d.text.trim()||d.text.length>500)return;if(Date.now()-(w.lastSpecChat||0)<500)return;w.lastSpecChat=Date.now();const data={from:w.identity,to:p.identity,text:d.text.trim()};sendEvent(w,'spectator-chat',data);sendEvent(p,'spectator-chat',data)}
}
function voicePolicies(room){
 const active=[...room.clients].filter(w=>(w.spectator?watchAllowed(w.watchGrant,room):validPlayer(room,w))&&w.voiceIdentity&&w.voicePrefs&&w.readyState===WebSocket.OPEN);
 const allows=(a,b,key)=>{const mode=a.voicePrefs[key];return !a.voicePrefs[key==='speak'?'blockSpeak':'blockHear'].has(b.voiceIdentity)&&(mode==='everyone'||(mode==='friends'&&(pairGrant(room,a,b)?.voice||mutualFriends(a.friendIdentity||a.socialId,b.friendIdentity||b.socialId))))};
 for(const a of active){const peers={};for(const b of active)if(a!==b&&(!a.spectator&&!b.spectator||pairGrant(room,a,b)?.voice))peers[b.voiceIdentity]={session:b.voiceSession,send:!!(allows(a,b,'speak')&&allows(b,a,'hear')),hear:!!(allows(b,a,'speak')&&allows(a,b,'hear'))};send(a,{type:'event',event:'voice',data:{kind:'policy',data:peers}})}
}
// Construct a public-only snapshot; never include hands, hidden opening card, or private state.
function publicSnapshot(d){
 if(!d||!['lobby','ready','play','end','over'].includes(d.ph)||!Array.isArray(d.players)||d.players.length>16)return null;
 const num=(v,max=100000)=>Number.isInteger(v)&&v>=0&&v<=max?v:0;
 const card=c=>Number.isInteger(c)&&c>=0&&c<416;
 const players=d.players.map(p=>({key:typeof p.key==='string'&&/^[a-f0-9]{16}$/.test(p.key)?p.key:null,name:String(p.name||'Player').slice(0,24),avatar:typeof p.avatar==='string'&&p.avatar.length<=12000&&/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(p.avatar)?p.avatar:null,bot:!!p.bot,botId:p.bot&&GRBots.profiles.some(b=>b.id===p.botId)?p.botId:null,count:num(p.count,416),score:num(p.score),last:num(p.last),ready:!!p.ready,down:!!p.down}));
 return {ph:d.ph,hn:num(d.hn,7),turn:num(d.turn,15),players,pn:num(d.pn,416),top:card(d.top)?d.top:null,melds:(Array.isArray(d.melds)?d.melds:[]).slice(0,64).filter(m=>Number.isInteger(m.o)&&m.o>=0&&m.o<players.length&&Array.isArray(m.ids)).map(m=>({o:m.o,ids:m.ids.filter(card).slice(0,416)})),winner:Number.isInteger(d.winner)&&d.winner>=0&&d.winner<players.length?d.winner:null};
}
wss.on('connection',ws=>{
 let room=null,isHost=false,identity='';
 ws.alive=true;ws.on('pong',()=>{ws.alive=true});ws.on('error',()=>{});
 ws.on('message',raw=>{
  ws.alive=true;
  if(raw.length>300000)return ws.close(1009,'Too large');let m;try{m=JSON.parse(raw)}catch{return}
  if(m.type==='join'){
   if(room)return;
   if(m.protocol!==GAME_PROTOCOL)return send(ws,{type:'error',message:'Game update required. Close and reopen the game on every device.',fatal:true});
   const grant=m.spectator&&typeof m.watchTicket==='string'?watchTickets.get(m.watchTicket):null;
   const admission=!m.resume&&!m.spectator&&!m.host&&typeof m.joinTicket==='string'?playJoinTickets.get(m.joinTicket):null;
   if(m.joinTicket&&!m.resume&&(!admission||admission.expires<=Date.now()||admission.seat!==m.key||admission.request.state!=='join'||!mutualFriends(admission.request.from,admission.request.to)||!canJoinRequest(admission.request)))return send(ws,{type:'error',message:'The approved join request has expired or the game is full.',fatal:true});
   if(m.spectator&&(!grant||m.host||!watchAllowed(grant,grant.room)))return send(ws,{type:'error',message:'Open Friends and select an available friend to spectate.'});
   const code=grant?grant.room.code:admission?admission.request.room.code:String(m.code||'').toLowerCase().replace(/[^a-z0-9-]/g,'').slice(0,48);
   if(!code)return send(ws,{type:'error',message:'Invalid room'});
   room=rooms.get(code);
   if(!room&&roomWasEnded(code))return send(ws,{type:'error',message:'This game room has ended. Create a new room.',fatal:true});
   if(m.spectator&&(!room||!room.allowSpectators||m.host)){room=null;return send(ws,{type:'error',message:'Spectating is not enabled for this room. Ask the host to allow spectators.'})}
   identity=String(m.key||'');const secret=String(m.secret||'');if(!/^[a-f0-9]{16}$/.test(identity)||!/^[a-f0-9]{64}$/.test(secret)){room=null;return send(ws,{type:'error',message:'Invalid seat credentials.'})}
   if(m.resume&&!room)return send(ws,{type:'error',message:'This game has ended or the server restarted.'});
   if(m.host&&room&&room.hostKey!==identity){room=null;return send(ws,{type:'error',message:'Room already exists'})}
   if(!room){if(!m.host)return send(ws,{type:'error',message:'Host has not created this room'});room={host:ws,hostKey:identity,clients:new Set(),code,allowSpectators:false,publicState:null,playerKeys:new Set([identity]),seatSecrets:new Map(),actionIds:new Map()};rooms.set(code,room);const created=room;room.game=createGame(identity,()=>publishRoom(created),botMemory)}
   if(room.seatSecrets.has(identity)&&room.seatSecrets.get(identity)!==secret||m.resume&&!room.playerKeys.has(identity)||m.spectator&&room.playerKeys.has(identity)){room=null;return send(ws,{type:'error',message:'Seat credentials do not match an active player.'})}
   if(admission&&!m.resume){
    const q=admission.request,profile=profiles.get(q.from);
    if(room.playerKeys.has(identity)||!(room.game.phase==='lobby'?room.game.join(identity,profile?.name,profile?.avatar):room.game.promote(identity,profile?.name,profile?.avatar))){room=null;return send(ws,{type:'error',message:'No seat is available.',fatal:true})}
    playJoinTickets.delete(m.joinTicket);q.state='joined';q.expires=Date.now()+600000;ws.friendIdentity=q.from;
   }
   if(!m.spectator&&room.game.phase!=='lobby'&&!room.playerKeys.has(identity)){room=null;return send(ws,{type:'error',message:'Game already started. Rejoin with your original device or request a bot seat.',fatal:true})}
   if(!m.spectator&&room.game.phase==='lobby'&&!room.playerKeys.has(identity)&&room.playerKeys.size>=16){room=null;return send(ws,{type:'error',message:'Room is full.',fatal:true})}
   // A reconnect with the original secret supersedes a stale socket (mobile Wi-Fi/cellular handoff).
   // An older connection is removed before terminating so its close handler cannot evict the new one.
   for(const peer of [...room.clients])if(peer!==ws&&peer.identity===identity){room.clients.delete(peer);send(peer,{type:'event',event:'seat-replaced',data:{reason:'This seat was opened on another device or tab.'}});peer.close(4001,'Seat moved')}
   room.seatSecrets.set(identity,secret);if(!m.spectator&&room.hostKey===identity){room.host=ws;isHost=true}
   ws.identity=identity;ws.spectator=!!m.spectator;ws.watchGrant=grant;ws.presenceProof=crypto.randomBytes(32).toString('hex');room.clients.add(ws);send(ws,{type:'ready',presenceProof:ws.spectator?null:ws.presenceProof,protocol:GAME_PROTOCOL});publishRoom(room);updateComms(room);return;
  }
  if(!room||rooms.get(room.code)!==room||!room.clients.has(ws)||m.type!=='event')return;
  if(ws.spectator&&!watchAllowed(ws.watchGrant,room)){recheckWatchers(room);return}
  if(['spectator-comm-request','spectator-join-request','spectator-response','spectator-revoke','spectator-chat'].includes(m.event)){specEvent(room,ws,m);return}
  if(ws.spectator&&m.event!=='voice'){if(m.event==='watch'&&room.allowSpectators&&room.publicState)send(ws,{type:'event',event:'spectator-state',data:room.publicState});return}
  if(m.event==='leave-lobby'&&!isHost&&room.game.phase==='lobby'){if(room.game.leave(identity)){room.seatSecrets.delete(identity);room.actionIds.delete(identity);room.clients.delete(ws);updateComms(room);recheckWatchers(room);ws.close(1000,'Left lobby')}return}
  if(m.event==='end-room'&&isHost){endRoom(room,'The host ended the game.');return}
  if(m.event==='spectator-mode'&&isHost){room.allowSpectators=m.data?.enabled===true;if(!room.allowSpectators){room.publicState=null;for(const peer of [...room.clients])if(peer.spectator){send(peer,{type:'event',event:'spectator-ended',data:{reason:'The host turned off spectating.'}});peer.close(1000,'Spectating disabled')}}publishRoom(room);return}
  if(m.event==='sync-request'){sendGameState(room,ws,typeof m.data?.request==='string'?m.data.request.slice(0,64):null);return}
  if(m.event==='act'){
   const d=m.data||{};
   if(d.t==='hello'){if(!room.game.join(identity,d.name,d.avatar)){send(ws,{type:'error',message:'This game has already started or is full.',fatal:true});return}sendGameState(room,ws);return}
   if(!room.playerKeys.has(identity))return;
   gameAction(room,ws,d);return;
  }
  // Clients may never supply authoritative states, roster changes, or bot results.
  if(['st','room-roster','spectator-state','bot-replace-result'].includes(m.event))return;
  if(m.event==='chat'){
    const d=m.data||{}, now=Date.now();if(!room.playerKeys.has(identity)||typeof d.text!=='string'||d.text.length>500||!d.text.trim())return;
    if(now-(ws.lastChat||0)<700)return send(ws,{type:'event',event:'chat',data:{error:true,text:'Please wait before sending another message.'}});ws.lastChat=now;
    const to=d.to==null?null:d.to;if(to!==null&&(typeof to!=='string'||to===identity||!room.clients.size))return;
    const recipients=[...room.clients].filter(p=>!p.spectator&&room.playerKeys.has(p.identity)&&p.readyState===WebSocket.OPEN&&(to===null||p.identity===to));
    if(to!==null&&!recipients.length)return send(ws,{type:'event',event:'chat',data:{error:true,text:'That player is not connected.'}});
    const payload={type:'event',event:'chat',data:{from:identity,to,text:d.text.trim(),at:now}};
    for(const peer of new Set([ws,...recipients]))send(peer,payload);
  }else if(m.event==='voice'){
   const d=m.data||{};
   if((ws.spectator?!watchAllowed(ws.watchGrant,room):!room.playerKeys.has(identity))||d.from!==identity||!['hello','offer','answer','ice','bye','prefs','reset'].includes(d.kind)||typeof d.session!=='string'||!/^[-a-f0-9]{36}$/.test(d.session))return;
   if(d.kind==='hello'||d.kind==='prefs'){
    if(d.kind==='prefs'&&ws.voiceSession!==d.session)return;
    const v=d.data||{},valid=x=>['everyone','friends','none'].includes(x)?x:'none',blocks=x=>new Set((Array.isArray(x)?x:[]).filter(k=>typeof k==='string'&&/^[a-f0-9]{16}$/.test(k)).slice(0,16));
    ws.voiceIdentity=identity;ws.voiceSession=d.session;
    ws.socialId=typeof v.token==='string'&&/^[a-f0-9]{64}$/.test(v.token)?crypto.createHash('sha256').update(v.token).digest('hex'):null;
    ws.voicePrefs={speak:valid(v.speak),hear:valid(v.hear),blockSpeak:blocks(v.blockSpeak),blockHear:blocks(v.blockHear)};voicePolicies(room);return;
   }
   if(!ws.voicePrefs||ws.voiceSession!==d.session)return;
   if(d.kind==='bye'){ws.voicePrefs=null;ws.voiceSession=null;voicePolicies(room);return}
   if(typeof d.to!=='string'||d.to===identity)return;
   const peer=[...room.clients].find(p=>p.voicePrefs&&p.voiceIdentity===d.to&&(!ws.spectator&&!p.spectator&&validPlayer(room,p)||pairGrant(room,ws,p)?.voice));
   if(peer)send(peer,{type:'event',event:'voice',data:{from:identity,to:d.to,session:d.session,kind:d.kind,data:d.data}});

  }
 });
 ws.on('close',()=>{
  if(!room||!room.clients.has(ws))return;
  room.clients.delete(ws);for(const p of room.clients)p.permissions?.delete(ws.identity);updateComms(room);recheckWatchers(room);publishRoom(room);
  if(![...room.clients].some(p=>!p.spectator&&p.readyState===WebSocket.OPEN)){
   const saved=room,expiry=Date.now()+600000;saved.emptyUntil=expiry;
   setTimeout(()=>{if(rooms.get(saved.code)===saved&&saved.emptyUntil===expiry&&![...saved.clients].some(p=>!p.spectator&&p.readyState===WebSocket.OPEN)){endRoom(saved,'All players were disconnected for ten minutes.')}},600000).unref();
  }
 });
});
// Native heartbeat removes silent or abandoned sockets. Game engine ticks independently of phones.
setInterval(()=>{for(const w of wss.clients||[]){if(!w.alive){w.terminate();continue}w.alive=false;try{w.ping()}catch{w.terminate()}}},15000).unref();
setInterval(()=>{for(const r of rooms.values())if([...r.clients].some(p=>!p.spectator&&p.readyState===WebSocket.OPEN)){try{r.game.tick()}catch(e){console.error('Game tick:',e.message)}}},120).unref();
setInterval(()=>{for(const group of [...parties.values()])if(group.launched&&group.launchedAt&&Date.now()-group.launchedAt>600000&&!rooms.has('rummy-'+group.code))retireParty(group)},60000).unref();
server.listen(PORT,()=>console.log('Garbage Rummy running on port '+PORT));
