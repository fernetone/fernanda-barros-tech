// First-party consent controller. Google code is never loaded before opt-in.
export const MEASUREMENT_ID='G-TFD6FVT33L';
export const CONSENT_KEY='fb.analytics-consent.v1';
const TTL=180*24*60*60*1000;
const DENIED={analytics_storage:'denied',ad_storage:'denied',ad_user_data:'denied',ad_personalization:'denied'};
const EVENTS=new Set(['view_solution','select_service','form_start','generate_lead','click_whatsapp','click_contact']);
const SOLUTIONS=new Set(['web','seo','search-console','ads','analytics','automation','dashboards','rag','sql','integrations','ocr','design','systems','commerce','crm','reports']);
const SLUGS={'criacao-de-sites':'web','seo':'seo','search-console':'search-console','trafego-pago':'ads','analytics':'analytics','automacao':'automation','dashboards':'dashboards','inteligencia-artificial':'rag','gestao-de-dados':'sql','integracao-de-sistemas':'integrations','processamento-de-documentos':'ocr','identidade-visual':'design','sistemas':'systems','lojas-virtuais':'commerce','gestao-comercial':'crm','planilhas-e-relatorios':'reports'};
const VIEWS={inicio:'',projetos:'#projetos',sobre:'#sobre',contato:'#contato',servicos:'#projetos',automacoes:'#projetos',objetivos:'#projetos',conversa:'#contato','estudio-intro':'#sobre'};
const DISABLE='ga-disable-'+MEASUREMENT_ID;
export function createConsentController(win,doc,now=()=>Date.now()){
  let started=false,choice=null,lastPage='';
  win[DISABLE]=true;
  const read=()=>{
    try{
      const saved=JSON.parse(win.localStorage.getItem(CONSENT_KEY));
      return ['accepted','rejected'].includes(saved?.choice)&&Number.isFinite(saved.expires)&&saved.expires>now()?saved.choice:null;
    }catch{return null;}
  };
  const write=value=>{
    try{win.localStorage.setItem(CONSENT_KEY,JSON.stringify({choice:value,recordedAt:now(),expires:now()+TTL}));}catch{/* Storage unavailable: choice applies to this page only. */}
  };
  const pageLocation=()=>{
    let url=new URL(win.location.origin+win.location.pathname);
    const canonical=doc.querySelector('link[rel="canonical"]')?.href;
    try{const candidate=new URL(canonical);if(candidate.origin===url.origin)url=new URL(candidate.origin+candidate.pathname);}catch{}
    if(url.pathname==='/'){const hash=win.location.hash.slice(1);url.hash=Object.hasOwn(VIEWS,hash)?VIEWS[hash]:'';}
    return url.href;
  };
  const referrer=()=>{
    try{return new URL(doc.referrer).origin+'/';}catch{return '';}
  };
  function send(event,solution=''){
    if(choice!=='accepted'||!started||!EVENTS.has(event))return false;
    const values={send_to:MEASUREMENT_ID,page_location:pageLocation(),page_referrer:referrer()};
    if(SOLUTIONS.has(solution))values.solution_id=solution;
    win.gtag('event',event,values);
    return true;
  }
  function page(){
    if(choice!=='accepted'||!started)return;
    const location=pageLocation();
    if(lastPage===location)return;
    lastPage=location;
    win.gtag('event','page_view',{send_to:MEASUREMENT_ID,page_location:location,page_referrer:referrer(),page_title:doc.title});
    const slug=new URL(location).pathname.match(/^\/servicos\/([^/]+)\/$/)?.[1];
    if(slug&&SLUGS[slug])send('view_solution',SLUGS[slug]);
  }
  function start(){
    if(started)return;
    started=true;win[DISABLE]=false;
    win.dataLayer=win.dataLayer||[];
    win.gtag=function(){win.dataLayer.push(arguments);};
    win.gtag('consent','default',{...DENIED});
    win.gtag('consent','update',{...DENIED,analytics_storage:'granted'});
    win.gtag('set','ads_data_redaction',true);
    win.gtag('js',new Date(now()));
    win.gtag('config',MEASUREMENT_ID,{send_page_view:false,allow_google_signals:false,allow_ad_personalization_signals:false,cookie_expires:TTL/1000,cookie_update:false,page_location:pageLocation(),page_referrer:referrer()});
    const tag=doc.createElement('script');tag.async=true;tag.src='https://www.googletagmanager.com/gtag/js?id='+MEASUREMENT_ID;
    doc.head.append(tag);
    page();
  }
  function clearAnalyticsCookies(){
    // The tag uses first-party cookies on this domain; leave essential cookies untouched.
    const host=win.location.hostname;
    for(const raw of doc.cookie.split(';')){
      const name=raw.trim().split('=')[0];
      if(!/^_ga(?:_[A-Za-z0-9_]+)?$/.test(name))continue;
      for(const domain of ['',host,'.'+host,'fernandabarros.tech','.fernandabarros.tech']){
        doc.cookie=name+'=; Max-Age=0; path=/; SameSite=Lax'+(win.location.protocol==='https:'?'; Secure':'')+(domain?'; domain='+domain:'');
      }
    }
  }
  function choose(value,{persist=true}={}){
    if(!['accepted','rejected'].includes(value))return;
    if(persist)write(value);
    choice=value;
    if(value==='accepted'){start();return;}
    win[DISABLE]=true;
    clearAnalyticsCookies();
    // Reload to unload the already-executing third-party tag; no denied-state pings.
    if(started)win.location.reload();
  }
  function init(){
    const saved=read();
    if(saved)choose(saved,{persist:false});
    return choice;
  }
  function sync(){
    const saved=read();
    if(saved===choice)return choice;
    if(saved)choose(saved,{persist:false});
    else if(started){choice=null;win[DISABLE]=true;clearAnalyticsCookies();win.location.reload();}
    else choice=null;
    return choice;
  }
  return {init,choose,sync,track:send,page,get choice(){return choice;},get started(){return started;}};
}

