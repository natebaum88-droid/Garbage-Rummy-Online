'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const T=require('./tutorial.js'),A=require('./tutorial-acting.js');
const ctx=vm.createContext({require,module:{exports:{}}});
vm.runInContext(fs.readFileSync(path.join(__dirname,'game-engine.js'),'utf8')+'\nmodule.exports.rules={H,buildMelds,tryAdd}',ctx);
const model=T.create(ctx.module.exports.rules),expected=[],male=[];
model.start();
while(!model.state.done){
 const st=model.current();
 (st.speaker==='female'?expected:male).push({id:A.recordingId(model.state.hn,model.state.index),text:A.spoken(st.text)});
 if(['group','add','discard'].includes(st.kind)){model.action('hint');assert(model.action(st.kind==='group'?'play':st.kind,st.kind==='add'?{meld:st.meld,direction:'u'}:undefined))}
 else assert(model.action(({ready:'ready','opening-buy':'buy','opening-pass':'pass','queue-buy':'buy','buy-wait':'settle',bot:'watch',draw:'draw',take:'take',lay:'lay',score:'next'})[st.kind]));
}
const recorded=require('./tutorial-voice-script.json');assert.deepEqual(recorded,expected);assert.equal(expected.length,42);assert.deepEqual(require('./tutorial-male-voice-script.json'),male);assert.equal(male.length,43);
for(const {id,text} of [...expected,...male]){
 const p=A.plan(text);assert(p.duration>0);
 assert(p.units.length>0);
 const cue=A.cue(p,p.duration*.3,p.duration,.5);assert(cue.open>=0&&cue.open<=1);assert.equal(A.cue(p,p.duration,p.duration,0).open,0);
 const data=fs.readFileSync(path.join(__dirname,'tutorial-voice',id+'.mp3'));assert(data.length>14000);
 assert(data.subarray(0,3).toString()==='ID3'||data[0]===0xff);
}
assert.equal(A.spoken('2♣'),'2 of clubs');
console.log('PASS: all 85 prompts have their matching audio files, deterministic voice cues, quiet mouth at completion.');
