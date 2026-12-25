/* Mobile-first tutorial overlay. The live game remains completely separate. */
(()=>{
'use strict';
const T=window.GRTutorial;if(!T)return;
let lesson=null,overlay=null,artURLs=new Map(),mode='text',timer=null,waitStart=null,waitRemaining=4,voiceVersion=0,selectedVoice=null;
const S=()=>lesson.state, step=()=>lesson.current(), $t=s=>overlay?.querySelector(s);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const rankName=r=>({11:'jack',12:'queen',13:'king',14:'ace'}[r]||r);
const suitName=s=>['spades','hearts','diamonds','clubs'][s];
const spoken=t=>t.replace(/(10|[2-9JQKA])([♠♥♦♣])/g,(_,r,s)=>({J:'jack',Q:'queen',K:'king',A:'ace'}[r]||r)+' of '+({'♠':'spades','♥':'hearts','♦':'diamonds','♣':'clubs'}[s])).replace(/\bONE\b/g,'one').replace(/\bEVERY\b/g,'every');
function artURL(data){
 if(artURLs.has(data))return artURLs.get(data);
 try{const [prefix,encoded]=data.split(',');const raw=atob(encoded),bytes=Uint8Array.from(raw,c=>c.charCodeAt(0));const url=URL.createObjectURL(new Blob([bytes],{type:prefix.split(':')[1].split(';')[0]}));artURLs.set(data,url);return url}catch{return data}
}
const voiceOK=()=>!!(window.speechSynthesis&&window.SpeechSynthesisUtterance);
function cancelSpeech(){voiceVersion++;if(voiceOK())try{speechSynthesis.cancel()}catch{}}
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
 u.onerror=e=>{if(version===voiceVersion&&overlay&&e.error!=='interrupted'&&e.error!=='canceled')$t('.grt-voice-note').textContent='Voice could not play. Tap Replay or read the instruction.'};
 try{speechSynthesis.speak(u)}catch{$t('.grt-voice-note').textContent='Voice is unavailable. Read the instruction.'}
}
function setMode(m){
 mode=m;try{localStorage.setItem('gr-tutorial-voice',m)}catch{}
 render(false);if(mode==='voice')speak();else cancelSpeech();
}
function card(c,action='',selected=false,highlight=false,extra=''){
 const r=T.rank(c),s=T.suit(c),label=rankName(r)+' of '+suitName(s)+(r===2?', wild':'');
 const attrs=action?' data-grt="'+action+'" data-card="'+c+'" aria-pressed="'+selected+'"':'';
 const html='<img src="'+artURL(grCardArt(c))+'" alt="" draggable="false"><span class="grt-rank '+(s===1||s===2?'red':'')+'">'+esc(T.face(c))+'</span>'+(r===2?'<span class="grt-wild">WILD</span>':'');
 return action?'<button type="button" class="grt-card '+(selected?'selected ':'')+(highlight?'target ':'')+extra+'"'+attrs+' aria-label="'+esc(label)+'">'+html+'</button>':'<span class="grt-card '+extra+'" role="img" aria-label="'+esc(label)+'">'+html+'</span>';
}
function back(){return '<span class="grt-card grt-cardback" aria-hidden="true"><img src="'+artURL(GR_BACK_ART)+'" alt="" draggable="false"></span>'}
function button(a,label,opts=''){return '<button type="button" class="grt-btn '+opts+'" data-grt="'+a+'">'+esc(label)+'</button>'}
function meldName(m){return (m.k==='r'?'Run of '+suitName(m.s):'Set of '+rankName(m.r)+'s')+' · '+(m.owner===0?'You':T.NAMES[m.owner])}
function coachControls(){
 const k=step().kind,st=step();
 if(k==='ready')return button('ready','Ready!','primary');
 if(k==='opening-buy'||k==='queue-buy')return button('buy','Buy It · +2 cards','primary');
 if(k==='opening-pass')return button('pass','Pass on opening card','primary');
 if(k==='buy-wait')return '<button type="button" class="grt-btn primary" data-grt="settle" '+(waitRemaining>0?'disabled':'')+' id="grt-settle">'+(waitRemaining>0?'Waiting: '+waitRemaining+'s':'Collect bought card + bonus')+'</button>';
 if(k==='bot')return button('watch','Watch '+T.NAMES[st.bot.s]+' play','primary');
 if(k==='draw')return button('draw','Draw from deck','primary');
 if(k==='take')return button('take','Take It · +1 card','primary');
 if(k==='group')return button('hint','Hint','secondary')+button('clear','Clear','secondary')+button('play','Play selected ('+S().selected.length+'/'+st.target.length+')','primary');
 if(k==='lay')return button('lay','Lay Down','primary');
 if(k==='add')return button('hint','Hint','secondary')+(st.wild&&S().selected[0]===st.card?' <span class="grt-action-note">Choose an end on the table.</span>':' <span class="grt-action-note">Tap your card and matching group.</span>');
 if(k==='discard')return button('hint','Hint','secondary')+button('discard','Discard selected card','primary');
 if(k==='score')return button('next',S().hn===7?'Finish tutorial':'Next hand','primary');
 return '';
}
function scores(){
 const s=S();
 return '<section class="grt-score"><h3>Hand '+s.hn+' scores</h3><p>Count only the cards left in each player’s hand. Lowest total wins.</p><div class="grt-scoregrid">'+T.NAMES.map((n,i)=>'<div><b>'+esc(n)+'</b><strong>'+s.scores[i].at(-1)+'</strong><small>Total: '+s.scores[i].reduce((a,b)=>a+b,0)+'</small></div>').join('')+'</div><div class="grt-points"><span>3–9 = 5</span><span>10, J, Q, K = 10</span><span>A = 15</span><span>2 = 20</span></div></section>';
}
function render(announce=false){
 if(!overlay)return;const s=S(),st=step(),n=s.hn,kind=st.kind;
 const lastScroll=$t('.grt-body')?.scrollTop||0;
 overlay.innerHTML='<div class="grt-shell"><header class="grt-header"><div><h2>Garbage Rummy Tutorial</h2><span>Practice game · 3 bots</span></div>'+button('quit','Quit tutorial','quit')+'</header>'+
 '<nav class="grt-progress" aria-label="Tutorial progress">'+Array.from({length:7},(_,i)=>'<span class="'+(i+1<n?'complete':i+1===n?'current':'')+'" aria-label="Hand '+(i+1)+(i+1<n?' complete':i+1===n?' current':'')+'">'+(i+1<n?'✓':i+1)+'</span>').join('')+'</nav>'+
 '<div class="grt-body"><div class="grt-lesson-title"><div><span>Hand '+n+' of 7</span><h3>'+esc(s.cfg.name)+'</h3></div><div class="grt-requirement">'+esc(s.cfg.req)+'</div></div>'+
 '<section class="grt-coach"><img class="grt-joker" src="'+artURL(GR_JOKER_ART[st.speaker])+'" alt="'+(st.speaker==='male'?'Male Joker':'Female Joker')+'"><div class="grt-coach-copy"><div class="grt-coach-top"><b>'+(st.speaker==='male'?'Joker (he)':'Joker (she)')+'</b><span>Step '+(s.index+1)+' of '+s.steps.length+'</span></div><p aria-live="polite">'+esc(st.text)+'</p><div class="grt-voice"><div class="grt-mode" role="group" aria-label="Tutorial narration"><button data-grt="text" aria-pressed="'+(mode==='text')+'">Text</button><button data-grt="voice" aria-pressed="'+(mode==='voice')+'">🔊 Spoken</button></div>'+button('replay','Replay voice','small')+'</div><small class="grt-voice-note" aria-live="polite">'+(!voiceOK()?'Spoken words unavailable on this device.':'')+'</small></div></section>'+
 (s.done?'<section class="grt-finished"><img src="'+artURL(GR_JOKER_ART.male)+'" alt="Male Joker"><div><h3>All 7 hands complete!</h3><p>You know how to draw, buy, make groups, lay down, add cards, discard and finish the game. Ready for the Game Room?</p>'+button('return','Back to Livingroom','primary')+'</div><img src="'+artURL(GR_JOKER_ART.female)+'" alt="Female Joker"></section>':
 '<section class="grt-table" aria-label="Practice table"><div class="grt-bots">'+T.NAMES.slice(1).map((nm,i)=>'<div class="grt-bot '+(s.turn===i+1&&kind!=='ready'&&kind!=='score'?'turn':'')+'"><span class="grt-bot-symbol">♟</span><div><b>'+nm+'</b><small>'+s.hands[i+1].length+' cards'+(kind==='ready'?' · Ready':'')+'</small></div></div>').join('')+'</div>'+
 '<div class="grt-turnline">'+(kind==='ready'?'The bots are ready.':kind==='score'?'Hand complete':s.turn===0?'Your turn':T.NAMES[s.turn]+'’s turn')+'<span>2 decks · 104 cards · no jokers in play</span></div>'+
 '<div class="grt-piles"><div class="grt-pile"><button class="grt-pilebutton '+(kind==='draw'?'target':'')+'" data-grt="draw" '+(kind==='draw'?'':'disabled')+' aria-label="Draw from deck">'+back()+'</button><b>Deck</b><small>'+s.stock.length+' cards</small></div>'+
 '<div class="grt-pile"><button class="grt-pilebutton '+(['take','opening-buy','queue-buy','discard'].includes(kind)?'target':'')+'" data-grt="'+(kind==='take'?'take':kind==='opening-buy'||kind==='queue-buy'?'buy':kind==='discard'?'discard':'noop')+'" '+(['take','opening-buy','queue-buy','discard'].includes(kind)?'':'disabled')+' aria-label="'+(s.discard.length?'Discard: '+T.face(s.discard.at(-1)):'Discard pile')+'">'+(s.discard.length?card(s.discard.at(-1)):'<span class="grt-card grt-empty">'+(kind==='ready'?'Hidden':'Empty')+'</span>')+'</button><b>Discard</b><small>'+(kind==='ready'?'Ready to reveal':s.discard.length?esc(T.face(s.discard.at(-1))):'No card')+'</small></div>'+
 '<div class="grt-pile-copy">'+(kind==='opening-buy'?'First up-card: anyone can buy.':kind==='queue-buy'||kind==='buy-wait'?'The current player gets first choice for 4 seconds.':kind==='take'?'Your first choice: Take It.':kind==='draw'?'Draw once on your turn.':kind==='discard'?'Discard to end your turn.':kind==='ready'?'All 4 players must tap Ready.':'Cards stay on the table after Lay Down.')+'</div></div>'+
 (s.melds.length?'<div class="grt-table-groups"><h4>Laid-down groups</h4><div class="grt-groups">'+s.melds.map((m,i)=>'<div class="grt-group '+(kind==='add'&&st.meld===i?'target':'')+'"><b>'+esc(meldName(m))+'</b><div class="grt-minirow">'+m.ids.map(c=>card(c)).join('')+'</div>'+(kind==='add'?(st.wild&&st.meld===i?'<div class="grt-addends"><button data-grt="add" data-meld="'+i+'" data-dir="d">+ Low end</button><button data-grt="add" data-meld="'+i+'" data-dir="u">+ High end</button></div>':'<button class="grt-add" data-grt="add" data-meld="'+i+'">Add selected card here</button>'):'')+'</div>').join('')+'</div></div>':'')+'</section>'+
 (s.private.length?'<section class="grt-private"><h4>Your private groups <small>Only you can see these before Lay Down</small></h4><div class="grt-groups">'+s.private.map((grp,i)=>'<div class="grt-group"><b>Group '+(i+1)+'</b><div class="grt-minirow">'+grp.map(c=>card(c)).join('')+'</div></div>').join('')+'</div></section>':'')+
 (kind==='score'?scores():'<section class="grt-your-hand" aria-label="Your cards"><div class="grt-handtop"><h4>Your cards <span>('+s.hands[0].length+')</span></h4><small>'+(['group','add','discard'].includes(kind)?'Tap cards to select or unselect.':'Follow the Joker’s instruction.')+'</small></div><div class="grt-hand">'+s.hands[0].filter(c=>!s.private.some(g=>g.includes(c))).map(c=>card(c,'select',s.selected.includes(c),false)).join('')+'</div></section>'))+
 (kind==='score'&&n===6?'<div class="grt-tip"><b>What if the deck runs out?</b> The game says “Shuffling discard pile” and shuffles all old discards except the top card into the deck. Then play continues.</div>':'')+'</div>'+
 '<footer class="grt-footer"><div class="grt-feedback" role="status">'+esc(s.feedback||'')+'</div><div class="grt-actions">'+(s.done?'':coachControls())+'</div></footer></div>';
 $t('.grt-body').scrollTop=lastScroll;
 if(announce&&mode==='voice')speak();
}
function clearTimer(){if(timer)clearInterval(timer);timer=null;waitStart=null;waitRemaining=4}
function startWait(){
 clearTimer();waitStart=performance.now();waitRemaining=4;
 timer=setInterval(()=>{
  if(!overlay||step().kind!=='buy-wait'){clearTimer();return}
  waitRemaining=Math.max(0,Math.ceil(4-(performance.now()-waitStart)/1000));const b=$t('#grt-settle');
  if(b){b.disabled=waitRemaining>0;b.textContent=waitRemaining?'Waiting: '+waitRemaining+'s':'Collect bought card + bonus'}
  if(!waitRemaining){clearInterval(timer);timer=null;}
 },100);
}
function close(ask){
 if(ask&&!S().done&&!window.confirm('Quit the tutorial? You can start over from Hand 1 later.'))return;
 clearTimer();cancelSpeech();overlay?.remove();for(const url of artURLs.values())URL.revokeObjectURL(url);artURLs.clear();overlay=null;lesson=null;window.grShowLivingRoom?.();
}
function handle(e){
 const b=e.target.closest('[data-grt]');if(!b||b.disabled)return;const action=b.dataset.grt;
 if(action==='quit')return close(true);
 if(action==='return')return close(false);
 if(action==='text'||action==='voice')return setMode(action);
 if(action==='replay')return speak();
 if(action==='settle'&&waitRemaining>0)return;
 const before=S().index,oldHand=S().hn,oldDone=S().done;
 let payload=action==='select'?+b.dataset.card:action==='add'?{meld:+b.dataset.meld,direction:b.dataset.dir}:undefined;
 if(action==='noop')return;
 lesson.action(action,payload);
 const change=before!==S().index||oldHand!==S().hn||oldDone!==S().done;
 if(change&&step().kind==='buy-wait')startWait();else if(step().kind!=='buy-wait'&&waitStart!==null)clearTimer();
 render(change);
 if(change&&$t('.grt-body'))$t('.grt-body').scrollTop=0;
}
window.grOpenTutorial=()=>{
 if(overlay)return;
 lesson=T.create({H,buildMelds,tryAdd});lesson.start();
 try{mode=localStorage.getItem('gr-tutorial-voice')==='voice'?'voice':'text'}catch{mode='text'}
 if(!voiceOK())mode='text';
 overlay=document.createElement('section');overlay.className='grt-overlay';overlay.setAttribute('role','dialog');overlay.setAttribute('aria-label','Garbage Rummy Tutorial');overlay.setAttribute('aria-modal','true');
 document.body.append(overlay);overlay.addEventListener('click',handle);render(true);$t('.grt-header button')?.focus({preventScroll:true});
};
})();
