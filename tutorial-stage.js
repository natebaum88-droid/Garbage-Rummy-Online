/* Tutorial rendering bridge: uses the same renderer, camera, panorama and card
   textures as the live game, but never assigns G or invokes live game actions. */
(()=>{
'use strict';
let root=null,hand=null,board=null,people=null,fly=null,state=null,step=null,dispatch=null,hud=null,guideModels=[],labels=[],order=[],handCards=[],pointer=null,speech=null,gestureTime=0,lastStep='',lastHand=0,oldCamera=null,animation=null;
const THREE_=THREE, reduced=()=>matchMedia('(prefers-reduced-motion: reduce)').matches;
const V=(x,y,z)=>new THREE_.Vector3(x,y,z), r=new THREE_.Raycaster(), screen=new THREE_.Vector2();
const ownedG=new Set(),ownedM=new Set(),ownedT=new Set();
const ownG=g=>(ownedG.add(g),g),ownM=m=>(ownedM.add(m),m),ownT=t=>(ownedT.add(t),t);
const solid=(color,opacity=1)=>ownM(new THREE_.MeshBasicMaterial({color,transparent:opacity<1,opacity,toneMapped:false}));
const geo=(w,h,d)=>ownG(new THREE_.BoxGeometry(w,h,d));
function prune(group){
 group.traverse(o=>{if(o.geometry&&ownedG.delete(o.geometry))o.geometry.dispose();for(const m of Array.isArray(o.material)?o.material:[o.material])if(m&&ownedM.delete(m))m.dispose()});
 group.clear()
}
function mesh(g,m,parent,x,y,z){const o=new THREE_.Mesh(g,m);o.position.set(x,y,z);parent.add(o);return o}
function floorCard(id,parent,x,y,z,scale=1.9,meta={}){
 const m=card(id,true);m.position.set(x,y,z);m.scale.set(scale,1,scale);Object.assign(m.userData,meta);parent.add(m);return m
}
function plate(parent,x,y,z,w,d,color,meta={}){
 const o=mesh(geo(w,.005,d),solid(color),parent,x,y,z);Object.assign(o.userData,meta);return o
}
function ring(x,z,target){
 const o=mesh(ownG(new THREE_.RingGeometry(.142,.155,42)),solid(0xffda65),board,x,.779,z);
 o.material.side=THREE_.DoubleSide;o.rotation.x=-Math.PI/2;o.userData.tutorialPile=target
}
function label(text,position,type='',active=false){
 labels.push({text,position,type,active,node:null})
}
function mountLabels(){
 const panel=hud?.querySelector('.grt-labels');if(!panel)return;
 for(const l of labels){const n=document.createElement('div');n.className='grt-world-label '+l.type+(l.active?' active':'');n.textContent=l.text;panel.append(n);l.node=n}
}
function botPos(i,radius=1.04){const a=-i*Math.PI/2;return V(Math.sin(a)*radius,.78,Math.cos(a)*radius)}
function buildBoard(){
 prune(board);labels=[];
 const k=step.kind,s=state,top=s.discard.at(-1);
 const h=Math.min(.058,Math.max(.016,s.stock.length*.0006));
 const stock=mesh(geo(CW,h,CH),[ed,ed,bk,ed,ed,ed],board,-.22,.75+h/2,-.18);
 stock.scale.set(2,1,2);stock.userData.tutorialPile='deck';stock.rotation.y=.09;stock.visible=s.stock.length>0;
 const deckHit=plate(board,-.22,.755,-.18,.23,.29,0x54331d,{tutorialPile:'deck'});
 if(s.stock.length)deckHit.visible=false;
 plate(board,.22,.751,-.18,.25,.31,0xd2a85e,{tutorialPile:'discard'});
 plate(board,.22,.757,-.18,.23,.29,0x3b2517,{tutorialPile:'discard'});
 if(top!==undefined)floorCard(top,board,.22,.776,-.18,1.9,{tutorialPile:'discard'});
 if(k==='draw')ring(-.22,-.18,'deck');
 if(['take','opening-buy','queue-buy','discard'].includes(k))ring(.22,-.18,'discard');
 label('Deck · '+s.stock.length,V(-.22,.81,.01),'',k==='draw');
 label(top===undefined?'Discard · empty':'Discard · '+GRTutorial.face(top),V(.22,.81,.01),'',['take','opening-buy','queue-buy','discard'].includes(k));
 for(let i=1;i<4;i++){
  const a=-i*Math.PI/2, p=botPos(i,1.08),g=new THREE_.Group();board.add(g);g.position.copy(p);g.rotation.y=a;
  const n=s.hands[i].length;
  for(let j=0;j<n;j++){
   const c=card(0);c.material=[ed,ed,bk,bk,ed,ed];c.rotation.x=Math.PI/2-.38;c.position.set((j-(n-1)/2)*.027,.08-(Math.abs(j-(n-1)/2)*.004),j*.001);c.scale.set(.96,1,.96);g.add(c)
  }
  label(GRTutorial.NAMES[i]+' · '+n+' cards',p.clone().add(V(0,.18,0)),'',s.turn===i&&k!=='ready'&&k!=='score')
 }
 const groups=[...s.melds.map((m,i)=>({ids:m.ids,owner:m.owner,i,private:false})),...s.private.map(ids=>({ids,owner:0,i:null,private:true}))];
 const totals=new Map(),seen=new Map();groups.forEach(g=>totals.set(g.owner,(totals.get(g.owner)||0)+1));
 for(const g of groups){
  const j=seen.get(g.owner)||0;seen.set(g.owner,j+1);
  const a=-g.owner*Math.PI/2,own=g.owner===0, rows=totals.get(g.owner),r0=own?.26+j*Math.min(.19,.52/rows):.76+j*Math.min(.17,.39/rows),pos=V(Math.sin(a)*r0,.79,Math.cos(a)*r0);
  const anchor=new THREE_.Group();anchor.position.copy(pos);anchor.rotation.y=a;board.add(anchor);
  const cards=g.ids,n=cards.length,scale=Math.min(own?1.45:1.6,.88/(CW*(1+(n-1)*.74))),spacing=CW*scale*.74,w=CW*scale+spacing*(n-1)+.037,d=CH*scale+.027;
  const target=k==='add'&&step.meld===g.i;
  plate(anchor,0,-.009,0,w,d,target?0xffdb67:g.private?0x8bb7cf:0xc59b54,{tutorialMeld:g.i});
  plate(anchor,0,-.004,0,w-.012,d-.012,0x392319,{tutorialMeld:g.i});
  cards.forEach((id,i)=>floorCard(id,anchor,(i-(n-1)/2)*spacing,.009+i*.001,0,scale,{tutorialMeld:g.i}));
  if(g.private)label('Private group '+(j+1),pos.clone().add(V(0,.02,.11)),'',false);
 }
 
 // When a hand has ended, the room remains visible behind the score HUD.
 hand.visible=!s.done&&k!=='score';
}
function syncHand(){
 const ids=state.hands[0].filter(c=>!state.private.some(g=>g.includes(c)));
 if(lastHand!==state.hn){order=[];lastHand=state.hn}
 order=order.filter(c=>ids.includes(c));ids.forEach(c=>{if(!order.includes(c))order.push(c)});
 handCards=handCards.filter(p=>{if(order.includes(p.id))return true;hand.remove(p.pivot);return false});
 for(const id of order)if(!handCards.some(p=>p.id===id)){
  const pivot=new THREE_.Group(),c=card(id,true);c.rotation.x=Math.PI/2;c.position.y=CH/2;c.userData.tutorialCard=id;pivot.add(c);hand.add(pivot);handCards.push({id,pivot,c});pivot.position.set(0,-.24,0)
 }
}
function layoutHand(){
 const n=order.length,aspect=cam.aspect,depth=.47,halfH=depth*Math.tan(cam.fov*Math.PI/360);
 const footer=hud?.querySelector('.grt-footer'), clearance=Math.min(innerHeight*.36,(footer?.getBoundingClientRect().height||74)+14);
 hand.position.set(0,-halfH+2*halfH*clearance/innerHeight+.006,-depth);
 const maxWidth=2*halfH*aspect*.95;
 const scale=Math.min(.88,Math.max(.51, maxWidth/(CW*(1+Math.max(0,n-1)*.28))));
 hand.scale.setScalar(scale);
 const spc=n>1?Math.min(.09, Math.max(.016,(maxWidth/scale-CW)/(n-1))):0;
 for(const p of handCards){const i=order.indexOf(p.id);if(i<0)continue;
  const k=i-(n-1)/2,u=n>1?k/((n-1)/2):0,raised=state.selected.includes(p.id);
  const ty=raised?.038:0, tx=k*spc;
  p.pivot.position.x+=(tx-p.pivot.position.x)*.4;p.pivot.position.y+=(ty-p.pivot.position.y)*.4;
  p.pivot.position.z=i*.0025;p.pivot.rotation.z=-u*.045;
  if(pointer?.card===p.id&&pointer.moved&&pointer.vertical){p.pivot.position.y+=.018}
 }
}
function makeGuide(texture,who,i){
 const height=1.78,width=height*.75,geometry=ownG(new THREE_.PlaneGeometry(width,height,18,22));
 const uv=geometry.attributes.uv;
 for(let j=0;j<uv.count;j++)uv.setX(j,(uv.getX(j)+i)/2);
 uv.needsUpdate=true;
 const material=ownM(new THREE_.MeshBasicMaterial({map:texture,transparent:true,alphaTest:.12,depthWrite:true,side:THREE_.DoubleSide,toneMapped:false}));
 const anchor=V(i===0?-.76:.76,0,-2.85),pivot=new THREE_.Group();pivot.position.copy(anchor);people.add(pivot);
 const sprite=mesh(geometry,material,pivot,0,height/2,0);
 const base=Float32Array.from(geometry.attributes.position.array);
 // A small projected shadow and tall cutout give a grounded, dimensional impression.
 const shadeCanvas=document.createElement('canvas');shadeCanvas.width=shadeCanvas.height=64;
 const c=shadeCanvas.getContext('2d'),grad=c.createRadialGradient(32,32,3,32,32,31);grad.addColorStop(0,'rgba(0,0,0,.44)');grad.addColorStop(1,'rgba(0,0,0,0)');c.fillStyle=grad;c.fillRect(0,0,64,64);
 const st=ownT(new THREE_.CanvasTexture(shadeCanvas));
 const shadow=mesh(ownG(new THREE_.PlaneGeometry(.67,.43)),ownM(new THREE_.MeshBasicMaterial({map:st,transparent:true,depthWrite:false,toneMapped:false})),people,anchor.x,.009,anchor.z);
 shadow.rotation.x=-Math.PI/2;
 guideModels.push({who,anchor,pivot,sprite,base,height,width});
}
function animateGuides(t){
 const quiet=reduced(),recent=(performance.now()-gestureTime)/1000;
 for(const m of guideModels){
  const active=step?.speaker===m.who, talking=speech===m.who||active&&recent<6, time=t+(m.who==='male'?0:1.7),a=m.sprite.geometry.attributes.position;
  // Yaw-only billboard: the boots stay at the same room coordinates.
  m.pivot.rotation.y=Math.atan2(cam.position.x-m.anchor.x,cam.position.z-m.anchor.z);
  const sway=quiet?0:Math.sin(time*1.55)*.011+(talking?Math.sin(time*3.2)*.011:0);
  const gesture=quiet||!talking?0:Math.sin(time*4.1)*.045+Math.sin(time*1.7)*.025;
  const breath=quiet?0:Math.sin(time*2.15)*.004;
  for(let j=0;j<a.count;j++){
   const x=m.base[j*3],y=m.base[j*3+1],z=m.base[j*3+2], f=(y+m.height/2)/m.height;
   // Keep the feet anchored; bend the upper body and the outstretched hand.
   const shoulder=Math.exp(-Math.pow((f-.66)/.17,2))*Math.max(0,-x/m.width+.1)*2.1;
   const head=Math.max(0,(f-.68)/.32);
   a.setXYZ(j,x+sway*f*f+gesture*shoulder*.2,y+breath*f+gesture*shoulder+Math.sin(time*3.7)*head*(talking&&!quiet?.005:0),z)
  }
  a.needsUpdate=true;
 }
}
function projectedLabels(){
 if(!hud)return;
 const top=hud.querySelector('.grt-top')?.getBoundingClientRect(),footer=hud.querySelector('.grt-footer')?.getBoundingClientRect();
 for(const l of labels){if(!l.node)continue;const v=l.position.clone().project(cam),x=(v.x+1)*innerWidth/2,y=(1-v.y)*innerHeight/2;
  const cover=top&&x>top.left&&x<top.right&&y<top.bottom+8||footer&&x>footer.left&&x<footer.right&&y>footer.top-8;
  l.node.hidden=v.z< -1||v.z>1||x<12||x>innerWidth-12||y<12||y>innerHeight-12||cover;
  l.node.style.left=x+'px';l.node.style.top=y+'px'
 }
}
function frame(t){
 if(!root)return false;
 layoutHand();animateGuides(t);updateAnimation();cam.updateMatrixWorld(true);projectedLabels();
 // Temporarily mask live objects only while rendering this frame. The live
 // game may sync in the background; its G, moves, saves and stats are untouched.
 const masked=[...sc.children.filter(o=>o!==root&&o!==cam&&o!==grRoomSphere&&!o.isLight),...cam.children.filter(o=>o!==hand)];
 const previous=masked.map(o=>[o,o.visible]);
 try{masked.forEach(o=>o.visible=false);rd.render(sc,cam)}finally{previous.forEach(([o,visible])=>o.visible=visible)}
 return true
}
function hit(e,which){
 cam.updateMatrixWorld(true);root?.updateMatrixWorld(true);
 screen.set(e.clientX/innerWidth*2-1,1-e.clientY/innerHeight*2);r.setFromCamera(screen,cam);
 return r.intersectObjects(which.children,true).find(h=>h.object.visible&&(h.object.userData.tutorialCard!==undefined||h.object.userData.tutorialPile!==undefined||h.object.userData.tutorialMeld!=null))?.object.userData||null
}
function intercept(e){
 if(!root)return false;e.stopImmediatePropagation();e.preventDefault();return true
}
function startPointer(e){
 if(!intercept(e))return;if(pointer)return;
 const h=hand.visible?hit(e,hand):null,b=h?null:hit(e,board);
 pointer={id:e.pointerId,x:e.clientX,y:e.clientY,yaw:yawT,pitch:pitchT,card:h?.tutorialCard,board:b,moved:false,vertical:false};
 try{cv.setPointerCapture(e.pointerId)}catch{}
}
function movePointer(e){
 if(!intercept(e)||!pointer||pointer.id!==e.pointerId)return;
 const dx=e.clientX-pointer.x,dy=e.clientY-pointer.y;
 if(Math.hypot(dx,dy)>8)pointer.moved=true;
 if(!pointer.moved)return;
 if(pointer.card!==undefined){
  pointer.vertical=Math.abs(dy)>Math.abs(dx)&&dy<0;
  if(!pointer.vertical){const from=order.indexOf(pointer.card),to=Math.max(0,Math.min(order.length-1,Math.round((e.clientX/innerWidth)*(order.length-1))));if(from!==to){order.splice(from,1);order.splice(to,0,pointer.card)}}
 }else{yawT=Math.max(-Math.PI*3/4,Math.min(Math.PI*3/4,pointer.yaw-dx/innerWidth*5.2));pitchT=Math.max(-.65,Math.min(.65,pointer.pitch+dy/innerHeight*2.5))}
}
function endPointer(e){
 if(!intercept(e)||!pointer||pointer.id!==e.pointerId)return;
 const p=pointer;pointer=null;if(e.type==='pointercancel')return;
 if(p.card!==undefined){
  if(!p.moved)return dispatch('select',p.card);
  if(p.vertical&&p.y-e.clientY>Math.max(65,innerHeight*.075)){
   const b=hit(e,board);if(b&&(b.tutorialPile==='discard'||b.tutorialMeld!=null)){
    if(!state.selected.includes(p.card))dispatch('select',p.card);
    if(b.tutorialPile==='discard')dispatch('discard');else dispatch('add',{meld:b.tutorialMeld})
   }
  }return
 }
 if(p.moved)return;const b=p.board;if(!b)return;
 if(b.tutorialMeld!=null)return dispatch('add',{meld:b.tutorialMeld});
 if(b.tutorialPile==='deck')return dispatch('draw');
 if(b.tutorialPile==='discard'){const a={take:'take','opening-buy':'buy','queue-buy':'buy',discard:'discard'}[step.kind];if(a)dispatch(a)}
}
function clearFly(){if(animation)animation=null;if(fly)fly.clear()}
function flight(id,from,to,ms,done,faceDown=false){
 clearFly();const m=card(id??0,true);if(faceDown)m.material=[ed,ed,bk,ed,ed,ed];m.scale.set(1.75,1,1.75);fly.add(m);animation={m,from,to,start:performance.now(),ms,done};
}
function updateAnimation(){
 if(!animation)return;const a=animation,u=Math.min(1,(performance.now()-a.start)/(reduced()?1:a.ms)),q=u*u*(3-2*u);
 a.m.position.lerpVectors(a.from,a.to,q);a.m.position.y+=.23*Math.sin(Math.PI*q);a.m.rotation.y=.6*Math.sin(q*Math.PI);
 if(u>=1){clearFly();a.done?.()}
}
function open(fn){
 if(root)return;dispatch=fn;oldCamera={yaw,yawT,pitch,pitchT,lean};yaw=yawT=0;pitch=pitchT=-.22;lean=.20;
 root=new THREE_.Group();root.name='Garbage Rummy tutorial room';board=new THREE_.Group();people=new THREE_.Group();fly=new THREE_.Group();root.add(board,people,fly);sc.add(root);
 hand=new THREE_.Group();hand.name='Tutorial hand';cam.add(hand);
 const tex=ownT(new THREE_.TextureLoader().load('/tutorial-jokers.png'));tex.encoding=THREE_.LinearEncoding;tex.anisotropy=4;
 // The real table is in the panorama. A depth-only tabletop hides the
 // portion of a character that would be behind it, without painting new wood.
 const mask=mesh(ownG(new THREE_.CircleGeometry(1.30,8)),ownM(new THREE_.MeshBasicMaterial({colorWrite:false,depthWrite:true,side:THREE_.DoubleSide})),root,0,.746,0);mask.rotation.x=-Math.PI/2;mask.renderOrder=1;
 makeGuide(tex,'male',0);makeGuide(tex,'female',1);
}
function close(){
 if(!root)return;clearFly();pointer=null;speech=null;state=step=hud=null;sc.remove(root);cam.remove(hand);
 for(const g of ownedG)g.dispose();for(const m of ownedM)m.dispose();for(const t of ownedT)t.dispose();
 ownedG.clear();ownedM.clear();ownedT.clear();root=hand=board=people=fly=null;guideModels=[];labels=[];order=[];handCards=[];lastStep='';lastHand=0;dispatch=null;
 if(oldCamera){({yaw,yawT,pitch,pitchT,lean}=oldCamera);oldCamera=null}
}
function update(s,st,el,geometry=true){
 if(!root)return;state=s;step=st;hud=el;const key=s.hn+':'+s.index;
 if(key!==lastStep){gestureTime=performance.now();lastStep=key;if(st.kind==='opening-buy'||st.kind==='opening-pass')pitchT=-.47}
 if(geometry){buildBoard();syncHand()}mountLabels();
}
function bot(b,done){
 const p=botPos(b.s,1.03),from=b.take?V(.22,.8,-.18):V(-.22,.8,-.18);
 flight(b.draw,from,p,420,()=>flight(b.discard,p,V(.22,.8,-.18),440,done),true)
}
function move(action,oldTop){
 if(!root||reduced())return;
 if(action==='discard'){flight(state.discard.at(-1),V(0,.91,.87),V(.22,.79,-.18),330,null);return}
 const from=action==='draw'?V(-.22,.8,-.18):V(.22,.8,-.18);
 flight(oldTop,from,V(0,.94,.92),340,null,action==='draw')
}
window.grTutorialFrame=frame;
window.grTutorialStage={open,close,update,bot,move,look(which){yawT=0;pitchT=which==='guides'?-.14:-.47;lean=.20},speaking(who,on){speech=on?who:null;if(on)gestureTime=performance.now()}};
cv.addEventListener('pointerdown',startPointer,true);cv.addEventListener('pointermove',movePointer,true);cv.addEventListener('pointerup',endPointer,true);cv.addEventListener('pointercancel',endPointer,true);
})();
