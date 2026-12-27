/* Garbage Rummy: isolated, deterministic four-seat teaching game.
   No live room, account, stats, save-game or normal engine state is touched. */
((root,factory)=>{
 const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.GRTutorial=api;
})(typeof window==='undefined'?globalThis:window,()=>{
'use strict';
const SUITS=['♠','♥','♦','♣'], RANKS={11:'J',12:'Q',13:'K',14:'A'}, NAMES=['You','Hank','Cass','Timmy'];
const face=c=>(RANKS[rank(c)]||rank(c))+SUITS[suit(c)],rank=c=>2+(c%52)%13,suit=c=>Math.floor((c%52)/13);
const points=c=>rank(c)===2?20:rank(c)===14?15:rank(c)>=10?10:5;
const split=s=>s.trim().split(/\s+/).filter(Boolean);
const lessons=[
 null,
 {name:'Make two sets',req:'2 sets of 3',groups:['4S 4H 4D','7S 7H 7D'],missing:'4D',extras:'4C 9C',opening:'4D',bonus:'7C',ownDraw:'7S',buy:'opening',adds:[['4C',0],['7C',1],['7S',1]],junk:'9C',intro:'A set has matching numbers. Let’s make three 4s and three 7s!'},
 {name:'Make a run and a set',req:'1 run of 4 + 1 set of 3',groups:['5H 6H 7H 8H','KS KH KD'],missing:'7H',extras:'9H JC',opening:'5D',bonus:'KC',bots:[{s:1,d:'7H',p:'3C'},{s:2,d:'6D',p:'4D'},{s:3,d:'4H',p:'8C'}],buy:'normal',take:true,adds:[['4H',0],['9H',0],['KC',1]],junk:'JC',intro:'A run counts up in one suit. Try 5 to 8 of hearts and three kings.'},
 {name:'Two different runs',req:'2 runs of 4 in different suits',groups:['3S 4S 5S 6S','8D 9D 10D JD'],missing:'JD',extras:'7S QC',opening:'10C',bots:[{s:2,d:'9H',p:'3D'},{s:3,d:'6C',take:true},{s:1,d:'3H',p:'7D'},{s:2,d:'4D',p:'8H'},{s:3,d:'JD',p:'5C'}],repeat:{after:2,draw:'KC'},take:true,adds:[['7S',0]],junk:'QC',intro:'Make two runs of four. Use spades for one and diamonds for the other.'},
 {name:'Bigger sets',req:'1 set of 4 + 1 set of 5',groups:['8S 8H 8D 8C','10S 10H 10D 10C 10S'],missing:'10C',extras:'6H 9C',opening:'5C',bots:[{s:3,d:'JS',p:'QS',groups:['3S 3H 3D 3C','6S 6H 6D 6C 6S']}],ownDraw:'10C',adds:[['6H','bot1']],junk:'9C',intro:'Find four 8s and five 10s. Two decks mean some cards look alike.'},
 {name:'Wild 2s and a long run',req:'1 run of 7 + 1 set of 3',groups:['4S 5S 2H 7S 8S 9S 10S','QS QH QD'],missing:'10S',extras:'2C 3D',opening:'3H',ownDraw:'10S',adds:[['2C',0,'wild']],junk:'3D',intro:'A 2 is wild. Use the 2 of hearts in place of the missing 6 of spades.'},
 {name:'Three groups',req:'2 runs of 4 in different suits + 1 set of 3',groups:['3C 4C 5C 6C','JD QD KD AD','9S 9H 9D'],missing:'AD',extras:'9C 5H',opening:'4H',bots:[{s:1,d:'3D',p:'6S'},{s:2,d:'7H',p:'7S'},{s:3,d:'AD',p:'8H'}],take:true,adds:[['9C',2]],junk:'5H',intro:'Make two runs and a set. Ace comes after king.'},
 {name:'No discard!',req:'1 run of 6 + 2 sets of 3 · NO DISCARD',groups:['5H 6H 7H 8H 9H 10H','JS JD JC','3S 3D 3C'],missing:'10H',extras:'JH',opening:'4D',bots:[{s:2,d:'5D',p:'4H'},{s:3,d:'10H',p:'7C'}],take:true,adds:[],intro:'Play every card this time. No last discard!'}
];
function create(rules){
 const {H,buildMelds,tryAdd:extend}=rules;
 let state=null, scores=Array.from({length:4},()=>[]),history=[];
 function init(hn){
  const cfg=lessons[hn], used=new Set(), moves=[], stockDraws=[];
  const alloc=token=>{
   const s='SHDC'.indexOf(token.slice(-1)),a=token.slice(0,-1),r=({J:11,Q:12,K:13,A:14})[a]||+a,base=s*13+r-2;
   for(let k=base;k<104;k+=52)if(!used.has(k)){used.add(k);return k}
   throw Error('Fixture has more than two '+token);
  };
  const groups=cfg.groups.map(x=>split(x).map(alloc)),flat=groups.flat();
  const missing=flat.find(c=>face(c)===faceToken(cfg.missing));
  const extra=split(cfg.extras).map(alloc), own=flat.filter(c=>c!==missing).concat(extra);
  const extraId=t=>extra.find(c=>face(c)===faceToken(t));
  const opening=cfg.buy==='opening'?missing:alloc(cfg.opening);
  const bonus=cfg.bonus?alloc(cfg.bonus):null;
  const plans=(cfg.bots||[]).map((b,i)=>{
   const target=faceToken(b.d)===face(missing)?missing:alloc(b.d);
   return {...b,discard:target,draw:b.take?null:alloc(b.p),groups:b.groups?.map(x=>split(x).map(alloc))||[]};
  });
  const ownDraw=cfg.take?null:cfg.buy==='opening'?alloc(cfg.ownDraw):missing;
  const repeatDraw=cfg.repeat?alloc(cfg.repeat.draw):null;
  const botHands=Array.from({length:4},()=>[]);
  for(const b of plans)botHands[b.s].push(b.discard,...b.groups.flat());
  const fill=()=>{for(let c=0;c<104;c++)if(!used.has(c)){used.add(c);return c}throw Error('Out of cards')};
  for(let i=1;i<4;i++)while(botHands[i].length<H[hn].n)botHands[i].push(fill());
  if(own.length!==H[hn].n)throw Error('Wrong starting hand '+hn);
  const step=(kind,speaker,text,more={})=>moves.push({kind,speaker:'male',text,...more});
  const first=(hn-1)%4;
  step('ready','female',cfg.intro+' Tap Ready.');
  if(cfg.buy==='opening'){
   step('opening-buy','male','Anyone can buy the first card. Tap Buy Card for 4♦ and one extra card.');
   stockDraws.push(bonus);
   step('draw','female','You bought a card. Now tap the deck to start your turn.');
   stockDraws.push(ownDraw);
  }else{
   step('opening-pass','male','Everyone gets four seconds to buy. Let this card pass.');
   for(let i=0;i<plans.length;i++){
    const b=plans[i];
    if(b.s!==(first+i+(cfg.repeat&&i>=cfg.repeat.after?1:0))%4)throw Error('Wrong bot turn');
    if(b.draw!==null)stockDraws.push(b.draw);
    const msg=NAMES[b.s]+(b.take?' takes the discard and throws one away.':b.groups.length?' draws, lays down two sets and discards.':' draws from the deck and discards.');
    step('bot','male',msg,{bot:b});
    if(cfg.buy==='normal'&&i===0){
     step('queue-buy','female','Tap Buy Card to ask for 7♥. Cass gets first choice.');
     step('buy-wait','male','Cass passes. You get 7♥ and one extra card.',{bonus});
     stockDraws.push(bonus);
    }
    if(cfg.repeat&&i===cfg.repeat.after-1){
     step('draw','female','This discard won’t help. Tap the deck to draw.');stockDraws.push(repeatDraw);
     step('discard','male','The king of clubs won’t help. Tap it, then Discard. Try again next turn!',{card:repeatDraw,early:true});
    }
   }
   if(cfg.take)step('take','female','Tap Take It. On your turn you get just this card.');
   else{step('draw','female','Tap the deck for a new card.');stockDraws.push(ownDraw);}
  }
  for(let i=0;i<groups.length;i++){
   const [type,n]=H[hn].q[i], target=groups[i], display=target.map(face).join(', ');
   const instruction=hn===5&&i===0?'Tap 4♠, 5♠, 2♥, 7♠, 8♠, 9♠, 10♠. The 2 fills the gap.':
     'Tap '+display+' for a '+(type==='s'?'set':'run')+'.';
   step('group',i%2?'male':'female',instruction+(i===0&&hn===1?' Tap Play to keep it private.':' Then tap Play.'),{target,index:i,type});
  }
  step('lay','male',hn===7?'Tap Lay Down. Your extra jack joins the set. No discard!':'Tap Lay Down to show everyone your groups.');
  const userMeldOffset=plans.reduce((a,b)=>a+b.groups.length,0);
  for(const [token,where,flag] of cfg.adds){
   const c=extraId(token)??(token===cfg.bonus?bonus:token===cfg.ownDraw?ownDraw:plans.find(b=>face(b.discard)===faceToken(token))?.discard);
   // For a drawn discard needed as an extension, match the exact planned physical card.
   if(c===undefined||c===null)throw Error('Invalid extension '+token+' hand '+hn);
   const m=where==='bot1'?1:userMeldOffset+where;
   step('add','female',flag?'Tap 2♣, then your run. Choose the higher or lower end.':
       'Tap '+face(c)+(where==='bot1'?', open Melds, then tap Timmy’s set of 6s.':', then tap the matching group on the table.'),{card:c,meld:m,wild:flag==='wild'});
  }
  if(hn!==7)step('discard','male','Tap '+face(extraId(cfg.junk))+', then Discard to go out!',{card:extraId(cfg.junk)});
  step('score','female',hn===7?'You did it! All seven hands are complete. The player with the LOWEST total score wins.':'Great job! You went out. Cards still in each player’s hand count against them. Zero points for you! Tap Next Hand to keep learning.');
  const stock=Array.from({length:104},(_,i)=>i).filter(c=>!used.has(c)).concat(stockDraws.slice().reverse());
  state={hn,cfg,steps:moves,index:0,hands:[own,...botHands.slice(1)],stock,discard:[],opening,turn:first,drawn:false,private:[],melds:[],scores,selected:[],feedback:'',openingBought:false,queue:false,done:false,history};
  audit();return state;
 }
 function faceToken(t){const v=t.slice(0,-1);return v+SUITS['SHDC'.indexOf(t.slice(-1))]}
 function audit(){
  const all=[...state.hands.flat(),...state.stock,...state.discard,...state.melds.flatMap(m=>m.ids),...(state.opening===null?[]:[state.opening])];
  if(all.length!==104||new Set(all).size!==104||all.some(c=>c<0||c>=104))throw Error('Tutorial card inventory error in hand '+state.hn);
 }
 function draw(s){const c=state.stock.pop();if(c===undefined)throw Error('No stock');state.hands[s].push(c);return c}
 function take(s){const c=state.discard.pop();if(c===undefined)throw Error('No discard');state.hands[s].push(c);return c}
 function remove(s,c){const i=state.hands[s].indexOf(c);if(i<0)throw Error('Card not held');state.hands[s].splice(i,1)}
 function discard(s,c){if(rank(c)===2)throw Error('Cannot discard a wild 2');remove(s,c);state.discard.push(c);state.turn=(s+1)%4;state.drawn=false}
 function fail(message){state.feedback=message;return false}
 function next(){state.index++;state.selected=[];state.feedback='';audit();if(current().kind==='score'){state.hands.forEach((h,i)=>scores[i].push(h.reduce((a,c)=>a+points(c),0)));history.push(state.hn)}return true}
 function current(){return state.steps[state.index]}
 function isMatch(a,b){return a.length===b.length&&a.every(c=>b.includes(c))}
 function action(type,payload){
  if(!state)return false;const st=current(), h=state.hands[0];
  if(type==='select'){
   if(!h.includes(payload)||state.private.some(g=>g.includes(payload)))return false;
   if(!['group','add','discard'].includes(st.kind))return fail('First, try this.');
   if(st.kind==='add'||st.kind==='discard')state.selected=state.selected[0]===payload?[]:[payload];
   else state.selected=state.selected.includes(payload)?state.selected.filter(c=>c!==payload):[...state.selected,payload];
   state.feedback='';return true;
  }
  if(type==='clear'){state.selected=[];state.feedback='';return true}
  if(type==='hint'){
   state.selected=st.kind==='group'?st.target.slice():['add','discard'].includes(st.kind)?[st.card]:[];
   state.feedback='Here are the cards to use. Now follow the next instruction.';return true;
  }
  if(st.kind==='ready'&&type==='ready'){state.discard.push(state.opening);state.opening=null;return next()}
  if(st.kind==='opening-pass'&&type==='pass')return next();
  if(st.kind==='opening-buy'&&type==='buy'){take(0);draw(0);state.openingBought=true;return next()}
  if(st.kind==='queue-buy'&&type==='buy'){state.queue=true;return next()}
  if(st.kind==='buy-wait'&&type==='settle'&&state.queue){take(0);if(draw(0)!==st.bonus)throw Error('Wrong bonus card');state.queue=false;return next()}
  if(st.kind==='bot'&&type==='watch'){
   const b=st.bot;if(state.turn!==b.s)throw Error('Wrong bot turn');
   if(b.take)take(b.s);else if(draw(b.s)!==b.draw)throw Error('Wrong bot draw');
   if(b.groups.length){const ms=buildMelds(b.groups,state.hands[b.s],H[state.hn]);if(!ms)throw Error('Invalid preset bot groups');
    for(const m of ms){for(const c of m.ids)remove(b.s,c);state.melds.push({...m,owner:b.s})}}
   discard(b.s,b.discard);state.feedback='';return next();
  }
  if(st.kind==='draw'&&type==='draw'){if(state.turn!==0)throw Error('Not your turn');draw(0);state.drawn=true;return next()}
  if(st.kind==='take'&&type==='take'){if(state.turn!==0)throw Error('Not your turn');take(0);state.drawn=true;return next()}
  if(st.kind==='group'&&type==='play'){
   if(!isMatch(state.selected,st.target)&&state.selected.map(face).sort().join()!==st.target.map(face).sort().join())return fail('Try again, or open Game for a hint.');
   state.private.push(st.target.slice());return next();
  }
  if(st.kind==='lay'&&type==='lay'){
   if(!state.drawn||state.turn!==0)return fail('Draw a card first.');
   const ms=buildMelds(state.private,h,H[state.hn]);if(!ms)return fail('Make all the groups first.');
   const rest=h.filter(c=>!ms.some(m=>m.ids.includes(c)));
   const table=[...state.melds,...ms.map(m=>({...m,owner:0}))];
   if(state.hn===7){for(const c of rest){const i=table.findIndex(m=>extend(m,c));if(i<0)return fail('Hand seven needs every card to fit.');table[i]={...extend(table[i],c),owner:table[i].owner}}state.hands[0]=[]}
   else state.hands[0]=rest;
   state.melds=table;state.private=[];return next();
  }
  if(st.kind==='add'&&type==='add'){
   if(state.selected[0]!==st.card)return fail('Choose the card the instruction named first.');
   if(payload.meld!==st.meld)return fail('Try the matching group instead.');
   const old=state.melds[st.meld],m=extend(old,st.card,payload.direction);
   if(!m)return fail('That card cannot fit there.');
   state.melds[st.meld]={...m,owner:old.owner};remove(0,st.card);return next();
  }
  if(st.kind==='discard'&&type==='discard'){
   if(state.selected[0]!==st.card)return fail('Choose the card to discard first.');
   if(state.hn===7)return fail('No final discard in hand seven!');
   discard(0,st.card);if(!st.early&&h.length)throw Error('Tutorial did not go out');return next();
  }
  if(st.kind==='score'&&type==='next'){if(state.hn===7){state.done=true;return true}init(state.hn+1);return true}
  return fail('Try this move first.');
 }
 return {start(){scores=Array.from({length:4},()=>[]);history=[];return init(1)},action,current,audit,get state(){return state}};
}
return {create,lessons,face,rank,suit,points,NAMES};
});
