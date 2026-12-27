(()=>{
'use strict';
const url='https://yyqsuopqndafiblicngm.supabase.co',key='sb_publishable_M_PmLfJsieuM1l-dOapWLQ_nn0oogmT';
// Capture Supabase's implicit email callback before any game scripts load.
// An old sign-in, a query parameter or a bare #type=recovery is never proof.
function takeLink(){
 const h=new URLSearchParams(location.hash.slice(1)),q=new URLSearchParams(location.search);
 const error=h.get('error_code')||q.get('error_code');
 if(h.get('type')!=='recovery'&&error!=='otp_expired'&&!(h.has('error')&&h.has('error_description')))return null;
 const input={access_token:h.get('access_token'),refresh_token:h.get('refresh_token'),expires_at:Number(h.get('expires_at')),error:!!error||h.has('error')};
 for(const name of ['error','error_code','error_description','type'])q.delete(name);
 history.replaceState(history.state,'',location.pathname+(q.size?'?'+q:''));
 return input;
}
let link=takeLink();
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});else init();
function init(){
 const el=(tag,t,cls)=>{const e=document.createElement(tag);if(t!=null)e.textContent=t;if(cls)e.className=cls;return e};
 const css=el('style',`
 #gr-account{position:fixed;inset:0;margin:auto;padding:0;background:#281a11;color:#fff1db;width:min(434px,calc(100vw - 24px));max-height:calc(100vh - 32px);max-height:calc(100dvh - env(safe-area-inset-top,0px) - env(safe-area-inset-bottom,0px) - 28px);border:1px solid #c0955a;border-radius:18px;box-shadow:0 20px 80px #12070099;overflow:auto;overscroll-behavior:contain;z-index:2500;text-align:left;font:15px/1.45 system-ui}
 #gr-account:not([open]){display:none}#gr-account::backdrop{background:#100803b8;backdrop-filter:blur(4px)}
 #gr-account header{display:flex;align-items:center;justify-content:space-between;padding:10px 18px 9px 22px;border-bottom:1px solid #ffffff1c;position:sticky;top:0;background:#281a11;z-index:3}
 #gr-account header span{letter-spacing:.13em;text-transform:uppercase;font-size:11px;font-weight:750;color:#efbf75}
 #gr-account main{padding:18px 22px 22px}
 #gr-account h2{outline:none;font:700 26px/1.15 Georgia,serif;color:#fff3df;margin:0 0 13px}
 #gr-account h3{font-size:17px;color:#f1c16f;margin:20px 0 8px}
 #gr-account p{margin:6px 0 12px;overflow-wrap:anywhere}#gr-account .muted{color:#ddc9ae;font-size:14px}
 #gr-account form{display:grid;gap:12px;min-width:0;margin:0}
 #gr-account input:not([type=checkbox]){display:block;width:100%;min-width:0;box-sizing:border-box;font:16px system-ui;margin:5px 0 0;padding:12px;border-radius:9px;border:1px solid #e7cba6;background:#fffbf2;color:#24170e;color-scheme:light}
 #gr-account label{display:block;min-width:0;font-weight:600;font-size:14px}
 #gr-account input[type=checkbox]{width:18px;height:18px;accent-color:#f5c15e;margin-left:10px;vertical-align:middle}
 #gr-account button{border:0;font:650 14px/1.28 system-ui;min-height:42px;margin:0;padding:11px 10px;cursor:pointer;border-radius:10px;background:#efbc5b;color:#27190c}
 #gr-account button.alt{background:#ffffff0d;color:#ffe3b1;border:1px solid #92683d}
 #gr-account button.link{background:transparent;color:#f2c77b;text-decoration:underline;text-underline-offset:3px;padding:8px 4px}
 #gr-account header button{padding:6px 9px;min-height:36px;color:#fff2d9;background:#ffffff10;font-size:13px}
 #gr-account .links{display:flex;flex-wrap:wrap;justify-content:space-between;gap:0 6px;margin-top:5px}
 #gr-account button:disabled{opacity:.6;cursor:wait}
 #gr-account button:focus-visible,#gr-account input:focus-visible{outline:3px solid #ffcc68;outline-offset:2px}
 #gr-account .feedback{color:#ffdc9f;background:#4b301b;padding:10px 12px;border-radius:10px;font-size:14px}
 #gr-account .feedback:empty{display:none}#gr-account .feedback.error{background:#53271e;color:#ffded1}
 #gr-account .address{padding:11px 12px;border-radius:9px;color:#fff6e1;background:#412d1c;display:grid;gap:2px;overflow-wrap:anywhere;margin:0 0 14px}
 #gr-account .address small{color:#f6c471;opacity:1}
 #gr-account .stat{display:flex;justify-content:space-between;padding:6px 0;border-bottom:1px solid #ffffff18}
 #gr-account .pref{display:flex;justify-content:space-between;align-items:center;padding:8px 0}
 #gr-account .wide{display:block;width:100%;margin:12px 0 4px}
 @media(max-width:355px){#gr-account main{padding:14px}#gr-account .link{font-size:13px}}
 `);document.head.append(css);
 const modal=el('dialog');modal.id='gr-account';modal.setAttribute('aria-labelledby','gr-account-title');
 const header=el('header'),close=el('button','Close'),panel=el('main');
 close.type='button';header.append(el('span','Garbage Rummy'),close);modal.append(header,panel);document.body.append(modal);
 let client,recovery=null,screen=0,busy=false,feedback,expireTimer;
 function check(r){if(r.error)throw r.error;return r.data}
 window.grAccountClient=()=>{
  if(!client&&window.supabase){
   client=window.supabase.createClient(url,key);
   client.auth.onAuthStateChange(()=>setTimeout(()=>window.grAccountChanged?.(),0));
  }
  return client;
 };
window.grGetIdentity=async()=>{const c=window.grAccountClient();if(!c)return null;const session=(await c.auth.getSession()).data.session;if(!session)return null;const p=check(await c.from('profiles').select('username,display_name').eq('id',session.user.id).maybeSingle());return {id:session.user.id,name:String(p?.display_name||p?.username||'').replace(/[<>&"']/g,'').slice(0,12)}};
window.grRecordResult=async(id,score,won,mode)=>{const c=window.grAccountClient();if(!c)throw Error('Account service unavailable');const session=check(await c.auth.getSession()).session;if(!session)return false;check(await c.rpc('record_game_result',{p_game_id:id,p_final_score:score,p_won:won,p_game_mode:mode}));return true};
async function fillName(){try{const p=await window.grGetIdentity();const n=document.getElementById('nm');if(n&&p?.name)n.value=p.name}catch{}}setInterval(fillName,1500);
 function notice(text,isError=false){feedback.textContent=text;feedback.classList.toggle('error',isError);if(text)modal.scrollTop=0}
 function view(title,help){
  screen++;const h=el('h2',title);h.id='gr-account-title';h.tabIndex=-1;
  feedback=el('p','','feedback');feedback.setAttribute('role','status');feedback.setAttribute('aria-live','polite');
  panel.replaceChildren(h,feedback);if(help)panel.append(el('p',help,'muted'));
  if(!modal.open)modal.showModal();modal.scrollTop=0;h.focus({preventScroll:true});return screen;
 }
 function lock(flag){
  busy=flag;
  modal.setAttribute('aria-busy',String(flag));
  for(const b of modal.querySelectorAll('button'))b.disabled=flag;
 }
 async function run(fn){
  if(busy)return;
  lock(true);notice('');
  try{await fn()}catch(e){notice(e?.message||'Please try again.',true)}finally{lock(false)}
 }
 function action(label,fn,cls='alt'){
  const b=el('button',label,cls);b.type='button';b.onclick=()=>run(fn);return b;
 }
 function field(form,label,type='text',autocomplete='off'){
  const wrap=el('label',label),i=el('input');i.type=type;i.autocomplete=autocomplete;i.required=true;
  if(type!=='password'){i.autocapitalize='none';i.spellcheck=false;i.setAttribute('autocorrect','off')}
  wrap.append(i);form.append(wrap);return i;
 }
 function formFor(fn){const f=el('form');f.onsubmit=e=>{e.preventDefault();run(fn)};panel.append(f);return f}
 function submit(form,label){const b=el('button',label);b.type='submit';form.append(b)}
 function linkRow(...buttons){const l=el('div',null,'links');l.append(...buttons);panel.append(l)}
 function address(value){
  const a=el('div',null,'address');a.append(el('small','Sign-in email'),el('strong',value));panel.append(a);
 }
 function back(email=''){return action('Back to sign in',()=>login(email),'link')}
 function requireClient(){const c=window.grAccountClient();if(!c)throw Error('Account service unavailable. Check your connection and reopen the game.');return c}
 function login(email='',note=''){
  view('My account');
  const f=formFor(async()=>{check(await requireClient().auth.signInWithPassword({email:em.value.trim(),password:pw.value}));await draw()});
  const em=field(f,'Email','email','username'),pw=field(f,'Password','password','current-password');em.value=email;submit(f,'Sign in');
  f.append(action('Create account',async()=>{
   if(!f.reportValidity())return;
   const data=check(await requireClient().auth.signUp({email:em.value.trim(),password:pw.value,options:{emailRedirectTo:location.origin+'/'}}));
   pw.value='';if(data.session)await draw();else notice('Check your email to confirm your account, then sign in.');
  }));
  linkRow(action('Forgot password?',()=>request('password',em.value.trim()),'link'),action('Forgot email?',()=>request('email'),'link'));
  if(note)notice(note);
 }
 function request(kind,prefill=''){
  const byName=kind==='email';
  view(byName?'Find my email':'Reset my password',byName?
   'Enter your username or linked friend code. We’ll send a private link to the email on your account. Your display name may be different.':
   'Enter the email you use to sign in. Open the link in your inbox to choose a new password.');
  const f=formFor(async()=>{
   const value=input.value.trim();
   if(byName){
    if(!/^[A-Za-z0-9_]{3,24}$/.test(value))throw Error('Use your username or linked friend code with 3–24 letters, numbers or underscores.');
    const r=await fetch('/api/account-reminder',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({username:value}),signal:AbortSignal.timeout(18000)});
    if(r.status===429)throw Error('Too many requests. Please wait before trying again.');
    if(r.status!==202)throw Error('We couldn’t reach email recovery. Try again later or use your sign-in email.');
   }else{
    const {error}=await requireClient().auth.resetPasswordForEmail(value,{redirectTo:location.origin+'/'});
    if(error?.status===429)throw Error('Please wait before requesting another link.');
    if(error&&(!error.status||error.status>=500))throw Error('Email delivery is unavailable. Please try again later.');
   }
   view('Check your inbox',byName?'If the username or friend code matches a linked account, we’ll send a password reset email to its saved address. Check the inboxes you use and look in spam. Open the link to see your sign-in email. You can keep your password.':'If there’s an account for that address, you’ll get a password reset email. Check your spam folder too. Use the newest link.');
   panel.append(action('Return to sign in',()=>login(byName?'':value),'wide'),action('Try another '+(byName?'username':'email'),()=>request(kind),'link'));
  });
  const input=field(f,byName?'Username or friend code':'Email',byName?'text':'email',byName?'username':'email');
  input.value=prefill;input.maxLength=byName?24:254;
  submit(f,byName?'Send account link':'Send reset link');
  linkRow(back(byName?'':prefill),action(byName?'I know my email':'Forgot email?',()=>request(byName?'password':'email'),'link'));
  if(byName)panel.append(el('p','Already signed in on another device? Open My Account there to see your email. You need access to the saved inbox to use a recovery link.','muted'));
 }
 function release(scope='local'){
  clearTimeout(expireTimer);
  const c=recovery;recovery=null;
  if(c)void c.auth.signOut({scope}).catch(()=>{});
 }
 function badLink(){
  release();
  view('Request a new link','This link is incomplete, expired or already used. Open the newest email or request another link.');
  panel.append(action('New reset link',()=>request('password'),'wide'));
  linkRow(back(),action('Forgot email?',()=>request('email'),'link'));
 }
 async function recover(input){
  view('Checking your link','Please wait while we verify the email link.');
  if(input.error||!input.access_token||!input.refresh_token||input.expires_at&&input.expires_at<=Date.now()/1000)return badLink();
  if(!window.supabase){badLink();notice('The account service could not load. Reopen the email link when you’re online.',true);return}
  // Isolated, memory-only recovery session. An unrelated account signed into
  // this browser cannot be substituted and no recovery token goes to the game.
  const c=recovery=window.supabase.createClient(url,key,{auth:{storageKey:'gr-recover-'+crypto.randomUUID(),persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}});
  let who,until;
  try{
   const {session}=check(await c.auth.setSession({access_token:input.access_token,refresh_token:input.refresh_token}));
   who=check(await c.auth.getUser()).user;until=session?.expires_at;
   if(!who?.email||who.id!==session?.user?.id||!until)throw Error();
  }catch{return badLink()}
  input=null;
  const email=who.email;
  view('Account verified','Here’s the email you use for Garbage Rummy. Keep your current password or choose a new one.');
  address(email);
  expireTimer=setTimeout(()=>{if(recovery===c&&!busy)badLink()},Math.min(15*60000,Math.max(0,until*1000-Date.now())));
  const f=formFor(async()=>{
   if(c!==recovery||until*1000<=Date.now())return badLink();
   if(pw.value!==again.value){again.focus();throw Error('The passwords don’t match. Please enter them again.')}
   const {data,error}=await c.auth.updateUser({password:pw.value});
   if(error){
    if(error.status===401||error.status===403||error.code==='session_not_found')return badLink();
    if(error.code==='same_password')throw Error('Choose a different password.');
    if(error.code==='weak_password'||error.status===422)throw Error(error.message);
    throw Error('We couldn’t update the password. Please try again.');
   }
   if(data?.user?.id!==who.id)return badLink();
   pw.value=again.value='';release('global');login(email,'Password updated. Sign in with your new password.');
  });
  const pw=field(f,'New password','password','new-password'),again=field(f,'Confirm new password','password','new-password');
  submit(f,'Save new password');
  panel.append(action('Keep my password and sign in',()=>{release();login(email)},'link'));
 }
 async function draw(note=''){
  const current=view('My account');const c=requireClient();
  const session=check(await c.auth.getSession()).session;
  if(!session)return login();
  const user=check(await c.auth.getUser()).user;if(!user||screen!==current)return login();
  address(user.email);
  panel.append(action('Sign out',async()=>{check(await c.auth.signOut());window.grRefreshFriends?.();login()},'link'));
  const p=check(await c.from('profiles').select('*').eq('id',user.id).maybeSingle());if(screen!==current)return;
  const form=formFor(async()=>{
   const username=name.value.trim().toLowerCase();
   if(!/^[a-z0-9_]{3,24}$/.test(username)||!display.value.trim())throw Error('Choose a username with 3–24 letters, numbers or underscores and enter a display name.');
   check(await c.from('profiles').upsert({id:user.id,username,display_name:display.value.trim().slice(0,40)}));
   window.grRefreshFriends?.();await draw('Profile saved.');
  });
  const name=field(form,'Username / friend code'),display=field(form,'Display name');
  name.maxLength=24;display.maxLength=40;name.value=p?.username||'';display.value=p?.display_name||'';submit(form,'Save profile');
  if(note)notice(note);
  if(!p)return;
  const stats=check(await c.from('player_stats').select('*').eq('player_id',user.id).maybeSingle());if(screen!==current)return;
  panel.append(el('h3','My statistics'));const n=stats?.games_played||0;
  for(const [label,value] of [['Games played',n],['Games won',stats?.games_won||0],['Games lost',stats?.games_lost||0],['Win percentage',n?(100*stats.games_won/n).toFixed(1)+'%':'0%'],['Hands played',stats?.hands_played||0],['Total score',stats?.total_score||0],['Average score',n?(Number(stats.total_score)/n).toFixed(1):'—'],['Best score',stats?.best_score??'—'],['Current win streak',stats?.current_win_streak||0]]){
   const row=el('div',null,'stat');row.append(el('span',label),el('b',value));panel.append(row);
  }
  const prefs=check(await c.from('player_preferences').select('*').eq('player_id',user.id).maybeSingle());if(screen!==current)return;
  panel.append(el('h3','Privacy preferences'));const opts={};
  for(const [k,t] of [['show_online','Show online'],['allow_friend_requests','Allow friend requests'],['allow_game_invites','Allow game invitations'],['allow_public_matchmaking','Allow public matchmaking']]){
   const l=el('label',t,'pref'),i=el('input');i.type='checkbox';i.checked=prefs?.[k]??false;l.append(i);panel.append(l);opts[k]=i;
  }
  panel.append(action('Save preferences',async()=>{
   check(await c.from('player_preferences').upsert({player_id:user.id,...Object.fromEntries(Object.entries(opts).map(([k,i])=>[k,i.checked]))}));
   notice('Preferences saved. Multiplayer does not yet enforce these preferences.');
  },'wide'));
 }
 function dismiss(){if(busy)return;release();screen++;modal.close();panel.replaceChildren()}
 close.onclick=dismiss;modal.oncancel=e=>{e.preventDefault();dismiss()};
 window.grOpenAccount=async()=>{if(modal.open)return;view('My account');await run(draw)};
 if(link){
  const input=link;link=null;view('Checking your link');void run(()=>recover(input));
 }else window.grAccountClient();
}
})();
