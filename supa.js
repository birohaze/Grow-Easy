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
 const st=document.createElement("style");st.textContent=css;document.head.appendChild(st);
 const d=document.createElement("div");d.id="gl";
 d.innerHTML=`<form class="bx" autocomplete="on"><h1>Grow</h1><p>Caderno de cultivo em solo vivo</p>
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
  uid=ses.user.id;email=ses.user.email||"";const g=document.getElementById("gl");if(g&&!g.querySelector("#gl_n"))g.remove();resolveAuth()}
 else if(ev==="SIGNED_OUT"){location.reload()}
});
sb.auth.getSession().then(({data})=>{if(!data.session)telaLogin()});

// ---------- Banco ----------
const cache={}, ouvintes={}; let carregado=false, filaEmit=new Set(), tEmit=null;
const snap=col=>({docs:Object.entries(cache[col]||{}).map(([id,d])=>({id,data:()=>d}))});
function emitir(col){filaEmit.add(col);clearTimeout(tEmit);tEmit=setTimeout(()=>{const f=[...filaEmit];filaEmit.clear();f.forEach(c=>(ouvintes[c]||[]).forEach(fn=>{try{fn(snap(c))}catch(e){console.error(e)}}))},30)}
async function carregar(){
 let de=0;const passo=1000;
 for(;;){const {data,error}=await sb.from("docs").select("col,id,data").range(de,de+passo-1);if(error)throw error;
  data.forEach(r=>{(cache[r.col]=cache[r.col]||{})[r.id]=r.data});if(data.length<passo)break;de+=passo}
 carregado=true;Object.keys(ouvintes).forEach(emitir);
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
window.growConta=()=>`<div class="card"><h2>Conta</h2><p class="mut sm" style="margin:0">Conectado como <b>${String(email).replace(/[<>&"]/g,"")}</b>. Seus dados ficam só na sua conta.</p>
 <div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:8px;margin-top:12px"><button class="btn" data-grow-acao="exportar" style="min-height:42px;background:#262626;padding:0 6px">Baixar backup</button><button class="btn" data-grow-acao="importar" style="min-height:42px;background:#262626;padding:0 6px">Importar backup</button><button class="btn" data-grow-acao="sair" style="min-height:42px;background:#262626;padding:0 6px">Sair</button></div></div>`;
window.growAcao=async a=>{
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

// ---------- Ponte que o app usa ----------
window.claude={use:async k=>{await authOk;if(k==="db"){await carregar();return db}if(k==="assets")return assets;return null}};
})();
