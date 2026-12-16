const SERVICES = new Set(["Ainda não sei qual solução preciso", "Análise de desempenho digital", "Automação de processos", "Campanhas e aquisição de clientes", "Comércio eletrônico", "Criação de sites", "Dados & automação", "Dashboards & inteligência de dados", "Dashboards e análise de dados", "Desenvolvimento web personalizado", "Design & branding", "Gestão comercial", "Gestão e estruturação de dados", "Identidade visual", "Identidade visual & branding", "Integração de sistemas", "Inteligência artificial", "Inteligência artificial aplicada", "Marketing & performance", "Marketing e performance", "Monitoramento de visibilidade no Google", "Outro projeto", "Planilhas e relatórios inteligentes", "Posicionamento em mecanismos de busca (SEO)", "Processamento de documentos", "Processamento inteligente de documentos", "SEO e presença no Google", "Sistemas personalizados", "Web & desenvolvimento"]);
const EVENTS = new Set(["click_whatsapp", "form_start", "generate_lead", "select_service", "view_solution"]);
const SOLUTION_IDS = new Set(["", "ads", "analytics", "automation", "commerce", "crm", "dashboards", "design", "integrations", "ocr", "rag", "reports", "search-console", "seo", "sql", "systems", "web"]);
const STATUSES = ["Novo", "Em atendimento", "Proposta enviada", "Contratado", "Encerrado"];

