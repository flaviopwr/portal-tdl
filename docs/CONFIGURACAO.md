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
| `FOTOS_CHAVE` | Chave do servidor: o portal só lê e grava carteiras com ela (valor mostrado no fim do SQL 0005) | Production | sim | cadastrar após o SQL 0005 |
| `CARTEIRA_PSEUDONIMO` | Chave que transforma cada membro em um código anônimo na carteira. **Fica só na Vercel, nunca no banco.** Gerar uma vez (64 caracteres, ver abaixo) e **guardar uma cópia** no gerenciador de senhas: se for perdida ou trocada, as carteiras ficam inacessíveis | Production | sim | cadastrar antes da publicação de 04/12 |
| `PAINEL_ADMINS` | Opcional: e-mails (separados por vírgula) que podem abrir o painel do capitão em `/conta/capitao`. Sem ela, vale flaviopwr@gmail.com | Production | não | opcional |
| `GCP_PROJECT_NUMBER` | Número do projeto Portal TDL no Google Cloud (relatório semanal) | Production | não | ver *Google Drive (relatórios)* |
| `GCP_SERVICE_ACCOUNT_EMAIL` | E-mail da conta de serviço `portal-relatorios@….iam.gserviceaccount.com` | Production | não | ver *Google Drive (relatórios)* |
| `GCP_WORKLOAD_IDENTITY_POOL_ID` | `vercel` | Production | não | ver *Google Drive (relatórios)* |
| `GCP_WORKLOAD_IDENTITY_POOL_PROVIDER_ID` | `vercel` | Production | não | ver *Google Drive (relatórios)* |
| `RELATORIOS_PASTA_ID` | Pasta do sistema do relatório no Drive da tiodalanchaclub@gmail.com: `18tM4QFiOizi4JqytWv-uw-4j5ZDzujBw` (Reports_TDL; o portal acha os PDFs em Reports › 2026, 2027…). Até 27/12/2026: reports da flaviopwr | Production | não | ver *Google Drive (relatórios)* |
| `COINGECKO_DEMO_KEY` | Opcional: chave grátis (Demo) da CoinGecko, se os preços de cripto do Portfolio falharem por limite | Production | sim | não usado |

As variáveis `NEXT_PUBLIC_` vão para o navegador por definição; por isso nenhuma delas pode ser um segredo. **Depois de criar ou mudar qualquer variável, faça Redeploy** (*Deployments › ⋯ › Redeploy*).

