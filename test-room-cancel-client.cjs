'use strict';
const fs=require('fs'),vm=require('vm'),assert=require('assert/strict'),crypto=require('crypto');
const html=fs.readFileSync(__dirname+'/index.html','utf8');
const closed=html.slice(html.indexOf("const grClosedRoomsKey="),html.indexOf("let grRoomEpoch=0;")+19);
const lifecycle=html.slice(html.indexOf('function grForgetGame()'),html.indexOf('\nfunction saveSolo()'));
const opening=html.slice(html.indexOf('let grOpening=false;'),html.indexOf('\nfunction grAttachRoom'));
const storage=map=>({getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,String(v)),removeItem:k=>map.delete(k)});
const shared=new Map(),session=new Map(),tok='a'.repeat(16),secret='b'.repeat(64);
let cleanup=[],events=[],joinCalls=0,attached=0,enters=0;
function mkCtx(){
 const ctx=vm.createContext({console,crypto,localStorage:storage(shared),sessionStorage:storage(session),tok,grSeatSecret:secret,
   G:null,room:null,code:'',isHost:false,P:{pile:[],disc:[]},pendingBuy:null,allowSpectators:false,showM:false,focusM:null,joinT:null,pend:null,sel:null,ord:[],privateMelds:[],selectedForPlay:[],name:'Nathan',
   Event:class{constructor(type){this.type=type}},CustomEvent:class{constructor(type,o){this.type=type;this.detail=o.detail}},window:{dispatchEvent:e=>events.push(e.type),grCancelRoomLaunch:x=>cleanup.push(x),grShowLivingRoom(){},grEnterGameRoom(){enters++}},
   grResetConnection(){},render(){},sync(){},clearInterval,alert:x=>{throw Error('Unexpected alert '+x)},grAttachRoom(){attached++},grConnectExisting:async()=>{joinCalls++},R:{join:async()=>{joinCalls++;throw Error('Unexpected auto-join')}}
 });
 vm.runInContext(closed+'\n'+lifecycle+'\n'+opening,ctx);return ctx;
}
const run=(c,s)=>vm.runInContext(s,c);
function socket(){return {sent:[],closed:false,emit(t,d){this.sent.push(t);return Promise.resolve()},close(){this.closed=true}}}
(async()=>{
 let c=mkCtx(),old=socket();c.room=old;c.G={ph:'lobby',pl:[{k:tok}]};c.isHost=true;c.code='OLDROOM';run(c,'grCheckpoint()');assert(session.has('gr-active-game'));
 run(c,'resetGame()');assert.equal(c.G,null);assert.equal(c.room,null);assert(old.closed);assert(old.sent.includes('end-room'));assert(!session.has('gr-active-game'));assert(!shared.has('gr-active-recovery'));assert.equal(cleanup.at(-1),'OLDROOM');assert(run(c,"grRoomWasClosed('oldroom')"));
 assert(await run(c,"window.grOpenOnlineRoom(true,'OLDROOM',true).then(()=>false,e=>/canceled/.test(e.message))"));assert.equal(joinCalls,0);
 // Reopen the app. Even a late recovery checkpoint copied into session storage is ignored.
 session.set('gr-active-game',JSON.stringify({online:true,host:true,code:'OLDROOM'}));c=mkCtx();await run(c,'window.grResumeActiveGame()');assert(!session.has('gr-active-game'));assert.equal(joinCalls,0);assert(run(c,"grRoomWasClosed('OLDROOM')"));
 // Cancel a room creation while the WebSocket handshake is in flight.
 let resolveJoin;const newSocket=socket();c.R.join=()=>{joinCalls++;return new Promise(r=>resolveJoin=r)};
 const promise=run(c,"window.grOpenOnlineRoom(true,'secondroom',true).then(()=>false,e=>/canceled/i.test(e.message))");
 while(!resolveJoin)await new Promise(r=>setTimeout(r,0));
 run(c,'resetGame()');resolveJoin(newSocket);assert(await promise);assert(newSocket.closed);assert(newSocket.sent.includes('end-room'));assert.equal(c.room,null);assert(run(c,"grRoomWasClosed('secondroom')"));assert.equal(attached,0);assert.equal(enters,0);
 // A new, explicit room remains possible after cancellation.
 const fresh=socket();c.R.join=async()=>fresh;
 assert.equal(await run(c,"window.grOpenOnlineRoom(true,'freshroom')"),'freshroom');assert.equal(c.room,fresh);assert.equal(attached,1);assert.equal(enters,1);
 // Exercise real Friends polling code with a delayed stale invitation and a new code.
 let requests=[],autoOpened=[],gameStatus='online',responseParty={id:'old',host:true,code:'OLDROOM',members:['Nathan']};
 const domEl=()=>({style:{},append(){},replaceChildren(){},className:'',textContent:'',value:'',click(){}});
 const socialCtx=vm.createContext({console,crypto:crypto.webcrypto,localStorage:storage(shared),setInterval(){},document:{createElement:domEl,head:domEl(),body:domEl(),querySelector(){return null},addEventListener(){}},window:{grRoomWasClosed:k=>run(c,'grRoomWasClosed('+JSON.stringify(k)+')'),grGameStatus:()=>gameStatus,grOpenOnlineRoom:async(host,room,automatic)=>{autoOpened.push({host,room,automatic});gameStatus='game'},addEventListener(){}},
 fetch:async(url,req)=>{const input=JSON.parse(req.body);requests.push(input);if(input.action==='cancelLaunch')responseParty=null;return {ok:true,json:async()=>({party:responseParty,players:[],invites:[],name:'Nathan',friendCode:'NATHAN'})}}});
 vm.runInContext(fs.readFileSync(__dirname+'/social.js','utf8'),socialCtx);
 for(let i=0;i<30&&requests.length<2;i++)await new Promise(r=>setTimeout(r,5));
 assert(requests.some(r=>r.action==='cancelLaunch'&&r.target==='OLDROOM'));assert.equal(autoOpened.length,0);
 responseParty={id:'new',host:true,code:'newparty',members:['Nathan']};await socialCtx.window.grRefreshFriends();assert.equal(autoOpened.length,1);assert.equal(autoOpened[0].room,'newparty');assert(autoOpened[0].automatic);
 assert(html.includes('data-a="cancel-room"'));
 console.log('PASS: real client cancellation, storage cleanup, stale invitation refusal after reload, in-flight join cancellation, new game creation, and Friends polling stale-party cleanup.');
})().catch(e=>{console.error(e);process.exitCode=1});
