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
try{voice=localStorage.getItem('gr-tutorial-voice')==='voice'}catch{}
const spoken=t=>t.replace(/(10|[2-9JQKA])([♠♥♦♣])/g,(_,r,s)=>({J:'jack',Q:'queen',K:'king',A:'ace'}[r]||r)+' of '+({'♠':'spades','♥':'hearts','♦':'diamonds','♣':'clubs'}[s])).replace(/\bONE\b/g,'one').replace(/\bEVERY\b/g,'every');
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
 cancelSpeech();if(!voiceOK())return;
 const st=step(),v=voiceVersion,u=new SpeechSynthesisUtterance(spoken(st.text));
 const choice=voiceFor(st.speaker);if(choice)u.voice=choice;
 u.lang=choice?.lang||'en-US';u.pitch=st.speaker==='male'?.82:1.18;u.rate=.95;
 const fail=()=>{if(v===voiceVersion&&!closed){voice=false;S().feedback='Voice unavailable on this device.';caption()}};
 u.onerror=fail;try{speechSynthesis.speak(u)}catch{fail()}
}
function close(){
 closed=true;clearTimeout(timer);cancelSpeech();
 if(parent!==window&&parent.grClosePractice)parent.grClosePractice();else location.replace('/');
}
window.addEventListener('pagehide',()=>{clearTimeout(timer);cancelSpeech()});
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
  if(voice&&window.speechSynthesis?.speaking&&performance.now()-deadline<7000){timer=setTimeout(advance,150);return}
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
  button(voice?'Text only':'Read aloud',()=>{
   voice=!voice;try{localStorage.setItem('gr-tutorial-voice',voice?'voice':'text')}catch{}
   if(voice)speak();
  });
  button('Replay instruction',speak);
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
window.grLesson={home,send,select,add,click,caption,menu,kind,speaker:()=>step().speaker,
 pile:p=>p==='d'&&['opening-buy','queue-buy'].includes(kind())?act('buy'):send({t:'draw',f:p}),
 offer:()=>['opening-buy','opening-pass','queue-buy','buy-wait','take'].includes(kind()),
 covered:(x,y)=>y>innerHeight*.7};
syncTable();
});
})();
