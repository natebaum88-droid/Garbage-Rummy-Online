'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const read=f=>fs.readFileSync(__dirname+'/'+f,'utf8');
const html=read('index.html'),house=read('house.js'),server=read('server.js'),stage=read('tutorial-stage.js'),ui=read('tutorial-ui.js');
assert(house.includes("button('Tutorial',()=>window.grOpenTutorial?.())"));
assert(html.includes('window.grJokerTick?.(tp);rd.render(sc,cam)'));
assert(server.includes("pathname==='/practice'"));
for(const p of ['tutorial.js','tutorial-ui.js','tutorial-stage.js','tutorial.css','tutorial-jokers.png'])assert(server.includes("types['/"+p+"']"));
assert(!stage.includes('tutorial-joker-female')&&stage.includes('sc.add(anchor)'));
assert(stage.includes('poseActor')&&stage.includes('const blink'));
assert.equal(require('node:crypto').createHash('sha256').update(fs.readFileSync(__dirname+'/tutorial-jokers.png')).digest('hex'),'f74668d9181ae4cb4cbd6d475031dd5f3106a40003555ea9cd30f34fca889bed');
let child,returned=0;
const parent={grShowLivingRoom:()=>returned++};
vm.runInNewContext(ui,{window:parent,document:{createElement(){return {remove(){child=null}}},body:{append(e){child=e}}}});
parent.grOpenTutorial();assert.equal(child.src,'/practice');const first=child;parent.grOpenTutorial();assert.equal(first,child);
let ready,timer,st,model,spoken=[],renders=0;
const tutorial=require('./tutorial.js');
const window={GRActing:require('./tutorial-acting.js'),grPracticePage:true,grSeatJokers(){},addEventListener(){},
 GRTutorial:{...tutorial,create(rules){model=tutorial.create(rules);return model}},
 speechSynthesis:{getVoices:()=>[{name:'David',lang:'en-US'},{name:'Zira',lang:'en-US'}],speak(u){spoken.push(u);u.onstart?.();u.onend?.()},cancel(){}},
 SpeechSynthesisUtterance:class{constructor(text){this.text=text}}};
const ctx=vm.createContext({window,parent,console,require,module:{exports:{}},innerWidth:390,innerHeight:780,performance,
 speechSynthesis:window.speechSynthesis,SpeechSynthesisUtterance:window.SpeechSynthesisUtterance,
 document:{addEventListener(n,cb){if(n==='DOMContentLoaded')ready=cb},body:{classList:{add(){}}},getElementById(){return null}},
 localStorage:{getItem(k){return k==='gr-tutorial-voice'?'voice':null}},
 setInterval(){},setTimeout(fn){timer=fn;return 1},clearTimeout(){timer=null},render(){renders++},
 tok:'test',G:null,me:-1,isHost:false,ord:[],showM:false,focusM:null,pend:null,privateMelds:[],sel:null,selectedForPlay:[],pitch:0,pitchT:0});
vm.runInContext(read('game-engine.js'),ctx);vm.runInContext(ui,ctx);ready();
const g=window.grLesson,click=a=>g.click({target:{closest:()=>({dataset:{a}})}});
assert.equal(spoken.at(-1).voice.name,'David');
let count=0;
while(child){
 assert(++count<=85);
 st=model.current();model.audit();assert.equal(ctx.G.hn,model.state.hn);
 assert.equal(g.kind(),st.kind);
 switch(st.kind){
 case 'ready':g.send({t:'ready'});assert.equal(spoken.at(-1).voice.name,'David');break;
 case 'opening-buy':case 'queue-buy':assert(g.offer());g.send({t:'buy'});break;
 case 'bot':case 'opening-pass':case 'buy-wait':assert(timer);timer();break;
 case 'draw':g.pile('p');break;
 case 'take':g.pile('d');break;
 case 'group':for(const id of st.target)g.select(id);click('playselected');break;
 case 'lay':click('confirmdown');break;
 case 'add':g.select(st.card);g.add(st.meld);if(st.wild){assert.equal(ctx.pend.kind,'end');g.send({t:'add',m:st.meld,d:'u'})}break;
 case 'discard':g.select(st.card);click('disc');break;
 case 'score':click(ctx.G.hn===7?'return-living':'next');break;
 default:throw Error(st.kind);
 }
}
assert.equal(returned,1);assert.equal(count,85);assert.equal(renders,count+1)/* includes wild end choice */;assert.equal(ctx.G.ph,'over');
assert.deepEqual(model.state.history,[1,2,3,4,5,6,7]);
assert.equal(parent.grLesson,undefined);
console.log('PASS: original Joker pair, isolated practice session, regular game hooks, voice selection, all 85 steps, final return.');
