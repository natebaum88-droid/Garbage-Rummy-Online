'use strict';
const assert=require('assert/strict'),fs=require('fs'),vm=require('vm'),crypto=require('crypto');
const html=fs.readFileSync(__dirname+'/index.html','utf8');
const engine=fs.readFileSync(__dirname+'/game-engine.js','utf8');
const source=engine.replace('return {join,promote,snapshot,publicState,action,tick,seat,','return {debug:()=>({G,P}),deal,act,sync,stockCanDraw,buyStockAvailable,recycleDiscard,tick,join,promote,snapshot,publicState,action,seat,');
assert.notEqual(source,engine);
let now=1700000000000, errors=0,deals=0,turns=0,reshuffles=0;
const clock={now:()=>now};
const log={...console,error(){errors++}};
const onlineCtx={require,module:{exports:{}},Date:clock,console:log};
vm.runInNewContext(source,onlineCtx);
const {createGame}=onlineCtx.module.exports;
const rule=html.slice(html.indexOf('const SU='),html.indexOf('let grRecovery='));
const solo=html.slice(html.indexOf('function shuf('),html.indexOf('// ---- 3D scene ----'));
const ui=html.slice(html.indexOf('function grDeckInfo()'),html.indexOf('function render(){'));
function makeSolo(n){
 const ctx=vm.createContext({window:{GRBotLearning:require('./bot-learning')},G:{ph:'lobby',n,pl:Array.from({length:n},(_,i)=>({k:'p'+i,name:'P'+i}))},P:{pile:[],disc:[]},room:null,me:0,pend:null,staging:[],stageGroups:[],privateMelds:[],selectedForPlay:[],isHost:true,Date:clock,crypto,console:log,render(){},grCheckpoint(){},setInterval(){},CHR:{},pick:a=>a[0]});
 vm.runInContext(rule+'\n'+solo+'\n'+ui,ctx);
 vm.runInContext('startGame()',ctx);
 return {debug:()=>({G:ctx.G,P:ctx.P}),deal:h=>ctx.deal(h),act:(s,a)=>ctx.act(s,a),sync:()=>ctx.sync(),buyStockAvailable:()=>ctx.buyStockAvailable(),stockCanDraw:()=>ctx.stockCanDraw(),recycleDiscard:()=>ctx.recycleDiscard(),notice:()=>ctx.grShuffleNotice(),info:()=>ctx.grDeckInfo()};
}
function makeOnline(n){
 const g=createGame('p0',()=>{});
 for(let i=0;i<n;i++)assert(g.join('p'+i,'P'+i));
 while(g.debug().G.n!==n)assert.equal(g.action('p0',{t:'size',delta:Math.sign(n-g.debug().G.n)}),null);
 assert.equal(g.action('p0',{t:'start'}),null);return g;
}
function inventory(x,n){
 const {G,P}=x.debug(),d=Math.ceil(n/2),total=d*52;
 const ids=Array.from(P.pile).concat(Array.from(P.disc),Array.from(G.hands).flatMap(a=>Array.from(a)),Array.from(G.melds).flatMap(m=>Array.from(m.ids)));
 if(Object.hasOwn(G,'waitingOpeningCard'))ids.push(G.waitingOpeningCard);
 assert.equal(G.deckError,false);assert.equal(G.deckCount,d);assert.equal(G.cardTotal,total);
 assert.equal(ids.length,total);assert.equal(new Set(ids).size,total);
 assert.deepEqual(ids.sort((a,b)=>a-b),Array.from({length:total},(_,i)=>i));
 const faces=Array(52).fill(0);for(const id of ids)faces[id%52]++;
 assert(faces.every(x=>x===d));assert.equal(G.pn,P.pile.length);assert.equal(G.discardCount,P.disc.length);assert.equal(G.top,P.disc.at(-1)??null);
}
const ready=x=>{const {G}=x.debug();for(let s=0;s<G.pl.length;s++)x.act(s,{t:'ready'});assert.equal(G.ph,'play')};
for(const build of [makeOnline,makeSolo]){
 for(let n=4;n<=16;n++){
  const x=build(n);
  for(let hn=1;hn<=7;hn++){
   x.deal(hn);deals++;inventory(x,n);
   const {G,P}=x.debug();assert(G.hands.every(h=>h.length===[0,7,8,9,10,11,12,12][hn]));assert(G.waitingOpeningCard%13!==0);
   ready(x);inventory(x,n);
   // Consume regular draws through a large fraction of the hand. Each discard
   // goes back into its actual zone and eventual exhaustion forces recycling.
   for(let k=0;k<230;k++){
    const s=G.turn;now+=4500;
    const before=G.shuffleCount;
    x.act(s,{t:'draw',f:x.stockCanDraw()?'p':'d'});assert.equal(G.drawn,1);inventory(x,n);
    // Choose a nonwild card from the hand; wilds remain in play.
    const id=G.hands[s].find(c=>c%13!==0);
    assert.notEqual(id,undefined);
    x.act(s,{t:'disc',i:id});assert.equal(G.drawn,0);inventory(x,n);
    if(G.shuffleCount>before)reshuffles+=G.shuffleCount-before;
    turns++;
   }
   // Force a near-exhaustion fixture using only the existing physical cards.
   P.disc.push(...P.pile.splice(0));const top=P.disc.at(-1),older=Array.from(P.disc.slice(0,-1));
   assert(older.length>0);const count=G.shuffleCount;
   x.sync();inventory(x,n);assert.equal(G.top,top);assert.equal(G.discardCount,1);
   assert.deepEqual(Array.from(P.pile).sort((a,b)=>a-b),older.sort((a,b)=>a-b));
   assert.equal(G.shuffleCount,count+1);assert(G.shuffleUntil>now);
   if(x.notice){assert(x.notice().includes('Shuffling discard pile'));assert(x.info().includes(dText(n)))}
  }
 }
 // Test buying with an empty stock but enough old discards: the bought card
 // must be the ORIGINAL visible top, never a random shuffled discard.
 const x=build(4);ready(x);const {G,P}=x.debug();
 G.open=0;G.buyUntil=now-1;G.lastDiscarder=3;G.turn=0;G.drawn=0;
 P.disc.unshift(...P.pile.splice(0));const top=P.disc.at(-1),oldCards=new Set(P.disc.slice(0,-1));
 const h=G.hands[1],before=h.length;assert(x.buyStockAvailable());x.act(1,{t:'buy',queued:true});inventory(x,4);
 assert.equal(h.length,before+2);assert.equal(h.at(-2),top);assert(oldCards.has(h.at(-1)));assert(G.shuffleCount>0);
 // All remaining cards in hands, leaving only a top discard: no fake
 // stock card, no purchase, no crash; the current player may take it.
 const last=P.pile.find(c=>c%13!==0);assert.notEqual(last,undefined);
 P.pile.splice(P.pile.indexOf(last),1);G.hands[2].push(...P.pile.splice(0),...P.disc.splice(0));P.disc=[last];
 G.buyUntil=now-1;G.lastDiscarder=3;G.turn=0;G.drawn=0;x.sync();inventory(x,4);
 assert(!x.stockCanDraw());assert(!x.buyStockAvailable());
 const a=G.hands[0].length;const b=G.hands[1].length;
 x.act(0,{t:'draw',f:'p'});x.act(1,{t:'buy',queued:true});assert.equal(G.hands[0].length,a);assert.equal(G.hands[1].length,b);assert.equal(G.drawn,0);assert.equal(G.top,last);
 x.act(0,{t:'draw',f:'d'});assert.equal(G.hands[0].length,a+1);assert.equal(G.hands[0].at(-1),last);x.act(0,{t:'disc',i:last});inventory(x,4);
 // Two remaining cards may support a regular draw, but a buy would
 // consume both and strand the turn player. Reject without mutation.
 const spare=G.hands[2].find(c=>c%13!==0);G.hands[2].splice(G.hands[2].indexOf(spare),1);P.pile.push(spare);x.sync();assert(x.stockCanDraw());assert(!x.buyStockAvailable());inventory(x,4);
 // Moving cards from hands to public melds (including an added card)
 // must preserve the same inventory. Reset to a controlled legal hand.
 x.deal(1);ready(x);
 const meldIds=[1,14,27,2,15,28,41,3]; // three 3s, four 4s, one 5
 const remaining=Array.from({length:104},(_,i)=>i).filter(i=>!meldIds.includes(i));
 G.hands=[meldIds.slice(),remaining.splice(0,7),remaining.splice(0,7),remaining.splice(0,7)];
 P.disc=[remaining.splice(remaining.findIndex(c=>c%13!==0),1)[0]];P.pile=remaining;
 G.turn=0;G.drawn=1;G.open=0;G.buyUntil=0;x.sync();inventory(x,4);
 x.act(0,{t:'lay',g:[[1,14,27],[2,15,28]]});inventory(x,4);assert.equal(G.melds.length,2);
 x.act(0,{t:'add',i:41,m:1});inventory(x,4);assert.equal(G.melds[1].ids.length,4);
 // Deliberate duplicate injection must lock the invalid hand rather than
 // conceal the defect by injecting a new physical card or continuing.
 G.hands[1].push(G.hands[0][0]);x.sync();assert.equal(G.deckError,true);assert.match(G.msg,/Card count error/);
}
function dText(n){return Math.ceil(n/2)+' decks · '+Math.ceil(n/2)*52+' cards'}
const art=JSON.parse(html.match(/const GR_CARD_ART=(\[.*?\]);/s)[1]);assert.equal(art.length,52);assert.equal(new Set(art).size,52);
assert.equal(errors,2);
console.log('PASS: '+deals+' deals (all 7 hands, 4–16 players, solo and server); '+turns+' draw/discard turns; '+reshuffles+' natural reshuffles; physical face counts, exact top-card preservation, purchase/empty-pile edge cases, duplicate rejection, 52 distinct artworks.');
