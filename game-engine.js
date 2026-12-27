"use strict";
// Multiplayer authority: these card rules are the same rules used by the solo player.
// All deck and hand mutations happen here, in one room-local engine.
const crypto=require('crypto');
const learning=require('./bot-learning').create(()=>JSON.parse(require('fs').readFileSync(require('path').join(typeof __dirname==='string'?__dirname:process.cwd(),'bot-learning-data.json'),'utf8')),d=>require('fs').writeFileSync(require('path').join(typeof __dirname==='string'?__dirname:process.cwd(),'bot-learning-data.json'),JSON.stringify(d)));
const SU=['♠','♥','♦','♣'],RK={11:'J',12:'Q',13:'K',14:'A'},BN=['Hank','Grandma Ellie','Cass','Cletus','Professor Reed','Timmy','Captain Jack','Buddy','Ace','Bishop','Cleo'];
const rk=n=>2+(n%52)%13,su=n=>Math.floor((n%52)/13),wild=n=>rk(n)==2;
const pts=n=>{const r=rk(n);return r==2?20:r==14?15:r>=10?10:5};
const H=[0,{n:7,q:[['s',3],['s',3]]},{n:8,q:[['r',4],['s',3]]},{n:9,q:[['r',4],['r',4]],d:1},{n:10,q:[['s',4],['s',5]]},{n:11,q:[['r',7],['s',3]]},{n:12,q:[['r',4],['r',4],['s',3]],d:1},{n:12,q:[['r',6],['s',3],['s',3]]}];
function shuf(a){for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a}
// ---- meld logic ----
function gen(pool,[t,n]){const W=pool.filter(wild),out=[];
 if(t=='s'){for(let r=0;r<=14;r++){if(r==2)continue;const nat=r?pool.filter(x=>!wild(x)&&rk(x)==r).slice(0,n):[];if(r&&!nat.length)continue;const need=n-nat.length;if(need<=W.length)out.push({k:'s',r:r||null,ids:[...nat,...W.slice(0,need)],w:need})}}
 else for(let s=0;s<4;s++)for(let a=3;a+n-1<=14;a++){let ids=[],w=0,wi=0;for(let r=a;r<a+n;r++){const x=pool.find(y=>!wild(y)&&rk(y)==r&&su(y)==s);if(x!=null)ids.push(x);else{if(wi>=W.length){ids=null;break}ids.push(W[wi++]);w++}}if(ids)out.push({k:'r',s,a,ids,w})}
 return out.sort((x,y)=>x.w-y.w)}
function solve(pool,q,d,used=[]){if(!q.length)return[];for(const m of gen(pool,q[0])){if(d&&m.k=='r'&&used.includes(m.s))continue;const rest=solve(pool.filter(x=>!m.ids.includes(x)),q.slice(1),d,m.k=='r'?[...used,m.s]:used);if(rest)return[m,...rest]}return null}
function tryAdd(m0,c,dir){const m={...m0,ids:[...m0.ids]};
 if(m.k=='s'){if(wild(c)||!m.r||rk(c)==m.r){m.ids.push(c);if(!m.r&&!wild(c))m.r=rk(c);return m}return null}
 const e=m.a+m.ids.length-1;
 if(wild(c)){if(dir==='d'&&m.a>3){m.ids.unshift(c);m.a--;return m}
 if(dir==='u'&&e<14){m.ids.push(c);return m}
 if(e<14){m.ids.push(c);return m}if(m.a>3){m.ids.unshift(c);m.a--;return m}return null}
 if(su(c)!=m.s)return null;const r=rk(c);
 if(e<14&&r==e+1){m.ids.push(c);return m}if(m.a>3&&r==m.a-1){m.ids.unshift(c);m.a--;return m}
 if(r>=m.a&&r<=e&&wild(m.ids[r-m.a])){const w=m.ids[r-m.a];m.ids.splice(r-m.a,1,c);const up=dir=='d'?false:true;
  if(up&&e<14)m.ids.push(w);else if(m.a>3){m.ids.unshift(w);m.a--}else if(e<14)m.ids.push(w);else return null;return m}
 return null}
