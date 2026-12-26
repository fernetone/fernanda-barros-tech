# Fernanda Barros — Tecnologia e estratégia digital

Site institucional de um estúdio independente de tecnologia e estratégia digital, com identidade visual própria, catálogo interativo de serviços e captação de oportunidades comerciais.

**[Visitar o site](https://fernandabarros.tech/)** · [Execução e implantação](docs/OPERACAO.md) · [Privacidade e segurança](SECURITY.md) · [Direitos e recursos de terceiros](DIREITOS.md)

![Identidade visual do site Fernanda Barros](site/assets/og-image.jpg)

## O projeto

A proposta é apresentar serviços de desenvolvimento web, presença digital, design e automação em uma experiência visual consistente. A implementação reúne navegação interativa, páginas indexáveis de serviços e um formulário conectado a uma API de atendimento.

O site é um projeto comercial próprio. Este repositório apresenta sua implementação para avaliação técnica e profissional.

## Autoria e participação

**Fernanda Barros** é responsável pela concepção do projeto, identidade visual e logotipo, arquitetura da informação, interface, implementação frontend e backend, SEO técnico, integração do formulário e documentação.

O projeto foi desenvolvido do zero com apoio de ferramentas de inteligência artificial e pesquisa de referências. As decisões de projeto, a seleção e revisão das soluções e a integração da implementação são de responsabilidade da autora. Bibliotecas, fontes e outros recursos de terceiros mantêm seus créditos e licenças próprios.

## Funcionalidades

- Catálogo interativo de soluções e páginas HTML independentes para indexação.
- Interface com elementos gráficos e recursos 3D usando Three.js.
- Formulário com validação, proteção contra abuso e registro persistente dos contatos.
- Painel administrativo autenticado para acompanhamento das oportunidades.
- Notificações de contato por e-mail, quando configuradas.
- SEO com metadados, dados estruturados, URLs canônicas, sitemap e robots.txt.
- Analytics opcional, com recusa e revogação de consentimento.
- Execução local em Docker e implantação com Cloudflare Workers e D1.

## Tecnologias e arquitetura

| Camada | Implementação |
| --- | --- |
| Interface | HTML, CSS, JavaScript e Three.js com recursos servidos localmente |
| Backend de produção | Cloudflare Worker em JavaScript e banco D1 |
| Ambiente local | Python, SQLite e Docker Compose |
| Qualidade | Testes Python e Node.js, sem dados reais de contatos |
| Presença digital | SEO técnico e Google Analytics com consentimento |

```mermaid
flowchart TD
    A["Visitante"] --> B["Site estático"]
    B --> C["API de contato"]
    C --> D["Banco de contatos restrito"]
    C --> E["Notificação profissional"]
```

O Worker/D1 e o servidor Python/SQLite são ambientes independentes. A documentação de implantação explica suas diferenças.

## Executar localmente

Requisito: Docker com Compose v2.

```powershell
Copy-Item .env.example .env
```

Configure uma senha administrativa longa e exclusiva no arquivo local `.env`. Em seguida:

```powershell
docker compose up -d --build
docker compose ps
```

- Site: http://127.0.0.1:8098/
- Administração: http://127.0.0.1:8099/ — usuário `admin`, senha definida localmente.
- Saúde da API: http://127.0.0.1:8098/health

As portas são publicadas somente no computador local. O volume `leads` guarda os contatos; não o remova se precisar preservar os dados.

## Verificações

Com Python 3.13+ e Node.js 24:

```powershell
python tests/test_conversion_backend.py
python tests/test_seo.py
node --test tests/analytics-consent.test.mjs tests/worker.test.mjs
```

Os testes usam dados fictícios e bancos temporários. A execução do pipeline pode ser acompanhada na aba **Actions**. Testes locais não comprovam a entrega de e-mails ou a configuração da hospedagem em produção.

## Estrutura

| Caminho | Responsabilidade |
| --- | --- |
| `site/` | Interface, páginas públicas e assets |
| `worker/` | API e painel para Cloudflare Workers |
| `migrations/` | Estrutura do banco D1 |
| `server.py` | API e painel do ambiente local |
| `tests/` | Testes isolados de backend, SEO e consentimento |
| `docs/OPERACAO.md` | Guia detalhado de execução, implantação e analytics |

## Privacidade e direitos

A disponibilização do código não publica os registros recebidos pelo formulário. Credenciais, bancos, backups e arquivos de ambiente devem permanecer fora do Git.

A marca e os materiais autorais têm direitos reservados. A exposição pública para avaliação profissional não concede uma licença geral de reutilização; consulte [DIREITOS.md](DIREITOS.md). Os componentes de terceiros continuam sob suas licenças originais.
