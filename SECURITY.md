# Segurança e privacidade

## Escopo público

Este repositório contém a implementação e exemplos de configuração. Registros do formulário, banco de leads, credenciais, logs, backups e configurações efetivas de ambiente não devem ser versionados.

- Use `.env.example` somente como modelo e configure seus próprios valores em `.env`.
- No Cloudflare, configure a senha administrativa como Secret e mantenha o banco D1 restrito.
- O identificador de banco em `wrangler.jsonc` é uma referência da implantação, não uma credencial. Ele não substitui autenticação e não dá acesso ao banco sozinho.
- A senha do ambiente local e a de produção devem ser distintas.
- Não compartilhe capturas do painel com nomes, mensagens ou contatos de solicitantes.
- Use dados fictícios ao demonstrar o formulário.

## Operação

O ambiente Docker publica as portas somente no loopback. A administração exige senha configurada. Em produção, utilize HTTPS e controles adicionais de acesso conforme o ambiente.

A integração de analytics é opcional e depende da escolha do visitante. Os dados recebidos pelo formulário têm finalidade de atendimento e não devem ser usados como dados de demonstração do repositório.

A [política de privacidade do site](https://fernandabarros.tech/privacidade) explica o tratamento de contatos, métricas e notificações. A configuração real de fornecedores, retenção e acesso deve acompanhar essa política.

## Relatar um problema

Não publique credenciais ou dados pessoais em issues. Utilize o canal profissional indicado no [site](https://fernandabarros.tech/) para comunicar um problema de segurança de forma reservada.

Se uma credencial tiver sido exposta, revogue-a ou substitua-a no provedor. Apagar um arquivo do último commit não revoga a credencial nem a remove de cópias e do histórico.
