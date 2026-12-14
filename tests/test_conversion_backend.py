from pathlib import Path
import tempfile, threading, urllib.request, urllib.error, json, sqlite3, base64, os, re
from urllib.parse import urlencode
import sys
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import server
def req(url,payload=None,headers=None,code=200,raw=None):
    data=json.dumps(payload).encode() if payload is not None else raw
    headers=dict(headers or {})
    if payload is not None: headers['Content-Type']='application/json'
    try:
        with urllib.request.urlopen(urllib.request.Request(url,data=data,headers=headers),timeout=8) as res: status=res.status;body=res.read().decode()
    except urllib.error.HTTPError as ex: status=ex.code;body=ex.read().decode()
    assert status==code,(status,code,body[:200])
    return body
with tempfile.TemporaryDirectory() as tmp:
    server.DB=Path(tmp)/'test.sqlite3';server.ADMIN_PASSWORD='isolated-test-only'
    for key in ('SMTP_HOST','SMTP_FROM','LEADS_NOTIFY_TO'): os.environ.pop(key,None)
    server.init_db();server.init_db()
    web=server.ThreadingHTTPServer(('127.0.0.1',0),server.Handler);admin=server.ThreadingHTTPServer(('127.0.0.1',0),server.AdminHandler)
    for obj in (web,admin):threading.Thread(target=obj.serve_forever,daemon=True).start()
    w='http://127.0.0.1:'+str(web.server_port);a='http://127.0.0.1:'+str(admin.server_port)
    req(w+'/health')
    req(a+'/',code=401)
    req(a+'/',headers={'Authorization':'Basic bad'},code=401)
    auth={'Authorization':'Basic '+base64.b64encode(b'admin:isolated-test-only').decode()}
    assert 'Nenhuma solicita' in req(a+'/',headers=auth)
    payload={'name':'Teste <script>','email':'test@example.invalid','service':'Dashboards e análise de dados','message':'<img src=x onerror=alert(1)>','consent':True,'website':''}
    req(w+'/api/contato',payload,code=201)
    req(w+'/api/contato',{**payload,'website':'spam'},code=400)
    req(w+'/api/contato',{**payload,'consent':False},code=400)
    req(w+'/api/contato',{**payload,'service':'invalid'},code=400)
    req(w+'/api/contato',{**payload,'email':'invalid'},code=400)
    req(w+'/api/contato',payload,headers={'Origin':'https://example.invalid'},code=403)
    req(w+'/api/metric',{'event':'view_solution','solution':'dashboards'})
    req(w+'/api/metric',{'event':'generate_lead','solution':''},code=400)
    req(w+'/api/metric',{'event':'view_solution','solution':'test@example.invalid'},code=400)
    with sqlite3.connect(server.DB) as db:
        assert db.execute('select count(*) from leads').fetchone()[0]==1
        assert db.execute("select total from metrics where event='generate_lead'").fetchone()[0]==1
    db.close()
    page=req(a+'/',headers=auth);assert '&lt;script&gt;' in page and '<img src=x onerror=alert(1)>' not in page
    csrf=re.search(r'name="csrf" value="([^"]+)"',page).group(1)
    form={**auth,'Content-Type':'application/x-www-form-urlencoded'}
    req(a+'/status',headers=form,raw=urlencode({'id':'1','status':'Contratado','csrf':'bad'}).encode(),code=403)
    page=req(a+'/status',headers=form,raw=urlencode({'id':'1','status':'Proposta enviada','csrf':csrf}).encode())
    assert '<option selected>Proposta enviada</option>' in page
    for i in range(3):req(w+'/api/contato',{**payload,'consent':False},code=400)
    req(w+'/api/contato',payload,code=429)
    req(w+'/api/admin',code=404)
    web.shutdown();admin.shutdown();web.server_close();admin.server_close();import gc;gc.collect()
print('PASS isolated lead validation, persistence, aggregate counters, rate limit, admin authentication, escaping, CSRF and status.')