const encoder = new TextEncoder();
const security = {'X-Content-Type-Options':'nosniff','X-Frame-Options':'DENY','Referrer-Policy':'no-referrer'};
const adminCSP = "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'";
const noStore = {...security,'Cache-Control':'no-store','X-Robots-Tag':'noindex, nofollow'};
const json = (status, data, extra={}) => new Response(JSON.stringify(data),{status,headers:{...noStore,'Content-Type':'application/json; charset=utf-8',...extra}});
const page = (status, body, extra={}) => new Response(body,{status,headers:{...noStore,'Content-Type':'text/html; charset=utf-8','Content-Security-Policy':adminCSP,...extra}});
const err = (status,message,extra) => json(status,{error:message},extra);
const invalid = () => err(400,'Revise os campos e a autorização de contato.');
const escapeHTML = value => String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const utc = () => new Date().toISOString();
const metric = (db,event,solution='',day=utc().slice(0,10)) => db.prepare('INSERT INTO metrics(day,event,solution,total) VALUES (?,?,?,1) ON CONFLICT(day,event,solution) DO UPDATE SET total=total+1').bind(day,event,solution);
const sameOrigin = (request,required=false) => {
 const origin=request.headers.get('Origin');
 return origin ? origin===new URL(request.url).origin : !required && request.headers.get('Sec-Fetch-Site')!=='cross-site';
};
const contentType = request => (request.headers.get('Content-Type')||'').split(';')[0].trim().toLowerCase();
async function boundedText(request,max){
 const declared=request.headers.get('Content-Length');
 if(declared!==null && (!/^\d+$/.test(declared)||Number(declared)<1||Number(declared)>max)) throw new RangeError('size');
 if(!request.body)throw new RangeError('size');
 const reader=request.body.getReader();let total=0;const chunks=[];
 try{for(;;){const {done,value}=await reader.read();if(done)break;total+=value.byteLength;if(total>max){await reader.cancel();throw new RangeError('size')}chunks.push(value)}}finally{reader.releaseLock()}
 if(total===0)throw new RangeError('size');
 const buffer=new Uint8Array(total);let offset=0;for(const chunk of chunks){buffer.set(chunk,offset);offset+=chunk.byteLength}
 return new TextDecoder('utf-8',{fatal:true}).decode(buffer);
}
async function limited(request,binding,scope){
 if(!binding)throw new Error('Missing rate limit binding');
 // Cloudflare overwrites this header on incoming public requests.
 const ip=request.headers.get('CF-Connecting-IP')||'unknown';
 return !(await binding.limit({key:'fernanda-barros:'+scope+':'+ip})).success;
}
// The destination is server-controlled; form input cannot select recipients.
const NOTIFY_TO = 'fernandabarrostech@gmail.com';
async function notifyLead(env,id,date,{name,email,service,message}){
 let notification='pendente';
 if(env.LEAD_EMAIL){
  try{
   await env.LEAD_EMAIL.send({
    from:{email:'notificacoes@fernandabarros.tech',name:'Fernanda Barros — Site'},
    to:NOTIFY_TO,
    replyTo:email,
    subject:'Novo contato pelo site — #'+id,
    text:['Novo contato pelo site fernandabarros.tech','', 'Nome: '+name,'E-mail: '+email,'Serviço: '+service,'Recebido em: '+date,'','Mensagem enviada:',message,'','Painel: https://fernandabarros.tech/admin'].join('\n'),
    html:'<h1>Novo contato pelo site</h1><p><strong>Nome:</strong> '+escapeHTML(name)+'</p><p><strong>E-mail:</strong> '+escapeHTML(email)+'</p><p><strong>Serviço:</strong> '+escapeHTML(service)+'</p><p><strong>Recebido em:</strong> '+escapeHTML(date)+'</p><h2>Mensagem enviada</h2><div style="white-space:pre-wrap">'+escapeHTML(message)+'</div><p><a href="https://fernandabarros.tech/admin">Abrir painel de contatos</a></p>'
   });
   // Accepted by the provider; this is not a delivery/read receipt.
   notification='aceita pelo serviço de e-mail';
  }catch{notification='falha no envio';console.warn('Falha na notificação de contato. Consulte o painel.');}
 }
 try{await env.DB.prepare('UPDATE leads SET notification=? WHERE id=?').bind(notification,id).run();}
 catch{console.warn('Não foi possível atualizar o status da notificação.');}
}
async function api(request,env,path,ctx){
 if(request.method!=='POST')return err(405,'Método indisponível.',{'Allow':'POST'});
 if(!sameOrigin(request))return err(403,'Origem não autorizada.');
 if(contentType(request)!=='application/json')return err(415,'Formato inválido.');
 if(await limited(request,path==='/api/contato'?env.CONTACT_LIMIT:env.METRIC_LIMIT,path))return err(429,'Muitas solicitações. Aguarde um minuto e tente novamente.',{'Retry-After':'60'});
 let p;
 try{p=JSON.parse(await boundedText(request,16384));if(!p||typeof p!=='object'||Array.isArray(p))return invalid()}catch(e){return e instanceof RangeError?err(413,'Solicitação muito grande ou vazia.'):invalid()}
 if(path==='/api/metric'){
  const event=p.event,solution=p.solution??'';
  if(typeof event!=='string'||typeof solution!=='string'||!EVENTS.has(event)||event==='generate_lead'||!SOLUTION_IDS.has(solution))return invalid();
  await metric(env.DB,event,solution).run();return json(200,{ok:true});
 }
 if(p.website)return invalid();
 const limits={name:100,email:160,service:80,message:2000};
 const fields={};
 for(const [field,max] of Object.entries(limits)){if(typeof p[field]!=='string')return invalid();const v=p[field].trim();if(!v||Array.from(v).length>max)return invalid();fields[field]=v}
 const {name,email,service,message}=fields;
 if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||!SERVICES.has(service)||p.consent!==true)return invalid();
 const date=utc();
 // D1 batch is a single transaction: do not acknowledge a partial write.
 const [inserted]=await env.DB.batch([env.DB.prepare('INSERT INTO leads(created_at,name,email,service,message,consent) VALUES (?,?,?,?,?,1)').bind(date,name,email,service,message),metric(env.DB,'generate_lead','',date.slice(0,10))]);
 const notification=notifyLead(env,Number(inserted.meta.last_row_id),date,fields);
 if(ctx?.waitUntil)ctx.waitUntil(notification);else await notification;
 return json(201,{ok:true});
}
async function safeEqual(a,b){
 const [x,y]=await Promise.all([a,b].map(v=>crypto.subtle.digest('SHA-256',encoder.encode(v))));
 const p=new Uint8Array(x),q=new Uint8Array(y);let diff=0;for(let i=0;i<p.length;i++)diff|=p[i]^q[i];return diff===0;
}
const b64 = s => btoa(String.fromCharCode(...encoder.encode(s)));
async function csrfToken(password,origin){
 const key=await crypto.subtle.importKey('raw',encoder.encode(password),{name:'HMAC',hash:'SHA-256'},false,['sign']);
 return Array.from(new Uint8Array(await crypto.subtle.sign('HMAC',key,encoder.encode('fernanda-barros-status:'+origin))),b=>b.toString(16).padStart(2,'0')).join('');
}
async function admin(request,env,path){
 const password=env.ADMIN_PASSWORD;
 if(typeof password!=='string'||password.length<32)return page(503,'Painel desativado.');
 const expected='Basic '+b64('admin:'+password);
 if(!await safeEqual(request.headers.get('Authorization')||'',expected)){
  if(await limited(request,env.ADMIN_LIMIT,'admin'))return page(429,'Aguarde.',{'Retry-After':'60'});
  return page(401,'Autenticação necessária.',{'WWW-Authenticate':'Basic realm="Leads", charset="UTF-8"'});
 }
 const token=await csrfToken(password,new URL(request.url).origin);
 if(path==='/admin/status'&&request.method==='POST'){
  if(!sameOrigin(request,true))return page(403,'Origem inválida.');
  if(contentType(request)!=='application/x-www-form-urlencoded')return page(415,'Formato inválido.');
  let data;try{data=new URLSearchParams(await boundedText(request,4096))}catch(e){return page(e instanceof RangeError?413:400,'Dados inválidos.')}
  if(!await safeEqual(data.get('csrf')||'',token))return page(403,'Token inválido.');
  const id=Number(data.get('id')),status=data.get('status');
  if(!Number.isSafeInteger(id)||id<1||!STATUSES.includes(status))return page(400,'Dados inválidos.');
  await env.DB.prepare('UPDATE leads SET status=? WHERE id=?').bind(status,id).run();
  return page(303,'Salvo.',{'Location':'/admin'});
 }
 if(path!=='/admin'&&path!=='/admin/')return page(404,'Não encontrado.');
 if(request.method!=='GET')return page(405,'Método indisponível.',{'Allow':'GET'});
 const [leads,metrics]=await env.DB.batch([env.DB.prepare('SELECT id,created_at,name,email,service,message,status,notification FROM leads ORDER BY id DESC LIMIT 500'),env.DB.prepare('SELECT event,solution,SUM(total) AS total FROM metrics GROUP BY event,solution ORDER BY event,solution')]);
 const e=escapeHTML;
 const rows=leads.results.map(r=>'<article><h2>#'+e(r.id)+' · '+e(r.name)+'</h2><p>'+e(r.created_at)+' · '+e(r.service)+' · '+e(r.email)+'</p><p class="message">'+e(r.message)+'</p><p>Notificação: '+e(r.notification)+'</p><form method="post" action="/admin/status"><input type="hidden" name="csrf" value="'+token+'"><input type="hidden" name="id" value="'+e(r.id)+'"><label>Status <select name="status">'+STATUSES.map(s=>'<option'+(r.status===s?' selected':'')+'>'+e(s)+'</option>').join('')+'</select></label> <button>Salvar</button></form></article>').join('');
 const counters=metrics.results.map(r=>'<tr><td>'+e(r.event)+'</td><td>'+e(r.solution||'—')+'</td><td>'+e(r.total)+'</td></tr>').join('');
 return page(200,'<!doctype html><html lang="pt-BR"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Oportunidades comerciais</title><style>body{background:#153c3b;color:#f3f0e7;font:16px/1.5 Arial;margin:0;padding:28px}main{max-width:1000px;margin:auto}article,table{border:1px solid #52706c;border-radius:12px;padding:18px;margin:14px 0;width:100%;box-sizing:border-box}td,th{text-align:left;padding:8px;overflow-wrap:anywhere}button,select{padding:8px;font:inherit}.message{white-space:pre-wrap;overflow-wrap:anywhere}h2{font-size:20px}</style><main><h1>Oportunidades comerciais</h1><p>Registros recentes (até 500). Acesso restrito.</p>'+(rows||'<p>Nenhuma solicitação registrada.</p>')+'<h2>Indicadores agregados</h2><table><tr><th>Evento</th><th>Solução</th><th>Total</th></tr>'+counters+'</table></main></html>');
}
export default {
 async fetch(request,env,ctx){
  const path=new URL(request.url).pathname;
  try{
   if(path==='/health'){
    if(request.method!=='GET')return err(405,'Método indisponível.',{'Allow':'GET'});
    await env.DB.batch([env.DB.prepare('SELECT id FROM leads LIMIT 0'),env.DB.prepare('SELECT total FROM metrics LIMIT 0')]);
    return json(200,{status:'ok'});
   }
   if(path==='/api/contato'||path==='/api/metric')return await api(request,env,path,ctx);
   if(path==='/api'||path.startsWith('/api/'))return err(404,'Não encontrado.');
   if(path==='/admin'||path.startsWith('/admin/'))return await admin(request,env,path);
   if(request.method!=='GET'&&request.method!=='HEAD')return err(405,'Método indisponível.',{'Allow':'GET, HEAD'});
   return env.ASSETS.fetch(request);
  }catch{ return err(503,'Serviço temporariamente indisponível. Tente novamente.'); }
 }
};
