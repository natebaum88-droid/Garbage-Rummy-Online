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
assert.equal(expected.length,0);assert.equal(male.length,85);
for(const {text} of male)assert(A.plan(text).duration>0);
assert.equal(A.spoken('2♣'),'2 of clubs');
console.log('PASS: all 85 prompts use the male narrator.');
