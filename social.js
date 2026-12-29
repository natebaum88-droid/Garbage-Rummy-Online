(()=>{
let token;try{token=localStorage.getItem('gr-social-token');if(!token){token=Array.from(crypto.getRandomValues(new Uint8Array(32)),x=>x.toString(16).padStart(2,'0')).join('');localStorage.setItem('gr-social-token',token)}}catch{return}
const el=(tag,t)=>{const e=document.createElement(tag);if(t)e.textContent=t;return e};
const style=el('style');style.textContent=`#gr-social-rail,#gr-social-panel,#gr-social-popup{font-family:system-ui;color:#f8e4c0;box-sizing:border-box}#gr-social-rail{position:fixed;left:8px;top:72px;z-index:1100;display:flex;flex-direction:column;gap:6px;max-height:65vh;overflow:auto}#gr-social-panel{position:fixed;left:0;top:0;bottom:0;width:min(390px,92vw);z-index:1200;background:linear-gradient(130deg,#302015f5,#160e09fa);border-right:2px solid #c99b51;padding:12px;overflow:auto;box-shadow:8px 0 30px #0009}#gr-social-panel button,#gr-social-rail button,#gr-social-popup button{position:static;background:#e4b45d;color:#24170f;border:0;border-radius:7px;padding:8px;font-weight:700;white-space:normal;min-width:0;width:auto;margin:3px}#gr-social-panel h3{font-size:13px;color:#e4b45d;text-transform:uppercase;letter-spacing:1px;margin:14px 0 6px}#gr-social-panel input{width:95%;padding:8px;color:#24170f;background:#fff;border-radius:6px} .gr-person{display:flex;align-items:center;gap:8px;flex-wrap:wrap;padding:8px 0;border-bottom:1px solid #a67b4544}.gr-avatar{width:42px;height:42px;flex:none;border:1px solid #e4b45d;border-radius:8px;background:#68452b;object-fit:cover;display:grid;place-items:center;font-weight:bold;color:#ffe7b3}#gr-social-popup{position:fixed;inset:0;z-index:1450;background:#0008;display:grid;place-items:center}#gr-social-popup>div{width:min(480px,90vw);max-height:90vh;overflow:auto;background:linear-gradient(145deg,#4c3220,#20140c);border:2px solid #d9ac65;border-radius:14px;padding:18px;text-align:center;box-shadow:0 12px 50px #0009} `;document.head.append(style);
const playStyle=el('style');playStyle.textContent=`
#gr-play-request-popup{position:fixed;top:calc(env(safe-area-inset-top,0px) + 62px);right:8px;z-index:1900;width:min(365px,calc(100vw - 16px));max-height:65dvh;overflow:auto;background:#302015;color:#ffebce;border:2px solid #d6a65a;border-radius:14px;padding:12px;box-shadow:0 6px 24px #000a;font:14px system-ui}
#gr-play-request-popup[hidden]{display:none!important}#gr-play-request-popup h3{margin:0 0 5px;color:#ffdb93;font-size:16px}#gr-play-request-popup p{margin:8px 0;line-height:1.3}#gr-play-request-popup button,.gr-play-actions button{margin:3px;padding:7px 10px;font-size:12px;white-space:normal}#gr-play-request-popup button:disabled,.gr-play-actions button:disabled{opacity:.45;cursor:default}.gr-play-actions{display:flex;flex-wrap:wrap;align-items:center;gap:2px;flex:1 1 100%}.gr-play-actions small{flex:1 1 100%;color:#edd5a7}.gr-play-plan{padding:8px;border:1px solid #9b794c;border-radius:9px;margin:6px 0;background:#39281d}.gr-play-plan p{margin:5px 0}
`;document.head.append(playStyle);
const playPopup=el('section');playPopup.id='gr-play-request-popup';playPopup.hidden=true;playPopup.setAttribute('role','status');playPopup.setAttribute('aria-live','polite');document.body.append(playPopup);
const rail=el('div');rail.id='gr-social-rail';document.body.append(rail);const panel=el('div');panel.id='gr-social-panel';panel.style.display='none';document.body.append(panel);const popup=el('div');popup.id='gr-social-popup';popup.style.display='none';document.body.append(popup);
const button=(label,fn)=>{const b=el('button',label);b.onclick=fn;return b};const btn=button('Friends',()=>window.grOpenFriends());rail.append(btn);const mini=el('div');rail.append(mini);
const codeText=el('p'),status=el('p'),entry=el('input'),list=el('div'),tabs=el('div');entry.placeholder='Enter friend code';entry.maxLength=24;entry.autocomplete='off';let party=null,launching=false,players=[],invitations=[],friendCode='',queue=Promise.resolve(),polling=false,tab='friends',living=true,self={},activePopup='',hidden=new Set(),playRequests=[],playHidden=new Set(),activePlayPopup='',pushPublicKey=null,nudges=[],pushEnabled=false,nudgeHidden=new Set();
function avatar(p){const a=el(p.avatar?'img':'span',p.avatar?'':(p.name||'P').slice(0,2).toUpperCase());a.className='gr-avatar';if(p.avatar)a.src=p.avatar;return a}
function person(p){const r=el('div');r.className='gr-person';const info=el('div');info.style.flex='1 1 95px';info.style.minWidth='0';info.style.overflowWrap='anywhere';info.append(el('strong',p.name),el('div',p.online?(p.canSpectate?'👁 Game available to watch':p.inGame?'🟡 In a game':'🟢 Online'):'⚪ Offline'));r.append(avatar(p),info);return r}
const profile=el('div');profile.className='gr-person';const upload=el('input');upload.type='file';upload.accept='image/*';upload.style.display='none';upload.onchange=async()=>{try{const f=upload.files[0];if(!f)return;const img=await createImageBitmap(f);const c=document.createElement('canvas');c.width=c.height=96;const n=Math.min(img.width,img.height);c.getContext('2d').drawImage(img,(img.width-n)/2,(img.height-n)/2,n,n,0,0,96,96);img.close();let data=c.toDataURL('image/jpeg',.65);if(data.length>12000)data=c.toDataURL('image/jpeg',.35);await update('avatar',data)}catch(e){status.textContent='Could not load picture.'}finally{upload.value=''}};
const pushSettings=el('div'),pushButton=button('Enable device notifications',()=>togglePush());
pushSettings.append(pushButton,el('small',' Receive play invitations on this device, even when the game is closed.'));
function drawPush(){pushButton.textContent=pushEnabled?'Disable device notifications':'Enable device notifications';pushButton.title=pushPublicKey?'Opt in on this device':'Device notifications require server setup';}
async function currentPush(){if(!('serviceWorker' in navigator)||!('PushManager' in window))return null;const reg=await navigator.serviceWorker.getRegistration('/');return reg?await reg.pushManager.getSubscription():null}
async function refreshPush(){try{pushEnabled=!!(await currentPush());drawPush()}catch{}}
async function togglePush(){
 try{
  if(!('serviceWorker' in navigator)||!('PushManager' in window)||!('Notification' in window)||!window.isSecureContext)throw Error('Use the HTTPS game in a supported browser. On iPhone/iPad, add the game to your Home Screen first.');
  if(pushEnabled){
   const sub=await currentPush();if(sub){const endpoint=sub.endpoint;await sub.unsubscribe();await update('pushUnsubscribe',null,{endpoint})}
   localStorage.removeItem('gr-push-account');pushEnabled=false;drawPush();status.textContent='Device notifications disabled.';return;
  }
  if(!pushPublicKey)throw Error('Device notifications are not configured on the server yet.');
  // Permission prompt is invoked straight from the player's button click.
  const permission=await Notification.requestPermission();if(permission!=='granted')throw Error('Notifications not allowed. Enable permission in your browser settings.');
  await navigator.serviceWorker.register('/sw.js');const reg=await navigator.serviceWorker.ready;
  const key=Uint8Array.from(atob(pushPublicKey.replace(/-/g,'+').replace(/_/g,'/').padEnd(Math.ceil(pushPublicKey.length/4)*4,'=')),c=>c.charCodeAt(0));
  let sub=await reg.pushManager.getSubscription();
  if(sub&&sub.options.applicationServerKey&&Array.from(new Uint8Array(sub.options.applicationServerKey)).join(',')!==Array.from(key).join(',')){await sub.unsubscribe();sub=null}
  if(!sub)sub=await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:key});
  const accepted=await update('pushSubscribe',null,{subscription:sub.toJSON()});
  if(!accepted){await sub.unsubscribe();throw Error('Could not register this device. Try again.')}
  const c=window.grAccountClient?.(),session=c?(await c.auth.getSession()).data.session:null;
  localStorage.setItem('gr-push-account',session?.user?.id||'local');pushEnabled=true;drawPush();status.textContent='Device notifications enabled.';
 }catch(e){status.textContent=e.message||'Could not enable notifications.';refreshPush()}
}
const close=button('‹ Close',()=>panel.style.display='none');panel.append(close,el('h2','Friends & players'),profile,upload,pushSettings,tabs,codeText,entry,button('Send friend request',()=>{if(entry.value.trim())update('requestCode',entry.value.trim())}),button('Start online game',()=>party?update('launchParty'):window.grOpenOnlineRoom(true).catch(e=>status.textContent=e.message)),status,list);
for(const [k,t] of [['friends','Friends'],['online','Online'],['requests','Requests']])tabs.append(button(t,()=>{tab=k;draw()}));
function showPopup(){const pending=[...invitations.map(v=>({...v,kind:'game',id:v.key})),...players.filter(p=>p.incoming).map(p=>({...p,kind:'friend'}))];const keys=new Set(pending.map(v=>v.kind+v.id));for(const k of hidden)if(!keys.has(k))hidden.delete(k);const v=pending.find(v=>!hidden.has(v.kind+v.id));if(!v){popup.style.display='none';activePopup='';return}const key=v.kind+v.id;if(activePopup===key)return;activePopup=key;const card=el('div');const p=person({...v,online:true});card.append(el('h3',v.kind==='game'?'GAME INVITATION':'FRIEND REQUEST'),p,el('p',v.name+(v.kind==='game'?' invited you to play Garbage Rummy.':' wants to be your friend in the Game House.')));for(const [label,action] of [['Accept',v.kind==='game'?'acceptInvite':'accept'],['Decline',v.kind==='game'?'dismissInvite':'decline']])card.append(button(label,()=>{hidden.add(key);activePopup='';popup.style.display='none';update(action,v.id)}));card.append(button('Later',()=>{hidden.add(key);activePopup='';showPopup()}));popup.replaceChildren(card);popup.style.display='grid'}
function playKey(q){return q.id+':'+q.state+':'+q.role+':'+q.canJoin+':'+q.readyNext}
function respondPlay(q,choice){update('respondPlay',q.id,{choice})}
function playActions(q,container,notification=false){
 if(q.role==='to'&&q.state==='pending'){
  const join=button('Join my game',()=>respondPlay(q,'join'));join.disabled=!q.canJoin;if(join.disabled)join.title='No bot seat available, friend busy, or game is offline';
  container.append(join,button('Play next game',()=>respondPlay(q,'next')),button('Disregard',()=>respondPlay(q,'disregard')));return;
 }
 if(q.role==='host'&&q.state==='host'){
  const approve=button('Approve bot seat',()=>respondPlay(q,'join'));approve.disabled=!q.canJoin;
  container.append(approve,button('Disregard',()=>respondPlay(q,'disregard')));return;
 }
 if(q.role==='from'&&q.state==='join'){
  const join=button('Join game',()=>update('claimPlay',q.id));join.disabled=window.grGameStatus?.()==='game'||!q.canJoin;
  container.append(join,button('Cancel',()=>update('cancelPlay',q.id)));return;
 }
 if(q.state==='next'){
  const start=button('Start next game',()=>update('startNextGame',q.id));start.disabled=!q.readyNext||window.grGameStatus?.()==='game';
  container.append(start,button('Cancel plan',()=>update('cancelPlay',q.id)));if(!q.readyNext)container.append(el('small','Available when both players finish and are online.'));return;
 }
 if(['pending','host','join'].includes(q.state)&&q.role!=='host')container.append(button('Cancel request',()=>update('cancelPlay',q.id)));
 if(notification)container.append(button('Dismiss',()=>{playHidden.add(playKey(q));activePlayPopup='';showPlayPopup()}));
}
function playMessage(q){
 if(q.role==='host')return q.name+' would like to join '+q.friendName+' in your game. Approve a bot seat?';
 if(q.state==='pending')return q.role==='to'?q.name+' wants to play Garbage Rummy with you. Let them join now or arrange the next game?':'Waiting for '+q.name+' to respond.';
 if(q.state==='host')return 'Waiting for the host to approve a seat.';
 if(q.state==='join')return q.role==='from'?q.name+' approved your request. Join their game now.':'You approved '+q.name+' to join your game.';
 if(q.state==='next')return 'Next game with '+q.name+' confirmed.';
 if(q.state==='joined')return q.name+' joined the game.';
 if(q.state==='launched')return 'Your next game is opening.';
 return 'Game request closed.';
}
function showPlayPopup(){
 const candidates=playRequests.filter(q=>q.role==='host'&&q.state==='host'||q.role==='to'&&q.state==='pending'||q.role==='from'&&['join','next','closed'].includes(q.state)||q.state==='next'&&q.readyNext);
 const keys=new Set(candidates.map(playKey));for(const k of playHidden)if(!keys.has(k))playHidden.delete(k);
 const q=candidates.find(q=>!playHidden.has(playKey(q)));
 if(!q){
  const nudge=nudges.find(v=>!nudgeHidden.has(v.id));
  if(!nudge){playPopup.hidden=true;activePlayPopup='';return}
  const key='nudge:'+nudge.id;if(activePlayPopup===key)return;activePlayPopup=key;
  playPopup.replaceChildren(el('h3','A friend wants to play'),el('p',nudge.name+' was online and would like to play Garbage Rummy.'),button('Open Friends',()=>{nudgeHidden.add(nudge.id);activePlayPopup='';tab='friends';window.grOpenFriends();showPlayPopup()}),button('Disregard',()=>update('dismissNudge',nudge.id)));
  playPopup.hidden=false;return;
 }
 const key=playKey(q);if(activePlayPopup===key)return;activePlayPopup=key;
 playPopup.replaceChildren(el('h3',q.state==='next'?'Next game confirmed':q.state==='join'?'Join request accepted':q.state==='closed'?'Game request update':'Game request'),person({...q,online:true}),el('p',playMessage(q)));
 const actions=el('div');actions.className='gr-play-actions';playActions(q,actions,true);
 if(q.state==='next'||q.state==='join')actions.append(button('Later',()=>{playHidden.add(key);activePlayPopup='';showPlayPopup()}));
 playPopup.append(actions);playPopup.hidden=false;
}
function drawPlayPlans(){
 for(const nudge of nudges){const card=el('div');card.className='gr-play-plan';card.append(el('strong',nudge.name),el('p','Was online and would like to play.'),button('Open Friends',()=>{tab='friends';draw()}),button('Disregard',()=>update('dismissNudge',nudge.id)));list.append(card)}
 for(const q of playRequests.filter(q=>!['joined','launched','closed'].includes(q.state))){
  const card=el('div');card.className='gr-play-plan';card.append(el('strong',q.name),el('p',playMessage(q)));
  const actions=el('div');actions.className='gr-play-actions';playActions(q,actions);card.append(actions);list.append(card);
 }
}
function draw(){drawPush();codeText.textContent='Your friend code: '+(friendCode||'Connecting…');btn.textContent='☰ Friends · '+players.filter(p=>p.friend&&p.online).length+' online';mini.replaceChildren();if(living)for(const p of players.filter(p=>p.friend).sort((a,b)=>Number(b.online)-Number(a.online)).slice(0,4)){const b=button('',()=>{tab='friends';window.grOpenFriends()});b.append(avatar(p));b.title=p.name;mini.append(b)}profile.replaceChildren(avatar(self),el('strong',self.name||'My profile'),button('Picture',()=>upload.click()),button('Account',()=>window.grOpenAccount?.()));list.replaceChildren();if(party){list.append(el('h3','Game group'),el('p','Host: '+party.hostName+' · '+party.members.join(', ')));if(party.host&&!party.code)list.append(button('Create game room',()=>update('launchParty')));list.append(button('Leave group',()=>update('leaveParty')))}if(tab==='requests'){list.append(el('h3','Play requests'));drawPlayPlans()}if(tab==='requests')for(const v of invitations){const r=person({...v,online:true});r.append(button('Accept',()=>update('acceptInvite',v.key)),button('Decline',()=>update('dismissInvite',v.key)));list.append(r)}const items=players.filter(p=>tab==='friends'?p.friend:tab==='online'?p.online: p.incoming||p.pending).sort((a,b)=>Number(b.online)-Number(a.online));list.append(el('h3',tab==='friends'?'My friends':tab==='online'?'Online players':'Friend requests'));if(!items.length)list.append(el('p','Nobody here yet'));for(const p of items){const r=person(p);if(p.incoming)r.append(button('Accept',()=>update('accept',p.id)),button('Decline',()=>update('decline',p.id)));else if(p.friend){if(p.canSpectate){const watch=button('👁 Spectate',()=>update('spectate',p.id));watch.disabled=window.grGameStatus?.()==='game';if(watch.disabled)watch.title='Leave your current game before spectating';r.append(watch)}else if(p.online&&!p.inGame)r.append(button('Invite',()=>update('invite',p.id)));
 const related=playRequests.find(q=>q.friendId===p.id&&['pending','join','host','next'].includes(q.state));
 if(related){
  const actions=el('div');actions.className='gr-play-actions';actions.append(el('small',playMessage(related)));playActions(related,actions);r.append(actions);
 }else if(p.online&&p.inGame)r.append(button('Request to join / next game',()=>update('requestPlay',p.id)));
 if(!p.online)r.append(button('Let them know I’m online',()=>update('notifyOnline',p.id)));
 r.append(button('Remove',()=>{if(confirm('Remove '+p.name+'?'))update('remove',p.id)}))}else if(p.pending)r.append(el('small','Sent'));else r.append(button('Add',()=>update('request',p.id)));list.append(r)}showPopup();showPlayPopup()}
