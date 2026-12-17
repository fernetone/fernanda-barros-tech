"""Small local preview server; leads are private in a persistent SQLite volume."""
import json
import base64
import hmac
import html
import smtplib
import ssl
import threading
import time
from collections import defaultdict, deque
from email.message import EmailMessage
import os
import re
import sqlite3
from datetime import datetime, timezone
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlsplit, parse_qs

ROOT = Path(__file__).resolve().parent / 'site'
DB = Path(os.environ.get('LEADS_DB', str(Path(__file__).resolve().parent / 'data' / 'leads.sqlite3')))
SERVICES = {'Design & branding','Web & desenvolvimento','Marketing & performance','Dados & automação','Outro projeto',
'Criação de sites','SEO e presença no Google','Marketing e performance','Automação de processos','Dashboards e análise de dados','Gestão e estruturação de dados','Inteligência artificial','Integração de sistemas','Processamento de documentos','Identidade visual','Ainda não sei qual solução preciso','Sistemas personalizados','Comércio eletrônico','Gestão comercial','Planilhas e relatórios inteligentes','Desenvolvimento web personalizado','Posicionamento em mecanismos de busca (SEO)','Monitoramento de visibilidade no Google','Campanhas e aquisição de clientes','Análise de desempenho digital','Automação de processos','Dashboards & inteligência de dados','Inteligência artificial aplicada','Gestão e estruturação de dados','Integração de sistemas','Processamento inteligente de documentos','Identidade visual & branding','Sistemas personalizados','Comércio eletrônico','Gestão comercial','Planilhas e relatórios inteligentes'}
EVENTS = {'view_solution','click_whatsapp','form_start','generate_lead','select_service'}
SOLUTION_IDS = {'web','seo','search-console','ads','analytics','automation','dashboards','rag','sql','integrations','ocr','design','systems','commerce','crm','reports',''}
STATUSES = ('Novo','Em atendimento','Proposta enviada','Contratado','Encerrado')
ADMIN_PASSWORD = os.environ.get('ADMIN_PASSWORD','')
CSRF = os.urandom(32).hex()
RATE = defaultdict(deque)
RATE_LOCK = threading.Lock()

def allowed(key, limit, seconds):
    now = time.monotonic()
    with RATE_LOCK:
        if len(RATE) > 4096:
            for k in list(RATE):
                if not RATE[k] or now-RATE[k][-1]>3600: del RATE[k]
            if len(RATE)>4096 and key not in RATE: return False
        q=RATE[key]
        while q and now-q[0]>=seconds: q.popleft()
        if len(q)>=limit: return False
        q.append(now)
        return True

def increment(db,event,solution=''):
    day=datetime.now(timezone.utc).date().isoformat()
    db.execute('INSERT INTO metrics(day,event,solution,total) VALUES (?,?,?,1) ON CONFLICT(day,event,solution) DO UPDATE SET total=total+1',(day,event,solution))

def notify(lead_id):
    host=os.environ.get('SMTP_HOST','')
    to=os.environ.get('LEADS_NOTIFY_TO','')
    sender=os.environ.get('SMTP_FROM','')
    if not (host and to and sender): return
    try:
        message=EmailMessage()
        message['From']=sender; message['To']=to; message['Subject']='Nova oportunidade comercial'
        message.set_content(f'Uma nova solicitação foi registrada (#{lead_id}). Consulte o painel administrativo local.')
        port=int(os.environ.get('SMTP_PORT','587'))
        if port==465:
            connection=smtplib.SMTP_SSL(host,port,timeout=5,context=ssl.create_default_context())
        else:
            connection=smtplib.SMTP(host,port,timeout=5)
        with connection as client:
            if port!=465: client.starttls(context=ssl.create_default_context())
            if os.environ.get('SMTP_USER'): client.login(os.environ['SMTP_USER'],os.environ.get('SMTP_PASSWORD',''))
            client.send_message(message)
        with sqlite3.connect(DB,timeout=5) as db:
            db.execute("UPDATE leads SET notification='enviada' WHERE id=?",(lead_id,))
    except Exception:
        # A failure to notify must not lose a lead or expose credentials.
        try:
            with sqlite3.connect(DB,timeout=5) as db: db.execute("UPDATE leads SET notification='falha' WHERE id=?",(lead_id,))
        except sqlite3.Error: pass


def init_db():
    DB.parent.mkdir(parents=True, exist_ok=True)
    with sqlite3.connect(DB) as db:
        db.execute('CREATE TABLE IF NOT EXISTS leads (id INTEGER PRIMARY KEY, created_at TEXT NOT NULL, name TEXT NOT NULL, email TEXT NOT NULL, service TEXT NOT NULL, message TEXT NOT NULL, consent INTEGER NOT NULL CHECK(consent=1))')
        columns={row[1] for row in db.execute('PRAGMA table_info(leads)')}
        if 'status' not in columns: db.execute("ALTER TABLE leads ADD COLUMN status TEXT NOT NULL DEFAULT 'Novo'")
        if 'notification' not in columns: db.execute("ALTER TABLE leads ADD COLUMN notification TEXT NOT NULL DEFAULT 'pendente'")
        db.execute('CREATE TABLE IF NOT EXISTS metrics (day TEXT NOT NULL,event TEXT NOT NULL,solution TEXT NOT NULL,total INTEGER NOT NULL,PRIMARY KEY(day,event,solution))')

