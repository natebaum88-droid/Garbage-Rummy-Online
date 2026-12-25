'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const html=fs.readFileSync(__dirname+'/index.html','utf8'), house=fs.readFileSync(__dirname+'/house.js','utf8'),server=fs.readFileSync(__dirname+'/server.js','utf8');
assert(house.includes("button('Tutorial',()=>window.grOpenTutorial?.())"));
assert(!house.includes("button('Look ahead'"));
for(const p of ['tutorial.js','tutorial-ui.js','tutorial.css']){assert(html.includes('/'+p+'?v=1'));assert(server.includes("types['/"+p+"']"))}
let root,now=0,wait=null,returned=0,spoken=[],voiceCancels=0,confirmed=true;
const nodes=new Map();
function element(){
 return {innerHTML:'',style:{},setAttribute(){},addEventListener(name,fn){this.listener=fn},querySelector(s){if(!nodes.has(s))nodes.set(s,{scrollTop:0,focus(){},textContent:'',disabled:false});return nodes.get(s)},remove(){root=null}};
}
const window={speechSynthesis:{getVoices:()=>[{name:'David',lang:'en-US',localService:true},{name:'Zira',lang:'en-US',localService:true}],speak:u=>spoken.push(u),cancel:()=>voiceCancels++},SpeechSynthesisUtterance:class{constructor(text){this.text=text}},confirm:()=>confirmed,grShowLivingRoom:()=>returned++};
const ctx=vm.createContext({window,console,speechSynthesis:window.speechSynthesis,SpeechSynthesisUtterance:window.SpeechSynthesisUtterance,document:{createElement:element,body:{append(el){root=el}}},localStorage:{getItem(){return 'text'},setItem(){}},performance:{now:()=>now},setInterval(fn){wait=fn;return 1},clearInterval(){wait=null},GR_BACK_ART:'back-art',GR_JOKER_ART:{male:'male-art',female:'female-art'},grCardArt:c=>'art-'+c,URL:{revokeObjectURL(){}},require,module:{exports:{}}});
vm.runInContext(fs.readFileSync(__dirname+'/game-engine.js','utf8'),ctx);
ctx.module=undefined;vm.runInContext(fs.readFileSync(__dirname+'/tutorial.js','utf8'),ctx);
vm.runInContext(fs.readFileSync(__dirname+'/tutorial-ui.js','utf8'),ctx);
function click(action,params={}){
 assert(root,'No tutorial open');assert(root.innerHTML.includes('data-grt="'+action+'"'),'Missing '+action);
 root.listener({target:{closest(){return {dataset:{grt:action,...params},disabled:false}}}});
}
function pressPrimary(){
 const match=root.innerHTML.match(/class="grt-btn primary" data-grt="([^"]+)"/);
 if(!match){
  click('hint');const target=root.innerHTML.match(/class="grt-group target"[\s\S]*?data-grt="add" data-meld="(\d+)"/);
  assert(target,'Missing add target');click('add',{meld:target[1],dir:'u'});return;
 }
 const action=match[1];
 if(action==='play'||action==='discard')click('hint');
 click(action);
}
window.grOpenTutorial();assert(root.innerHTML.includes('Hand 1 of 7'));assert(root.innerHTML.includes('female-art'));
click('voice');assert.equal(spoken.at(-1).voice.name,'Zira');assert.equal(spoken.at(-1).pitch,1.18);
click('ready');assert(root.innerHTML.includes('male-art'));assert.equal(spoken.at(-1).voice.name,'David');assert.equal(spoken.at(-1).pitch,.82);
click('text');assert(voiceCancels);
let count=0;
while(!root.innerHTML.includes('All 7 hands complete!')){
 assert(++count<100);
 if(root.innerHTML.includes('id="grt-settle"')){
  assert(root.innerHTML.includes('Waiting: 4s'));now+=4000;assert(wait);wait();assert.equal(nodes.get('#grt-settle').disabled,false);click('settle');
 }else pressPrimary();
}
click('return');assert.equal(root,null);assert.equal(returned,1);
window.grOpenTutorial();confirmed=false;click('quit');assert(root);confirmed=true;click('quit');assert(!root);assert.equal(returned,2);
window.grOpenTutorial();assert(root.innerHTML.includes('Hand 1 of 7'));click('quit');assert(!root);
console.log('PASS: tutorial UI handlers, both Joker artworks, distinct speech personas, timed purchase, all seven hands, quit/cancel/reopen and return to Livingroom (mocked DOM and speech).');