function mk(ids,t,n){if(!Array.isArray(ids)||ids.length<n||ids.some(x=>!Number.isInteger(x)))return null;
 if(t=='s'){const nat=ids.filter(x=>!wild(x));if(nat.some(x=>rk(x)!=rk(nat[0])))return null;return{k:'s',r:nat.length?rk(nat[0]):null,ids}}
 for(const o of [ids,[...ids].reverse()]){const i=o.findIndex(x=>!wild(x));if(i<0)return o.length<=12?{k:'r',s:-1,a:3,ids:o}:null;const a=rk(o[i])-i,s=su(o[i]);if(a>=3&&a+o.length-1<=14&&o.every((x,j)=>wild(x)||(su(x)==s&&rk(x)==a+j)))return{k:'r',s,a,ids:o}}return null}
function buildMelds(gs,h,q){if(!Array.isArray(gs)||gs.length!=q.q.length||!gs.every(Array.isArray))return null;const all=gs.flat();if(new Set(all).size!=all.length||all.some(x=>!h.includes(x)))return null;
 const go=(i,used,suits)=>{if(i==q.q.length)return[];for(let j=0;j<gs.length;j++){if(used.includes(j))continue;const m=mk(gs[j],q.q[i][0],q.q[i][1]);if(!m)continue;if(m.k=='r'){if(m.s<0)m.s=q.d?[0,1,2,3].find(x=>!suits.includes(x)):0;if(q.d&&suits.includes(m.s))continue}const r=go(i+1,[...used,j],m.k=='r'?[...suits,m.s]:suits);if(r)return[m,...r]}return null};
 return go(0,[],[])}
