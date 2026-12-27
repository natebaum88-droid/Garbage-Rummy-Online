'use strict';
const assert=require('assert/strict'),{createGame}=require('./game-engine'),AI=require('./bot-ai');
const {spawn}=require('child_process'),crypto=require('crypto'),WebSocket=require('ws'),fs=require('fs'),os=require('os'),path=require('path');
const a='a'.repeat(16),b='b'.repeat(16),c='c'.repeat(16);
assert.equal(AI.profiles.length,15);assert.equal(new Set(AI.profiles.map(p=>p.id)).size,15);
assert.equal(new Set(AI.profiles.map(p=>p.name)).size,15);
assert.equal(new Set(AI.profiles.map(p=>[p.buy,p.set,p.run,p.point,p.defense,p.explore,p.rate,p.reaction].join('|'))).size,15);
for(const size of [4,8,16]){
 const casts=new Set();
 for(let i=0;i<30;i++){const roster=AI.roster({n:size,pl:[{k:a,seat:size-1}]});assert.equal(roster.length,size);assert.equal(roster.at(-1).k,a);assert.equal(new Set(roster.map(p=>p.k)).size,size);assert.equal(roster.filter(p=>p.bot).length,size-1);assert(roster.every((p,j)=>p.seat===j));casts.add(roster.map(p=>p.k).join(','))}
 assert(casts.size>1);
}
const g=createGame(a,()=>{});g.join(a,'A');g.join(b,'B');g.join(c,'C');
assert.equal(g.action(b,{t:'seat',seat:2}),null);assert.match(g.action(c,{t:'seat',seat:2}),/first/);
assert.equal(g.action(c,{t:'seat',seat:0}),null);assert.equal(g.action(b,{t:'seat',seat:5}),null);
assert.equal(g.action(a,{t:'seat',seat:2}),null);assert.match(g.action(a,{t:'seat',seat:16}),/available/);
assert.equal(g.action(a,{t:'size',delta:-1}),null);assert.equal(g.action(a,{t:'size',delta:-1}),null);assert.match(g.action(a,{t:'size',delta:-1}),/lower seats/);
assert.equal(g.action(a,{t:'start'}),null);let state=g.snapshot(a);assert.equal(state.pl[0].k,c);assert.equal(state.pl[2].k,a);assert.equal(state.pl[5].k,b);assert.equal(state.pl.filter(p=>p.bot).length,3);assert.match(g.action(c,{t:'seat',seat:1}),/locked/);
assert.equal(state.hands[2].length,7);assert.equal(state.hands[0].every(x=>x===-1),true);
const first=state.pl.filter(x=>x.bot).map(x=>x.k).join(',');
let changed=false;for(let i=0;i<8;i++){assert.equal(g.action(a,{t:'restart',hn:state.hn,gameId:state.statsGameId}),null);state=g.snapshot(a);assert.equal(state.pl[2].k,a);assert.equal(state.pl[5].k,b);assert.equal(state.pl[0].k,c);if(state.pl.filter(x=>x.bot).map(x=>x.k).join(',')!==first)changed=true}assert(changed);
// Independent memory updates: only public claims/discards, not hidden holdings.
const bots=AI.profiles.map(p=>({k:'bot-'+p.id,bot:1,botId:p.id,name:p.name})),human={k:a,name:'A'},table=[human,...bots];
let saved;const mem=AI.createMemory({},data=>{saved=JSON.parse(JSON.stringify(data))});
const before=mem.appetite(table,bots[1]),threatBefore=mem.threat(bots[1],human,7);
for(let i=0;i<20;i++){mem.observe(table,0,'take',7);mem.observe(table,0,'buy',7)}
assert(mem.appetite(table,bots[1])>before);assert(mem.threat(bots[1],human,7)>threatBefore);assert(mem.threat(bots[1],human,7)>mem.threat(bots[1],human,11));
assert.notEqual(mem.threat(bots[1],human,7),mem.threat(bots[2],human,7)); // individual learning styles
const ownBefore=mem.appetite(table,bots[0]);const hands=table.map(()=>[10,11,12]);
mem.finish(table,hands,1,()=>10,{'bot-hank':3});assert(mem.appetite(table,bots[0])>ownBefore);assert.equal(mem.stats(bots[0]).hands,1);
const restored=AI.createMemory(saved);assert.equal(restored.appetite(table,bots[2]),mem.appetite(table,bots[2]));assert.equal(restored.threat(bots[1],human,7),mem.threat(bots[1],human,7));
assert.equal(restored.stats(bots[2]).hands,1);
console.log('PASS: 15 unique profiles, 4–16 random lineups, explicit seats, collision rejection, clockwise order, locked seats, randomized restart, private cards, distinct learning and reload.');