const retiringLaunches=new Set();
function retireLaunch(code){
 if(!code||retiringLaunches.has(code))return;
 retiringLaunches.add(code);update('cancelLaunch',code).finally(()=>retiringLaunches.delete(code));
}
window.grCancelRoomLaunch=roomCode=>{
 if(!roomCode)return;
 if(party?.code===roomCode){party=null;draw()}
 retireLaunch(roomCode);
};
function update(action='presence',target,inviteRoom){if(action==='presence'&&polling)return; if(action==='presence')polling=true;queue=queue.then(async()=>{try{const field=document.querySelector('#nm');const n=field?.value?.trim()||localStorage.getItem('gr-social-name')||'Player';if(field?.value?.trim())localStorage.setItem('gr-social-name',n);const c=window.grAccountClient?.();const session=c?(await c.auth.getSession()).data.session:null;const r=await fetch('/api/social',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({token,action,target,name:n,accessToken:session?.access_token,gameStatus:window.grGameStatus?.(),connectionProof:window.grPlayerConnectionProof?.(),roomCode:inviteRoom?.code,seat:inviteRoom?.seat,choice:inviteRoom?.choice,seatKey:window.grSeatKey?.(),subscription:inviteRoom?.subscription,endpoint:inviteRoom?.endpoint})});const data=await r.json();if(!r.ok)throw Error(data.error||'Could not connect to friends');players=data.players;self={name:data.name,avatar:data.avatar};party=data.party;playRequests=data.playRequests||[];pushPublicKey=data.pushPublicKey||null;nudges=data.nudges||[];
if(party?.code&&window.grRoomWasClosed?.(party.code)){const stale=party.code;party=null;if(action!=='cancelLaunch')retireLaunch(stale);}
if(action==='claimPlay'){
 if(!data.playJoin)throw Error('The approved seat is no longer available.');
 await window.grOpenOnlineRoom(false,data.playJoin.code,false,data.playJoin.ticket);panel.style.display='none';const accepted=playRequests.find(q=>q.id===target);if(accepted)playHidden.add(playKey(accepted));activePlayPopup='';playPopup.hidden=true;
 }
 if(action==='spectate'){if(!data.spectate)throw Error('This friend’s game is no longer available.');if(await window.grOpenSpectator(data.spectate))panel.style.display='none';}if(action!=='spectate'&&party?.code&&!launching&&(party.host||party.ready)&&window.grGameStatus?.()!=='game'){launching=true;try{await window.grOpenOnlineRoom(party.host,party.code,true);panel.style.display='none'}finally{launching=false}}invitations=data.invites||[];friendCode=data.friendCode||'';draw();if(action==='presence'&&status.textContent==='Sign in to your linked account.')status.textContent='';if(action!=='presence'){status.textContent=action==='requestCode'||action==='request'?'Friend request submitted.':action==='invite'?'Game invitation sent.':action==='requestPlay'?'Play request sent.':action==='respondPlay'?'Response sent.':action==='notifyOnline'?(data.nudgeResult?.accepted?'Play notification submitted to their device(s).':'Play request saved in their Friends list; no device delivery is available.'):action==='pushSubscribe'?'Device notifications enabled.':'Updated.';if(action==='requestCode')entry.value=''}return true}catch(e){status.textContent=e.message||'Could not connect to friends. Try again.';if(['requestPlay','respondPlay','claimPlay','startNextGame','cancelPlay'].includes(action)&&!playPopup.hidden){playPopup.querySelector('.gr-play-error')?.remove();const err=el('p',status.textContent);err.className='gr-play-error';err.setAttribute('role','alert');playPopup.append(err)}return false}finally{if(action==='presence')polling=false}});return queue}