function mount(win,doc){
  const controller=createConsentController(win,doc);
  win.fbAnalytics=Object.freeze({track:controller.track,page:controller.page});
  const launcher=doc.createElement('button');
  launcher.type='button';launcher.className='fb-cookie-launcher';launcher.textContent='Cookies';
  launcher.setAttribute('aria-expanded','false');launcher.setAttribute('aria-controls','fb-cookie-panel');
  launcher.hidden=true;
  const panel=doc.createElement('section');
  panel.id='fb-cookie-panel';panel.className='fb-cookie-panel';panel.hidden=true;
  panel.setAttribute('aria-labelledby','fb-cookie-title');panel.setAttribute('role','region');
  panel.innerHTML='<h2 id="fb-cookie-title">Privacidade e cookies</h2><p>Utilizamos recursos essenciais para o funcionamento do site. Com sua autorização, também usamos o Google Analytics para entender a navegação e melhorar nossos serviços.</p><p>Você pode aceitar ou recusar a análise. Nenhum dado de formulário é enviado ao Analytics. <a href="/privacidade.html">Política de privacidade</a>.</p><p class="fb-cookie-current" aria-live="polite"></p><div class="fb-cookie-actions"><button type="button" data-cookie-choice="rejected">Recusar opcionais</button><button type="button" data-cookie-choice="accepted">Aceitar análise</button></div><button type="button" class="fb-cookie-close">Fechar preferências</button>';
  doc.body.append(launcher,panel);
  const current=panel.querySelector('.fb-cookie-current'),close=panel.querySelector('.fb-cookie-close');
  function render(open){
    panel.hidden=!open;launcher.hidden=open;launcher.setAttribute('aria-expanded',String(open));
    const selected=controller.choice;
    current.textContent=selected==='accepted'?'Análise autorizada. Ao revogar, a página será recarregada.':selected==='rejected'?'Análise desativada.':'Preferências ainda não definidas.';
    close.hidden=!selected;
  }
  launcher.addEventListener('click',()=>{render(true);panel.querySelector('[data-cookie-choice]').focus();});
  close.addEventListener('click',()=>{render(false);launcher.focus();});
  panel.addEventListener('click',event=>{
    const choice=event.target.closest('[data-cookie-choice]')?.dataset.cookieChoice;
    if(!choice)return;
    controller.choose(choice);render(false);launcher.focus();
  });
  doc.addEventListener('click',event=>{
    const element=event.target.closest('a');
    if(!element)return;
    if(element.matches('a[href^="https://wa.me/"]'))controller.track('click_whatsapp');
    if(element.matches('a[href="/#contato"]'))controller.track('click_contact');
  });
  win.addEventListener('storage',event=>{if(event.key===CONSENT_KEY||event.key===null){controller.sync();render(!controller.choice);}});
  // BFCache can restore an older page after consent was revoked elsewhere.
  win.addEventListener('pageshow',event=>{if(event.persisted){controller.sync();render(!controller.choice);}});
  controller.init();render(!controller.choice);
}
// Do not collect development or Workers preview traffic in the production property.
if(typeof window!=='undefined'&&typeof document!=='undefined'&&window.location.hostname==='fernandabarros.tech')mount(window,document);
