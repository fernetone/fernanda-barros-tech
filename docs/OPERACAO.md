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

Identidade visual e conteúdo institucional: Fernanda Barros. Licenças de terceiros acompanham os recursos tipográficos e o Three.js em `site/assets/` e `site/vendor/three/`. A disponibilização pública do código não concede autorização de redistribuição da marca; consulte DIREITOS.md na raiz.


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


## SEO, conteúdo público e privacidade

- A URL canônica da página inicial continua sendo `https://fernandabarros.tech/`. Título, descrição, Open Graph e dados estruturados (Organization e WebSite) estão no HTML; a imagem de compartilhamento é `site/assets/og-image.jpg`, 1200 × 630.
- O catálogo interativo original permanece intacto. `site/servicos/` contém um índice e 16 páginas HTML independentes, com conteúdo derivado do catálogo atual, metadados únicos, links internos, Service e BreadcrumbList. As URLs de diretórios terminam em barra, conforme a resolução padrão de HTML dos Workers Static Assets.
- O sitemap apresenta URLs canônicas públicas. O robots.txt é preservado; as APIs e a administração mantêm X-Robots-Tag noindex e controles de acesso existentes.
- A política de privacidade explica o formulário, métricas agregadas e o envio condicional de e-mail. Os termos de uso são institucionais. O GA4 é opcional e depende do consentimento; não há tags de publicidade. Verificar cookies efetivamente usados pelo Cloudflare e confirmar os critérios de retenção com a responsável.
- Testes estáticos: `python tests/test_seo.py`. Os testes do Worker e do Python continuam independentes e usam bases isoladas.
- Depois do deploy, conferir as URLs públicas e reenviar o sitemap no Search Console. Não alterar DNS, banco ou credenciais para publicar estas alterações.

### Google Analytics e consentimento

- Propriedade GA4: `G-TFD6FVT33L`. Integração direta via gtag.js, sem duplicar o container GTM.
- `site/analytics-consent.js` funciona em todas as páginas públicas do domínio de produção. Basic Consent Mode v2: análise e publicidade negadas por padrão; não carrega scripts externos até a autorização de análise. Publicidade permanece negada mesmo com aceite.
- Escolha local versionada por 180 dias, recusa com mesma facilidade visual que aceite, preferências acessíveis pelo botão Cookies. Revogação desativa o tag, tenta remover cookies próprios do Google Analytics e recarrega a página para descarregar o script. Sem compartilhamento de dados do formulário com GA4.
- Eventos explícitos: `page_view`, `view_solution`, `select_service`, `form_start`, `generate_lead` (somente resposta HTTP de sucesso), `click_whatsapp`, `click_contact`. O painel agregado continua independente. O tag é bloqueado em localhost e previews.
- No Analytics, desative Métrica otimizada (a coleta manual já cobre páginas e eventos, evitando duplicidades e coleta automática de formulários). Desative Google Signals e recursos publicitários, revise retenção e marque `generate_lead` e, se desejado, `click_whatsapp` como eventos principais. Não instale o GTM separadamente.
- Execute `node --test tests/analytics-consent.test.mjs tests/worker.test.mjs` e `python tests/test_seo.py`. Após deploy, em janela anônima, valide recusa/aceite/revogação e confira Tempo real no GA4. Nenhum teste isolado representa tráfego real.