window.grOwnAvatar=()=>self.avatar||null;window.grRefreshFriends=()=>update();window.grAccountChanged=()=>{queue.then(async()=>{
 try{const owner=localStorage.getItem('gr-push-account'),c=window.grAccountClient?.(),session=c?(await c.auth.getSession()).data.session:null;if(owner&&owner!==(session?.user?.id||'local')){const sub=await currentPush();await sub?.unsubscribe();localStorage.removeItem('gr-push-account');pushEnabled=false;drawPush()}}catch{}
 update();
 });};window.grOpenFriends=()=>{panel.style.display='block';draw();update()};btn.onclick=window.grOpenFriends;window.grSetLivingRoom=active=>{living=active;rail.style.top=active?'72px':'auto';rail.style.bottom=active?'auto':'65px';panel.style.display='none';draw()};document.addEventListener('input',e=>{if(e.target.id==='nm'&&e.target.value.trim())localStorage.setItem('gr-social-name',e.target.value.trim())});window.addEventListener('gr-room',()=>update());window.addEventListener('gr-room-left',()=>update());window.addEventListener('gr-reconnect',()=>update());setInterval(()=>update(),5000);refreshPush();update();
 if(typeof navigator!=='undefined'&&'serviceWorker' in navigator)navigator.serviceWorker.addEventListener('message',e=>{if(e.data?.type==='gr-open-friends'){tab='requests';window.grOpenFriends()}});
 if(typeof location!=='undefined'&&new URLSearchParams(location.search).get('friends')==='1')setTimeout(()=>{tab='requests';window.grOpenFriends()},700);
})();
