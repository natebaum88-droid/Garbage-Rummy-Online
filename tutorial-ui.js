// Use one instance of the regular game in a separate document. Practice never
// takes over a live seat, changes recovery data or calls the score service.
(()=>{
'use strict';
if(!window.grPracticePage){
 window.grClosePractice=()=>{
  window.grPracticeChild?.remove();window.grPracticeChild=null;
  window.grShowLivingRoom?.();
 };
 window.grOpenTutorial=()=>{
  if(window.grPracticeChild)return;
  const frame=document.createElement('iframe');
  frame.id='gr-practice';frame.title='Garbage Rummy tutorial';frame.src='/practice';
  frame.onload=()=>{
   if(frame===window.grPracticeChild&&!frame.contentWindow?.grLesson){
    window.grClosePractice();alert('The tutorial could not load. Please check your connection and try again.');
   }
  };
  window.grPracticeChild=frame;document.body.append(frame);
 };
 return;
}
document.addEventListener('DOMContentLoaded',()=>{
const T=window.GRTutorial,lesson=T.create({H,buildMelds,tryAdd});
const S=()=>lesson.state,step=()=>lesson.current(),kind=()=>step().kind;
let timer,deadline=0,paused=false,remaining=0,closed=false,voiceVersion=0,voice=false;
try{const pref=localStorage.getItem('gr-tutorial-voice');voice=pref==='voice'||(pref==null&&Object.keys(window.GRVoicePack||{}).length>0)}catch{}
const A=window.GRActing;
const spoken=A.spoken, recordingKey=()=>A.recordingId(S().hn,S().index);
const localLines=new Map(),pack=window.GRVoicePack||{};
let speech=null,media=null,context=null,analyzer=null,sourceNode=null,signal=null;
const ttsOK=()=>!!(window.speechSynthesis&&window.SpeechSynthesisUtterance);
const voiceOK=()=>ttsOK()||!!window.Audio;
function lineURL(){return localLines.get(recordingKey())||pack[recordingKey()]||null}
function stopTalk(){speech=null}
function cancelSpeech(){
 voiceVersion++;stopTalk();
 if(ttsOK())try{speechSynthesis.cancel()}catch{}
 if(media){media.pause();media.removeAttribute('src');media.load();media=null}
 if(analyzer){try{analyzer.disconnect();sourceNode?.disconnect()}catch{}analyzer=null;sourceNode=null;signal=null}
}
function acting(){
 if(!speech||!speech.started)return {who:step().speaker,speaking:false,open:0,round:0,stress:0,elapsed:0};
 const elapsed=media?media.currentTime:(performance.now()-speech.start)/1000;
 let energy=null;
 if(media&&analyzer&&signal){
  analyzer.getFloatTimeDomainData(signal);
  let rms=0;for(const x of signal)rms+=x*x;
  energy=Math.min(1,Math.sqrt(rms/signal.length)*13);
 }
 const duration=media&&Number.isFinite(media.duration)?media.duration:speech.plan.duration/.91;
 const current=speech.word&& !media ? A.cue(speech.word,(performance.now()-speech.wordStart)/1000,speech.word.duration/.91) : A.cue(speech.plan,elapsed,duration,energy);
 return {who:speech.who,speaking:!media||(!media.paused&&!media.ended),elapsed,...current};
}
function voiceFor(who){
 const voices=speechSynthesis.getVoices().filter(v=>/^en[-_]/i.test(v.lang)||v.lang==='en');
 const native=voices.filter(v=>/^en[-_](US|CA)$/i.test(v.lang));const pool=native.length?native:voices;
 const male=/male|david|mark|alex|fred|daniel|aaron|tom|guy|james|matthew|reed|george|ryan|arthur|brian/i;
 const female=/female|samantha|zira|karen|moira|victoria|ava|allison|susan|siri.*voice [24]|sara|jenny|aria|emma|serena|tessa|hazel|cortana|joanna|michelle|jane|nancy|ana|aria|jenny|sonia|libby|heera/i;
 const match=v=>who==='male'?male.test(v.name)&&!female.test(v.name):female.test(v.name)||/google us english/i.test(v.name);
 const score=v=>(/natural|neural|enhanced|premium|studio|high quality/i.test(v.name)?100:0)+(/google us english/i.test(v.name)?55:0)+(/samantha|ava|allison|jenny|aria|michelle/i.test(v.name)?25:0)+(/^en[-_]US$/i.test(v.lang)?4:0)+(v.localService?2:0);
 const candidates=pool.filter(match).sort((a,b)=>score(b)-score(a));
 return candidates[0]||pool.find(v=>!v.default)||pool[0]||null;
}
function speak(){
 cancelSpeech();if(!voiceOK())return;
 const st=step(),v=voiceVersion,text=spoken(st.text),url=lineURL();
 const state={who:st.speaker,plan:A.plan(text),start:performance.now(),started:false,word:null};
 speech=state;
 const begin=()=>{if(v===voiceVersion){state.started=true;state.start=performance.now()}};
 const end=()=>{if(v===voiceVersion)stopTalk()};
 const fail=(err)=>{
  if(v===voiceVersion&&!closed){
   cancelSpeech();
   if(err?.name==='NotAllowedError'){voice=true;S().feedback='Tap the instruction to hear it.';}
   else{S().feedback=url?'The recorded line could not play.':'Device narration unavailable for this line.';}caption();
  }
 };
 if(url&&window.Audio){
  const clip=new Audio();media=clip;clip.preload='auto';clip.src=url;
  clip.onplaying=begin;clip.onended=end;clip.onerror=fail;
  // Audio may be blocked until a genuine tap. Play first, then connect a
  // spectrum analyzer only if Web Audio is running to avoid silent playback.
  const C=window.AudioContext||window.webkitAudioContext;
  if(C)try{context=context||new C();context.resume().then(()=>{
   if(v!==voiceVersion||media!==clip||context.state!=='running')return;
   const source=context.createMediaElementSource(clip),meter=context.createAnalyser();
   meter.fftSize=512;source.connect(meter);meter.connect(context.destination);
   sourceNode=source;analyzer=meter;signal=new Float32Array(meter.fftSize);
  }).catch(()=>{})}catch{}
  try{clip.play().catch(fail)}catch{fail()}
  return;
 }
 if(!ttsOK()){fail();return}
 const u=new SpeechSynthesisUtterance(text);
 const choice=voiceFor(st.speaker);if(choice)u.voice=choice;
 u.lang=choice?.lang||'en-US';u.pitch=st.speaker==='male'?.94:.96;u.rate=st.speaker==='male'?.95:.98;
 u.onstart=begin;u.onend=end;
 u.onboundary=e=>{
  if(v!==voiceVersion||e.name==='sentence')return;
  // Native speech engines report word boundaries at different rates.
  // Re-anchor the mouth shapes to each supported word event.
  const rest=text.slice(e.charIndex||0),word=rest.match(/^\S+/)?.[0];
  if(word){state.word=A.plan(word);state.wordStart=performance.now()}
 };
 u.onerror=fail;try{speechSynthesis.speak(u)}catch{fail()}
}
function attachRecordedLine(){
 const key=recordingKey(),picker=document.createElement('input');picker.type='file';
 picker.accept='audio/*,.m4a,.mp3,.wav,.ogg,.webm';picker.style.display='none';
 document.body.append(picker);
 picker.onchange=()=>{
  const file=picker.files?.[0];picker.remove();if(!file)return;
  const previous=localLines.get(key);if(previous)URL.revokeObjectURL(previous);
  localLines.set(key,URL.createObjectURL(file));
  if(recordingKey()===key&&!closed){voice=true;S().feedback='';caption();speak()}
 };
 picker.oncancel=()=>picker.remove();
 picker.click();
}
function close(){
 closed=true;clearTimeout(timer);releaseAudio();
 if(parent!==window&&parent.grClosePractice)parent.grClosePractice();else location.replace('/');
}
function releaseAudio(){
 cancelSpeech();
 for(const url of localLines.values())URL.revokeObjectURL(url);localLines.clear();
 if(context)context.close().catch(()=>{});
}
window.addEventListener('pagehide',()=>{clearTimeout(timer);releaseAudio()});
function selection(){
 selectedForPlay=S().selected.slice();sel=selectedForPlay.at(-1)??null;
}
function caption(){
 const hud=document.getElementById('hud'),k=kind(),s=S();
 hud.dataset.lesson=k;
 const scores=hud.querySelector('.gr-round-scores');
 let line=hud.querySelector(k==='ready'?'.bar small':'.msg');
 if(scores){
  scores.querySelectorAll('#gr-stats-status,[data-a="retry-stats"],[data-a="play-again"]').forEach(el=>el.remove());
  line=scores.querySelector('.gr-joker-line')||document.createElement('small');
  scores.querySelector('table').after(line);
 }
 if(line){
  line.dataset.speaker=step().speaker;
  line.classList.add('gr-joker-line');
  line.textContent=(s.feedback?s.feedback+' ':'')+step().text;
  line.onclick=()=>{if(voice)speak();else menu()};
 }
 const preview=hud.querySelector('.mp2');
 if(preview)preview.querySelectorAll('.mm').forEach((el,i)=>{
  el.querySelector('small').textContent=s.private[i].map(T.face).join(' ');
 });
 const buy=hud.querySelector('.buy-spotlight');
 if(buy){
  if(k==='opening-pass'||k==='buy-wait')buy.querySelector('button')?.remove();
  clock();
 }
}
function clock(){
 const el=document.getElementById('buy-clock');
 if(el)el.textContent=kind()==='opening-pass'||kind()==='buy-wait'?Math.max(1,Math.ceil((paused?remaining:deadline-performance.now())/1000))+'s':'Practice';
}
const auto={'opening-pass':'pass','buy-wait':'settle',bot:'watch'};
function schedule(ms){
 clearTimeout(timer);deadline=0;
 const action=auto[kind()];if(!action||closed||paused)return;
 const delay=ms??(kind()==='bot'?3000:4000);
 deadline=performance.now()+delay;
 const advance=()=>{
  if(paused||closed)return;
  if(voice&&(speech||window.speechSynthesis?.speaking)&&performance.now()-deadline<15000){timer=setTimeout(advance,150);return}
  act(action);
 };
 timer=setTimeout(advance,delay);clock();
}
setInterval(clock,200);
function syncTable(){
 const s=S(),k=kind();
 if(!G||G.hn!==s.hn)ord=[];
 me=0;isHost=true;pend=null;showM=false;focusM=null;
 const pl=T.NAMES.map((n,i)=>({name:i?n:(localStorage.getItem('gr-social-name')||'Player').replace(/[<>&"']/g,'').slice(0,16),k:i?'lesson'+i:tok,bot:!!i}));
 G={ph:k==='ready'?'ready':k==='score'?(s.hn===7?'over':'between'):'play',
 hn:s.hn,n:4,pl,ready:[false,true,true,true],sc:s.scores,hands:s.hands,
 down:pl.map((_,i)=>s.melds.some(m=>m.owner===i)),melds:s.melds.map(m=>({...m,o:m.owner})),
 pn:s.stock.length+Number(s.opening!==null),top:s.discard.at(-1)??null,ds:s.discard,
 discardCount:s.discard.length,turn:s.turn,drawn:s.drawn,open:k.startsWith('opening-'),
 openingDrawPending:s.openingBought&&k==='draw',lastDiscarder:-1,deckCount:2,buyUntil:0,msg:''};
 privateMelds=s.private.map(ids=>({ids}));selection();
 render();schedule();if(voice)speak();
}
function act(type,data){
 if(closed||paused)return false;
 const old=step(),ok=lesson.action(type,data);
 if(ok&&step()!==old)syncTable();
 else{selection();render()}
 return ok;
}
function select(id){
 if(paused||pend)return;
 lesson.action('select',id);selection();
}
function add(m){
 if(pend||paused)return;
 if(sel!=null&&S().selected[0]!==sel)lesson.action('select',sel);
 if(step().wild&&step().card===sel&&step().meld===m){
  pend={kind:'end',i:sel,m};showM=false;focusM=null;render();return;
 }
 act('add',{meld:m});
}
function send(a){
 if(a.t==='draw')return act(a.f==='d'?'take':'draw');
 if(a.t==='disc'){
  if(S().selected[0]!==a.i)lesson.action('select',a.i);
  return act('discard');
 }
 if(a.t==='add')return act('add',{meld:a.m,direction:a.d});
 return act(a.t);
}
function click(e){
 if(paused)return true;
 const a=e.target.closest('[data-a]')?.dataset.a;
 if(!a)return false;
 if(a==='return-living'){close();return true}
 if(a.startsWith('undo-private-')){
  const i=Number(a.split('-').at(-1)),s=S();
  if(s.private[i]){
   s.private.length=i;s.index=s.steps.findIndex(x=>x.kind==='group'&&x.index===i);
   lesson.action('clear');syncTable();
  }
  return true;
 }
 const map={playselected:'play',confirmdown:'lay',disc:'discard',next:'next'};
 if(map[a]){act(map[a]);return true}
 return false;
}
function menu(){
 if(paused)return;
 paused=true;remaining=Math.max(0,deadline-performance.now());clearTimeout(timer);cancelSpeech();
 const panel=document.createElement('div');panel.id='gr-menu-popup';panel.className='gr-coach-menu';
 panel.setAttribute('popover','manual');document.body.append(panel);
 const resume=()=>{panel.remove();paused=false;schedule(remaining)};
 function button(label,fn){
  const b=document.createElement('button');b.textContent=label;
  b.onclick=e=>{e.stopPropagation();resume();fn?.()};panel.append(b);
 }
 const note=document.createElement('small');note.textContent='Joker tutorial · Hand '+S().hn+' of 7';panel.append(note);
 if(voiceOK()){
  button(voice?'Text only':lineURL()?'Read recorded line':'Read aloud (device voice)',()=>{
   voice=!voice;try{localStorage.setItem('gr-tutorial-voice',voice?'voice':'text')}catch{}
   if(voice)speak();
  });
  button('Replay instruction',speak);
  if(window.Audio)button('Attach recording for this prompt',attachRecordedLine);
 }
 if(['group','add','discard'].includes(kind())&&!pend)button('Hint · select cards',()=>{act('hint');S().feedback='';caption()});
 button('Resume',()=>{if(voice)speak()});
 button('Quit tutorial',close);
 try{panel.showPopover()}catch{panel.removeAttribute('popover')}
}
const home=()=>innerWidth>innerHeight?-.415:-.37;
pitch=pitchT=home();
document.body.classList.add('gr-lesson');
lesson.start();
window.grSeatJokers();
window.grLesson={home,acting,send,select,add,click,caption,menu,kind,speaker:()=>step().speaker,
 pile:p=>p==='d'&&['opening-buy','queue-buy'].includes(kind())?act('buy'):send({t:'draw',f:p}),
 offer:()=>['opening-buy','opening-pass','queue-buy','buy-wait','take'].includes(kind()),
 covered:(x,y)=>y>innerHeight*.7};
syncTable();
});
})();
