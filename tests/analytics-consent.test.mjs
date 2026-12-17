import { test } from 'node:test';
import assert from 'node:assert/strict';
import {createConsentController,MEASUREMENT_ID,CONSENT_KEY} from '../site/analytics-consent.js';

function fixture({choice=null,expired=false,url='https://fernandabarros.tech/?email=private@example.com#contato',blockedStorage=false}={}){
 const now=1700000000000;const stored=new Map();const scripts=[];const cookies=[];let reloads=0;
 const parsed=new URL(url);
 if(choice)stored.set(CONSENT_KEY,JSON.stringify({choice,expires:expired?now-1:now+1000}));
 const win={location:{...Object.fromEntries(['origin','pathname','hash','hostname','protocol'].map(k=>[k,parsed[k]])),reload(){reloads++}},
  localStorage:{getItem:k=>{if(blockedStorage)throw Error('blocked');return stored.get(k)||null},setItem:(k,v)=>{if(blockedStorage)throw Error('blocked');stored.set(k,v)}}};
 const doc={title:'Fernanda Barros',referrer:'https://example.com/?email=private@example.com',querySelector:()=>({href:parsed.origin+parsed.pathname}),createElement:()=>({}),head:{append:s=>scripts.push(s)},get cookie(){return '_ga=abc; _ga_TFD6FVT33L=def; cf_clearance=x'},set cookie(v){cookies.push(v)}};
 return {win,doc,stored,scripts,cookies,get reloads(){return reloads},controller:createConsentController(win,doc,()=>now),commands:()=>Array.from(win.dataLayer||[],a=>Array.from(a))};
}
test('first visit and reject never load Google or push events',()=>{
 const f=fixture();assert.equal(f.controller.init(),null);
 assert.equal(f.controller.track('generate_lead'),false);f.controller.choose('rejected');
 assert.equal(f.scripts.length,0);assert.equal(f.commands().length,0);
 assert.equal(JSON.parse(f.stored.get(CONSENT_KEY)).choice,'rejected');
 assert.equal(f.win['ga-disable-'+MEASUREMENT_ID],true);
 assert.ok(f.cookies.every(c=>!c.includes('cf_clearance')));
});
test('accept loads once, Consent Mode defaults precede grant and config; no ad permission',()=>{
 const f=fixture();f.controller.init();f.controller.choose('accepted');f.controller.choose('accepted');
 assert.equal(f.scripts.length,1);assert.equal(f.scripts[0].src,'https://www.googletagmanager.com/gtag/js?id='+MEASUREMENT_ID);
 const c=f.commands();assert.deepEqual(c[0],['consent','default',{analytics_storage:'denied',ad_storage:'denied',ad_user_data:'denied',ad_personalization:'denied'}]);
 assert.equal(c[1][2].analytics_storage,'granted');assert.equal(c[1][2].ad_storage,'denied');assert.equal(c[1][2].ad_user_data,'denied');assert.equal(c[1][2].ad_personalization,'denied');
 const config=c.find(x=>x[0]==='config')[2];assert.equal(config.send_page_view,false);assert.equal(config.allow_google_signals,false);
 assert.equal(f.win['ga-disable-'+MEASUREMENT_ID],false);
 assert.equal(c.filter(x=>x[1]==='page_view').length,1);
 assert.equal(c.find(x=>x[1]==='page_view')[2].page_location,'https://fernandabarros.tech/#contato');
 assert.ok(!JSON.stringify(c).includes('private@example.com'));
});
test('events allow only known names and solution identifiers; navigation deduplicates',()=>{
 const f=fixture({choice:'accepted'});f.controller.init();f.controller.page();
 f.win.location.hash='#projetos';f.controller.page();f.controller.page();
 assert.equal(f.controller.track('view_solution','seo'),true);
 assert.equal(f.controller.track('generate_lead','email@example.com'),true);
 assert.equal(f.controller.track('unknown','seo'),false);
 const c=f.commands();assert.equal(c.filter(x=>x[1]==='page_view').length,2);
 assert.ok(c.some(x=>x[1]==='view_solution'&&x[2].solution_id==='seo'));
 assert.ok(!JSON.stringify(c).includes('email@example.com'));
});
test('revocation disables analytics, clears analytics cookies, reloads and blocks subsequent events',()=>{
 const f=fixture({choice:'accepted'});f.controller.init();const count=f.commands().length;f.controller.choose('rejected');
 assert.equal(f.reloads,1);assert.equal(f.win['ga-disable-'+MEASUREMENT_ID],true);
 assert.equal(f.controller.track('click_whatsapp'),false);assert.equal(f.commands().length,count);
 assert.ok(f.cookies.some(v=>v.startsWith('_ga=')));assert.ok(f.cookies.every(v=>!v.includes('cf_clearance')));
 assert.equal(JSON.parse(f.stored.get(CONSENT_KEY)).choice,'rejected');
});
test('persisted denial and expired consent never load tags, and another tab can revoke',()=>{
 for(const f of [fixture({choice:'rejected'}),fixture({choice:'accepted',expired:true})]){f.controller.init();assert.equal(f.scripts.length,0);}
 const f=fixture({choice:'accepted'});f.controller.init();f.stored.set(CONSENT_KEY,JSON.stringify({choice:'rejected',expires:1700000001000}));f.controller.sync();
 assert.equal(f.reloads,1);assert.equal(f.controller.choice,'rejected');
});
test('storage exception fails closed on load and explicit consent works only for that page',()=>{
 const f=fixture({blockedStorage:true});assert.equal(f.controller.init(),null);assert.equal(f.scripts.length,0);
 f.controller.choose('accepted');assert.equal(f.scripts.length,1);assert.equal(f.stored.size,0);
});
test('standalone service view is tracked by catalog slug, never query string',()=>{
 const f=fixture({choice:'accepted',url:'https://fernandabarros.tech/servicos/seo/?name=private'});f.controller.init();
 assert.ok(f.commands().some(x=>x[1]==='view_solution'&&x[2].solution_id==='seo'));
 assert.ok(!JSON.stringify(f.commands()).includes('name='));
});
