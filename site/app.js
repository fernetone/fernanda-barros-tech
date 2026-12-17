import { projects } from './projects.js?v=catalog16-20261213';

const $ = selector => document.querySelector(selector);
const $$ = selector => [...document.querySelectorAll(selector)];
const state = { view:'inicio', homeMode:'rings', worksMode:'grid', filter:'all', paused:matchMedia('(prefers-reduced-motion: reduce)').matches };
const switcher=$('#view-switch'), dialog=$('#case-dialog'), menu=$('#mobile-menu');
let scene, opener, openingCase=false, selectedService='', closingCase=false, lastHash=null;
const visibleProjects=()=>projects.filter(p=>state.filter==='all'||p.category===state.filter);

function projectButton(project, showCover=false) {
  const button=document.createElement('button');
  button.type='button';button.dataset.case=project.id;
  button.setAttribute('aria-label','Conhecer '+project.title);
  if(showCover){const img=document.createElement('img');img.src=project.cover;img.alt='';img.width=720;img.height=978;img.loading='lazy';button.append(img);}
  const text=document.createElement('span');text.textContent=project.title;button.append(text);
  button.addEventListener('click',()=>openCase(project.id,button));
  return button;
}
$('#home-projects').replaceChildren(...projects.map(p=>projectButton(p,true)));

function renderWorks() {
  const list=visibleProjects();
  $('#works-projects').replaceChildren(...list.map(p=>projectButton(p,true)));
  $('#works-list-titles').replaceChildren(...list.map((p,i)=>{
    const button=projectButton(p);
    const summary=document.createElement('small');summary.textContent=p.text;button.append(summary);
    const arrow=document.createElement('span');arrow.className='list-arrow';arrow.setAttribute('aria-hidden','true');arrow.textContent='↗';button.append(arrow);
    button.classList.toggle('is-current',i===0);
    const preview=()=>{ $$('#works-list-titles button').forEach(b=>b.classList.toggle('is-current',b===button));$('#list-preview').src=p.cover; };
    button.addEventListener('pointerenter',preview);button.addEventListener('focus',preview);
    return button;
  }));
  $('#list-preview').src=list[0].cover;
  $('#filter-count').textContent=String(list.length).padStart(2,'0');
  scene?.setFilter(state.filter);
}
renderWorks();

function closeFilter(){ $('#filter-options').hidden=true;$('#filter-toggle').setAttribute('aria-expanded','false'); }
function setMenu(open,restore=false){
  menu.hidden=!open;document.body.classList.toggle('menu-open',open);
  $('.menu-button').setAttribute('aria-expanded',String(open));
  $('.menu-word').textContent=open?'Fechar':'Menu';$('.menu-mark').textContent=open?'×':'●';
  $('#conteudo').inert=open;switcher.inert=open;$('.brand').inert=open;
  scene?.setOverlay(open);
  if(open)requestAnimationFrame(()=>menu.querySelector('[aria-current="page"]')?.focus());
  else if(restore)$('.menu-button').focus();
}
$('.menu-button').addEventListener('click',()=>setMenu(menu.hidden,true));
menu.querySelectorAll('a').forEach(a=>a.addEventListener('click',()=>setMenu(false)));
document.addEventListener('keydown',event=>{
  if(event.key==='Escape'){
    if(dialog.open){event.preventDefault();requestClose();return;}
    if(!menu.hidden){event.preventDefault();setMenu(false,true);}
    else if(!$('#filter-options').hidden){closeFilter();$('#filter-toggle').focus();}
  }
  if(event.key==='Tab'&&!menu.hidden){
    const controls=[$('.menu-button'),...menu.querySelectorAll('a')],first=controls[0],last=controls.at(-1);
    if(event.shiftKey&&document.activeElement===first){event.preventDefault();last.focus();}
    else if(!event.shiftKey&&document.activeElement===last){event.preventDefault();first.focus();}
  }
});