**Tarefa agendada:** `/api/diario`, todo dia às 22:17 UTC (19:17 em Brasília), definida no `vercel.json`. (1) Consulta o banco para o Supabase grátis não pausar; (2) com `FOTOS_CHAVE`, termina a migração para a carteira anônima se ainda faltar e grava a foto de cada carteira com os preços do dia (histórico do Dashboard). Se alguma fonte de preço estiver fora, não grava a foto do dia. Com o `CRON_SECRET` ativo, quem chama sem o segredo recebe 401. (`/api/manter-ativo` continua existindo, mas a tarefa usa `/api/diario`.)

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
- SQL `supabase/migracoes/0006_embarque_painel.sql` (06/12, **rodar no SQL Editor** depois do 0005; pode rodar de novo): respostas opcionais do Embarque no perfil (`embarque_objetivo`, `embarque_horizonte`, `embarque_experiencia`, `embarque_em`), tabela `carteira_acessos` (só a data do último acesso, pelo código anônimo, para contar carteiras ativas), `carteira_apagar_tudo()` apagando também essa data, e a função `painel_contagens()` (só totais, exige a chave do servidor) usada pelo painel do capitão. Antes de rodar, a janela do Embarque não aparece, a seção dele some de Configurações e o painel avisa que falta o SQL.
- SQL `supabase/migracoes/0005_carteira_anonima.sql` (04/12, **rodar no SQL Editor**; serve sozinho, mesmo que o 0003 e o 0004 não tenham sido rodados): carteira com operações de compra e venda com data (`carteira_operacoes`), posição e preço médio calculados pelo banco (`carteira_posicoes`), fotos diárias (`carteira_fotos`) e aportes e retiradas (`carteira_fluxos`). As quatro tabelas usam só o código anônimo `dono` (sem id, nome, e-mail nem horário) e não podem ser lidas pela API: o acesso é só pelas funções `carteira_*`, que exigem a chave do servidor. Se as tabelas antigas (`posicoes`, `patrimonio_diario`, `movimentos`) existirem, o portal migra os dados na primeira visita ao Portfolio (ou na tarefa das 19h) e apaga as tabelas antigas. O resultado do SQL mostra a chave do servidor (`FOTOS_CHAVE`).
- SQL `supabase/migracoes/0004_patrimonio.sql` (04/12, substituído pelo 0005; não precisa rodar): tabelas `patrimonio_diario` (foto diária por classe) e `movimentos` (aportes e retiradas), esquema `privado` com a chave da tarefa diária (o resultado do SQL mostra a chave: cadastrar na Vercel como `FOTOS_CHAVE`), função `gravar_fotos_patrimonio()` (só grava, com a chave certa) e exclusão de conta apagando o histórico.
- SQL `supabase/migracoes/0003_portfolio.sql` (04/12, substituído pelo 0005; não precisa rodar): tabela `posicoes` (carteira do Portfolio) com segurança por linha, limite de 300 ativos por membro, e a função `excluir_minha_conta()` atualizada para apagar a carteira.
- SQL `supabase/migracoes/0002_perfil_configuracoes.sql` ✓ executado em 30/11: campos opcionais do perfil (telefone, ano de nascimento, corretora, faixa de valor investido, estado, cidade, foto removida), permissão de edição só desses campos e a função `excluir_minha_conta()`, usada pelo botão Excluir conta (apaga o usuário do login, o perfil, as sessões e os registros de login).
- *Authentication › URL Configuration*: Site URL `https://tiodalanchaclub.com.br`; Redirect URLs `https://tiodalanchaclub.com.br/**` e `https://portal-tdl.vercel.app/**`.
- *Sign In / Providers*: **Google** ligado; Facebook e X desligados; e-mail ligado no Supabase, mas escondido no popup até o SMTP próprio.
- A senha do banco e a *secret key* (`sb_secret_…`) não são usadas pelo portal; ficam só com o dono.
- Plano grátis pausa após 7 dias sem atividade; a tarefa diária da Vercel evita isso. Se pausar: **Resume project** no painel.

**Como gerar a `CARTEIRA_PSEUDONIMO`:** no SQL Editor do Supabase, rode `select encode(extensions.gen_random_bytes(32), 'hex');` e copie o resultado (64 letras e números). **Não salve esse valor no banco:** cole só na Vercel (Production, Sensitive) e no seu gerenciador de senhas. Depois disso, não troque mais.

**O que a pseudonimização protege:** quem abrir o banco (painel do Supabase, um backup, um vazamento) vê carteiras ligadas a códigos, sem saber de quem são. O servidor do portal refaz a ligação só quando o membro está logado. Quem tiver ao mesmo tempo acesso às variáveis da Vercel e ao banco consegue refazer a ligação; por isso a chave fica só na Vercel.

## Google Drive (relatórios)

Desde 27/12/2026 os PDFs ficam no Drive da conta **tiodalanchaclub@gmail.com**, na pasta onde a tarefa semanal salva: **Reports_TDL › Reports › 2026, 2027…** (antes: Finance › Report › reports, na flaviopwr). O portal lê essa pasta como a conta de serviço **portal-relatorios**, que só tem permissão de **leitura**, e entrega o PDF só para quem está logado; o arquivo nunca fica público.

