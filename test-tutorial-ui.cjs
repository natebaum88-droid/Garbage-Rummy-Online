'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const html=fs.readFileSync(__dirname+'/index.html','utf8'),house=fs.readFileSync(__dirname+'/house.js','utf8'),server=fs.readFileSync(__dirname+'/server.js','utf8'),stage=fs.readFileSync(__dirname+'/tutorial-stage.js','utf8');
assert(house.includes("button('Tutorial',()=>window.grOpenTutorial?.())"));
assert(house.includes('window.grEnterTutorialRoom='));
assert(html.includes('window.grTutorialFrame?.(tp)'));
for(const p of ['tutorial.js','tutorial-ui.js','tutorial-stage.js','tutorial.css','tutorial-jokers.png'])assert(server.includes("types['/"+p+"']"));
assert(stage.includes('sc.add(root)')&&stage.includes('cam.add(hand)'));
assert(stage.includes('rd.render(sc,cam)')&&stage.includes('previous.forEach'));
assert(!stage.includes('GR_JOKER_ART'));assert(!stage.match(/\bG\s*=/));
let root,now=0,wait=null,returned=0,entered=0,stageOpened=0,stageClosed=0,stageUpdates=0,looked=[],spoken=[],voiceCancels=0,confirmed=true,stageAction,state,st;
const nodes=new Map();
function element(){return {innerHTML:'',style:{},setAttribute(){},addEventListener(name,fn){this.listener=fn},querySelector(s){if(!nodes.has(s))nodes.set(s,{scrollTop:0,focus(){},textContent:'',disabled:false});return nodes.get(s)},remove(){root=null}}}
const window={speechSynthesis:{getVoices:()=>[{name:'David',lang:'en-US',localService:true},{name:'Zira',lang:'en-US',localService:true}],speak:u=>spoken.push(u),cancel:()=>voiceCancels++},SpeechSynthesisUtterance:class{constructor(text){this.text=text}},confirm:()=>confirmed,grShowLivingRoom:()=>returned++,grEnterTutorialRoom:()=>entered++,grTutorialStage:{open(fn){stageOpened++;stageAction=fn},close(){stageClosed++},update(s,step){stageUpdates++;state=s;st=step},speaking(){},look(w){looked.push(w)},bot(b,done){done()},move(){}}};
const ctx=vm.createContext({window,console,speechSynthesis:window.speechSynthesis,SpeechSynthesisUtterance:window.SpeechSynthesisUtterance,document:{createElement:element,body:{append(el){root=el},classList:{add(){},remove(){}}}},localStorage:{getItem(){return 'text'},setItem(){}},performance:{now:()=>now},setInterval(fn){wait=fn;return 1},clearInterval(){wait=null},require,module:{exports:{}}});
vm.runInContext(fs.readFileSync(__dirname+'/game-engine.js','utf8'),ctx);
ctx.module=undefined;vm.runInContext(fs.readFileSync(__dirname+'/tutorial.js','utf8'),ctx);vm.runInContext(fs.readFileSync(__dirname+'/tutorial-ui.js','utf8'),ctx);
function click(action){assert(root,'No tutorial open');assert(root.innerHTML.includes('data-grt="'+action+'"'),'Missing '+action);root.listener({target:{closest(){return {dataset:{grt:action},disabled:false}}}})}
window.grOpenTutorial();assert(root.innerHTML.includes('Hand 1/7'));assert(!root.innerHTML.includes('<img'));assert.equal(entered,1);assert.equal(stageOpened,1);
click('guides');click('table');assert.deepEqual(looked,['guides','table']);click('collapse');assert(root.innerHTML.includes('Show lesson'));click('collapse');
click('voice');assert.equal(spoken.at(-1).voice.name,'Zira');assert.equal(spoken.at(-1).pitch,1.18);
click('ready');assert.equal(spoken.at(-1).voice.name,'David');assert.equal(spoken.at(-1).pitch,.82);
click('text');assert(voiceCancels);
let count=0;
while(!state.done){
 assert(++count<100);
 const k=st.kind;
 if(k==='buy-wait'){assert(root.innerHTML.includes('Waiting: 4s'));now+=4000;assert(wait);wait();assert.equal(nodes.get('#grt-settle').disabled,false);click('settle')}
 else if(k==='group'){for(const id of st.target)stageAction('select',id);click('play')}
 else if(k==='add'){stageAction('select',st.card);stageAction('add',{meld:st.meld});if(st.wild)click('high')}
 else if(k==='discard'){stageAction('select',st.card);stageAction('discard')}
 else click(({ready:'ready','opening-buy':'buy','queue-buy':'buy','opening-pass':'pass',bot:'watch',draw:'draw',take:'take',lay:'lay',score:'next'})[k]);
}
assert(root.innerHTML.includes('All 7 hands complete!'));assert(stageUpdates>85);
click('return');assert.equal(root,null);assert.equal(returned,1);assert.equal(stageClosed,1);
window.grOpenTutorial();confirmed=false;click('quit');assert(root);confirmed=true;click('quit');assert(!root);assert.equal(returned,2);
window.grOpenTutorial();assert(root.innerHTML.includes('Hand 1/7'));click('quit');assert(!root);
console.log('PASS: in-room tutorial HUD, scene dispatch, card selection, animated bot callback, voices, timed buy, all 7 hands, quit/cancel/reopen and return to Livingroom (mocked UI).');
