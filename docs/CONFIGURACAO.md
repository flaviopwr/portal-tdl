# Configuração de produção

Como o portal está configurado em cada serviço. **Nenhuma chave, senha ou segredo fica aqui**: eles ficam só nas variáveis de ambiente da Vercel e no gerenciador de senhas do dono.

Última atualização: 30/11/2026.

## Endereços

| O quê | Endereço |
|---|---|
| Portal | https://tiodalanchaclub.com.br |
| Endereço técnico da Vercel | https://portal-tdl.vercel.app |
| Código | https://github.com/flaviopwr/portal-tdl (privado, branch `main`) |
| Supabase | projeto `portal-tdl`, ref `pyjmsgmelxhekfyxqzga` (região São Paulo) |
| Termos de uso | https://tiodalanchaclub.com.br/termos (texto em `content/legal/termos.md`) |
| Política de privacidade | https://tiodalanchaclub.com.br/privacidade (texto em `content/legal/privacidade.md`) |

Responsável pelo portal e pelos dados (controlador, LGPD): **Flávio Roberto de Oliveira**. Canal de contato com os titulares: **flaviopwr@gmail.com** (portal de pequeno porte, sem encarregado nomeado).

## GitHub

- Repositório privado `flaviopwr/portal-tdl`, branch `main`.
- O app do Claude no GitHub tem leitura e gravação neste repositório.
- Cada envio à `main` publica sozinho na Vercel em 1 a 2 minutos.

## Vercel

Conta **TDL** (plano Hobby), projeto **portal-tdl**, importado do GitHub.

**Build:** *Framework Preset* = **Next.js** e *Output Directory* **sem substituição** (desligado). Com a substituição ligada, o deploy falha com `STATIC_BUILD_NO_OUT_DIR`. O `vercel.json` também declara `"framework": "nextjs"`.

**Domínios** (*Settings › Domains*):

| Domínio | Configuração |
|---|---|
| `tiodalanchaclub.com.br` | Connect to an environment › **Production** (principal) |
| `www.tiodalanchaclub.com.br` | Redirect to Another Domain › **308 Permanent Redirect** › `tiodalanchaclub.com.br` |
| `portal-tdl.vercel.app` | Production |

**Variáveis de ambiente** (*Settings › Environment Variables*):

| Variável | Para quê | Ambientes | Sensível | Situação |
|---|---|---|---|---|
| `HG_BRASIL_KEY` | Ticker | Production e Preview | sim | ✓ 30/11 |
| `NEXT_PUBLIC_SUPABASE_URL` | Login (só `https://pyjmsgmelxhekfyxqzga.supabase.co`, sem `/rest/v1/`) | Production e Preview | não | ✓ 30/11 |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Login (`sb_publishable_…`) | Production e Preview | não | ✓ 30/11 |
| `NEXT_PUBLIC_LOGIN_PROVEDORES` | Botões do popup: `google` | Production e Preview | não | ✓ 30/11 |
| `CRON_SECRET` | Protege a tarefa diária | Production | sim | ✓ 30/11 |
| `NEXT_PUBLIC_LOGIN_EMAIL` | `sim` depois do SMTP | Production e Preview | não | falta |
| `BRAPI_TOKEN` | Opcional (a lista de ações funciona sem) | — | sim | não usado |
| `FOTOS_CHAVE` | Tarefa diária grava o histórico do Dashboard (valor gerado pelo SQL 0004) | Production | sim | cadastrar após o SQL 0004 |
| `COINGECKO_DEMO_KEY` | Opcional: chave grátis (Demo) da CoinGecko, se os preços de cripto do Portfolio falharem por limite | Production | sim | não usado |

As variáveis `NEXT_PUBLIC_` vão para o navegador por definição; por isso nenhuma delas pode ser um segredo. **Depois de criar ou mudar qualquer variável, faça Redeploy** (*Deployments › ⋯ › Redeploy*).

**Tarefa agendada:** `/api/diario`, todo dia às 22:17 UTC (19:17 em Brasília), definida no `vercel.json`. (1) Consulta o banco para o Supabase grátis não pausar; (2) com `FOTOS_CHAVE`, grava a foto da carteira de cada membro com os preços do dia (histórico do Dashboard). Se alguma fonte de preço estiver fora, não grava a foto do dia. Com o `CRON_SECRET` ativo, quem chama sem o segredo recebe 401. (`/api/manter-ativo` continua existindo, mas a tarefa usa `/api/diario`.)

## GoDaddy (DNS de tiodalanchaclub.com.br)

*Meus produtos › tiodalanchaclub.com.br › DNS*:

| Tipo | Nome | Valor | Observação |
|---|---|---|---|
| A | `@` | `216.198.79.1` | Vercel (TTL 600 s); único registro A em `@` |
| CNAME | `www` | `809cad651009210b.vercel-dns-017.com.` | valor próprio do projeto, mostrado na Vercel |
| NS | `@` | `ns21.domaincontrol.com.`, `ns22.domaincontrol.com.` | GoDaddy, não mexer |
| SOA | `@` | ns21.domaincontrol.com | não mexer |
| CNAME | `_domainconnect` | `_domainconnect.gd.domaincontrol.com.` | GoDaddy, não mexer |
| TXT | `_dmarc` | `v=DMARC1; p=quarantine; …` | proteção de e-mail, não mexer |

Encaminhamento de domínio da GoDaddy desligado. O https é emitido pela Vercel. Os registros do serviço de e-mail (SPF/DKIM) entram aqui na etapa de e-mail e senha.

## HG Brasil (ticker)

