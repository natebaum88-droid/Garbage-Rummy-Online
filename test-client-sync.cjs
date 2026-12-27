'use strict';
// Run the game's actual transport and state-receipt JavaScript, with a small
// mocked DOM and frame scheduler, against the real Node/WebSocket server.
const assert=require('assert/strict'),{spawn}=require('child_process'),crypto=require('crypto'),fs=require('fs'),vm=require('vm'),WebSocket=require('ws');
const port=Number(process.env.TEST_PORT||18766),code='rummy-'+crypto.randomBytes(4).toString('hex');
const html=fs.readFileSync(__dirname+'/index.html','utf8');
const transport=html.slice(html.indexOf('window.FamilyRooms='),html.indexOf('\n</script>',html.indexOf('window.FamilyRooms=')));
const state=html.slice(html.indexOf('let grReceived=false'),html.indexOf('let grOpening=false'));
const attach=html.slice(html.indexOf('function grAttachRoom('),html.indexOf('\nasync function grConnectExisting',html.indexOf('function grAttachRoom(')));
const pause=ms=>new Promise(r=>setTimeout(r,ms));
const until=async(fn,timeout=6500)=>{const end=Date.now()+timeout;while(Date.now()<end){if(fn())return;await pause(20)}throw Error('Timed out waiting for client state')};
const server=spawn(process.execPath,['server.js'],{cwd:__dirname,env:{...process.env,PORT:String(port),SUPABASE_SERVICE_ROLE_KEY:''},stdio:['ignore','pipe','pipe']});
let logs='';server.stdout.on('data',d=>logs+=d);server.stderr.on('data',d=>logs+=d);
const clients=[];
function client(i){
 const status={textContent:''},banner={textContent:'',classList:{toggle(){}}},timers=[];
 const c=vm.createContext({console,Date,Set,crypto,WebSocket,location:{protocol:'http:',host:'127.0.0.1:'+port},window:{dispatchEvent(){}},Event:class{},document:{getElementById(){return status},querySelector(){return banner},addEventListener(){},hidden:false},cv:{addEventListener(){}},addEventListener(){},setTimeout,clearTimeout,setInterval:(fn,ms)=>{const t=setInterval(fn,ms);timers.push(t);return t},requestAnimationFrame:fn=>setTimeout(fn,10),tok:(i+1).toString(16).repeat(16),grSeatSecret:crypto.randomBytes(32).toString('hex'),name:'Phone '+i,room:null,G:null,P:null,isHost:false,me:-1,allowSpectators:false,pend:null,sel:null,ord:[],privateMelds:[],selectedForPlay:[],staging:[],lm:false,grp:[],gps:[],pendingBuy:null,grCheckpoint(){},alerts:[],alert(t){c.alerts.push(t)},resetGame(){c.room?.close();c.room=null},render(){c.me=c.G?.pl.findIndex(p=>p.k===c.tok);c.renderCount++;},renderCount:0,status,banner,timers});
 vm.runInContext(transport+'\n'+state+'\n'+attach,c);
 c.evaluate=cmd=>vm.runInContext(cmd,c);
 c.connect=async(resume=false)=>{c.room=await c.window.FamilyRooms.join(code,i===0,false,null,resume);c.evaluate('grAttachRoom('+String(i===0)+',null)');await until(()=>c.evaluate('grReceived&&!grSyncing&&!grRenderQueued'));};
 c.ready=()=>!c.evaluate('grPendingAction||grSyncing||grRenderQueued');
 c.move=async cmd=>{await until(c.ready);assert(c.evaluate('send('+JSON.stringify(cmd)+')'));await until(c.ready);};
 clients.push(c);return c;
}
(async()=>{
 await until(()=>logs.includes('Garbage Rummy running'));
 const phones=[0,1,2,3].map(client),[h,b,c,d]=phones;
 for(const p of phones)await p.connect();
 await until(()=>phones.every(p=>p.G?.pl.length===4));
 for(let i=0;i<4;i++)await h.move({t:'size',delta:-1});
 await h.move({t:'start'});await until(()=>phones.every(p=>p.G.ph==='ready'));await Promise.all(phones.map(p=>p.move({t:'ready'})));
 await until(()=>phones.every(p=>p.G.ph==='play'&&p.G.turn===0));
 await pause(4250);await h.move({t:'draw',f:'p'});
 const card=h.G.hands[0].find(x=>x%13!==0);await h.move({t:'disc',i:card});await until(()=>phones.every(p=>p.G.turn===1));
 // Explicitly close the host socket; the other clients can play.
 h.room.close();await until(()=>!h.room.connected);await b.move({t:'draw',f:'d'});const bc=b.G.hands[1].find(x=>x%13!==0);await b.move({t:'disc',i:bc});await until(()=>c.G.turn===2&&d.G.turn===2);
 // Exercise the real client's automatic reconnect and recovery handshake.
 c.evaluate('room.forceReconnect()');await until(()=>c.room.connected&&c.evaluate('grReceived&&!grSyncing&&!grRenderQueued'));assert.equal(c.G.turn,2);
 await c.move({t:'draw',f:'d'});const cc=c.G.hands[2].find(x=>x%13!==0);await c.move({t:'disc',i:cc});await until(()=>d.G.turn===3);
 // Host reconnects with no local game state; server snapshot is sufficient.
 h.room=null;h.G=null;await h.connect(true);assert.equal(h.G.turn,3);
 const hc=h.G.hands[0].slice();assert(hc.every(x=>x>=0));
 await d.move({t:'draw',f:'d'});const dc=d.G.hands[3].find(x=>x%13!==0);await d.move({t:'disc',i:dc});
 await until(()=>phones.every(p=>p.G.turn===0));assert(phones.every(p=>p.G.rev===h.G.rev));
 // Periodic same-revision sync packets don't rebuild the table.
 await until(()=>h.evaluate('!grRenderQueued'));const previous=h.renderCount;
 h.evaluate('grRequestSync(false)');await pause(200);assert.equal(h.renderCount,previous);
 assert(phones.every(p=>p.alerts.length===0));
 console.log('PASS: actual browser transport/state functions with real WebSockets, four clients, automatic reconnect, host resume with no saved deck, coalesced render and repeated snapshot suppression.');
})().catch(e=>{console.error(e,logs);process.exitCode=1}).finally(()=>{for(const p of clients){p.room?.close();p.timers.forEach(clearInterval)}server.kill()});
