'use strict';
const fs=require('fs'),vm=require('vm'),assert=require('assert/strict'),{EventEmitter}=require('events'),crypto=require('crypto');
class FakeServer extends EventEmitter{constructor(){super();this.clients=new Set()}}
class Socket extends EventEmitter{
 constructor(){super();this.readyState=1;this.messages=[]}
 send(raw){this.messages.push(JSON.parse(raw))}
 close(){if(this.readyState!==1)return;this.readyState=3;this.emit('close')}
 terminate(){this.close()}
 input(m){this.emit('message',JSON.stringify(m))}
 event(event,data){this.input({type:'event',event,data})}
 last(event){return this.messages.filter(m=>m.event===event).at(-1)?.data}
 count(event){return this.messages.filter(m=>m.event===event).length}
}
let wsServer;
const fakeWs={OPEN:1,Server:class extends FakeServer{constructor(){super();wsServer=this}}};
const context={require:n=>n==='ws'?fakeWs:n==='http'?{createServer:()=>({listen(){}})}:require(n),console,process:{env:{}},__dirname:__dirname,setTimeout,setInterval:()=>({unref(){}}),Date,Buffer,fetch};
vm.createContext(context);vm.runInContext(fs.readFileSync(__dirname+'/server.js','utf8')+'\n globalThis.test={rooms,profiles,watchTickets};',context);
const {rooms,profiles,watchTickets}=context.test;
const h='a'.repeat(16),p='b'.repeat(16),v='c'.repeat(16),q='d'.repeat(16);
const sec=x=>x.repeat(64);
function connect(key,secret,host=false,spectator=false,watchTicket=null,resume=false){
 const s=new Socket;wsServer.clients.add(s);wsServer.emit('connection',s);s.input({type:'join',protocol:2,code:'rummy-demo',key,secret,host,spectator,watchTicket,resume});return s
}
function act(s,t,extra={}){const g=s.last('st')?.state||{};s.event('act',{id:crypto.randomUUID(),t,gameId:g.statsGameId,hn:g.hn,turnId:g.turnId,top:g.top,buyUntil:g.buyUntil,...extra})}
const H=connect(h,sec('a'),true),P=connect(p,sec('b'));
assert.equal(H.messages[0].type,'ready');H.event('act',{t:'hello',name:'Host'});P.event('act',{t:'hello',name:'Player'});
H.event('spectator-mode',{enabled:true});act(H,'start');act(H,'ready');act(P,'ready');
assert.equal(H.last('st').state.ph,'play');
profiles.set('friend',{id:'friend',name:'Host',friends:['viewer','viewer2']});profiles.set('viewer',{id:'viewer',name:'Friend',friends:['friend']});profiles.set('viewer2',{id:'viewer2',name:'Friend 2',friends:['friend']});H.friendIdentity='friend';
const room=rooms.get('rummy-demo');watchTickets.set('ticket',{viewer:'viewer',friend:'friend',room,expires:Date.now()+100000});watchTickets.set('ticket2',{viewer:'viewer2',friend:'friend',room,expires:Date.now()+100000});
const V=connect(v,sec('c'),false,true,'ticket'),Q=connect(q,sec('d'),false,true,'ticket2');
V.event('watch',{});assert.equal(V.last('spectator-state').hands,undefined);assert.equal(V.last('spectator-state').players.length,8);
const imp=connect(h,sec('e'),false,false,null,true);assert.equal(imp.messages[0].type,'error');
const before=H.last('st').state.rev;V.event('act',{id:crypto.randomUUID(),k:v,t:'draw'});assert.equal(H.last('st').state.rev,before);
V.event('spectator-chat',{target:p,text:'denied'});assert.equal(P.count('spectator-chat'),0);
V.event('spectator-comm-request',{target:p});let request=P.last('spectator-request');assert(request);
H.event('spectator-response',{id:request.id,voice:true,chat:true});assert(!V.last('spectator-peers')?.length);
P.event('spectator-response',{id:request.id,voice:true,chat:true});assert(V.last('spectator-peers')[0].voice);
V.event('spectator-chat',{target:p,text:'allowed'});assert.equal(P.last('spectator-chat').text,'allowed');assert.equal(H.count('spectator-chat'),0);assert.equal(Q.count('spectator-chat'),0);
const vs=crypto.randomUUID(),ps=crypto.randomUUID(),hs=crypto.randomUUID();
for(const [s,key,session] of [[V,v,vs],[P,p,ps],[H,h,hs]])s.event('voice',{from:key,kind:'hello',session,data:{speak:'everyone',hear:'everyone'}});
assert(V.last('voice').data[p].send);assert(!V.last('voice').data[h]);
V.event('voice',{from:v,to:h,kind:'offer',session:vs,data:{}});assert.equal(H.last('voice').kind,'policy');
P.event('spectator-revoke',{target:v});assert.equal(V.last('spectator-peers').length,0);assert(!V.last('voice').data[p]);
V.lastRequest=0;V.event('spectator-join-request',{});request=H.last('spectator-request');assert(request?.join);
H.event('spectator-response',{id:request.id,accept:true});assert.equal(V.last('spectator-promoted').code,'demo');assert(!V.spectator);
const gs=V.last('st').state,seat=gs.pl.findIndex(x=>x.k===v);assert(seat>=0);assert(gs.hands[seat].every(x=>x>=0));assert(gs.hands.every((a,i)=>i===seat||a.every(x=>x===-1)));assert.equal(Q.count('st'),0);
V.close();const R=connect(v,sec('c'),false,false,null,true);assert.equal(R.messages[0].type,'ready');R.event('sync-request',{request:'r'});assert.equal(R.last('st').state.pl[seat].k,v);
H.event('end-room',{});assert.equal(R.last('room-ended').reason,'The host ended the game.');const expired=connect(v,sec('c'),false,false,null,true);assert.equal(expired.messages[0].type,'error');
console.log('PASS: server-authoritative public spectator view, seat credential protection, request authorization, chat and voice isolation, revocation, server-side bot promotion, rejoin and room closure.');