function updateSwitcher(){
  const home=state.view==='inicio',mode=home?state.homeMode:state.worksMode;
  const values=['grid','list'];
  const labels=['Grade','Lista'];
  const fallback=document.body.classList.contains('scene-unavailable');
  const goals=state.view==='projetos'&&location.hash==='#objetivos';
  $('#objetivos').hidden=!goals;$('.needs-entry').hidden=goals;$('.filter-wrap').hidden=goals;
  document.body.classList.toggle('goals-open',goals);
  switcher.hidden=goals||fallback||state.view!=='projetos';
  switcher.setAttribute('aria-label','Visualização das soluções');
  switcher.querySelectorAll('button').forEach((button,i)=>{
    button.dataset.layout=values[i];button.textContent=labels[i];button.setAttribute('aria-pressed',String(state.worksMode===values[i]));
  });
  switcher.dataset.second=String(state.worksMode===values[1]);
  document.body.dataset.mode=state.homeMode;document.body.dataset.worksMode=state.worksMode;
  const listMode=state.worksMode==='list'||fallback;
  $('#works-list').hidden=goals||!listMode;
  $('#works-projects').inert=goals||listMode;$('#works-projects').hidden=goals||listMode;
  $('#gallery-hint').hidden=goals||fallback||!(home||state.view==='projetos'&&!listMode);
  scene?.setLayout(mode);
}
switcher.querySelectorAll('button').forEach(button=>button.addEventListener('click',()=>{
  if(state.view!=='projetos'||!['grid','list'].includes(button.dataset.layout))return;
  state.worksMode=button.dataset.layout;
  updateSwitcher();saveEntry();
}));

