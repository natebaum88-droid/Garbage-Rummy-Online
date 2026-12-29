'use strict';
// Regression test for the actual projected DOM meld-rendering functions.
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const html=fs.readFileSync(__dirname+'/index.html','utf8');
const code=html.slice(html.indexOf(" const grWorldMelds=document.createElement"),html.indexOf('\nlet grPreviewBadge'));
assert.ok(code.includes('grProjectWorldMelds'));
class Vector3 {
 set(x,y,z){Object.assign(this,{x,y,z});return this}
 applyMatrix4(){return this}
}
function element(tag){
 return {tag,children:[],dataset:{},attributes:{},style:{setProperty(k,v){this[k]=v}},clientHeight:570,hidden:false,
 setAttribute(k,v){this.attributes[k]=v},replaceChildren(...children){this.children=children},
 set innerHTML(value){this.images=Array.from(value.matchAll(/data-face="([^"]+)"/g),m=>({dataset:{face:m[1]}}))},
 querySelectorAll(){return this.images||[]}};
}
const cv={after(el){this.layer=el}};
const ctx=vm.createContext({document:{createElement:element,querySelector(){return {getBoundingClientRect(){return {bottom:180}}}}},cv,THREE:{Vector3},cam:{fov:70,near:.05,far:30,matrixWorldInverse:{},updateMatrixWorld(){}},innerHeight:770,innerWidth:393,CW:.09,CH:.126,G:{pl:[{name:'You'},{name:'Opponent'}]},
 grMeldName:m=>m.k,grMeldFace:id=>'<img data-face="'+id+'">',grCardArt:id=>'art-'+id%52});
vm.runInContext(code,ctx);
const layer=cv.layer;
const row=(i,owner,ids,position,ok=false)=>({m:{k:'Set',ids},i,owner,position,ok,scale:2,spacing:.1116,tw:.44,td:.277});
ctx.entries=[row(4,1,[3,16,29],[0,.3,-2]),row(7,1,[5,18,31,44],[0,.33,-2.1],true)];
vm.runInContext('grSyncWorldMelds(entries);grProjectWorldMelds()',ctx);
assert.equal(layer.hidden,false);
assert.equal(layer.children.length,2);
assert.equal(layer.children[0].dataset.m,'4');
assert.equal(layer.children[1].dataset.m,'7');
assert.match(layer.children[1].className,/fits/);
assert.deepEqual(layer.children[0].images.map(x=>x.src),['art-3','art-16','art-29']);
assert.ok(layer.children.every(x=>!x.hidden));
const [a,b]=layer.children;
assert.ok(Math.abs(parseFloat(a.style.top)-parseFloat(b.style.top))>=Math.min(parseFloat(a.style['--gr-mh']),parseFloat(b.style['--gr-mh'])));
vm.runInContext('grSyncWorldMelds(entries)',ctx);
assert.equal(layer.children[0],a,'unchanged melds must not replace touch targets');
ctx.entries=[row(null,0,[55,68,81],[0,0,-2])];
vm.runInContext('grSyncWorldMelds(entries);grProjectWorldMelds()',ctx);
assert.equal(layer.children[0].tag,'div');
assert.equal(layer.children[0].dataset.m,undefined,'private staged melds must not expose public add target');
assert.deepEqual(layer.children[0].images.map(x=>x.src),['art-3','art-16','art-29']);
ctx.entries[0].position[2]=2;
vm.runInContext('grProjectWorldMelds()',ctx);
assert.equal(layer.children[0].hidden,true,'hide groups behind the camera');
vm.runInContext('grSyncWorldMelds([])',ctx);
assert.equal(layer.hidden,true);
assert.equal(layer.children.length,0);
assert.match(html,/\.gr-world-meld\{[^}]*background:#382417/);
assert.match(html,/\.gr-world-meld \.gr-mface img\{[^}]*background:#fff5d9/);
assert.doesNotMatch(html,/grPublicFace\(/);
console.log('PASS: opaque DOM melds, correct art and indexes, independent clickable groups, stable touch targets, private staging, camera clipping and cleanup.');