// Actual lobby markup functions, including 16 seats and escaping arbitrary names.
const html=fs.readFileSync(__dirname+'/index.html','utf8'),vm=require('vm');
const helper=html.slice(html.indexOf('const grEscape='),html.indexOf('function render(){'));
const ctx=vm.createContext({GRBots:AI,window:{},G:{n:16,pl:[{k:a,seat:10,name:'Host'},{k:b,seat:2,name:'<guest>'}]},tok:a,AV:{},room:null});
vm.runInContext(helper,ctx);const map=vm.runInContext('grSeatMap()',ctx);
assert.equal((map.match(/data-a="seat-/g)||[]).length,16);assert.match(map,/data-a="seat-10" aria-label="Seat 11: You"/);assert.match(map,/&lt;guest&gt;/);assert.match(map,/data-a="seat-2"[^>]*disabled/);
// Run actual bot turns with a full 16-seat table; no human input needed until host turn.
const oldNow=Date.now;let now=oldNow();Date.now=()=>now;
try{
 const full=createGame(a,()=>{});full.join(a,'Host');for(let i=0;i<8;i++)full.action(a,{t:'size',delta:1});full.action(a,{t:'seat',seat:15});full.action(a,{t:'start'});
 let st=full.snapshot(a);assert.equal(st.pl.filter(p=>p.bot).length,15);full.action(a,{t:'ready',gameId:st.statsGameId,hn:1});
 for(let i=0;i<120&&full.snapshot(a).ph==='play'&&full.snapshot(a).turn!==15;i++){now+=1400;full.tick();assert.equal(full.snapshot(a).deckError,false)}
 st=full.snapshot(a);assert(st.turn!==0||st.ph!=='play','bot turn must advance');assert(st.pl[15].k===a);
 console.log('PASS: 16-seat lobby markup, safe names, locked claimed seats, 15 active bots advance without human input.');
}finally{Date.now=oldNow}
// Real socket clients race for the same open seat. The first accepted request wins,
// and both receive the same authoritative roster.
const port=18781,dir=fs.mkdtempSync(path.join(os.tmpdir(),'gr-adaptive-'));
const server=spawn(process.execPath,['server.js'],{cwd:__dirname,env:{...process.env,PORT:String(port),BOT_MEMORY_STORE:path.join(dir,'learn.json'),SOCIAL_STORE:path.join(dir,'social.json'),SUPABASE_SERVICE_ROLE_KEY:''},stdio:['ignore','pipe','pipe']});
let logs='';server.stdout.on('data',d=>logs+=d);server.stderr.on('data',d=>logs+=d);
const pause=ms=>new Promise(r=>setTimeout(r,ms));const until=async fn=>{for(let i=0;i<250;i++){if(fn())return;await pause(20)}throw Error('Timeout '+logs)};
const clients=[];
(async()=>{
 await until(()=>logs.includes('Garbage Rummy running'));
 const code='rummy-seat-'+crypto.randomBytes(4).toString('hex');
 async function connect(key,host){const ws=new WebSocket('ws://127.0.0.1:'+port+'/ws');const p={ws,key,results:new Map(),state:null};clients.push(p);
  ws.on('message',raw=>{const m=JSON.parse(raw);if(m.type==='ready')ws.send(JSON.stringify({type:'event',event:'act',data:{t:'hello',name:key.slice(0,4)}}));if(m.event==='st')p.state=m.data.state;if(m.event==='action-result')p.results.set(m.data.id,m.data.error)});
  await new Promise((resolve,reject)=>{ws.on('open',resolve);ws.on('error',reject)});ws.send(JSON.stringify({type:'join',protocol:2,code,key,secret:crypto.randomBytes(32).toString('hex'),host}));await until(()=>p.state);return p}
 const h=await connect(a,true),p=await connect(b,false),q=await connect(c,false);
 const move=(client,t,fields={})=>{const id=crypto.randomUUID();client.ws.send(JSON.stringify({type:'event',event:'act',data:{id,t,...fields}}));return id};
 const ids=[move(p,'seat',{seat:4}),move(q,'seat',{seat:4})];await until(()=>p.results.has(ids[0])&&q.results.has(ids[1]));assert.equal([p.results.get(ids[0]),q.results.get(ids[1])].filter(x=>x===null).length,1);
 const winner=p.results.get(ids[0])===null?p:q,loser=winner===p?q:p;
 await until(()=>[h,p,q].every(x=>x.state.pl.some(y=>y.k===winner.key&&y.seat===4)));
 const l=move(loser,'seat',{seat:1});await until(()=>loser.results.has(l));assert.equal(loser.results.get(l),null);
 // Voluntary leave releases the seat; a transient disconnect would retain it.
 loser.ws.send(JSON.stringify({type:'event',event:'leave-lobby',data:{}}));await until(()=>h.state.pl.length===2);const claim=move(h,'seat',{seat:1});await until(()=>h.results.has(claim));assert.equal(h.results.get(claim),null);
 const start=move(h,'start');await until(()=>h.results.has(start)&&h.state.ph==='ready');assert.equal(h.state.pl[1].k,a);assert.equal(h.state.pl[4].k,winner.key);
 assert.equal(new Set(h.state.pl.map(x=>x.k)).size,8);assert.equal(h.state.pl.filter(x=>x.bot).length,6);
 console.log('PASS: two real WebSocket clients contend for one seat; consistent roster, explicit leave frees seat, chosen seat order survives deal.');
})().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>{for(const p of clients)p.ws.close();server.kill();fs.rmSync(dir,{recursive:true,force:true})});
