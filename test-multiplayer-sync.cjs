'use strict';
const assert=require('assert/strict'),{spawn}=require('child_process'),crypto=require('crypto'),WebSocket=require('ws');
const port=Number(process.env.TEST_PORT||18765),base='ws://127.0.0.1:'+port+'/ws',code='rummy-'+crypto.randomBytes(5).toString('hex');
const pause=ms=>new Promise(r=>setTimeout(r,ms));
const until=async(fn,timeout=5000)=>{const end=Date.now()+timeout;while(Date.now()<end){const v=fn();if(v)return v;await pause(20)}throw Error('Timed out waiting for game state')};
const server=spawn(process.execPath,['server.js'],{cwd:__dirname,env:{...process.env,PORT:String(port),SUPABASE_SERVICE_ROLE_KEY:''},stdio:['ignore','pipe','pipe']});
let serverLog='';server.stdout.on('data',d=>serverLog+=d);server.stderr.on('data',d=>serverLog+=d);
const open=[];
class Phone{
 constructor(i){this.i=i;this.key=(i+1).toString(16).repeat(16);this.secret=crypto.randomBytes(32).toString('hex');this.name='Phone '+(i+1);this.messages=[];this.received=null;this.ignore=false;}
 async connect(resume=false,protocol=2){const socket=new WebSocket(base);this.socket=socket;open.push(socket);let ready=false,error;socket.on('message',raw=>{const m=JSON.parse(raw);this.messages.push(m);if(m.type==='ready')ready=true;if(m.type==='error')error=m.message;if(m.event==='st'&&!this.ignore)this.received=m.data;});await new Promise((resolve,reject)=>{socket.once('open',resolve);socket.once('error',reject)});socket.send(JSON.stringify({type:'join',protocol,code,host:this.i===0,resume,key:this.key,secret:this.secret}));await until(()=>ready||error);if(error)throw Error(error);this.emit('act',{t:'hello',k:this.key,name:this.name});this.emit('sync-request',{request:'join'});await until(()=>this.received?.sync==='join'||this.received?.state?.pl.some(p=>p.k===this.key));}
 emit(event,data){this.socket.send(JSON.stringify({type:'event',event,data}))}
 get state(){return this.received?.state}
 async sync(){const request=crypto.randomUUID();this.emit('sync-request',{request});await until(()=>this.received?.sync===request);return this.state;}
 async act(t,extra={},snapshot=this.state,id=crypto.randomUUID()){this.emit('act',{id,t,k:this.key,gameId:snapshot.statsGameId,hn:snapshot.hn,turnId:snapshot.turnId,top:snapshot.top,buyUntil:snapshot.buyUntil||0,...extra});return until(()=>this.messages.find(m=>m.event==='action-result'&&m.data.id===id)?.data)}
 async disconnect(){this.socket.close();await until(()=>this.socket.readyState===WebSocket.CLOSED)}
 hand(){const s=this.state;return s.hands[s.pl.findIndex(p=>p.k===this.key)]}
}
(async()=>{
 await until(()=>serverLog.includes('Garbage Rummy running'));
 const phones=[0,1,2,3].map(i=>new Phone(i)),[host,b,c,d]=phones;
 for(const p of phones)await p.connect();
 await until(()=>phones.every(p=>p.state?.pl.length===4));
 for(let i=0;i<4;i++){assert.equal((await host.act('size',{delta:-1})).error,null)}
 assert.equal(host.state.n,4);
 assert.equal((await host.act('start')).error,null);await until(()=>phones.every(p=>p.state.ph==='ready'));
 for(const p of phones){assert.equal(p.hand().length,7);assert(p.hand().every(Number.isInteger));for(let i=0;i<4;i++)if(i!==p.i)assert(p.state.hands[i].every(x=>x===-1));assert.equal(p.state.waitingOpeningCard,undefined)}
 await Promise.all(phones.map(p=>p.act('ready')));await until(()=>phones.every(p=>p.state.ph==='play'&&p.state.turn===0));
 // Wait out first-card opening buy window, then draw with a duplicated packet.
 await pause(4250);await host.sync();
 const before=host.hand().length,drawId=crypto.randomUUID(),base=host.state;
 assert.equal((await host.act('draw',{f:'p'},base,drawId)).error,null);
 await host.act('draw',{f:'p'},base,drawId);await host.sync();assert.equal(host.hand().length,before+1);
 const hCard=host.hand().find(x=>x%13!==0);const old=host.state;assert.equal((await host.act('disc',{i:hCard})).error,null);
 await until(()=>phones.every(p=>p.state.turn===1));assert.equal(b.state.top,hCard);
 // Simulate a host phone losing service. No host client runs the engine.
 await host.disconnect();await until(()=>b.received.connected.length===3);assert.equal(b.state.turn,1);
 // A miss of a turn update no longer stalls play; the server provides a fresh snapshot.
 c.ignore=true;const stale=c.state;
 assert.equal((await b.act('draw',{f:'d'})).error,null);assert.equal(b.hand().length,8);
 const bCard=b.hand().find(x=>x%13!==0);assert.equal((await b.act('disc',{i:bCard})).error,null);
 await until(()=>d.state.turn===2);assert.equal(c.state.turn,1);
 const denied=await c.act('draw',{f:'d'},stale);assert.match(denied.error,/turn has changed/i);
 c.ignore=false;await c.sync();assert.equal(c.state.turn,2);assert.equal(c.state.top,bCard);assert.equal(c.hand().length,7);
 assert.equal((await c.act('draw',{f:'d'})).error,null);
 const cCard=c.hand().find(x=>x%13!==0);assert.equal((await c.act('disc',{i:cCard})).error,null);
 await until(()=>d.state.turn===3);
 // Restore the original host with no local game data.
 host.received=null;await host.connect(true);await host.sync();assert.equal(host.state.turn,3);assert.equal(host.state.top,cCard);
 // Take over a stale socket with the same seat secret while keeping the exact hand.
 const oldSocket=d.socket,prior=d.hand().slice();d.received=null;await d.connect(true);await d.sync();await until(()=>oldSocket.readyState===WebSocket.CLOSED);assert.deepEqual(d.hand(),prior);
 assert.equal((await d.act('draw',{f:'d'})).error,null);const dCard=d.hand().find(x=>x%13!==0);assert.equal((await d.act('disc',{i:dCard})).error,null);
 await until(()=>phones.every(p=>p.state.turn===0));assert(phones.every(p=>p.state.rev===host.state.rev));
 // Client cannot overwrite the game or leak another player's hand through a fake state.
 b.emit('st',{to:host.key,state:{turn:3,hands:[[999]]}});await pause(100);await host.sync();assert.equal(host.state.turn,0);
 const oldClient=new Phone(4);await assert.rejects(oldClient.connect(false,1),/update required/i);
 assert(phones.every(p=>p.state.hands.every((h,i)=>i===p.i||h.every(x=>x===-1))));
 console.log('PASS: real WebSocket four-player turns, concurrent Ready, duplicate action protection, host offline continuation, missed-update recovery, stale action rejection, rejoin, abandoned socket replacement, private hand isolation, old-version rejection and state injection protection.');
 console.log('Server log:',serverLog.trim());
})().catch(e=>{console.error(e,serverLog);process.exitCode=1}).finally(()=>{for(const s of open)try{s.terminate()}catch{}server.kill()});
