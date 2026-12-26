// The original two cutouts share the room camera and stay at the far rail.
(()=>{
 if(!window.grPracticePage)return;
 window.grSeatJokers=()=>{
  const tex=new THREE.TextureLoader().load('/tutorial-jokers.png');
  tex.anisotropy=4;
  const people=['male','female'].map((who,i)=>{
   const h=1.68,geo=new THREE.PlaneGeometry(.75*h,h);
   const uv=geo.attributes.uv;
   for(let j=0;j<uv.count;j++)uv.setX(j,(uv.getX(j)+i)/2);
   const mat=new THREE.MeshBasicMaterial({map:tex,transparent:true,alphaTest:.44,toneMapped:false});
   const person=new THREE.Mesh(geo,mat);
   const anchor=new THREE.Group();anchor.position.set(i?.61:-.61,.74,-1.67);
   person.position.y=-.19;
   anchor.add(person);sc.add(anchor);
   return {anchor,mat,who};
  });
  function place(){
   const wide=innerWidth>innerHeight;
   people.forEach(({anchor},i)=>anchor.position.set((i?1:-1)*(wide?1.46:.59),.74,wide?-1.03:-1.67));
  }
  place();window.addEventListener('resize',place);
  // The table in the panorama is photographic. Use a depth mask at its surface.
  const rim=new THREE.Mesh(new THREE.CircleGeometry(1.5,64),new THREE.MeshBasicMaterial({colorWrite:false,depthWrite:true,side:THREE.DoubleSide,transparent:true}));
  rim.rotation.x=-Math.PI/2;rim.position.set(0,.743,-.12);
  rim.renderOrder=10;sc.add(rim);
  people.forEach(({anchor})=>anchor.children[0].renderOrder=11);
  const still=matchMedia('(prefers-reduced-motion: reduce)');
  window.grJokerTick=t=>{
   for(const {anchor,mat,who} of people){
    const active=window.grLesson?.speaker()===who;
    const phase=who==='male'?0:2.7;
    const light=active?1.05:.86;
    mat.color.setScalar(mat.color.r+(light-mat.color.r)*.12);
    if(still.matches){anchor.rotation.set(0,0,0);continue}
    anchor.rotation.z=.009*Math.sin(t*1.75+phase);
    anchor.rotation.x=.01*Math.sin(t*2.1+phase)+(active?.046*Math.sin(t*4.3+phase):0);
   }
  };
 };
})();
