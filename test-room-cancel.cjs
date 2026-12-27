'use strict';
const fs=require('fs'),vm=require('vm'),assert=require('assert/strict'),{EventEmitter}=require('events'),crypto=require('crypto');
class Socket extends EventEmitter{
 constructor(){super();this.readyState=1;this.messages=[]}
 send(raw){this.messages.push(JSON.parse(raw))}
 close(){if(this.readyState!==1)return;this.readyState=3;this.emit('close')}
 terminate(){this.close()}
 input(m){this.emit('message',JSON.stringify(m))}
 event(event,data){this.input({type:'event',event,data})}
 last(event){return this.messages.filter(m=>m.event===event).at(-1)?.data}
}
let wsServer;
const fakeWs={OPEN:1,Server:class extends EventEmitter{constructor(){super();this.clients=new Set();wsServer=this}}};
const c=vm.createContext({require:n=>n==='ws'?fakeWs:n==='http'?{createServer:()=>({listen(){}})}:require(n),console,process:{env:{}},__dirname:__dirname,setTimeout,setInterval:()=>({unref(){}}),Date,Buffer,fetch});
vm.runInContext(fs.readFileSync(__dirname+'/server.js','utf8')+'\n globalThis.test={rooms,parties,partyOf,invites,cancelPartyLaunch};',c);
const {rooms,parties,partyOf,invites,cancelPartyLaunch}=c.test;
const hs='a'.repeat(16),ps='b'.repeat(16),secrets=['a'.repeat(64),'b'.repeat(64)];
function join(code,who,host,secret,resume=false){const s=new Socket;wsServer.clients.add(s);wsServer.emit('connection',s);s.input({type:'join',protocol:2,code:'rummy-'+code,key:who,secret,host,resume});if(s.messages[0]?.type==='ready')s.event('act',{t:'hello',name:host?'Host':'Friend'});return s}
function launched(id,code,host='owner',members=['owner','friend']){const group={id,code,host,members,accepted:[],launched:true,launchedAt:Date.now()};parties.set(id,group);for(const m of members)partyOf.set(m,id);invites.set('invite-'+id,{party:id,from:host,to:'late'});return group}
const h=join('one',hs,true,secrets[0]);launched('p1','one');
assert(rooms.has('rummy-one'));h.event('end-room',{});
assert(!rooms.has('rummy-one'));assert(!parties.has('p1'));assert(!partyOf.has('owner'));assert(!partyOf.has('friend'));assert(!invites.has('invite-p1'));assert.equal(h.last('room-ended').reason,'The host ended the game.');
const late=join('one',ps,false,secrets[1]);assert.equal(late.messages[0].type,'error');
const staleHost=join('one',hs,true,secrets[0]);assert.equal(staleHost.messages[0].type,'error');assert.match(staleHost.messages[0].message,/ended/i);assert(!rooms.has('rummy-one'));
const r=join('two',hs,true,secrets[0]);const f=join('two',ps,false,secrets[1]);launched('p2','two');assert(cancelPartyLaunch('owner','two'));assert(!rooms.has('rummy-two'));assert(!parties.has('p2'));assert.equal(f.last('room-ended').reason,'The host canceled the game.');
launched('p3','three');assert(!cancelPartyLaunch('owner','two'),'stale cancel must not delete a new launch');assert(parties.has('p3'));assert(cancelPartyLaunch('friend','three'));assert(parties.has('p3'));assert(!partyOf.has('friend'));assert(partyOf.has('owner'));assert(cancelPartyLaunch('owner','three'));assert(!parties.has('p3'));
assert(!cancelPartyLaunch('owner','three'),'repeat cancellation is harmless');
console.log('PASS: empty host lobby cancellation, party/offer cleanup, guests notified, late join rejected, matching HTTP-path cancellation, stale code isolation, nonhost leave, idempotent cancel.');
