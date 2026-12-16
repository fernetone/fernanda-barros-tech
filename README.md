# Fernanda Barros — Tecnologia e estratégia digital

Site institucional do estúdio independente, com catálogo interativo de 16 soluções, apresentação, contato e identidade visual própria.

## Arquitetura

- `site/`: frontend HTML, CSS e JavaScript; Three.js e fontes servidos localmente.
- `site/assets/`: vetores da marca, grafismos, capas e recursos tipográficos.
- `server.py`: servidor Python, API de contato, métricas agregadas e painel administrativo.
- `tests/`: teste isolado de backend (banco temporário).
- `Dockerfile` e `compose.yaml`: execução em contêiner não privilegiado e volume persistente.

## Executar localmente

Pré-requisito: Docker com Compose v2. Copie `.env.example` para `.env` e configure uma senha administrativa longa e exclusiva. Não publique esse arquivo.

```bash
docker compose up -d --build
docker compose ps
```

- Site: http://127.0.0.1:8098/
- Administração: http://127.0.0.1:8099/ (usuário `admin`; senha definida em `.env`).
- Saúde: http://127.0.0.1:8098/health

As portas podem ser alteradas por `WEB_PORT` e `ADMIN_PORT`. Por segurança, ambas ficam vinculadas ao loopback. O volume `leads` armazena os dados localmente; não use `docker compose down -v` se precisar preservá-los.

## Testes

Com Python 3.13+:

```bash
python tests/test_conversion_backend.py
```

O teste utiliza um SQLite temporário; não envia e-mails nem modifica os registros reais.

## Segurança e publicação

O repositório não inclui credenciais, bancos de dados, backups ou capturas de testes. O painel administrativo deve permanecer privado. A publicação na internet requer HTTPS, configuração de hospedagem, revisão de segurança e persistência do banco. A hospedagem Cloudflare utiliza o Worker separado descrito abaixo. Notificações SMTP no ambiente Python são opcionais.

## Direitos e dependências

Identidade visual e conteúdo institucional: Fernanda Barros. Licenças de terceiros acompanham os recursos tipográficos e o Three.js em `site/assets/` e `site/vendor/three/`. O repositório privado não concede autorização de redistribuição da marca.


## Cloudflare Workers e D1

O frontend permanece em `site/`; `worker/index.mjs` implementa a mesma API de contato e métricas com D1. O ambiente Docker/Python continua independente. Apenas `site/` é publicado como recurso estático.

- Banco: `fernanda-barros-db`, binding `DB`; migração inicial em `migrations/`.
- Configure o build na raiz e o comando `npx wrangler deploy`; o arquivo Wrangler define o binding.
- Para uma nova base, aplique `npx wrangler d1 migrations apply fernanda-barros-db --remote` com credenciais autorizadas. A migração inicial é idempotente.
- Verifique `/health`, que consulta as tabelas, e teste as APIs antes de vincular o domínio.
- Administração: `/admin`, desativada sem o secret `ADMIN_PASSWORD` (mínimo 32 caracteres). Configure a senha exclusivamente como Secret no painel. Recomenda-se Cloudflare Access para restringir adicionalmente o acesso. Não use senha do ambiente local.
- A limitação de requisições do Workers é aproximada e regional. Não armazena IPs nas tabelas.
- Notificações do formulário: o binding `LEAD_EMAIL` envia para `fernandabarrostech@gmail.com`, com nome, e-mail, serviço, data e mensagem completa em texto e HTML. O endereço do cliente é usado em Reply-To.
- Antes de publicar: habilite/configure o domínio `fernandabarros.tech` no Cloudflare Email Service e confirme `fernandabarrostech@gmail.com` como destinatário verificado. O remetente escolhido é `notificacoes@fernandabarros.tech`. O binding em `wrangler.jsonc` restringe o destino ao Gmail informado.
- O contato é salvo antes do envio, que roda em `waitUntil`. Falha no e-mail mantém o contato e registra `falha no envio`; ausência do binding mantém `pendente`. Não há reenvio automático. `aceita pelo serviço de e-mail` significa aceite do provedor, não comprovação de entrega/leitura.
- Após a ativação, envie um contato identificado como teste, confira a caixa de entrada/spam e o status no painel. Registros antigos não são enviados automaticamente.
- Não há migração automática dos registros do SQLite local. Não importe dados pessoais sem autorização.
- Teste isolado com Node.js 22.13+ (SQLite em memória): `node --test tests/worker.test.mjs`.

