// Grow · ponte entre o app e o Supabase (banco, fotos e login)
(function(){
const CFG = window.GROW_CONFIG || {};
const sb = window.supabase.createClient(CFG.url, CFG.key, {auth:{persistSession:true,autoRefreshToken:true}});
let uid = null, email = "";
let resolveAuth; const authOk = new Promise(r=>resolveAuth=r);

// ---------- Login ----------
const css = `#gl{position:fixed;inset:0;z-index:200;background:#0a0a0a;display:flex;align-items:center;justify-content:center;padding:24px;font-family:Barlow,system-ui,sans-serif;color:#fff}
#gl .bx{width:100%;max-width:360px}#gl h1{font:700 40px 'Barlow Semi Condensed',sans-serif;margin:0 0 4px;color:#fff}#gl p{color:#9a9a9a;margin:0 0 22px;font-size:15px}
#gl label{display:block;font-size:13px;font-weight:600;margin:12px 0 6px;color:#ddd}#gl input{width:100%;box-sizing:border-box;min-height:48px;border-radius:12px;border:0;background:#1c1c1c;color:#fff;padding:0 14px;font-size:16px}
#gl button{width:100%;min-height:48px;border-radius:12px;border:0;font-weight:600;font-size:16px;margin-top:14px;cursor:pointer}
#gl .pri{background:#4c9a43;color:#fff}#gl .sec{background:#222;color:#fff}#gl .lk{background:none;color:#9a9a9a;min-height:36px;font-size:14px;margin-top:6px}
#gl .msg{min-height:20px;margin-top:12px;font-size:14px;color:#e0b25a}`;
function telaLogin(){
 if(!document.body){document.addEventListener("DOMContentLoaded",telaLogin,{once:true});return}
 if(document.getElementById("gl"))return;
 window.fimSplash&&window.fimSplash();
 if(!document.getElementById("glcss")){const st=document.createElement("style");st.id="glcss";st.textContent=css;document.head.appendChild(st)}
 const d=document.createElement("div");d.id="gl";
 d.innerHTML=`<form class="bx" autocomplete="on"><h1>Grow Easy</h1><p>Caderno de cultivo em solo vivo</p>
 <label for="gl_e">E-mail</label><input id="gl_e" type="email" autocomplete="email" required>
 <label for="gl_s">Senha</label><input id="gl_s" type="password" autocomplete="current-password" minlength="6" required>
 <button class="pri" type="submit">Entrar</button><button class="sec" type="button" id="gl_c">Criar conta</button>
 <button class="lk" type="button" id="gl_r">Esqueci a senha</button><div class="msg" id="gl_m"></div></form>`;
 document.body.appendChild(d);
 const m=t=>d.querySelector("#gl_m").textContent=t, E=()=>d.querySelector("#gl_e").value.trim(), P=()=>d.querySelector("#gl_s").value;
 d.querySelector("form").onsubmit=async ev=>{ev.preventDefault();m("Entrando…");
  const {error}=await sb.auth.signInWithPassword({email:E(),password:P()});
  if(error)m(/confirm/i.test(error.message)?"Confirme o e-mail pelo link que enviamos e tente de novo.":"E-mail ou senha incorretos.")};
 d.querySelector("#gl_c").onclick=async()=>{if(!E()||P().length<6)return m("Preencha o e-mail e uma senha com pelo menos 6 caracteres.");m("Criando conta…");
  const {data,error}=await sb.auth.signUp({email:E(),password:P(),options:{emailRedirectTo:location.href.split("#")[0]}});
  if(error)return m(/registered/i.test(error.message)?"Esse e-mail já tem conta. Use Entrar.":"Não deu para criar a conta: "+error.message);
  if(!data.session)m("Conta criada. Abra o link de confirmação no seu e-mail e depois entre aqui.")};
 d.querySelector("#gl_r").onclick=async()=>{if(!E())return m("Digite seu e-mail acima.");
  const {error}=await sb.auth.resetPasswordForEmail(E(),{redirectTo:location.href.split("#")[0]});m(error?"Não deu para enviar: "+error.message:"Enviamos um link para criar uma senha nova.")};
}
function telaNovaSenha(){
 telaLogin();const d=document.getElementById("gl");
 d.querySelector(".bx").innerHTML=`<h1>Nova senha</h1><p>Digite a senha nova.</p><label for="gl_n">Senha</label><input id="gl_n" type="password" minlength="6" autocomplete="new-password"><button class="pri" id="gl_ok">Salvar</button><div class="msg" id="gl_m"></div>`;
 d.querySelector("#gl_ok").onclick=async()=>{const v=d.querySelector("#gl_n").value;if(v.length<6)return;const {error}=await sb.auth.updateUser({password:v});
  if(error)d.querySelector("#gl_m").textContent=error.message;else d.remove()};
}
sb.auth.onAuthStateChange((ev,ses)=>{
 if(ev==="PASSWORD_RECOVERY"){telaNovaSenha();return}
 if(ses&&ses.user){if(uid&&uid!==ses.user.id){location.reload();return}
  uid=ses.user.id;email=ses.user.email||"";const g=document.getElementById("gl");if(g&&!g.classList.contains("lock")&&!g.querySelector("#gl_n"))g.remove();resolveAuth()}
 else if(ev==="SIGNED_OUT"){location.reload()}
});
sb.auth.getSession().then(({data})=>{if(!data.session)telaLogin();else{uid=uid||data.session.user.id;email=email||data.session.user.email||"";bloquear()}});

// ---------- Banco ----------
const cache={}, ouvintes={}; let carregado=false, filaEmit=new Set(), tEmit=null;
const snap=col=>({docs:Object.entries(cache[col]||{}).map(([id,d])=>({id,data:()=>d}))});
function emitir(col){filaEmit.add(col);clearTimeout(tEmit);tEmit=setTimeout(()=>{const f=[...filaEmit];filaEmit.clear();f.forEach(c=>(ouvintes[c]||[]).forEach(fn=>{try{fn(snap(c))}catch(e){console.error(e)}}))},30)}
async function carregar(){
 let de=0;const passo=1000;
 for(;;){const {data,error}=await sb.from("docs").select("col,id,data").range(de,de+passo-1);if(error)throw error;
  data.forEach(r=>{(cache[r.col]=cache[r.col]||{})[r.id]=r.data});if(data.length<passo)break;de+=passo}
 carregado=true;Object.keys(ouvintes).forEach(emitir);setTimeout(()=>{if(!document.getElementById("gl"))sugerirBio()},4200);
 sb.channel("docs-"+uid).on("postgres_changes",{event:"*",schema:"public",table:"docs",filter:"user_id=eq."+uid},p=>{
  const r=p.eventType==="DELETE"?p.old:p.new;if(!r||!r.col)return;
  if(p.eventType==="DELETE"){if(cache[r.col])delete cache[r.col][r.id]}else (cache[r.col]=cache[r.col]||{})[r.id]=r.data;emitir(r.col)}).subscribe();
}
const db={collection:col=>({
 onSnapshot(fn,err){(ouvintes[col]=ouvintes[col]||[]).push(fn);if(carregado)emitir(col);return()=>{ouvintes[col]=ouvintes[col].filter(x=>x!==fn)}},
 doc:id=>({
  async set(obj){const {error}=await sb.from("docs").upsert({user_id:uid,col,id,data:obj,updated_at:new Date().toISOString()},{onConflict:"user_id,col,id"});if(error)throw error;(cache[col]=cache[col]||{})[id]=obj;emitir(col)},
  async delete(){const {error}=await sb.from("docs").delete().eq("col",col).eq("id",id);if(error)throw error;if(cache[col])delete cache[col][id];emitir(col)}
 })})};

// ---------- Fotos ----------
const urls={}, pedindo={};
const VAZIO="data:image/gif;base64,R0lGODlhAQABAAAAACw=";
window.growBlobSrc=id=>{if(urls[id])return urls[id];if(!pedindo[id]){pedindo[id]=sb.storage.from("fotos").download(id).then(({data,error})=>{if(error||!data)return;urls[id]=URL.createObjectURL(data);
  document.querySelectorAll('img[data-fid]').forEach(im=>{if(im.dataset.fid===id)im.src=urls[id]})})}return VAZIO};
const assets={
 async upload(blob){const id=uid+"/"+(crypto.randomUUID?crypto.randomUUID():Date.now()+"-"+Math.random().toString(36).slice(2))+".jpg";
  const {error}=await sb.storage.from("fotos").upload(id,blob,{contentType:blob.type||"image/jpeg",upsert:false});if(error)throw error;urls[id]=URL.createObjectURL(blob);return {id}},
 async delete(id){await sb.storage.from("fotos").remove([id]);delete urls[id]}
};

// ---------- Conta, backup e importação ----------
const bt=(acao,txt)=>`<button class="btn" data-grow-acao="${acao}" style="min-height:44px;background:#262626;width:100%">${txt}</button>`;
window.growConta=()=>{const bio=bioId();return `<div class="card"><h2>Conta</h2><p class="mut sm" style="margin:0">Conectado como <b>${String(email).replace(/[<>&"]/g,"")}</b>. Seus dados ficam só na sua conta.</p><div style="margin-top:12px">${bt("sair","Sair da conta")}</div></div>
 <div class="card"><h3>Bloqueio por digital</h3><p class="mut sm" style="margin:0 0 12px">${bio?"<b>Ativado neste aparelho.</b> O app pede a digital (ou o desbloqueio de tela) sempre que você abrir o app ou voltar a ele depois de 20 segundos fora.":"Peça a digital, o rosto ou o PIN do celular toda vez que abrir o app. Fica salvo só neste aparelho."}</p>${bt(bio?"bio-off":"bio-on",bio?"Desativar bloqueio":"Ativar bloqueio por digital")}</div>
 <div class="card"><h3>Backup</h3><p class="mut sm" style="margin:0 0 12px">Baixe uma cópia dos seus dados ou importe um backup.</p><div style="display:grid;grid-template-columns:1fr 1fr;gap:8px">${bt("exportar","Baixar backup")}${bt("importar","Importar backup")}</div></div>`};
// ---------- Bloqueio por biometria (WebAuthn, local) ----------
const b64=buf=>btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/,"");
const unb64=s=>Uint8Array.from(atob(s.replace(/-/g,"+").replace(/_/g,"/")),c=>c.charCodeAt(0));
const rnd=()=>crypto.getRandomValues(new Uint8Array(32));
function bioId(){try{return uid&&localStorage.getItem("grow_bio_"+uid)}catch(e){return null}}
async function bioAtivar(){
 if(!window.PublicKeyCredential||!(await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable().catch(()=>false)))return alerta("Este aparelho ou navegador não tem biometria disponível.");
 try{const c=await navigator.credentials.create({publicKey:{challenge:rnd(),rp:{name:"Grow Easy",id:location.hostname},user:{id:new TextEncoder().encode(uid),name:email||"grow",displayName:email||"Grow"},
  pubKeyCredParams:[{type:"public-key",alg:-7},{type:"public-key",alg:-257}],authenticatorSelection:{authenticatorAttachment:"platform",userVerification:"required",residentKey:"discouraged"},timeout:60000,attestation:"none"}});
  localStorage.setItem("grow_bio_"+uid,b64(c.rawId));alerta("Bloqueio por digital ativado.");redesenhar()}
 catch(e){alerta("Não foi ativado: "+(e.name==="NotAllowedError"?"cancelado.":e.message))}}
let travado=false,saiu=0;
function bloquear(){if(travado||!bioId())return;travado=true;
 if(!document.body){document.addEventListener("DOMContentLoaded",()=>{travado=false;bloquear()},{once:true});return}
 const st=document.getElementById("glcss")||Object.assign(document.createElement("style"),{id:"glcss",textContent:css});document.head.appendChild(st);
 window.fimSplash&&window.fimSplash();const d=document.createElement("div");d.id="gl";d.className="lock";
 d.innerHTML=`<div class="bx" style="text-align:center"><svg viewBox="0 0 24 24" width="64" height="64" fill="none" stroke="#4c9a43" stroke-width="1.6" stroke-linecap="round"><path d="M12 11v3M8.5 7.5a5 5 0 0 1 8.5 3.5c0 3-.5 5.5-1.5 8M7 11a5 5 0 0 1 .3-1.7M7 14c0 2-.4 3.8-1 5.3M12 17c0 1.5-.3 3-.8 4.3M15 14.5c0 2.2-.4 4.3-1 6M3.5 9A9 9 0 0 1 20 6.5M21 11c0 1.5-.1 3-.4 4.4"/></svg>
 <h1 style="margin-top:12px">Grow Easy</h1><p>Use a digital para abrir</p><button class="pri" id="gl_u">Desbloquear</button><button class="lk" id="gl_p">Entrar com e-mail e senha</button><div class="msg" id="gl_m"></div></div>`;
 document.body.appendChild(d);d.querySelector("#gl_u").onclick=desbloquear;d.querySelector("#gl_p").onclick=async()=>{try{localStorage.removeItem("grow_bio_"+uid)}catch(e){}await sb.auth.signOut()};
 setTimeout(desbloquear,300)}
let pedindoBio=false;
async function desbloquear(){if(pedindoBio)return;pedindoBio=true;const m=document.getElementById("gl_m");
 try{await navigator.credentials.get({publicKey:{challenge:rnd(),rpId:location.hostname,allowCredentials:[{type:"public-key",id:unb64(bioId()),transports:["internal"]}],userVerification:"required",timeout:60000}});
  travado=false;document.getElementById("gl")?.remove();saiu=0}
 catch(e){if(m)m.textContent=e.name==="NotAllowedError"?"Toque em Desbloquear para tentar de novo.":"Erro: "+e.message}
 finally{pedindoBio=false}}
let escolhendo=false;document.addEventListener("click",e=>{if(e.target.closest&&e.target.closest('input[type=file],[data-grow-acao=importar]'))escolhendo=true},true);
document.addEventListener("visibilitychange",()=>{if(document.hidden){saiu=Date.now();return}
 if(escolhendo){escolhendo=false;saiu=0;return}if(saiu&&Date.now()-saiu>20000)bloquear()});
function redesenhar(){document.querySelector('.mini button[data-sub="conta"]')?.click()}
window.growAcao=async a=>{
 if(a==="bio-on")return bioAtivar();
 if(a==="bio-off"){try{localStorage.removeItem("grow_bio_"+uid)}catch(e){}alerta("Bloqueio desativado.");return redesenhar()}
 if(a==="sair"){await sb.auth.signOut();return}
 if(a==="exportar"){const b=new Blob([JSON.stringify({app:"grow",versao:1,data:new Date().toISOString(),docs:cache},null,1)],{type:"application/json"});
  const l=document.createElement("a");l.href=URL.createObjectURL(b);l.download="grow-backup-"+new Date().toISOString().slice(0,10)+".json";document.body.appendChild(l);l.click();l.remove();return}
 if(a==="importar"){const i=document.createElement("input");i.type="file";i.accept="application/json,.json";i.onchange=async()=>{
  try{const j=JSON.parse(await i.files[0].text());const docs=j.docs||j;const linhas=[];
   Object.entries(docs).forEach(([col,o])=>Object.entries(o||{}).forEach(([id,d])=>linhas.push({user_id:uid,col,id,data:d,updated_at:new Date().toISOString()})));
   if(!linhas.length)return alerta("O arquivo não tem dados.");
   for(let k=0;k<linhas.length;k+=200){const {error}=await sb.from("docs").upsert(linhas.slice(k,k+200),{onConflict:"user_id,col,id"});if(error)throw error}
   linhas.forEach(r=>{(cache[r.col]=cache[r.col]||{})[r.id]=r.data;emitir(r.col)});alerta(linhas.length+" registros importados.")}
  catch(e){alerta("Não consegui importar: "+(e.message||e))}};i.click()}
};
function alerta(t){const d=document.createElement("div");d.className="toast";d.textContent=t;d.style.cssText="position:fixed;left:50%;bottom:110px;transform:translateX(-50%);background:#fff;color:#000;padding:10px 16px;border-radius:20px;z-index:300;font-weight:600";document.body.appendChild(d);setTimeout(()=>d.remove(),3500)}


// ---------- Sugestão de ativar a digital ----------
async function sugerirBio(){try{
 if(!uid||bioId()||document.getElementById("gbs"))return;
 const k="grow_bio_sug_"+uid;const v=localStorage.getItem(k);if(v==="nunca")return;if(v&&Date.now()<+v)return;
 if(!window.PublicKeyCredential||!(await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable().catch(()=>false)))return;
 const st=document.createElement("style");st.textContent=`#gbs{position:fixed;left:12px;right:12px;bottom:calc(96px + env(safe-area-inset-bottom));z-index:150;background:linear-gradient(180deg,#14200f,#121212 70%);border-radius:20px;padding:16px;box-shadow:inset 0 0 0 1px #6bc75c44,0 16px 40px #000d;color:#fff;font-family:Inter,system-ui,sans-serif;animation:gbsIn .3s ease}@keyframes gbsIn{from{opacity:0;transform:translateY(16px)}to{opacity:1;transform:none}}#gbs .t{display:flex;gap:12px;align-items:center}#gbs svg{flex:none;width:34px;height:34px;color:#6bc75c}#gbs b{display:block;font-size:16px}#gbs p{margin:2px 0 0;font-size:13px;color:#bbb}#gbs .bt{display:flex;gap:8px;margin-top:12px}#gbs button{flex:1;min-height:42px;border:0;border-radius:12px;font:600 14px Inter,system-ui,sans-serif;cursor:pointer}#gbs .a{background:linear-gradient(180deg,#5fb553,#3d8a35);color:#fff}#gbs .n{background:#262626;color:#ddd}#gbs .x{display:block;margin:10px auto 0;background:none;color:#888;font-size:12px;min-height:auto;flex:none}`;document.head.appendChild(st);
 const d=document.createElement("div");d.id="gbs";d.setAttribute("role","dialog");d.setAttribute("aria-label","Proteger o app com digital");
 d.innerHTML=`<div class="t"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M12 11v3M8.5 7.5a5 5 0 0 1 8.5 3.5c0 3-.5 5.5-1.5 8M7 11a5 5 0 0 1 .3-1.7M7 14c0 2-.4 3.8-1 5.3M12 17c0 1.5-.3 3-.8 4.3M15 14.5c0 2.2-.4 4.3-1 6M3.5 9A9 9 0 0 1 20 6.5M21 11c0 1.5-.1 3-.4 4.4"/></svg><div><b>Proteger com a digital?</b><p>O app pede a sua digital ao abrir, para ninguém ver seu cultivo.</p></div></div><div class="bt"><button class="n" id="gbs_n">Agora não</button><button class="a" id="gbs_a">Ativar</button></div><button class="x" id="gbs_x">Não perguntar mais</button>`;
 document.body.appendChild(d);
 const fecha=()=>{d.style.transition="opacity .2s";d.style.opacity="0";setTimeout(()=>d.remove(),200)};
 d.querySelector("#gbs_a").onclick=async()=>{fecha();await bioAtivar()};
 d.querySelector("#gbs_n").onclick=()=>{localStorage.setItem(k,String(Date.now()+3*86400000));fecha()};
 d.querySelector("#gbs_x").onclick=()=>{localStorage.setItem(k,"nunca");fecha()};
}catch(e){}}
// ---------- Ponte que o app usa ----------
window.claude={use:async k=>{await authOk;if(k==="db"){await carregar();return db}if(k==="assets")return assets;return null}};
})();