**Sem chave guardada.** A organização do Google Cloud bloqueia chaves de conta de serviço (política `iam.disableServiceAccountKeyCreation`, ligada por padrão). Por isso o portal usa a **federação OIDC da Vercel**: a cada execução, a Vercel entrega ao portal um token de curta duração; o Google confere esse token (Workload Identity Federation) e devolve um acesso temporário, só leitura do Drive, em nome da conta de serviço. Não existe arquivo de chave para vazar.

1. **Vercel:** o *slug* do time está no endereço do projeto (`vercel.com/SLUG/portal-tdl`). Em *Settings › Security › Secure backend access with OIDC federation*, escolher **Team** › Save.
2. **Google Cloud, projeto Portal TDL:** ligar as APIs **Google Drive**, **IAM Service Account Credentials** e **Security Token Service**.
3. *IAM & Admin › Workload Identity Federation › Create pool*: nome `Vercel`, ID `vercel`. Provedor **OpenID Connect (OIDC)**, nome `Vercel`, ID `vercel`, Issuer `https://oidc.vercel.com/SLUG`, JWK vazio, **Allowed audiences** = `https://vercel.com/SLUG`. Atributo `google.subject` = `assertion.sub`.
4. *IAM & Admin › Service Accounts*: conta `portal-relatorios` (sem papéis no projeto). Em *Principals with access › Grant access*, principal `principal://iam.googleapis.com/projects/NÚMERO/locations/global/workloadIdentityPools/vercel/subject/owner:SLUG:project:portal-tdl:environment:production`, papel **Workload Identity User**. Só a produção do portal-tdl consegue agir como a conta.
5. **Google Drive (tiodalanchaclub):** pasta **Reports_TDL** › Compartilhar › e-mail da conta de serviço como **Leitor**, sem notificar (a pasta Reports e as subpastas herdam o acesso).
6. **Vercel (Production):** `GCP_PROJECT_NUMBER`, `GCP_SERVICE_ACCOUNT_EMAIL`, `GCP_WORKLOAD_IDENTITY_POOL_ID` = `vercel`, `GCP_WORKLOAD_IDENTITY_POOL_PROVIDER_ID` = `vercel`, `RELATORIOS_PASTA_ID` = `18tM4QFiOizi4JqytWv-uw-4j5ZDzujBw` (Reports_TDL). Redeploy.

O portal consulta a pasta a cada 10 minutos: quando a tarefa de sexta salvar `Relatorio_Semanal_AAAA-MM-DD.pdf`, o link da página Estratégia passa a apontar para ele sozinho. Só entram arquivos com esse nome, na pasta Reports ou nas subpastas de cada ano (2026, 2027...). `RELATORIOS_PASTA_ID` pode apontar para a Reports_TDL ou para a própria Reports. Links antigos de PDF (ids da flaviopwr, até 27/12/2026) levam à cópia da mesma edição (`IDS_ANTIGOS` em `lib/relatorios.ts`).

**Se o link não aparecer:** "Não foi possível consultar o relatório agora" na Estratégia quer dizer que o Google recusou; o motivo fica nos registros da Vercel (*Logs*, procure por `[relatorios]`). Causas comuns: OIDC desligado na Vercel, slug diferente no Issuer ou no principal, API não ligada, pasta não compartilhada.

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
| `FOTOS_CHAVE` | SQL Editor: `update privado.config set valor = encode(extensions.gen_random_bytes(24), 'hex') where nome = 'chave_fotos' returning valor;` › trocar na Vercel › Redeploy |
| Acesso ao Drive dos relatórios | Não há chave: para cortar o acesso, remova o compartilhamento da pasta Reports_TDL (Drive da tiodalanchaclub) ou o principal da conta `portal-relatorios` |
| `CARTEIRA_PSEUDONIMO` | Não troque sozinho: trocar exige recalcular o código de todas as carteiras com a chave antiga e a nova ao mesmo tempo (peça o SQL de troca antes). Se só a chave vazou e o banco não, o risco é baixo: sozinha ela não abre nada |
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