function navigate({restore=false,focus=false}={}){
  const hash=location.hash.slice(1),alias={servicos:'projetos',automacoes:'projetos',conversa:'contato','estudio-intro':'sobre',objetivos:'projetos'};
  lastHash=location.hash;
  const next=alias[hash]||(['inicio','projetos','sobre','contato'].includes(hash)?hash:'inicio');
  const changed=state.view!==next;
  state.view=next;document.body.dataset.view=next;
  $$('.view').forEach(view=>view.hidden=view.id!==next);
  $$('[data-nav]').forEach(a=>{if(a.dataset.nav===next)a.setAttribute('aria-current','page');else a.removeAttribute('aria-current');});
  setMenu(false);closeFilter();
  if(changed)window.scrollTo({top:0,behavior:'instant'});
  scene?.setView(next);updateSwitcher();
  if(restore){const entry=history.state?.fb;if(entry){if(entry.filter!==state.filter)applyFilter(entry.filter,false);if(entry.mode){state.worksMode=entry.mode;updateSwitcher();}requestAnimationFrame(()=>{window.scrollTo({top:entry.scroll||0,behavior:'instant'});$('#works-list').scrollTop=entry.listScroll||0;});}}
  else {const target={conversa:'#conversa','estudio-intro':'#estudio-intro'}[hash];if(target)requestAnimationFrame(()=>$(target).scrollIntoView({behavior:state.paused?'instant':'smooth'}));}
  if(focus&&changed){const heading=$('#'+next+' h1');heading.setAttribute('tabindex','-1');heading.focus({preventScroll:true});}
  const title={inicio:'Desenvolvimento web, SEO e tecnologia',projetos:'Soluções',sobre:'Estúdio',contato:'Contato'};
  document.title='Fernanda Barros — '+title[next];
  window.fbAnalytics?.page();
  updateScroll();
}
function saveEntry(){
  if(history.state?.fb?.caseId)return;
  history.replaceState({...history.state,fb:{filter:state.filter,mode:state.worksMode,scroll:window.scrollY,listScroll:$('#works-list').scrollTop}},'');
}
function routeTo(hash,filter){
  if(!dialog.open)saveEntry();
  if(hash==='#projetos')applyFilter(filter||'all',false);
  if(location.hash!==hash||history.state?.fb?.caseId)history.pushState(null,'',hash);
  navigate({focus:true});saveEntry();
}
function restoreNavigation(){
  if(dialog.open&&!history.state?.fb?.caseId){dialog.close();closingCase=false;}
  navigate({restore:true});
  const id=history.state?.fb?.caseId;
  if(id&&!dialog.open)openCase(id,null,null,false);
}
window.addEventListener('popstate',restoreNavigation);
window.addEventListener('hashchange',()=>{if(location.hash!==lastHash)restoreNavigation();});
navigate({restore:!!history.state?.fb});if(!history.state?.fb?.caseId)saveEntry();
else openCase(history.state.fb.caseId,null,null,false);
document.addEventListener('click',event=>{
  const link=event.target.closest('a[href^="#"]');if(!link||event.defaultPrevented||event.ctrlKey||event.metaKey||event.shiftKey||event.altKey)return;
  const hash=link.getAttribute('href');
  if(!['#inicio','#projetos','#sobre','#contato','#conversa','#servicos','#estudio-intro','#objetivos'].includes(hash))return;
  event.preventDefault();
  if(link.dataset.solution){const p=projects.find(p=>p.id===link.dataset.solution);if(p){routeTo('#projetos',p.category);openCase(p.id,link);return;}}
  routeTo(hash,link.dataset.serviceFilter);
});
$('#filter-toggle').addEventListener('click',()=>{
  const open=$('#filter-options').hidden;$('#filter-options').hidden=!open;$('#filter-toggle').setAttribute('aria-expanded',String(open));
});
function applyFilter(filter,remember=true){
  state.filter=filter;
  $$('[data-filter]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.filter===filter)));
  $('#filter-label').textContent={all:'Todas as soluções',web:'Web & SEO',visibility:'Estratégia digital',data:'Automação & dados',design:'Identidade visual'}[filter];
  renderWorks();closeFilter();$('#works-list').scrollTop=0;if(remember)saveEntry();
}
$$('[data-filter]').forEach(button=>{
  button.querySelector('sup').textContent=String(projects.filter(p=>button.dataset.filter==='all'||p.category===button.dataset.filter).length).padStart(2,'0');
  button.addEventListener('click',()=>{applyFilter(button.dataset.filter);$('#filter-toggle').focus({preventScroll:true});});
});
document.addEventListener('pointerdown',event=>{if(!event.target.closest('.filter-wrap'))closeFilter();});

async function openCase(id,button,mesh,record=true){
  if(openingCase||dialog.open)return;
  const project=projects.find(p=>p.id===id);if(!project)return;
  openingCase=true;opener=button||document.activeElement;
  const from=state.view;
  try{
    if(mesh)await scene?.focusProject(mesh);
    if(from!==state.view){scene?.releaseFocus();return;}
    if(record){saveEntry();history.pushState({...history.state,fb:{...history.state.fb,caseId:id}},'');}
    $('#case-type').textContent=project.type;$('#case-title').textContent=project.title;$('#case-text').textContent=project.text;
    $('#case-cover').src=project.cover;
    $('#case-cover').alt='Quadro de '+project.title;
    const details=$('#case-details');details.replaceChildren();details.hidden=!project.details;
    selectedService=project.title;
    metric('view_solution',id);
    if(project.details){for(const [label,key] of [['O que essa solução resolve','challenge'],['Aplicações práticas','applications'],['Abordagem técnica','solution'],['Tecnologias e formatos','technologies'],['O que pode incluir','outputs']]){
      if(!project.details[key])continue;
      const row=document.createElement('div'),dt=document.createElement('dt'),dd=document.createElement('dd');dt.textContent=label;if(Array.isArray(project.details[key])){const ul=document.createElement('ul');for(const item of project.details[key]){const li=document.createElement('li');li.textContent=item;ul.append(li);}dd.append(ul);}else dd.textContent=project.details[key];row.append(dt,dd);details.append(row);
    }}
    $('#case-note').textContent=project.note;
    $('#case-contact').textContent=project.cta;$('#case-contact-early').textContent=project.cta;
    document.body.classList.add('case-open');scene?.setOverlay(true);dialog.showModal();dialog.scrollTop=0;
  }finally{openingCase=false;}
}
function requestClose(){
  if(closingCase)return;
  if(history.state?.fb?.caseId){closingCase=true;history.back();}else dialog.close();
}
$('.case-close').addEventListener('click',requestClose);
dialog.addEventListener('cancel',event=>{event.preventDefault();requestClose();});
function requestContact(){
  $('#service').value=selectedService;
  dialog.close();closingCase=false;
  history.replaceState(null,'','#contato');navigate({focus:true});saveEntry();
  requestAnimationFrame(()=>{$('#conversa').scrollIntoView({behavior:'instant',block:'start'});$('#name').focus({preventScroll:true});});
}
$('#case-contact').addEventListener('click',requestContact);
$('#case-contact-early').addEventListener('click',requestContact);
dialog.addEventListener('close',()=>{
  closingCase=false;document.body.classList.remove('case-open');scene?.setOverlay(false);scene?.releaseFocus();
  if(state.view!=='contato'&&opener?.isConnected&&opener.getClientRects().length)opener.focus({preventScroll:true});
  else if(state.view==='projetos')$('#filter-toggle').focus({preventScroll:true});
});

function metric(event,solution=''){
  // Preserve first-party aggregate counters; optional GA events never receive form data.
  if(event!=='click_whatsapp')window.fbAnalytics?.track(event,solution);
  fetch('/api/metric',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({event,solution}),keepalive:true}).catch(()=>{});
}
document.addEventListener('click',event=>{const link=event.target.closest('a[href^="https://wa.me/"]');if(link)metric('click_whatsapp',link.dataset.solution||'');});
const form=$('#lead-form'),status=$('#form-status');
let formStarted=false;
form.addEventListener('input',()=>{if(!formStarted){formStarted=true;metric('form_start');}});
$('#service').addEventListener('change',()=>metric('select_service'));

