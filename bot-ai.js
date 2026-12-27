/* Shared, original Garbage Rummy bot roster, seat allocator and adaptive AI.
   Play decisions use only the bot's own cards and publicly observable actions. */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.GRBots=api})(typeof globalThis!=='undefined'?globalThis:this,function(){
 'use strict';
 const clamp=(v,a,b)=>Math.max(a,Math.min(b,v)),rank=c=>2+(c%52)%13,suit=c=>Math.floor((c%52)/13),wild=c=>rank(c)===2;
 // buy, set, run, point, defense, exploration, learning speed, reaction (ms)
 const specs=[
 ['hank','Hank','Steady builder','Patiently balances sets and runs; learns from consistent results.','🧢','#8a6843',.54,1,1,1,.65,.03,.13,1050],
 ['ellie','Grandma Ellie','Careful observer','Protects her score and notices what neighbors pick up.','🧶','#8c648e',.35,.9,1.05,1.55,1.4,.02,.21,1550],
 ['cass','Cass','High roller','Buys aggressively, races to lay down and adjusts when risks backfire.','⚡','#a95b44',.85,1.25,.85,.65,.40,.10,.24,650],
 ['cletus','Cletus','Improviser','Tries unusual combinations and learns quickly from surprises.','🌾','#94713a',.72,1.35,.70,.75,.44,.16,.29,950],
 ['reed','Professor Reed','Analyst','Prioritizes contract completion and learns from measured outcomes.','📚','#4f698d',.50,1.15,1.30,1.1,1.05,.01,.10,1900],
 ['timmy','Timmy','Curious rookie','Experiments more than anyone and gradually learns which gambles work.','🎒','#56814d',.57,.85,.85,.8,.25,.22,.32,1350],
 ['jack','Captain Jack','Tactical captain','Reads the next player and blocks useful discards.','⚓','#45667d',.49,1,1.15,1.05,1.65,.045,.18,850],
 ['buddy','Buddy','Enthusiastic pal','Grabs promising cards fast and likes building matching ranks.','🐶','#ae804b',.77,1.65,.65,.8,.25,.11,.19,500],
 ['ace','Ace','Finisher','Chases quick completions and finds ways to go out first.','♠','#434b71',.69,1.1,1.3,.85,.80,.04,.25,700],
 ['bishop','Bishop','Defensive strategist','Tracks publicly claimed ranks and avoids feeding opponents.','♟','#74668c',.32,1,1,1.30,2.0,.02,.20,1750],
 ['cleo','Cleo','Run specialist','Builds long suited sequences and studies suit preferences.','🌙','#84643d',.61,.65,1.85,.85,.9,.055,.22,1000],
 ['milo','Milo','Set specialist','Collects multiples and remembers which matching ranks show up.','🧩','#3b7e77',.67,1.95,.60,.9,.75,.065,.18,1150],
 ['nora','Nora','Score saver','Sheds expensive cards when a hand looks risky, especially late.','🌼','#b37c54',.25,.85,1,1.85,.95,.025,.15,1700],
 ['jax','Jax','Fast adapter','Changes tactics rapidly when other players become aggressive.','🔥','#a14d48',.62,1.05,1.05,1.0,1.2,.09,.36,600],
 ['hazel','Hazel','Patient planner','Waits for strong buys and prefers flexible combinations over flashy risks.','🌿','#657c43',.41,1.2,1.25,1.25,1.1,.025,.12,2050]
 ];
 const profiles=specs.map(([id,name,title,bio,icon,color,buy,set,run,point,defense,explore,rate,reaction])=>Object.freeze({id,name,title,bio,icon,color,buy,set,run,point,defense,explore,rate,reaction}));
 const byId=Object.fromEntries(profiles.map(p=>[p.id,p])),byName=Object.fromEntries(profiles.map(p=>[p.name,p]));
 const profile=p=>byId[p?.botId]||byName[p?.name]||profiles[0];
 const shuffled=(items,rng=Math.random)=>{const a=items.slice();for(let i=a.length-1;i>0;i--){const j=Math.floor(rng()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a};
 const validSeat=(s,n)=>Number.isInteger(s)&&s>=0&&s<n;
 function claim(G,key,s){
  if(G.ph!=='lobby')return 'Seats are locked once the game starts.';
  if(!validSeat(s,G.n))return 'That seat is not available.';
  const p=G.pl.find(x=>!x.bot&&x.k===key);if(!p)return 'Join the room first.';
  if(G.pl.some(x=>x!==p&&x.seat===s))return 'Someone else claimed that seat first. Choose another.';
  p.seat=s;return null;
 }
 function minSize(G){return Math.max(4,G.pl.filter(p=>!p.bot).length,...G.pl.filter(p=>!p.bot&&Number.isInteger(p.seat)).map(p=>p.seat+1))}
 function roster(G,rng=Math.random){
  const n=Math.max(G.n,minSize(G)),seats=Array(n).fill(null),humans=G.pl.filter(p=>!p.bot);
  for(const p of humans)if(validSeat(p.seat,n)&&!seats[p.seat])seats[p.seat]={...p};
  for(const p of humans)if(!seats.some(x=>x?.k===p.k)){const i=seats.indexOf(null);seats[i]={...p,seat:i}}
  const cast=shuffled(profiles,rng);let i=0;
  for(let s=0;s<n;s++)if(!seats[s]){const b=cast[i++];seats[s]={k:'bot-'+b.id,bot:1,botId:b.id,name:b.name,seat:s}}
  return seats;
 }
 // Each bot has its own bounded observations and hand-result feedback.
 // Opponent models contain no chat, names, accounts, or private card values.
 function createMemory(initial={},save=()=>{},opponentKey=p=>p.k){
  const book=Object.create(null);let dirty=0;
  for(const b of profiles){const src=initial?.[b.id]||{};const o=Object.create(null);for(const [key,v] of Object.entries(src.opponents||{}).slice(-64)){
    if(!v||typeof v!=='object')continue;o[key]={take:clamp(Number(v.take)||0,0,1),buy:clamp(Number(v.buy)||0,0,1),r:Array.from({length:15},(_,i)=>clamp(Number(v.r?.[i])||0,0,1)),s:Array.from({length:4},(_,i)=>clamp(Number(v.s?.[i])||0,0,1))};
   }book[b.id]={bias:clamp(Number(src.bias)||0,-.32,.32),pressure:clamp(Number(src.pressure)||0,0,1),hands:clamp(Number(src.hands)||0,0,1e6),opponents:o}}
  function flush(){if(dirty){dirty=0;try{save(book)}catch{dirty=1}}}
  const touch=()=>{if(++dirty>=16)flush()};
  function model(b,k,make=false){const o=book[b.id].opponents;if(!Object.hasOwn(o,k)&&make){if(Object.keys(o).length>=64)delete o[Object.keys(o)[0]];o[k]={take:.25,buy:.12,r:Array(15).fill(0),s:Array(4).fill(0)}}return o[k]}
  function observe(players,actor,event,card){
   const p=players[actor];if(!p||!['take','stock','buy','discard','lay','out'].includes(event))return;
   for(const bPlayer of players){if(!bPlayer.bot||bPlayer.k===p.k)continue;const b=profile(bPlayer),m=model(b,opponentKey(p),true),a=b.rate;
    if(event==='take'||event==='stock')m.take+=(Number(event==='take')-m.take)*a;
    if(event==='buy'||event==='discard')m.buy+=(Number(event==='buy')-m.buy)*a*.65;
    if((event==='take'||event==='buy')&&Number.isInteger(card)){
     for(let i=3;i<=14;i++)m.r[i]+=(Number(i===rank(card))-m.r[i])*a;
     for(let i=0;i<4;i++)m.s[i]+=(Number(i===suit(card))-m.s[i])*a;
    }
    const stress=event==='buy'||event==='lay'||event==='out'?1:0;
    book[b.id].pressure+=(stress-book[b.id].pressure)*a*.35;
   }touch();
  }
  function finish(players,hands,w,points,buyCounts){
   players.forEach((p,i)=>{if(!p.bot)return;const b=profile(p),m=book[b.id],score=hands[i].reduce((sum,c)=>sum+points(c),0),buys=buyCounts?.[p.k]||0;
    // Reinforce or temper buying based on its observed payoff, with a different learning rate per personality.
    if(buys){const reward=i===w?1:clamp((35-score)/45,-1,.45);m.bias=clamp(m.bias+b.rate*.16*reward*Math.min(3,buys),-.32,.32)}
    else m.bias*=1-b.rate*.1;
    m.hands++;
   });dirty++;flush();
  }
  function pressure(players,b){const a=players.filter(p=>!p.bot).map(p=>model(b,opponentKey(p))).filter(Boolean);return a.length?a.reduce((v,m)=>v+m.buy*.65+m.take*.35,0)/a.length:book[b.id].pressure}
  function appetite(players,p){const b=profile(p),m=book[b.id];return clamp(b.buy+m.bias+(pressure(players,b)-.22)*(b.defense>.95?.32:.52),.08,.98)}
  function threat(p,next,c){const b=profile(p),m=next&&model(b,opponentKey(next));return m?b.defense*(m.take*(.4+1.5*b.set*m.r[rank(c)]+.8*b.run*m.s[suit(c)]))*8:0}
  function stats(p){const m=book[profile(p).id];return {hands:m.hands,bias:m.bias,opponents:Object.keys(m.opponents).length}}
  return {observe,finish,appetite,threat,stats,flush};
 }
 function buyOffer({G,i,card,before,after,memory,rng=Math.random,now=Date.now()}){
  const p=G.pl[i],b=profile(p),extra=G.hands[i].length,needed=G.hn===7?12:6+G.hn;
  if(before===0||after>=before||extra>=needed+6)return null;
  const chance=clamp((after===0?.98:memory.appetite(G.pl,p)+.16)-.09*Math.max(0,extra-needed)-.035*after,.08,.99);
  return rng()<chance?{i,at:now+Math.min(3400,b.reaction+rng()*850)}:null;
 }
 function shouldTake({G,i,card,deficit,canAdd,memory,rng=Math.random}){
  if(card==null||G.open||G.openingDrawPending)return false;
  const h=G.hands[i],p=G.pl[i],b=profile(p);
  if(G.down[i])return G.melds.some(m=>canAdd(m,card));
  const before=deficit(h),after=deficit([...h,card]);
  if(after===0&&before>0)return true;
  if(after<before)return rng()<clamp(memory.appetite(G.pl,p)+.32,.4,.99);
  const pairs=h.filter(c=>!wild(c)&&rank(c)===rank(card)).length;
  const links=h.filter(c=>!wild(c)&&suit(c)===suit(card)&&Math.abs(rank(c)-rank(card))===1).length;
  return before>0&&rng()<clamp((pairs*b.set+links*b.run)*.07*memory.appetite(G.pl,p),0,.25);
 }
 function chooseDiscard({G,i,points,deficit,memory,rng=Math.random}){
  const h=G.hands[i],p=G.pl[i],b=profile(p),next=G.pl[(i+1)%G.pl.length],cards=h.filter(c=>!wild(c));
  if(!cards.length)return undefined;
  const reqSet=G.hn===1||G.hn===4?1.45:G.hn===3?.25:1,reqRun=G.hn===3?1.6:G.hn===1||G.hn===4?.22:1;
  const urgency=G.pl.some((x,j)=>j!==i&&G.down[j]&&G.hands[j].length<=3)?1.45:1;
  const scored=cards.map(c=>{const pairs=h.filter(x=>x!==c&&rank(x)===rank(c)).length,links=h.filter(x=>x!==c&&suit(x)===suit(c)&&Math.abs(rank(x)-rank(c))===1).length;
   return {c,value:points(c)*b.point*urgency-(G.down[i]?0:7*b.set*reqSet*pairs+6*b.run*reqRun*links)-memory.threat(p,next,c)+rng()*b.explore*15}
  }).sort((a,b)=>b.value-a.value);
  if(G.down[i])return scored[0].c;
  // Only evaluate a few leading candidates to bound CPU cost at 16 seats.
  const candidates=scored.slice(0,Math.min(3,scored.length));
  for(const x of candidates)x.value-=deficit(h.filter(c=>c!==x.c))*16;
  candidates.sort((a,b)=>b.value-a.value);
  if(rng()<b.explore*.25&&candidates.length>1&&candidates[0].value-candidates[1].value<12)return candidates[1].c;
  return candidates[0].c;
 }
 return {profiles,profile,claim,minSize,roster,createMemory,buyOffer,shouldTake,chooseDiscard};
});
