'use strict';
// RFC 8291 encrypted Web Push + RFC 8292 VAPID. No additional npm packages.
const crypto=require('crypto');
const b64=b=>Buffer.from(b).toString('base64url');
function readKey(s,n){if(typeof s!=='string'||! /^[A-Za-z0-9_-]+$/.test(s))return null;const b=Buffer.from(s,'base64url');return b.length===n?b:null;}
function subscription(value){
 try{
  if(!value||typeof value.endpoint!=='string'||value.endpoint.length>1800)return null;
  const u=new URL(value.endpoint),h=u.hostname;
  // Only major browser push-service endpoints: no arbitrary outbound URL/SSRF.
  const trusted=h==='fcm.googleapis.com'||h==='android.googleapis.com'||h==='web.push.apple.com'||h.endsWith('.push.apple.com')||h==='updates.push.services.mozilla.com'||h.endsWith('.push.services.mozilla.com')||h.endsWith('.notify.windows.com');
  if(!trusted||u.protocol!=='https:'||u.port||u.username||u.password||u.hash)return null;
  const key=readKey(value.keys?.p256dh,65),auth=readKey(value.keys?.auth,16);
  if(!key||key[0]!==4||!auth)return null;
  const check=crypto.createECDH('prime256v1');check.generateKeys();check.computeSecret(key);
  return {endpoint:u.href,keys:{p256dh:b64(key),auth:b64(auth)}};
 }catch{return null}
}
function config(env=process.env){
 try{
  const privateKey=readKey(env.WEB_PUSH_VAPID_PRIVATE_KEY,32),subject=env.WEB_PUSH_VAPID_SUBJECT||env.RENDER_EXTERNAL_URL;
  if(!privateKey||typeof subject!=='string'||! /^(mailto:[^\s@]+@[^\s@]+|https:\/\/[^\s]+)$/.test(subject))return null;
  const e=crypto.createECDH('prime256v1');e.setPrivateKey(privateKey);const pub=e.getPublicKey();
  const key=crypto.createPrivateKey({format:'jwk',key:{kty:'EC',crv:'P-256',x:b64(pub.subarray(1,33)),y:b64(pub.subarray(33)),d:b64(privateKey)}});
  return {key,publicKey:b64(pub),subject};
 }catch{return null}
}
const hmac=(key,data)=>crypto.createHmac('sha256',key).update(data).digest();
const expand=(key,info,n)=>hmac(key,Buffer.concat([Buffer.from(info),Buffer.from([1])])).subarray(0,n);
function encrypt(sub,payload){
 const ua=Buffer.from(sub.keys.p256dh,'base64url'),auth=Buffer.from(sub.keys.auth,'base64url');
 const e=crypto.createECDH('prime256v1');e.generateKeys();const as=e.getPublicKey(),shared=e.computeSecret(ua),salt=crypto.randomBytes(16);
 const info=Buffer.concat([Buffer.from('WebPush: info\0'),ua,as]);
 const ikm=expand(hmac(auth,shared),info,32),prk=hmac(salt,ikm);
 const cek=expand(prk,'Content-Encoding: aes128gcm\0',16),nonce=expand(prk,'Content-Encoding: nonce\0',12);
 const plain=Buffer.concat([Buffer.from(JSON.stringify(payload),'utf8'),Buffer.from([2])]);if(plain.length>3993)throw Error('Push message too large');
 const cipher=crypto.createCipheriv('aes-128-gcm',cek,nonce);const ciphertext=Buffer.concat([cipher.update(plain),cipher.final(),cipher.getAuthTag()]);
 const header=Buffer.alloc(21);salt.copy(header);header.writeUInt32BE(4096,16);header[20]=as.length;return Buffer.concat([header,as,ciphertext]);
}
function authHeader(cfg,endpoint,now=Date.now()){
 const data=b64(JSON.stringify({typ:'JWT',alg:'ES256'}))+'.'+b64(JSON.stringify({aud:new URL(endpoint).origin,exp:Math.floor(now/1000)+3600,sub:cfg.subject}));
 const signature=crypto.sign('sha256',Buffer.from(data),{key:cfg.key,dsaEncoding:'ieee-p1363'});
 return 'vapid t='+data+'.'+b64(signature)+', k='+cfg.publicKey;
}
async function send(cfg,sub,payload,fetcher=fetch){
 const validated=subscription(sub);if(!cfg||!validated)return {accepted:false,expired:true};
 try{
  const result=await fetcher(validated.endpoint,{method:'POST',redirect:'error',signal:AbortSignal.timeout(4000),headers:{Authorization:authHeader(cfg,validated.endpoint),'Content-Encoding':'aes128gcm','Content-Type':'application/octet-stream',TTL:'3600',Urgency:'normal'},body:encrypt(validated,payload)});
  return {accepted:result.ok,expired:result.status===404||result.status===410};
 }catch{return {accepted:false,expired:false}}
}
module.exports={config,subscription,encrypt,authHeader,send};