form.addEventListener('submit',async event=>{
  event.preventDefault();const submit=form.querySelector('[type="submit"]');submit.disabled=true;status.classList.remove('error');status.textContent='Enviando…';$('#form-alternative').hidden=true;
  try{
    const data=Object.fromEntries(new FormData(form));data.consent=form.elements.consent.checked;
    const response=await fetch('/api/contato',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)});
    const out=await response.json();if(!response.ok)throw Error(out.error||'Não foi possível enviar.');
    window.fbAnalytics?.track('generate_lead');
    form.reset();formStarted=false;status.textContent='Solicitação recebida. O retorno será feito pelo e-mail informado.';status.focus({preventScroll:true});
  }catch(error){$('#form-alternative').hidden=false;status.classList.add('error');status.textContent=error.message==='Failed to fetch'?'Não foi possível conectar ao servidor. Tente novamente.':error.message;}
  finally{submit.disabled=false;}
});

function updateScroll(){
  document.body.classList.toggle('past-hero',window.scrollY>innerHeight*.5);
  document.body.classList.remove('header-blue');
  scene?.setScroll(window.scrollY);
}
window.addEventListener('scroll',updateScroll,{passive:true});
// Save scroll on actual navigation; do not overwrite a history entry while a detail is open.

const motionPreference=matchMedia('(prefers-reduced-motion: reduce)');
motionPreference.addEventListener('change',event=>{state.paused=event.matches;scene?.setPaused(state.paused);});

