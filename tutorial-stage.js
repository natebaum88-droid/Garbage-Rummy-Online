// The original cutouts share the actual room camera, with fixed floor anchors.
// Both illustrations have articulated necks, upper bodies and forearms;
// small local mouth/eyelid controls retain the original face and costume.
(()=>{
 if(!window.grPracticePage)return;
 const H=1024,W=768,HEIGHT=1.68,scale=HEIGHT/H;
 const clamp=(n)=>Math.max(0,Math.min(1,n));
 const smooth=(a,b,x)=>{const q=clamp((x-a)/(b-a));return q*q*(3-2*q)};
 const bump=(x,y,cx,cy,rx,ry)=>1-smooth(.1,1,Math.hypot((x-cx)/rx,(y-cy)/ry));
 // Landmark coordinates belong to the original two cell images (768 × 1024).
 const rigs={
  male:{mouth:[388,150],eyes:[[364,115],[401,108]],neck:[400,195],head:[161,241],jaw:[389,166,46,34],body:[397,298,215,230],elbow:[252,385],armX:[244,284],armY:[255,288,401,429],slope:.17,speechNod:.019,speechArm:.058,offset:3.01},
  female:{mouth:[403,164],eyes:[[374,129],[412,124]],neck:[408,213],head:[175,254],jaw:[404,179,45,34],body:[390,297,206,220],elbow:[278,371],armX:[263,296],armY:[255,298,396,425],slope:.13,speechNod:.026,speechArm:.075,offset:1.17}
 };
 function makeGeometry(female,rig){
  const [mx,my]=rig.mouth;
  const grid=(size,extras)=>[...new Set([...Array.from({length:size/16+1},(_,i)=>i*16),...extras])].sort((a,b)=>a-b);
  const xs=grid(W,Array.from({length:53},(_,i)=>mx-52+i*2));
  const ys=grid(H,Array.from({length:51},(_,i)=>my-54+i*2));
  const pos=[],uv=[],idx=[],base=[],weights=[];
  for(const y of ys)for(const x of xs){
   pos.push((x-W/2)*scale,(H/2-y)*scale,0);
   uv.push((x/W+(female?1:0))/2,1-y/H);
   base.push(x,y);
   const a=rig.armX,b=rig.armY;
   weights.push(1-smooth(...rig.head,y),bump(x,y,...rig.body),bump(x,y,...rig.jaw),
    bump(x,y,mx,my,29,19),smooth(my-4,my+13,y),
    bump(x,y,...rig.eyes[0],15,10),bump(x,y,...rig.eyes[1],15,10),
    (1-smooth(a[0],a[1],x))*smooth(b[0],b[1],y)*(1-smooth(b[2],b[3],y)));
  }
  for(let j=0;j<ys.length-1;j++)for(let i=0;i<xs.length-1;i++){
   const a=j*xs.length+i,b=a+1,c=a+xs.length,d=c+1;idx.push(a,c,b,b,c,d);
  }
  const geo=new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.Float32BufferAttribute(pos,3).setUsage(THREE.DynamicDrawUsage));
  geo.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));geo.setIndex(idx);geo.computeBoundingSphere();
  return {geo,base,weights:new Float32Array(weights)};
 }
 function poseActor(p,t,voice,active,still){
  const {geo,base,weights,rig}=p,arr=geo.attributes.position.array;
  const talk=!still&&voice?.who===p.who&&voice.speaking;
  const listening=!still&&voice?.who!==p.who&&voice?.speaking;
  const elapsed=talk?voice.elapsed:0;
  const target=talk?voice.open:0;
  p.mouth+=(target-p.mouth)*.42;
  p.round+=((talk?voice.round:0)-p.round)*.35;
  p.lipMotion.value=p.mouth;p.lipRound.value=p.round;
  const now=t+rig.offset,period=p.who==='male'?5.3:4.7;
  const cycle=((now+Math.sin(now*.18)*.6)%period+period)%period;
  const blink=still?0:Math.max(0,1-Math.abs(cycle-.17)/.105);
  const breathe=still?0:Math.sin(t*1.75+rig.offset)*1.8;
  const emphasis=talk?(.5+.5*Math.sin(elapsed*2.5))*voice.stress:0;
  const nod=still?0:Math.sin(t*.68+rig.offset)*.010+(talk?rig.speechNod*Math.sin(elapsed*2.5):active?.009:0);
  const turn=still?0:Math.sin(t*.7+rig.offset)*.012+(talk?.030*Math.sin(elapsed*1.7):listening?(p.who==='male'?-.028:.028):0);
  const arm=still?0:Math.sin(t*.9+rig.offset)*.012+(talk?-rig.speechArm*emphasis:0);
  const sn=Math.sin(nod),cn=Math.cos(nod),st=Math.sin(turn),ct=Math.cos(turn),sa=Math.sin(arm),ca=Math.cos(arm),sd=Math.sin(arm*.65);
  const [mx,my]=rig.mouth,[nx,ny]=rig.neck,[ax0,ay0]=rig.elbow;
  for(let i=0,j=0;i<base.length;i+=2,j+=3){
   const bx=base[i],by=base[i+1];let x=bx,y=by,z=0;
   const k=(i/2)*8,neck=weights[k];
   y-=breathe*weights[k+1];
   const jaw=weights[k+2],mouth=weights[k+3];
   y+=p.mouth*(9.5*jaw*weights[k+4]+3.6*mouth*(by>my?1:-.25));
   x+=(mx-bx)*p.round*.24*mouth;
   y+=blink*.84*((rig.eyes[0][1]-by)*weights[k+5]+(rig.eyes[1][1]-by)*weights[k+6]);
   const dx=x-nx,dy=y-ny;
   x+=(cn*dx-sn*dy-dx)*neck;
   y+=(sn*dx+cn*dy-dy)*neck;
   z+=st*dx*neck;x+=(ct-1)*dx*neck;
   const fore=weights[k+7],ax=x-ax0,ay=y-ay0;
   x+=(ca*ax-sa*ay-ax)*fore;
   y+=(sa*ax+ca*ay-ay)*fore;
   z+=sd*ax*fore;
   arr[j]=(x-W/2)*scale;arr[j+1]=(H/2-y)*scale;arr[j+2]=z*scale;
  }
  geo.attributes.position.needsUpdate=true;
 }
 window.grSeatJokers=()=>{
  const tex=new THREE.TextureLoader().load('/tutorial-jokers.png');tex.anisotropy=4;
  const people=['male','female'].map((who,i)=>{
   const rig=rigs[who],{geo,base,weights}=makeGeometry(i===1,rig);
   const mat=new THREE.MeshBasicMaterial({map:tex,transparent:true,alphaTest:.44,toneMapped:false});
   const lipMotion={value:0},lipRound={value:0},lipCenter={value:new THREE.Vector2(rig.mouth[0]+i*W,rig.mouth[1]-1)},lipSlope={value:rig.slope};
   mat.onBeforeCompile=shader=>{
    shader.uniforms.lipMotion=lipMotion;shader.uniforms.lipRound=lipRound;shader.uniforms.lipCenter=lipCenter;shader.uniforms.lipSlope=lipSlope;
    shader.fragmentShader='uniform float lipMotion; uniform float lipRound; uniform vec2 lipCenter; uniform float lipSlope;\n'+shader.fragmentShader;
    shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`#include <map_fragment>
      // Soft interior shadow follows the original mouth and teeth. The
      // original photograph is untouched and the lips retain their texture.
      vec2 fp=vec2(vUv.x*1536.0,(1.0-vUv.y)*1024.0)-lipCenter;
      fp.y+=fp.x*lipSlope;
      float mouthMask=1.0-smoothstep(0.68,1.04,length(vec2(fp.x/(18.0-lipRound*4.0),(fp.y-1.2*lipMotion)/(2.1+5.2*lipMotion))));
      float inside=mouthMask*smoothstep(-1.2,1.0,fp.y)*smoothstep(0.14,0.45,lipMotion);
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(0.105,0.035,0.036),inside*0.82);`);
   };
   const person=new THREE.Mesh(geo,mat);person.frustumCulled=false;
   const anchor=new THREE.Group();anchor.position.set(i?.61:-.61,.74,-1.67);
   person.position.y=-.19;anchor.add(person);sc.add(anchor);
   return {anchor,person,mat,who,geo,base,weights,rig,lipMotion,lipRound,mouth:0,round:0};
  });
  function place(){
   const wide=innerWidth>innerHeight;
   people.forEach(({anchor},i)=>anchor.position.set((i?1:-1)*(wide?1.46:.59),.74,wide?-1.03:-1.67));
  }
  place();window.addEventListener('resize',place);
  const rim=new THREE.Mesh(new THREE.CircleGeometry(1.5,64),new THREE.MeshBasicMaterial({colorWrite:false,depthWrite:true,side:THREE.DoubleSide,transparent:true}));
  rim.rotation.x=-Math.PI/2;rim.position.set(0,.743,-.12);
  rim.renderOrder=10;sc.add(rim);people.forEach(({person})=>person.renderOrder=11);
  const still=matchMedia('(prefers-reduced-motion: reduce)');
  window.grJokerTick=t=>{
   const say=window.grLesson?.acting?.();
   for(const p of people){
    const {anchor,mat,who}=p;
    const active=window.grLesson?.speaker()===who;
    const light=active?1.05:.89;mat.color.setScalar(mat.color.r+(light-mat.color.r)*.12);
    poseActor(p,t,say,active,still.matches);
   }
  };
 };
})();
