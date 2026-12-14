import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import worker from '../worker/index.mjs';
const schema=readFileSync(new URL('../migrations/0001_initial.sql',import.meta.url),'utf8');
function fixture(){
 const sql=new DatabaseSync(':memory:');sql.exec(schema);sql.exec(schema);
 class Statement {
  constructor(q,args=[]){this.q=q;this.args=args}
  bind(...args){return new Statement(this.q,args)}
  async run(){return this.exec()}
  exec(){const st=sql.prepare(this.q);return /^SELECT/i.test(this.q)?{results:st.all(...this.args)}:{meta:st.run(...this.args)}}
 }
 const db={prepare:q=>new Statement(q),async batch(sts){sql.exec('BEGIN');try{const results=sts.map(s=>s.exec());sql.exec('COMMIT');return results}catch(e){sql.exec('ROLLBACK');throw e}}};
 const limiter=n=>{let count=0;return {async limit(){return {success:++count<=n}}}};
 const env={DB:db,CONTACT_LIMIT:limiter(8),METRIC_LIMIT:limiter(240),ADMIN_LIMIT:limiter(10),ASSETS:{fetch:()=>new Response('frontend')},ADMIN_PASSWORD:'test-only-password-not-for-production-123'};
 const origin='https://site.example';
 const auth='Basic '+Buffer.from('admin:'+env.ADMIN_PASSWORD).toString('base64');
 const request=(path,method='GET',payload,headers={})=>worker.fetch(new Request(origin+path,{method,headers:{...(payload!==undefined?{'Content-Type':'application/json'}:{}),...headers},body:payload===undefined?undefined:typeof payload==='string'?payload:JSON.stringify(payload)}),env);
 return {sql,env,request,auth,origin};
}
const valid={name:'Teste <script>',email:'test@example.invalid',service:'Dashboards e análise de dados',message:'<img src=x onerror=alert(1)>',consent:true,website:''};
test('health, static fallback, validation and persistence',async()=>{
 const {sql,request}=fixture();
 assert.equal((await request('/health')).status,200);
 assert.equal(await (await request('/')).text(),'frontend');
 assert.equal((await request('/api/admin')).status,404);
 assert.equal((await request('/api/contato')).status,405);
 assert.equal((await request('/api/contato','POST',valid,{Origin:'https://evil.invalid'})).status,403);
 assert.equal((await request('/api/contato','POST',valid,{'Content-Type':'text/plain'})).status,415);
 assert.equal((await request('/api/contato','POST',valid)).status,201);
 for(const change of [{website:'spam'},{consent:false},{service:'invalid'},{email:'invalid'}])assert.equal((await request('/api/contato','POST',{...valid,...change})).status,400);
 assert.equal((await request('/api/contato','POST','x'.repeat(16385))).status,413);
 assert.equal((await request('/api/metric','POST',{event:'generate_lead'})).status,400);
 assert.equal((await request('/api/metric','POST',{event:'view_solution',solution:'private@example.invalid'})).status,400);
 assert.equal((await request('/api/metric','POST',{event:'view_solution',solution:'web'})).status,200);
 assert.equal(sql.prepare('SELECT COUNT(*) n FROM leads').get().n,1);
 assert.equal(sql.prepare("SELECT total FROM metrics WHERE event='generate_lead'").get().total,1);
 assert.equal(sql.prepare("SELECT total FROM metrics WHERE event='view_solution'").get().total,1);
 assert.equal((await request('/api/contato','POST',valid)).status,201);
 assert.equal((await request('/api/contato','POST',valid)).status,201);
 assert.equal((await request('/api/contato','POST',valid)).status,429);
 sql.close();
});
test('failed batch rolls back the lead and health fails closed',async()=>{
 const {sql,request}=fixture();sql.exec('DROP TABLE metrics');
 assert.equal((await request('/health')).status,503);
 assert.equal((await request('/api/contato','POST',valid)).status,503);
 assert.equal(sql.prepare('SELECT COUNT(*) n FROM leads').get().n,0);sql.close();
});
test('admin disabled, authentication, escaping, CSRF, status',async()=>{
 const {sql,env,request,auth,origin}=fixture();
 assert.equal((await request('/api/contato','POST',valid)).status,201);
 const password=env.ADMIN_PASSWORD;delete env.ADMIN_PASSWORD;
 assert.equal((await request('/admin')).status,503);env.ADMIN_PASSWORD=password;
 assert.equal((await request('/admin')).status,401);
 assert.equal((await request('/admin','GET',undefined,{Authorization:'Basic bad'})).status,401);
 const res=await request('/admin','GET',undefined,{Authorization:auth});
 assert.equal(res.status,200);assert.equal(res.headers.get('Cache-Control'),'no-store');
 const html=await res.text();assert.ok(html.includes('&lt;script&gt;'));assert.ok(!html.includes('<img src=x onerror=alert(1)>'));
 const csrf=html.match(/name="csrf" value="([^"]+)"/)[1];
 const headers={Authorization:auth,Origin:origin,'Content-Type':'application/x-www-form-urlencoded'};
 const form=(token,status='Contratado')=>new URLSearchParams({id:'1',status,csrf:token}).toString();
 assert.equal((await request('/admin/status','POST',form(csrf),{...headers,Origin:'https://evil.invalid'})).status,403);
 assert.equal((await request('/admin/status','POST',form('bad'),headers)).status,403);
 assert.equal((await request('/admin/status','POST',form(csrf,'invalid'),headers)).status,400);
 assert.equal((await request('/admin/status','POST',form(csrf),headers)).status,303);
 assert.equal(sql.prepare('SELECT status FROM leads WHERE id=1').get().status,'Contratado');sql.close();
});