const CHR={'Hank':{rnd:.05},'Grandma Ellie':{rnd:0},Cass:{rnd:.1,grab:1},Cletus:{rnd:.2,grab:1},'Professor Reed':{rnd:0},Timmy:{rnd:.3},'Captain Jack':{rnd:.08},Buddy:{rnd:.12,grab:1}};
const pick=a=>a[Math.floor(Math.random()*a.length)];
const cleanName=v=>String(v||'Player').replace(/[<>&"']/g,'').trim().slice(0,24)||'Player';
const cleanAvatar=v=>typeof v==='string'&&v.length<=12000&&/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(v)?v:null;
function createGame(hostKey,onChange){
 let G={ph:'lobby',n:8,pl:[{k:hostKey,name:'Player',avatar:null}],rev:0,turnId:0},P={pile:[],disc:[]},pendingBuy=null,botBuyKey='',botBuyOffers=[];
 const sync=()=>{G.rev++;updateDeckState();onChange()};
// Each physical card has its own ID: deck number * 52 + suit * 13 + rank offset.
function stockCanDraw(n=1){return P.pile.length+Math.max(0,P.disc.length-1)>=n}
function buyStockAvailable(){return P.disc.length>0&&stockCanDraw()&&P.pile.length+P.disc.length>=3}
// Never recycle the visible top discard. If there is nothing below it, wait.
function recycleDiscard(){
 if(P.pile.length||P.disc.length<2)return false;
 const top=P.disc[P.disc.length-1];
 P.pile=shuf(P.disc.slice(0,-1));P.disc=[top];
 G.shuffleCount=(G.shuffleCount||0)+1;G.shuffleUntil=Date.now()+2400;
 return true;
}
function pd(){recycleDiscard();return P.pile.length?P.pile.pop():null}
function buyCards(h){
 if(!buyStockAvailable())return false;
 // Refill before removing the visible discard, so it remains the actual top.
 recycleDiscard();const top=P.disc.pop(),bonus=pd();h.push(top,bonus);
 return true;
}
function auditDeck(){
 if(!G.hands||G.ph==='lobby')return;
 const decks=Math.ceil(G.pl.length/2),total=decks*52;
 G.deckCount=decks;G.cardTotal=total;
 const ids=[...P.pile,...P.disc,...G.hands.flat(),...G.melds.flatMap(m=>m.ids)];
 if(Object.prototype.hasOwnProperty.call(G,'waitingOpeningCard'))ids.push(G.waitingOpeningCard);
 const invalid=ids.length!==total||ids.some(c=>!Number.isInteger(c)||c<0||c>=total)||new Set(ids).size!==total;
 if(invalid){G.deckError=true;G.buyUntil=0;pendingBuy=null;G.msg='Card count error. Restart the game to restore a complete deck.';console.error('Garbage Rummy: card inventory check failed',{expected:total,actual:ids.length,unique:new Set(ids).size});}
}
function updateDeckState(){
 auditDeck();
 if(G.ph==='play'&&!G.deckError)recycleDiscard();
 G.pn=P.pile.length;G.discardCount=P.disc.length;G.ds=P.disc.slice(-6);G.top=P.disc.length?P.disc[P.disc.length-1]:null;
}
function deal(hn){G.pl.forEach(p=>{if(p.bot)p.arm=learning.choose(p.name)});G.turnId++;botBuyKey='';botBuyOffers=[];const N=G.pl.length,nd=Math.ceil(N/2),d=shuf(Array.from({length:nd*52},(_,i)=>i));G.deckCount=nd;G.cardTotal=d.length;G.shuffleCount=0;G.shuffleUntil=0;G.deckError=false;
 G.hands=G.pl.map(()=>d.splice(0,H[hn].n));P.pile=d;let t;for(;;){t=P.pile.pop();if(!wild(t))break;P.pile.splice(Math.floor(Math.random()*(P.pile.length+1)),0,t)}
 P.disc=[];G.waitingOpeningCard=t;G.ready=G.pl.map(p=>!!p.bot);G.melds=[];G.down=G.pl.map(()=>0);G.turn=(hn-1)%N;G.drawn=0;G.open=1;G.buyUntil=0;pendingBuy=null;G.lastDiscarder=-1;G.openBuyer=-1;G.openingDrawPending=0;G.hn=hn;G.ph='ready';G.msg='Arrange your cards, then tap READY. The opening card stays hidden until everyone is ready.';sync()}
function startGame(){G.statsGameId=crypto.randomUUID();let i=0;const roster=learning.roster();while(G.pl.length<G.n){const botName=roster[i]||('Bot '+(i+1));G.pl.push({k:'b'+i,name:botName,bot:1});i++} G.sc=G.pl.map(()=>[]);deal(1)}
function endHand(w){G.pl.forEach((p,i)=>{if(p.bot)learning.learn(p.name,p.arm??1,i===w,G.hands[i].reduce((a,c)=>a+pts(c),0))});G.pl.forEach((p,s)=>G.sc[s].push(G.hands[s].reduce((a,c)=>a+pts(c),0)));G.ph=G.hn==7?'over':'end';G.w=w;G.msg=G.pl[w].name+' went out!';ev(w,'out')}
function ev(s,t){G.ev={s,t};G.eid=(G.eid|0)+1}
function rm(h,c){h.splice(h.indexOf(c),1)}
function settlePendingBuy(){if(!pendingBuy||!G||G.ph!=='play')return;const req=pendingBuy;if(G.buyUntil!==req.until||G.open||G.drawn){pendingBuy=null;return}if(Date.now()<G.buyUntil)return;pendingBuy=null;act(req.s,{t:'buy',queued:true})}
function act(s,a){if(!G||s<0||G.deckError)return;
 if(G.ph==='ready'){
  if(a.t==='ready'&&G.ready&&!G.ready[s]){
   G.ready[s]=true;
   if(G.ready.every(Boolean)){
    P.disc=[G.waitingOpeningCard];delete G.waitingOpeningCard;
    G.ph='play';G.open=1;G.buyUntil=Date.now()+4000;
    G.msg='Opening card: first eligible buyer gets it (no turn priority)';
   }
   sync();
  }
  return;
 }
 if(G.ph!=='play')return;const h=G.hands[s],cur=G.turn==s,q=H[G.hn],nm=G.pl[s].name;G.msg='';
 if(a.t=='draw'&&cur&&!G.drawn){
  if(G.openingDrawPending&&a.f==='d'){G.msg='Opening purchase is a bonus. Draw a new card from the deck to start your turn';sync();return}
  if(G.open&&a.f==='d'){G.msg='Opening card must be bought; no player has priority';sync();return}
  if(!G.open&&G.buyUntil&&Date.now()<G.buyUntil&&a.f!=='d'){G.msg='You have first choice of the discard for 4 seconds';sync();return}
  if(a.f==='d'&&!P.disc.length||a.f!=='d'&&!stockCanDraw()){G.msg='Draw pile empty — take an available discard.';sync();return}
  if(a.f==='d'){h.push(P.disc.pop());G.msg=nm+' claimed the discard first!'}else h.push(pd());
  G.buyUntil=0;G.drawn=1;G.open=0;G.openingDrawPending=0;pendingBuy=null;botBuyOffers=[];ev(s,'draw')
 }
 else if(a.t=='buy'&&buyStockAvailable()&&!G.drawn&&!G.down[s]&&P.disc.length&&!wild(P.disc[P.disc.length-1])&&s!==G.lastDiscarder&&G.buyUntil){
   if(G.open){if(Date.now()<G.buyUntil){buyCards(h);G.open=0;G.openBuyer=s;G.openingDrawPending=1;G.buyUntil=0;pendingBuy=null;botBuyOffers=[];G.msg=nm+' bought the opening card plus a bonus card. '+G.pl[G.turn].name+' must still draw from the deck to start the turn!';ev(s,'buy')}}
   else if(!cur){if(Date.now()<G.buyUntil&&!a.queued){if(!pendingBuy)pendingBuy={s,until:G.buyUntil};G.msg=G.pl[pendingBuy.s].name+' requested the discard — waiting for turn player';}
     else if(Date.now()>=G.buyUntil&&(!pendingBuy||pendingBuy.s===s)){buyCards(h);G.buyUntil=0;pendingBuy=null;botBuyOffers=[];G.msg=nm+' bought the discard!';ev(s,'buy')}}
 }
 else if(a.t=='lay'&&cur&&G.drawn&&!G.down[s]){const sol=a.g?buildMelds(a.g,h,q):solve(h,q.q,q.d);if(!sol)G.msg=a.g?'Those groups don’t make the required combinations':nm+' can’t lay down yet';else{
   let rest=h.filter(x=>!sol.some(m=>m.ids.includes(x))),ms=[...G.melds,...sol.map(m=>({...m,o:s}))],ok=true;
   if(G.hn==7){for(const c of rest){const i=ms.findIndex(m=>tryAdd(m,c));if(i<0){ok=false;break}ms[i]={...tryAdd(ms[i],c),o:ms[i].o}}if(ok)rest=[]}
   if(!ok)G.msg='Hand 7: you must go out with no discard';else{G.melds=ms;G.hands[s]=rest;G.down[s]=1;G.msg=nm+' laid down!';ev(s,'lay');if(!rest.length)endHand(s)}}}
 else if(a.t=='add'&&cur&&G.drawn&&G.down[s]&&h.includes(a.i)&&G.melds[a.m]){const n=tryAdd(G.melds[a.m],a.i,a.d);if(n){G.melds[a.m]={...n,o:G.melds[a.m].o};rm(h,a.i);ev(s,'add');if(!h.length)endHand(s)}else G.msg='That card doesn’t fit there'}
 else if(a.t=='disc'&&cur&&G.drawn&&h.includes(a.i)){if(wild(a.i))G.msg='Wild 2s can’t be discarded';else if(G.hn===7&&h.length===1)G.msg='Hand 7: play your final card on a meld to go out, not the discard pile';else{rm(h,a.i);P.disc.push(a.i);G.buyUntil=Date.now()+4000;pendingBuy=null;G.lastDiscarder=s;ev(s,'disc');if(!h.length)endHand(s);else{G.turn=(G.turn+1)%G.pl.length;G.turnId++;G.drawn=0;if(Math.random()<.1)ev(s,'chat')}}}
 sync()}
function bot(){const s=G.turn,h=G.hands[s],q=H[G.hn];
 if(!G.drawn){if(G.buyUntil&&Date.now()<G.buyUntil)return;let f='p';const t=P.disc[P.disc.length-1];if(!G.open&&t!=null&&!G.down[s]&&solve([...h,t],q.q,q.d)&&!solve(h,q.q,q.d))f='d';else if(!G.open&&t!=null&&learning.traits(G.pl[s].name,G.pl[s].arm??1).risk>.5&&!G.down[s]&&h.some(x=>rk(x)==rk(t)&&!wild(x))&&Math.random()<.5)f='d';if(f==='p'&&!stockCanDraw()&&t!=null&&!G.open&&!G.openingDrawPending)f='d';return act(s,{t:'draw',f})}
 if(!G.down[s])act(s,{t:'lay'});
 if(G.ph!='play')return;
 if(G.down[s])for(const c of [...G.hands[s]])for(let m=0;m<G.melds.length&&G.ph=='play';m++)if(G.hands[s].includes(c)&&tryAdd(G.melds[m],c)){act(s,{t:'add',i:c,m});break}
 if(G.ph!='play')return;
 const hh=G.hands[s].filter(c=>!wild(c)),sc=c=>pts(c)-7*hh.filter(x=>x!=c&&rk(x)==rk(c)).length-5*hh.filter(x=>su(x)==su(c)&&Math.abs(rk(x)-rk(c))==1).length;
 if(hh.length)act(s,{t:'disc',i:Math.random()<learning.traits(G.pl[s].name,G.pl[s].arm??1).noise?pick(hh):hh.reduce((b,c)=>sc(c)>sc(b)?c:b,hh[0])})}
function buyDeficit(hand,q){
 const naturals=hand.filter(c=>!wild(c)),w=hand.length-naturals.length;
 let states=[{left:naturals,missing:0,suits:[]}];
 for(const [type,n] of q.q){
  const next=[];
  for(const st of states){
   const options=[];
   if(type==='s'){for(let r=3;r<=14;r++)options.push({ids:st.left.filter(c=>rk(c)===r).slice(0,n),s:-1});}
   else for(let suit=0;suit<4;suit++){if(q.d&&st.suits.includes(suit))continue;for(let start=3;start+n-1<=14;start++){
    const ids=[];for(let r=start;r<start+n;r++){const c=st.left.find(x=>su(x)===suit&&rk(x)===r);if(c!==undefined)ids.push(c);}options.push({ids,s:suit});
   }}
   for(const o of options)next.push({left:st.left.filter(c=>!o.ids.includes(c)),missing:st.missing+n-o.ids.length,suits:o.s<0?st.suits:[...st.suits,o.s]});
  }
  next.sort((a,b)=>a.missing-b.missing);const seen=new Set();states=[];
  for(const st of next){const key=st.left.join(',')+'|'+st.suits.join(',');if(seen.has(key))continue;seen.add(key);states.push(st);if(states.length>=64)break;}
 }
 return Math.max(0,(states[0]?.missing??99)-w);
}
function botBuyTick(){
 if(!G||G.ph!=='play'||G.deckError||G.drawn||!buyStockAvailable())return;
 const t=P.disc[P.disc.length-1], now=Date.now(), q=H[G.hn];
 if(wild(t)||!G.buyUntil)return;
 const key=[G.hn,G.turn,G.lastDiscarder,G.buyUntil,t,G.open].join(':');
 if(key!==botBuyKey){botBuyKey=key;botBuyOffers=[];
  G.pl.forEach((p,i)=>{if(!p.bot||G.down[i]||i===G.lastDiscarder||(!G.open&&i===G.turn))return;
   const h=G.hands[i];
   if(h.length>=q.n+6)return;
   const before=buyDeficit(h,q),after=buyDeficit([...h,t],q),gain=before-after;
   if(gain<=0||before===0)return;
   const chance=after===0?.98:Math.max(.12,Math.min(.82,.72-.09*Math.max(0,h.length-q.n)-.045*after));
   if(Math.random()<Math.min(.99,chance*(.55+learning.traits(p.name,p.arm??1).risk)))botBuyOffers.push({i,at:now+850+Math.random()*2300});
  });botBuyOffers.sort((a,b)=>a.at-b.at);
 }
 const offer=botBuyOffers[0];if(!offer||(!G.open&&pendingBuy)||now<(G.open?offer.at:Math.max(offer.at,G.buyUntil)))return;
 botBuyOffers=[];
 if(offer.i===G.turn&&!G.open)act(offer.i,{t:'draw',f:'d'});else act(offer.i,{t:'buy'});
}
 function seat(key){return G.pl.findIndex(p=>!p.bot&&p.k===key)}
 function join(key,name,avatar){
  const i=seat(key);if(i<0){if(G.ph!=='lobby'||G.pl.length>=16)return false;G.pl.push({k:key,name:cleanName(name),avatar:cleanAvatar(avatar)});G.n=Math.max(G.n,G.pl.length);sync();return true}
  if(G.ph==='lobby'){const p=G.pl[i],n=cleanName(name),a=cleanAvatar(avatar);if(p.name!==n||p.avatar!==a){p.name=n;p.avatar=a;sync()}}
  return true;
 }
 function promote(key,name,avatar){
  const i=G.pl.findIndex(p=>p.bot);
  if(i<0||seat(key)>=0||!['ready','play','end'].includes(G.ph))return false;
  G.pl[i]={k:key,name:cleanName(name),avatar:cleanAvatar(avatar)};botBuyOffers=botBuyOffers.filter(o=>o.i!==i);sync();return true;
 }
 function snapshot(key){
  const i=seat(key);if(i<0)return null;
  const safe={...G,hands:Array.isArray(G.hands)?G.hands.map((h,j)=>j===i?h.slice():h.map(()=>-1)):[]};
  delete safe.waitingOpeningCard;return safe;
 }
 function publicState(){return {ph:G.ph,hn:G.hn,turn:G.turn,pn:G.pn,top:G.top,players:G.pl.map((p,i)=>({key:p.bot?null:p.k,name:p.name,avatar:p.avatar,bot:p.bot,count:G.hands?.[i]?.length||0,score:G.sc?.[i]?.reduce((a,b)=>a+b,0)||0,last:G.sc?.[i]?.[G.hn-1]||0,ready:G.ready?.[i],down:G.down?.[i]})),melds:(G.melds||[]).map(m=>({o:m.o,ids:m.ids})),winner:['end','over'].includes(G.ph)?G.w:null}}
 // The current hand and turn token protect against delayed packets; the
 // discard token still permits simultaneous ready/buy requests on one card.
 function action(key,a){
  const i=seat(key);if(i<0||!a||typeof a.t!=='string')return 'Not seated in this game.';
  if(a.t==='size'||a.t==='start'||a.t==='restart'||a.t==='next'){
   if(key!==hostKey)return 'Only the host can do that.';
   if(a.t==='size'&&G.ph==='lobby'&&Number.isInteger(a.delta)&&Math.abs(a.delta)===1){G.n=Math.max(4,G.pl.length,Math.min(16,G.n+a.delta));sync();return null}
   if(a.t==='start'&&G.ph==='lobby'||a.t==='restart'&&G.ph!=='lobby'&&a.hn===G.hn&&a.gameId===G.statsGameId){G.n=Math.max(G.n,G.pl.length);startGame();return null}
   if(a.t==='next'&&G.ph==='end'&&a.hn===G.hn&&a.gameId===G.statsGameId){deal(G.hn+1);return null}
   return 'The game has moved on. Try again.';
  }
  if(G.deckError)return 'Card count error. Restart the game to restore a complete deck.';
  if(a.gameId!==G.statsGameId||a.hn!==G.hn)return 'The hand has changed. Your game is synchronized.';
  if(a.t==='ready'){if(G.ph==='ready'){act(i,a);return null}return 'The ready phase has ended.'}
  if(G.ph!=='play'||a.turnId!==G.turnId)return 'The turn has changed. Your game is synchronized.';
  settlePendingBuy();
  if(!['draw','buy','lay','add','disc'].includes(a.t))return 'Unknown game action.';
  if(a.t==='buy'||a.t==='draw'&&a.f==='d'){
   if(a.top!==G.top||a.buyUntil!==G.buyUntil)return 'That discard is no longer available.';
  }
  if(a.t==='buy'){if(G.drawn||G.down[i]||!G.buyUntil||G.top==null||G.lastDiscarder===i||wild(G.top)||(!G.open&&G.turn===i))return 'That card is no longer available to buy.';if(!buyStockAvailable())return 'The draw pile is empty.';act(i,{t:'buy'});return null}
  if(G.turn!==i)return 'It is '+G.pl[G.turn].name+'’s turn.';
  if(a.t==='draw'){
   if(G.drawn||!['p','d'].includes(a.f))return 'You have already drawn a card.';
   if(a.f==='d'&&(G.top==null||G.open||G.openingDrawPending))return 'Draw from the deck instead.';
   if(a.f==='p'&&!stockCanDraw())return 'The draw pile is empty. Take the available discard.';
  }else if(!G.drawn)return 'Draw a card first.';
  if(a.t==='lay'&&a.g!=null&&(!Array.isArray(a.g)||a.g.length>3||a.g.some(g=>!Array.isArray(g)||g.length>G.hands[i].length||g.some(c=>!Number.isInteger(c)))))return 'Invalid meld.';
  if(a.t==='add'&&(!Number.isInteger(a.m)||!Number.isInteger(a.i)||a.d!=null&&!['u','d'].includes(a.d)))return 'Invalid card or meld.';
  if(a.t==='disc'&&!Number.isInteger(a.i))return 'Invalid discard.';
  act(i,a);return null;
 }
 let lastBot=0;
 function tick(){if(G.ph!=='play'||G.deckError)return;settlePendingBuy();botBuyTick();const now=Date.now();if(G.ph==='play'&&G.pl[G.turn]?.bot&&now-lastBot>=1300){lastBot=now;bot()}}
 return {join,promote,snapshot,publicState,action,tick,seat,get keys(){return G.pl.filter(p=>!p.bot).map(p=>p.k)},get phase(){return G.ph}};
}
module.exports={createGame,H};
