/* In-room tutorial coaching HUD; physical cards and guides live in the game scene. */
(()=>{
'use strict';
const T=window.GRTutorial;if(!T)return;
let lesson=null,overlay=null,mode='text',timer=null,waitStart=null,waitRemaining=4,voiceVersion=0,selectedVoice=null,busy=false,collapsed=false,wildChoice=false;
const S=()=>lesson.state, step=()=>lesson.current(), $t=s=>overlay?.querySelector(s);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const rankName=r=>({11:'jack',12:'queen',13:'king',14:'ace'}[r]||r);
const suitName=s=>['spades','hearts','diamonds','clubs'][s];
const spoken=t=>t.replace(/(10|[2-9JQKA])([♠♥♦♣])/g,(_,r,s)=>({J:'jack',Q:'queen',K:'king',A:'ace'}[r]||r)+' of '+({'♠':'spades','♥':'hearts','♦':'diamonds','♣':'clubs'}[s])).replace(/\bONE\b/g,'one').replace(/\bEVERY\b/g,'every');
const voiceOK=()=>!!(window.speechSynthesis&&window.SpeechSynthesisUtterance);
function cancelSpeech(){voiceVersion++;window.grTutorialStage?.speaking(null,false);if(voiceOK())try{speechSynthesis.cancel()}catch{}}
function voiceFor(who){
 const voices=speechSynthesis.getVoices().filter(v=>/^en[-_]/i.test(v.lang)||v.lang==='en');
 const native=voices.filter(v=>/^en[-_]US$/i.test(v.lang));const pool=native.length?native:voices;
 const male=/male|david|mark|alex|fred|daniel|aaron|tom|guy|james|matthew|reed|george|ryan|arthur|brian/i;
 const female=/female|samantha|zira|karen|moira|victoria|ava|allison|susan|siri.*voice [24]|sara|jenny|aria|emma|serena|tessa|hazel|cortana|joanna/i;
 const candidates=pool.filter(v=>who==='male'?male.test(v.name)&&!female.test(v.name):female.test(v.name));
 return candidates.find(v=>v.localService)||candidates[0]||pool.find(v=>!v.default)||pool[0]||null;
}
function speak(){
 if(!overlay||!voiceOK()){if(overlay)$t('.grt-voice-note').textContent='Spoken words are not available on this device. You can still read every lesson.';return}
 cancelSpeech();const version=voiceVersion, current=step(),u=new SpeechSynthesisUtterance(spoken(current.text));
 selectedVoice=voiceFor(current.speaker);if(selectedVoice){u.voice=selectedVoice;u.lang=selectedVoice.lang}else u.lang='en-US';
 // His warm, playful low register and her gentle, lively higher register
 // stay distinct even on phones that supply just one English voice.
 u.pitch=current.speaker==='male'?.82:1.18;u.rate=current.speaker==='male'?.91:.93;u.volume=1;
 u.onstart=()=>window.grTutorialStage?.speaking(current.speaker,true);u.onend=()=>{if(version===voiceVersion)window.grTutorialStage?.speaking(current.speaker,false)};u.onerror=e=>{if(version===voiceVersion&&overlay&&e.error!=='interrupted'&&e.error!=='canceled')$t('.grt-voice-note').textContent='Voice could not play. Tap Replay or read the instruction.'};
 try{speechSynthesis.speak(u)}catch{$t('.grt-voice-note').textContent='Voice is unavailable. Read the instruction.'}
}
function setMode(m){
 mode=m;try{localStorage.setItem('gr-tutorial-voice',m)}catch{}
 render(false);if(mode==='voice')speak();else cancelSpeech();
}
function button(a,label,opts='',extra=''){return '<button type="button" class="grt-btn '+opts+'" data-grt="'+a+'" '+extra+'>'+esc(label)+'</button>'}
function controls(){
 const st=step(),s=S(),k=st.kind,disabled=busy?'disabled':'';
 if(s.done)return '';
 if(k==='ready')return button('ready','Ready','primary');
 if(k==='opening-buy'||k==='queue-buy')return button('buy','Buy It','primary');
 if(k==='opening-pass')return button('pass','Pass','primary');
 if(k==='buy-wait')return button('settle',waitRemaining?'Waiting: '+waitRemaining+'s':'Collect cards','primary','id="grt-settle" '+(waitRemaining?'disabled':''));
 if(k==='bot')return button('watch',busy?'Playing…':'Watch '+T.NAMES[st.bot.s],'primary',disabled);
 if(k==='draw')return button('draw','Draw','primary');
 if(k==='take')return button('take','Take It','primary');
 if(k==='group')return button('hint','Hint','secondary')+button('clear','Clear','secondary')+button('play','Play ('+s.selected.length+'/'+st.target.length+')','primary');
 if(k==='lay')return button('lay','Lay Down','primary');
 if(k==='add')return button('hint','Hint','secondary')+(wildChoice?button('low','Low end','primary')+button('high','High end','primary'):button('add','Add to group','primary'));
 if(k==='discard')return button('hint','Hint','secondary')+button('discard','Discard','primary');
 return '';
}
function scorePanel(){
 const s=S();
 if(s.done)return '<section class="grt-score"><h2>All 7 hands complete!</h2><p>You learned to play Garbage Rummy. Well done!</p>'+button('return','Back to Livingroom','primary')+'</section>';
 if(step().kind!=='score')return '';
 return '<section class="grt-score"><h2>Hand '+s.hn+' scores</h2><table><thead><tr><th>Player</th><th>Hand</th><th>Total</th></tr></thead><tbody>'+T.NAMES.map((n,i)=>'<tr><td>'+esc(n)+'</td><td>'+s.scores[i].at(-1)+'</td><td>'+s.scores[i].reduce((a,b)=>a+b,0)+'</td></tr>').join('')+'</tbody></table><p>Lowest score wins. 3–9: 5 · 10–K: 10 · A: 15 · 2: 20</p>'+(s.hn===6?'<p>When the deck runs out, all discards except the top card are shuffled back into the deck.</p>':'')+button('next',s.hn===7?'Finish tutorial':'Next hand','primary')+'</section>';
}
function render(announce=false,sceneUpdate=true){
 if(!overlay)return;
 const s=S(),st=step(),k=st.kind;
 const speaker=st.speaker==='male'?'Joker (he)':'Joker (she)';
 overlay.innerHTML='<header class="grt-top"><div class="grt-head"><b>Tutorial · Hand '+s.hn+'/7</b><span class="grt-requirement">'+esc(s.cfg.req)+'</span>'+button('quit','Quit','quit')+'</div>'+
 '<div class="grt-tools">'+button('guides','Jokers','small','aria-label="Look at Jokers"')+button('table','Face table','small')+'<div class="grt-mode" role="group" aria-label="Narration">'+button('text','Text','small','aria-pressed="'+(mode==='text')+'"')+button('voice','Spoken','small','aria-pressed="'+(mode==='voice')+'"')+'</div>'+button('replay','↻','small','aria-label="Replay speech"')+button('collapse',collapsed?'Show':'Hide','small','aria-label="'+(collapsed?'Show lesson':'Hide lesson')+'"')+'</div>'+
 (!collapsed?'<section class="grt-dialogue"><div class="grt-coach-top"><b>'+speaker+'</b><span>Step '+(s.index+1)+'/'+s.steps.length+'</span></div><p aria-live="polite">'+esc(st.text)+'</p><small class="grt-voice-note">'+(!voiceOK()?'Spoken words unavailable on this device.':'')+'</small></section>':'<small class="grt-voice-note"></small>')+'</header>'+
 '<section class="grt-labels" aria-hidden="true"></section>'+scorePanel()+
 '<footer class="grt-footer"><div class="grt-turnline"><b>'+ (s.done?'Practice complete':k==='ready'?'Ready to play':k==='score'?'Hand complete':s.turn===0?'YOUR TURN':T.NAMES[s.turn]+'’s turn')+'</b><span>'+s.stock.length+' in deck · '+s.hands[0].length+' in hand</span></div><div class="grt-feedback" role="status">'+esc(s.feedback||'')+'</div><div class="grt-actions">'+controls()+'</div></footer>';
 window.grTutorialStage?.update(s,st,overlay,sceneUpdate);
 if(announce&&mode==='voice')speak();
}
function clearTimer(){if(timer)clearInterval(timer);timer=null;waitStart=null;waitRemaining=4}
function startWait(){
 clearTimer();waitStart=performance.now();waitRemaining=4;
 timer=setInterval(()=>{if(!overlay||step().kind!=='buy-wait'){clearTimer();return}
  waitRemaining=Math.max(0,Math.ceil(4-(performance.now()-waitStart)/1000));const b=$t('#grt-settle');if(b){b.disabled=waitRemaining>0;b.textContent=waitRemaining?'Waiting: '+waitRemaining+'s':'Collect cards'}if(!waitRemaining){clearInterval(timer);timer=null}
 },100)
}
function close(ask){
 if(ask&&!S().done&&!window.confirm('Quit the tutorial? You can start over from Hand 1 later.'))return;
 clearTimer();cancelSpeech();window.grTutorialStage?.close();overlay?.remove();overlay=null;lesson=null;busy=false;document.body.classList.remove('gr-tutorial-active');window.grShowLivingRoom?.();
}
function perform(action,payload){
 if(!overlay||busy)return;
 if(action==='settle'&&waitRemaining>0)return;
 const before=S().index,oldHand=S().hn,oldDone=S().done;
 if(action==='add'&&step().kind==='add'&&step().wild&&S().selected[0]===step().card&&payload?.meld===step().meld&&!payload.direction){wildChoice=true;render(false,false);return}
 if(action==='watch'&&step().kind==='bot'&&window.grTutorialStage){busy=true;render(false,false);window.grTutorialStage.bot(step().bot,()=>{if(!overlay)return;busy=false;apply(action,payload,before,oldHand,oldDone)});return}
 apply(action,payload,before,oldHand,oldDone)
}
function apply(action,payload,before,oldHand,oldDone){
 if(!overlay)return;
 const oldTop=S().discard.at(-1),oldKind=step().kind;
 lesson.action(action,payload);
 const change=before!==S().index||oldHand!==S().hn||oldDone!==S().done;
 if(change){wildChoice=false;if(step().kind==='buy-wait')startWait();else if(waitStart!==null)clearTimer()}
 render(change,true);
 if(change&&['draw','take','buy','settle','discard'].includes(action))window.grTutorialStage?.move(action,oldTop,oldKind);
}
function handle(e){
 const b=e.target.closest('[data-grt]');if(!b||b.disabled)return;const a=b.dataset.grt;
 if(a==='quit')return close(true);if(a==='return')return close(false);
 if(a==='text'||a==='voice')return setMode(a);if(a==='replay')return speak();
 if(a==='guides'||a==='table')return window.grTutorialStage?.look(a);
 if(a==='collapse'){collapsed=!collapsed;return render(false,false)}
 if(a==='low'||a==='high')return perform('add',{meld:step().meld,direction:a==='low'?'d':'u'});
 if(a==='add')return perform('add',{meld:step().meld});
 perform(a)
}
window.grOpenTutorial=()=>{
 if(overlay)return;
 if(!window.grTutorialStage||!window.grEnterTutorialRoom){alert('The game room could not load. Refresh the game and try again.');return}
 lesson=T.create({H,buildMelds,tryAdd});lesson.start();busy=false;collapsed=false;wildChoice=false;
 try{mode=localStorage.getItem('gr-tutorial-voice')==='voice'?'voice':'text'}catch{mode='text'}if(!voiceOK())mode='text';
 overlay=document.createElement('section');overlay.className='grt-overlay';overlay.setAttribute('aria-label','Garbage Rummy Tutorial');
 document.body.append(overlay);overlay.addEventListener('click',handle);document.body.classList.add('gr-tutorial-active');
 window.grEnterTutorialRoom();window.grTutorialStage.open(perform);render(true);
};
})();