const dot=$('#pointer-dot'),label=$('#pointer-label');
let pointerFrame=0,latestPointer=null,windowFocused=document.hasFocus();
const finePointer=matchMedia('(min-width: 768px) and (hover: hover) and (pointer: fine)');
const nativeTarget='a,button,input,select,textarea,label,summary,dialog,.mobile-menu,.home-intro,[contenteditable],[role="button"]';
function resetPointer(){
  if(pointerFrame)cancelAnimationFrame(pointerFrame);
  pointerFrame=0;latestPointer=null;
  document.body.classList.remove('pointer-active','pointer-ui');
}
function refreshPointer(){
  if(!latestPointer||pointerFrame)return;
  pointerFrame=requestAnimationFrame(()=>{
    pointerFrame=0;
    if(!latestPointer||!finePointer.matches||document.hidden||!windowFocused){resetPointer();return;}
    const {x,y}=latestPointer;
    const target=document.elementFromPoint(x,y);
    if(!target){resetPointer();return;}
    const ui=dialog.open||!menu.hidden||!!target.closest(nativeTarget);
    const labelWidth=label.offsetWidth,labelHeight=label.offsetHeight;
    dot.style.left=x+'px';dot.style.top=y+'px';
    label.style.left=Math.max(10,Math.min(x+29,innerWidth-labelWidth-15))+'px';
    label.style.top=Math.max(10,Math.min(y-19,innerHeight-labelHeight-15))+'px';
    document.body.classList.toggle('pointer-ui',ui);
    document.body.classList.add('pointer-active');
    if(!label.classList.contains('is-project'))$('#pointer-title').textContent=state.view==='inicio'?'Role':'Explorar';
  });
}
function trackPointer(event){
  if(event.pointerType==='touch'||!finePointer.matches||!windowFocused){resetPointer();return;}
  latestPointer={x:event.clientX,y:event.clientY};refreshPointer();
}
window.addEventListener('pointermove',trackPointer,{passive:true});
window.addEventListener('pointerover',trackPointer,{passive:true});
document.documentElement.addEventListener('pointerleave',resetPointer);
window.addEventListener('pointercancel',resetPointer,{passive:true});
window.addEventListener('blur',()=>{windowFocused=false;resetPointer();});
window.addEventListener('focus',()=>{windowFocused=true;});
document.addEventListener('visibilitychange',()=>{if(document.hidden)resetPointer();});
finePointer.addEventListener('change',resetPointer);
window.addEventListener('resize',refreshPointer,{passive:true});
window.addEventListener('scroll',refreshPointer,{passive:true,capture:true});
const pointerLayoutObserver=new MutationObserver(refreshPointer);
pointerLayoutObserver.observe(document.body,{attributes:true,attributeFilter:['data-view','data-works-mode','data-scene']});
for(const element of [dialog,menu,$('#boot-intro'),$('#objetivos'),$('#filter-options')]){
  if(element)pointerLayoutObserver.observe(element,{attributes:true,attributeFilter:['open','hidden']});
}

try{
  const { createGallery }=await import('./gallery.js?v=card-clarity-20261215');
  scene=await createGallery({canvas:$('#gallery-canvas'),projects,onProject:(id,mesh)=>openCase(id,null,mesh),onHover:project=>{
    label.classList.toggle('is-project',!!project);$('#pointer-arrow').hidden=!project;
    $('#pointer-title').textContent=project?project.title:state.view==='inicio'?'Role':'Explorar';$('#pointer-type').textContent=project?project.type.split(' · ')[0]:'';
  },onFailure:()=>{document.body.classList.add('scene-unavailable');document.body.dataset.scene='fallback';updateSwitcher();}});
  scene.setView(state.view);scene.setLayout(state.view==='inicio'?state.homeMode:state.worksMode);scene.setFilter(state.filter);scene.setPaused(state.paused);scene.setScroll(scrollY);
  document.body.dataset.scene='ready';
}catch(error){
  document.body.classList.add('scene-unavailable');document.body.dataset.scene='fallback';updateSwitcher();
  console.warn('Galeria 3D indisponível; exibindo projetos acessíveis.',error.message);
}finally{$('#scene-loading').classList.add('is-loaded');}
