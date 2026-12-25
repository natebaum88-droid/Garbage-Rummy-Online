'use strict';
const assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const html=fs.readFileSync(__dirname+'/index.html','utf8');
const engine=fs.readFileSync(__dirname+'/game-engine.js','utf8');
const context=vm.createContext({require,module:{exports:{}},console});
vm.runInContext(engine+'\nmodule.exports.rules={H,buildMelds,tryAdd};',context);
const rules=context.module.exports.rules, tutorial=require('./tutorial.js');
function play(direction){
 const lab=tutorial.create(rules);lab.start();const kinds=new Set();let moves=0;
 while(!lab.state.done){
  const {state}=lab, step=lab.current(),kind=step.kind;kinds.add(kind);lab.audit();assert(++moves<200);
  const actions={ready:'ready','opening-buy':'buy','opening-pass':'pass','queue-buy':'buy','buy-wait':'settle',bot:'watch',draw:'draw',take:'take',lay:'lay',score:'next'};
  if(kind==='group'){assert(!lab.action('play'));assert(lab.action('hint'));assert(lab.action('play'))}
  else if(kind==='add'){assert(!lab.action('add',{meld:step.meld}));assert(lab.action('select',step.card));assert(lab.action('add',{meld:step.meld,direction}))}
  else if(kind==='discard'){assert(!lab.action('discard'));assert(lab.action('select',step.card));assert(lab.action('discard'))}
  else {
   const oldHand=state.hands[0].length, oldStock=state.stock.length;
   assert(lab.action(actions[kind]),kind+' hand '+state.hn);
   if(kind==='opening-buy'||kind==='buy-wait'){assert.equal(state.hands[0].length,oldHand+2);assert.equal(state.stock.length,oldStock-1)}
   if(kind==='take'){assert.equal(state.hands[0].length,oldHand+1);assert.equal(state.stock.length,oldStock)}
   if(kind==='score'){assert.equal(state.hands[0].length,0);assert.equal(state.scores[0].at(-1),0);assert.equal(state.scores[1].length,state.hn);}
  }
  lab.audit();
 }
 assert.deepEqual(lab.state.history,[1,2,3,4,5,6,7]);
 assert.deepEqual(lab.state.scores[0],[0,0,0,0,0,0,0]);
 assert(kinds.has('queue-buy')&&kinds.has('opening-buy')&&kinds.has('take')&&kinds.has('add'));
 assert.equal(lab.state.melds.filter(m=>m.owner===0).flatMap(m=>m.ids).length,13);
 assert(!lab.state.steps.some(s=>s.kind==='discard'));
 return moves;
}
console.log('PASS: all seven deterministic hands, '+play('d')+' steps, real meld validator, 104 unique physical cards at every step, buy bonus, turn priority, low wild extension, scores, final no-discard. Also '+play('u')+' steps with high wild extension.');
