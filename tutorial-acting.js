// Small, deterministic acting cues for the original 2D Joker illustration.
// Recorded dialogue is measured against its actual playback clock.
((root,factory)=>{
 const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;
 else root.GRActing=api;
})(typeof window==='undefined'?globalThis:window,()=>{
 const clamp=(a,l=0,h=1)=>Math.max(l,Math.min(h,a));
 const spoken=t=>t.replace(/(10|[2-9JQKA])([♠♥♦♣])/g,(_,r,s)=>({J:'jack',Q:'queen',K:'king',A:'ace'}[r]||r)+' of '+({'♠':'spades','♥':'hearts','♦':'diamonds','♣':'clubs'}[s])).replace(/\b(ONE|EVERY|LOWEST)\b/g,m=>m.toLowerCase());
 const recordingId=(h,i)=>'h'+String(h).padStart(2,'0')+'-l'+String(i+1).padStart(2,'0');
 function plan(text){
  const units=[];let at=0;
  const words=String(text).toLowerCase().match(/[a-z0-9’']+|[^\s\w]/g)||[];
  for(const word of words){
   if(/^[,.!?;:]$/.test(word)){units.push({at,len:/[!?\.]/.test(word)?.24:.13,o:0,r:0});at+=units.at(-1).len;continue}
   const letters=word.match(/ch|sh|th|ph|oo|ou|ow|ee|ea|ai|ay|[a-z0-9]/g)||[];
   for(const c of letters){
    const close=/^[bmp]$/.test(c),round=/^(o|u|w|oo|ou|ow)$/.test(c),open=/^(a|e|i|y|ee|ea|ai|ay|[0-9])$/.test(c);
    const len=close?.067:round?.10:open?.11:.065;
    units.push({at,len,o:close?.01:round?.52:open?.75:.28,r:round?.85:open?.05:.18});at+=len;
   }
   units.push({at,len:.055,o:0,r:0});at+=.055;
  }
  return {units,duration:Math.max(.2,at)};
 }
 function cue(p,time,total=p.duration,energy=null){
  const t=clamp(time/Math.max(.05,total))*p.duration;
  if(t>=p.duration)return {open:0,round:0,stress:0};
  const i=p.units.findIndex(u=>t<u.at+u.len);
  if(i<0)return {open:0,round:0,stress:0};
  const u=p.units[i],next=p.units[i+1]||u,x=clamp((t-u.at)/u.len),mix=clamp((x-.64)/.36);
  const raw=u.o+(next.o-u.o)*mix;
  const strength=energy===null?1:clamp(energy*1.35);
  return {open:raw*strength,round:(u.r+(next.r-u.r)*mix)*strength,stress:clamp(raw*.4+strength*.6)};
 }
 return {spoken,plan,cue,recordingId,clamp};
});
