'use strict';
const assert=require('assert/strict'),{createGame}=require('./game-engine');
const a='a'.repeat(16),b='b'.repeat(16),c='c'.repeat(16),d='d'.repeat(16);
const keys=[a,b,c,d];let now=Date.now(),changes=0;const oldNow=Date.now;Date.now=()=>now;
try{
 const g=createGame(a,()=>changes++);for(const [i,k] of keys.entries())assert(g.join(k,'Player '+i));
 const state=k=>g.snapshot(k);
 const move=(k,t,extra={})=>{const s=state(k);return g.action(k,{t,gameId:s.statsGameId,hn:s.hn,turnId:s.turnId,top:s.top,buyUntil:s.buyUntil,...extra})};
 for(let i=0;i<4;i++)assert.equal(move(a,'size',{delta:-1}),null);
 assert.equal(move(a,'start'),null);
 for(const k of keys){assert.equal(state(k).hands[keys.indexOf(k)].length,7);assert.equal(move(k,'ready'),null)}
 assert.equal(state(a).ph,'play');assert.equal(state(a).turn,0);
 const opening=state(a).top;
 assert.equal(move(b,'buy'),null);assert.equal(state(b).hands[1].length,9);assert(state(b).hands[1].includes(opening));assert.equal(state(a).turn,0);assert(state(a).openingDrawPending);
 assert.equal(move(a,'draw',{f:'p'}),null);assert.equal(state(a).hands[0].length,8);assert.equal(state(a).drawn,1);
 const card=state(a).hands[0].find(x=>x%13!==0);assert.equal(move(a,'disc',{i:card}),null);assert.equal(state(b).turn,1);assert.equal(state(b).top,card);
 // Current player's take priority; queued purchase cannot steal their choice.
 assert.equal(move(c,'buy'),null);assert.equal(state(c).hands[2].length,7);assert.equal(move(b,'draw',{f:'d'}),null);assert.equal(state(b).hands[1].length,10);now+=5000;g.tick();assert.equal(state(c).hands[2].length,7);
 const card2=state(b).hands[1].find(x=>x%13!==0);assert.equal(move(b,'disc',{i:card2}),null);assert.equal(state(c).turn,2);
 // When current player doesn't claim, first queued buyer receives top + stock.
 assert.equal(move(d,'buy'),null);now+=4200;g.tick();assert.equal(state(d).hands[3].length,9);assert.equal(state(c).top,null);assert.equal(state(c).turn,2);assert.equal(move(c,'draw',{f:'p'}),null);assert.equal(state(c).hands[2].length,8);
 assert(changes>10);
 // A second room is independent, and a bot turn runs on the server without any host action.
 const bots=createGame(a,()=>{});bots.join(a,'Host');const bs=()=>bots.snapshot(a);const bm=(t,extra={})=>{const s=bs();return bots.action(a,{t,gameId:s.statsGameId,hn:s.hn,turnId:s.turnId,top:s.top,buyUntil:s.buyUntil,...extra})};
 for(let i=0;i<4;i++)bm('size',{delta:-1});bm('start');bm('ready');now+=5000;bm('draw',{f:'p'});bm('disc',{i:bs().hands[0].find(x=>x%13!==0)});assert.equal(bs().turn,1);
 for(let i=0;i<60&&bs().turn===1&&bs().ph==='play';i++){now+=1500;bots.tick()}
 assert(bs().turn!==1||bs().ph!=='play','bot must complete its turn without host');
 console.log('PASS: opening buy bonus draw, normal 4-second current-player priority, queued buy, draw and discard, independent rooms and automatic server-side bot turn.');
}finally{Date.now=oldNow}