class Handler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(ROOT), **kwargs)

    def end_headers(self):
        self.send_header('X-Content-Type-Options', 'nosniff')
        self.send_header('X-Frame-Options', 'DENY')
        self.send_header('Referrer-Policy', 'no-referrer')
        self.send_header('Content-Security-Policy', "default-src 'self'; script-src 'self' https://www.googletagmanager.com; style-src 'self' 'unsafe-inline'; img-src 'self' data: https://www.googletagmanager.com https://*.google-analytics.com; connect-src 'self' https://www.googletagmanager.com https://*.google-analytics.com https://*.analytics.google.com https://*.google.com; base-uri 'none'; form-action 'self'; frame-ancestors 'none'")
        super().end_headers()

    def json_response(self, code, data):
        body = json.dumps(data, ensure_ascii=False).encode()
        self.send_response(code)
        self.send_header('Content-Type', 'application/json; charset=utf-8')
        self.send_header('Cache-Control', 'no-store')
        self.send_header('Content-Length', str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def list_directory(self, path):
        self.send_error(404)
        return None

    def do_GET(self):
        path = urlsplit(self.path).path
        if path == '/health':
            self.json_response(200, {'status': 'ok'})
        elif path.startswith('/api/'):
            self.json_response(404, {'error': 'Não encontrado.'})
        else:
            super().do_GET()

    def do_POST(self):
        path=urlsplit(self.path).path
        if path not in ('/api/contato','/api/metric'):
            return self.json_response(404, {'error': 'Não encontrado.'})
        origin = self.headers.get('Origin')
        if origin and urlsplit(origin).netloc != self.headers.get('Host'):
            return self.json_response(403, {'error': 'Origem não autorizada.'})
        if self.headers.get_content_type() != 'application/json':
            return self.json_response(415, {'error': 'Formato inválido.'})
        if not allowed((path,self.client_address[0]), 8 if path=='/api/contato' else 240, 60):
            return self.json_response(429, {'error':'Muitas solicitações. Aguarde um minuto e tente novamente.'})
        try:
            size = int(self.headers.get('Content-Length', '0'))
            if size < 1 or size > 16384:
                return self.json_response(413, {'error': 'Solicitação muito grande ou vazia.'})
            payload = json.loads(self.rfile.read(size))
            if not isinstance(payload, dict):
                raise ValueError
            if path=='/api/metric':
                event,solution=payload.get('event'),payload.get('solution','')
                if not isinstance(event,str) or not isinstance(solution,str) or event not in EVENTS-{'generate_lead'} or solution not in SOLUTION_IDS:
                    raise ValueError
                with sqlite3.connect(DB,timeout=5) as db: increment(db,event,solution)
                return self.json_response(200,{'ok':True})
            if payload.get('website'):
                return self.json_response(400, {'error':'Não foi possível validar a solicitação.'})
            fields = []
            for field, limit in [('name',100), ('email',160), ('service',80), ('message',2000)]:
                val = payload.get(field)
                if not isinstance(val,str) or not 1 <= len(val.strip()) <= limit:
                    raise ValueError
                fields.append(val.strip())
            name,email,service,message = fields
            if not re.fullmatch(r'[^\s@]+@[^\s@]+\.[^\s@]+',email) or service not in SERVICES or payload.get('consent') is not True:
                raise ValueError
        except sqlite3.Error:
            return self.json_response(503, {'error':'Serviço temporariamente indisponível.'})
        except (ValueError, UnicodeError, TypeError):
            return self.json_response(400, {'error': 'Revise os campos e a autorização de contato.'})
        try:
            with sqlite3.connect(DB, timeout=5) as db:
                cursor=db.execute('INSERT INTO leads(created_at,name,email,service,message,consent) VALUES (?,?,?,?,?,1)', (datetime.now(timezone.utc).isoformat(),name,email,service,message))
                lead_id=cursor.lastrowid
                increment(db,'generate_lead')
        except sqlite3.Error:
            return self.json_response(503, {'error': 'Não foi possível registrar agora. Tente novamente.'})
        self.json_response(201, {'ok': True})
        notify(lead_id)

class AdminHandler(SimpleHTTPRequestHandler):
    # Separate listener, published only on the host loopback. Never route this handler via the public site.
    def log_message(self, format, *args):
        pass
    def respond(self, code, content, auth=False, location=None):
        data=content.encode('utf-8')
        self.send_response(code)
        if auth: self.send_header('WWW-Authenticate','Basic realm="Leads", charset="UTF-8"')
        if location: self.send_header('Location',location)
        self.send_header('Content-Type','text/html; charset=utf-8')
        self.send_header('Content-Length',str(len(data)))
        self.send_header('Cache-Control','no-store')
        self.send_header('X-Content-Type-Options','nosniff')
        self.send_header('X-Frame-Options','DENY')
        self.send_header('Referrer-Policy','no-referrer')
        self.send_header('Content-Security-Policy',"default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'")
        self.end_headers(); self.wfile.write(data)
    def authorized(self):
        if not ADMIN_PASSWORD:
            self.respond(503,'Painel desativado.');return False
        expected='Basic '+base64.b64encode(('admin:'+ADMIN_PASSWORD).encode()).decode()
        if not hmac.compare_digest(self.headers.get('Authorization','').encode(),expected.encode()):
            if not allowed(('admin',self.client_address[0]),10,60): self.respond(429,'Aguarde.');return False
            self.respond(401,'Autenticação necessária.',auth=True);return False
        return True
    def do_GET(self):
        if not self.authorized(): return
        if urlsplit(self.path).path!='/': return self.respond(404,'Não encontrado.')
        with sqlite3.connect(DB,timeout=5) as db:
            leads=db.execute('SELECT id,created_at,name,email,service,message,status,notification FROM leads ORDER BY id DESC LIMIT 500').fetchall()
            metrics=db.execute('SELECT event,solution,SUM(total) FROM metrics GROUP BY event,solution ORDER BY event,solution').fetchall()
        e=lambda x:html.escape(str(x),quote=True)
        rows=[]
        for id,date,name,email,service,message,status,notification in leads:
            options=''.join(f'<option{ " selected" if v==status else ""}>{e(v)}</option>' for v in STATUSES)
            rows.append(f'<article><h2>#{id} · {e(name)}</h2><p>{e(date)} · {e(service)} · {e(email)}</p><p class="message">{e(message)}</p><p>Notificação: {e(notification)}</p><form method="post" action="/status"><input type="hidden" name="csrf" value="{CSRF}"><input type="hidden" name="id" value="{id}"><label>Status <select name="status">{options}</select></label> <button>Salvar</button></form></article>')
        counters=''.join(f'<tr><td>{e(ev)}</td><td>{e(sol) or "—"}</td><td>{n}</td></tr>' for ev,sol,n in metrics)
        body='<!doctype html><html lang="pt-BR"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Oportunidades comerciais</title><style>body{background:#153c3b;color:#f3f0e7;font:16px/1.5 Arial;margin:0;padding:28px}main{max-width:1000px;margin:auto}article,table{border:1px solid #52706c;border-radius:12px;padding:18px;margin:14px 0;width:100%;box-sizing:border-box}td,th{text-align:left;padding:8px;overflow-wrap:anywhere}button,select{padding:8px;font:inherit}.message{white-space:pre-wrap;overflow-wrap:anywhere}h2{font-size:20px}</style><main><h1>Oportunidades comerciais</h1><p>Registros recentes (até 500). Acesso exclusivo local.</p>'+(''.join(rows) or '<p>Nenhuma solicitação registrada.</p>')+'<h2>Indicadores agregados</h2><table><tr><th>Evento</th><th>Solução</th><th>Total</th></tr>'+counters+'</table></main></html>'
        self.respond(200,body)
    def do_POST(self):
        if not self.authorized(): return
        if urlsplit(self.path).path!='/status': return self.respond(404,'Não encontrado.')
        if self.headers.get('Origin') and urlsplit(self.headers['Origin']).netloc!=self.headers.get('Host'): return self.respond(403,'Origem inválida.')
        try:
            size=int(self.headers.get('Content-Length','0'))
            if not 0<size<=4096 or self.headers.get_content_type()!='application/x-www-form-urlencoded': raise ValueError
            data=parse_qs(self.rfile.read(size).decode())
            if not hmac.compare_digest(data.get('csrf',[''])[0],CSRF): return self.respond(403,'Token inválido.')
            id=int(data['id'][0]);status=data['status'][0]
            if status not in STATUSES: raise ValueError
            with sqlite3.connect(DB,timeout=5) as db: db.execute('UPDATE leads SET status=? WHERE id=?',(status,id))
        except (ValueError,KeyError,UnicodeError): return self.respond(400,'Dados inválidos.')
        self.respond(303,'Salvo.',location='/')
    def do_HEAD(self):
        self.respond(405,'Método indisponível.')

if __name__ == '__main__':
    init_db()
    if ADMIN_PASSWORD:
        admin=ThreadingHTTPServer(('0.0.0.0',8081),AdminHandler)
        threading.Thread(target=admin.serve_forever,daemon=True).start()
    ThreadingHTTPServer(('0.0.0.0', int(os.environ.get('PORT', '8080'))), Handler).serve_forever()