- [console.hgbrasil.com](https://console.hgbrasil.com) › Chaves: chave **Portal TDL**, tipo **Chave para uso interno** (o site chama a HG pelo servidor; a chave nunca chega ao navegador).
- Plano Grátis: 400 consultas por dia; o site faz no máximo 96 (uma a cada 15 minutos).

## Supabase (login)

- Organização `Tio da Lancha`, plano **Free**; projeto `portal-tdl`, região **South America (São Paulo)**, Data API ligada.
- SQL `supabase/migracoes/0001_perfis.sql` executado: tabela `perfis` com segurança por linha e criação automática do perfil no cadastro.
- SQL `supabase/migracoes/0004_patrimonio.sql` (04/12, **rodar no SQL Editor**): tabelas `patrimonio_diario` (foto diária por classe) e `movimentos` (aportes e retiradas), esquema `privado` com a chave da tarefa diária (o resultado do SQL mostra a chave: cadastrar na Vercel como `FOTOS_CHAVE`), função `gravar_fotos_patrimonio()` (só grava, com a chave certa) e exclusão de conta apagando o histórico.
- SQL `supabase/migracoes/0003_portfolio.sql` (04/12, **rodar no SQL Editor**): tabela `posicoes` (carteira do Portfolio) com segurança por linha, limite de 300 ativos por membro, e a função `excluir_minha_conta()` atualizada para apagar a carteira.
- SQL `supabase/migracoes/0002_perfil_configuracoes.sql` ✓ executado em 30/11: campos opcionais do perfil (telefone, ano de nascimento, corretora, faixa de valor investido, estado, cidade, foto removida), permissão de edição só desses campos e a função `excluir_minha_conta()`, usada pelo botão Excluir conta (apaga o usuário do login, o perfil, as sessões e os registros de login).
- *Authentication › URL Configuration*: Site URL `https://tiodalanchaclub.com.br`; Redirect URLs `https://tiodalanchaclub.com.br/**` e `https://portal-tdl.vercel.app/**`.
- *Sign In / Providers*: **Google** ligado; Facebook e X desligados; e-mail ligado no Supabase, mas escondido no popup até o SMTP próprio.
- A senha do banco e a *secret key* (`sb_secret_…`) não são usadas pelo portal; ficam só com o dono.
- Plano grátis pausa após 7 dias sem atividade; a tarefa diária da Vercel evita isso. Se pausar: **Resume project** no painel.

## Google (login)

- Google Cloud, projeto **Portal TDL**; Google Auth Platform com app **Tio da Lancha**, público **External**, status **In production**.
- Branding: home `https://tiodalanchaclub.com.br`, privacidade `/privacidade`, termos `/termos`, domínio autorizado `tiodalanchaclub.com.br`; sem logo (evita a verificação da marca).
- Escopos: `openid`, `userinfo.email`, `userinfo.profile`.
- Cliente **Portal TDL web** (Web application): origens `https://tiodalanchaclub.com.br` e `https://portal-tdl.vercel.app`; redirect URI `https://pyjmsgmelxhekfyxqzga.supabase.co/auth/v1/callback`.
- Client ID e Client secret colados no Supabase (Google provider).
- A tela do Google mostra "continuar para pyjmsgmelxhekfyxqzga.supabase.co"; trocar exigiria domínio personalizado no Supabase (pago).

## Conferências feitas

| Data | O quê | Resultado |
|---|---|---|
| 30/11 10:28 | Ticker, Tesouro, altas e baixas, notícias | todos ao vivo |
| 30/11 10:10 | `tiodalanchaclub.com.br` e `www` com https | ok |
| 30/11 17:06 | Login simulado desligado; Notícias fechada para visitantes ("Entre ou crie sua conta grátis para ler") | ok |
| 30/11 17:06 | `/api/manter-ativo` consulta o banco | ok (`"ok":true`) |
| 30/11 21:20 | Menu do perfil, Configurações (salvar) e Excluir conta, com conta Google real | ok (confirmado pelo dono) |
| 30/11 17:15 | `/api/manter-ativo` sem o segredo, depois do redeploy | recusado (erro 4xx): `CRON_SECRET` ativo |

## Se um segredo vazar

| Segredo | Como trocar |
|---|---|
| `HG_BRASIL_KEY` | Console HG › criar chave nova › trocar a variável na Vercel › Redeploy › apagar a antiga |
| Client secret do Google | Google Cloud › Clients › Portal TDL web › novo secret › colar no Supabase › apagar o antigo |
| `CRON_SECRET` | gerar outro texto aleatório › trocar a variável na Vercel › Redeploy |
| Senha do banco Supabase | *Project Settings › Database › Reset database password* (o portal não usa) |

## Manutenção periódica

| Quando | O quê | Onde |
|---|---|---|
| Janeiro | Lista de títulos do Tesouro à venda (o Tesouro renova o rol todo ano) | `TESOURO_PREFERIDOS` em `lib/fontes/leitores.ts` |
| Janeiro, maio e setembro | Carteira reserva do Ibovespa (rebalanceamento da B3) | `lib/carteira-ibovespa.json` |
| Todo ano | Renovação do domínio (deixar a renovação automática ligada) | GoDaddy |
| Se o Supabase pausar | *Resume project* | painel do Supabase |
| A cada fornecedor ou login novo | Atualizar "Com quem compartilhamos" e a data da Política | `content/legal/privacidade.md` |
| Pedido de titular (acesso, exclusão) | Responder em até 15 dias; excluir a conta em *Authentication › Users* em até 30 dias | e-mail de contato + Supabase |
