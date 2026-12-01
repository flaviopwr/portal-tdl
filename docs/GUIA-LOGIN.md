# Guia do login: Supabase, Google, e-mail, Facebook e X

O login do portal usa o **Supabase Auth**. Ele cuida das quatro formas de entrar e guarda as contas; cada forma também precisa de uma configuração no próprio provedor.

Sem as variáveis do Supabase, o site usa o **login simulado** (qualquer pessoa "entra" e vê o conteúdo de membros). Em produção isso não acontece mais: o Supabase e o Google estão ligados desde 30/11/2026. Os valores usados em produção estão em [`CONFIGURACAO.md`](CONFIGURACAO.md).

## Situação de cada forma de entrar

| Forma de entrar | Situação | O que falta | Custo |
|---|---|---|---|
| **Google** | ✓ ligado em 30/11/2026 | (opcional) verificação da marca para mostrar o logo | Grátis |
| **E-mail e senha** | desligado | serviço de envio de e-mail (SMTP) com o domínio verificado (Parte 4) | Grátis no volume do portal |
| **Facebook** | desligado | textos de Termos e Privacidade, app na Meta e revisão (Parte 5) | Grátis |
| **X** | desligado | Termos e Privacidade, app no X Developer Console (Parte 6) | **Pago por uso** (ver Parte 6) |

O popup só mostra o que estiver ligado, conforme duas variáveis de ambiente da Vercel:

- `NEXT_PUBLIC_LOGIN_PROVEDORES`: provedores já ativados no Supabase, separados por vírgula (hoje: `google`). Acrescente `facebook` e `x` quando cada um estiver pronto. Um botão de provedor desligado levaria a uma página de erro do Supabase.
- `NEXT_PUBLIC_LOGIN_EMAIL`: `sim` só depois do SMTP próprio (Parte 4). Antes disso, o popup mostra "Entrar com e-mail e senha: em breve".

**A cada variável criada ou alterada na Vercel, faça Redeploy** (Deployments → ⋯ no deploy mais recente → Redeploy). A variável só vale a partir de um deploy novo.

---

## Parte 1. Projeto no Supabase ✓ (feito em 30/11/2026)

1. Em [supabase.com](https://supabase.com), entrar (o GitHub é o mais prático) e criar a organização `Tio da Lancha`, plano **Free**.
2. **New project**:
   - **Project name:** `portal-tdl`
   - **Database password:** *Generate*, guardada no gerenciador de senhas (nunca vai para o código nem para a Vercel).
   - **Region:** *South America (São Paulo)*.
   - Opções de segurança no padrão, com a **Data API ligada**.
3. Tabela de perfis: **SQL Editor › New query**, colar todo o `supabase/migracoes/0001_perfis.sql` e clicar em **Run** (resposta: *Success. No rows returned*).
4. **Authentication › URL Configuration**:
   - **Site URL:** `https://tiodalanchaclub.com.br`
   - **Redirect URLs:** `https://tiodalanchaclub.com.br/**` e `https://portal-tdl.vercel.app/**` (para testar no computador, acrescente `http://localhost:3000/**`).
5. Chaves (botão **Connect** no topo, ou *Project Settings › API Keys*):
   - **Project URL** → `NEXT_PUBLIC_SUPABASE_URL`. Use só `https://xxxx.supabase.co`, **sem** `/rest/v1/` no fim (o código aceita o sufixo, mas o certo é sem).
   - **Publishable key** (`sb_publishable_…`) → `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`. Ela foi feita para ficar no navegador; quem protege os dados é a segurança por linha do SQL.
   - **Nunca** use a *secret key* (`sb_secret_…`) no portal.

**Pausa do plano grátis:** o Supabase pausa projetos com pouca atividade por 7 dias. A tarefa diária da Vercel (`/api/manter-ativo`, no `vercel.json`) faz uma consulta ao banco todo dia às 08:17 (Brasília) para evitar isso. Se o projeto pausar mesmo assim, entre no painel e clique em **Resume project**.

## Parte 2. Login com Google ✓ (feito em 30/11/2026)

**No Google Cloud** ([console.cloud.google.com](https://console.cloud.google.com)):

1. Projeto novo: `Portal TDL`.
2. **Google Auth Platform › Get started**: app name `Tio da Lancha`, e-mail de suporte, **Audience: External**, e-mail de contato.
3. **Branding**:
   - App home page: `https://tiodalanchaclub.com.br`
   - Privacy policy: `https://tiodalanchaclub.com.br/privacidade`
   - Terms of service: `https://tiodalanchaclub.com.br/termos`
   - Authorized domains: `tiodalanchaclub.com.br`
   - **Sem logo por enquanto:** com logo, o Google exige verificação da marca (alguns dias úteis).
4. **Data Access**: escopos `openid` (precisa ser marcado à mão), `.../auth/userinfo.email` e `.../auth/userinfo.profile`.
5. **Clients › Create client**:
   - Application type: **Web application**, nome `Portal TDL web`
   - Authorized JavaScript origins: `https://tiodalanchaclub.com.br` e `https://portal-tdl.vercel.app`
   - Authorized redirect URIs: a **Callback URL** do Supabase (`https://xxxx.supabase.co/auth/v1/callback`, em *Authentication › Sign In / Providers › Google*)
   - Copiar o **Client ID** e o **Client secret** na hora (o Google pode não mostrar o secret de novo).
6. **Audience › Publish app**: status **In production**. Com só os escopos básicos, não precisa de verificação.

**No Supabase:** *Authentication › Sign In / Providers › Google*: ligar, colar Client ID e Client secret, deixar *Skip nonce checks* e *Allow users without an email* desligados, **Save**.

**Na Vercel:** `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `NEXT_PUBLIC_LOGIN_PROVEDORES=google` e `CRON_SECRET` (ver Parte 7), depois Redeploy.

**Teste:** a faixa amarela "Login simulado" some; *Entrar › Google* volta ao portal logado; a conta aparece em *Authentication › Users* e o perfil em *Table Editor › perfis*.

Na tela do Google, "continuar para" mostra `xxxx.supabase.co`, não o nome do portal. Para mostrar o domínio do portal é preciso um domínio personalizado no Supabase (recurso pago). Se o Client secret vazar: criar outro em *Clients*, trocar no Supabase e apagar o antigo.

## Parte 3. Termos de uso e Política de privacidade ✓ (publicados em 30/11/2026, versão de 01/12/2026)

Textos em `content/legal/termos.md` e `content/legal/privacidade.md`, publicados em `/termos` e `/privacidade`. Responsável: Flávio Roberto de Oliveira; canal de contato: flaviopwr@gmail.com.

**Ao ligar um provedor novo (e-mail, Facebook, X) ou um fornecedor novo (SMTP), atualize antes a seção "Com quem compartilhamos" da Política e a data no topo.**

## Parte 4. E-mail e senha (com SMTP próprio)

Sem SMTP próprio, o Supabase só envia e-mails para a equipe do projeto e no máximo 2 por hora, então ninguém de fora consegue confirmar a conta.

1. Crie uma conta num serviço de envio com SMTP e plano grátis (Resend ou Brevo) e adicione o domínio `tiodalanchaclub.com.br`.
2. O serviço mostra registros de DNS (TXT/CNAME/MX para SPF e DKIM). Cadastre-os na GoDaddy (*Meus produtos › tiodalanchaclub.com.br › DNS › Adicionar registro*), sem apagar os registros existentes. Se o serviço pedir um registro `_dmarc` e já houver um, mantenha o da GoDaddy.
3. No Supabase: *Authentication › Emails › SMTP Settings*, ligar o **Custom SMTP** com os dados do serviço. Remetente: `nao-responda@tiodalanchaclub.com.br`, nome `Tio da Lancha`.
4. Em *Authentication › Emails › Templates*, textos em português:
   - **Confirm signup**, botão com o link
     `{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=email&next=/`
   - **Reset password**, botão com o link
     `{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=recovery&next=/conta/nova-senha`
5. Na Vercel: `NEXT_PUBLIC_LOGIN_EMAIL=sim` e Redeploy.
6. Teste: criar conta com um e-mail seu, confirmar pelo link e usar **Esqueci minha senha**.

Com SMTP próprio, o Supabase passa a permitir 30 e-mails por hora (ajustável em *Authentication › Rate Limits*).

## Parte 5. Login com Facebook (depois da Parte 3)

1. Em [developers.facebook.com](https://developers.facebook.com): **My Apps › Create App**, caso de uso de autenticação/login.
2. Em **Facebook Login › Settings**, colar a **Callback URL** do Supabase em *Valid OAuth Redirect URIs*.
3. Em **Use Cases › Authentication and Account Creation**, conferir `public_profile` e `email`.
4. Em **Settings › Basic**: copiar **App ID** e **App Secret**; preencher ícone, **Privacy Policy URL** (`https://tiodalanchaclub.com.br/privacidade`), **Terms of Service URL** (`https://tiodalanchaclub.com.br/termos`) e **App Domain** (`tiodalanchaclub.com.br`).
5. No Supabase, ligar **Facebook** com App ID e App Secret.
6. **App Review › Permissions and Features**: pedir `email`, enviar com um vídeo curto do login (1 a 5 dias úteis). Depois da aprovação, mudar o app para **Live**.
7. Na Vercel: `NEXT_PUBLIC_LOGIN_PROVEDORES=google,facebook` e Redeploy.

## Parte 6. Login com X (decidir antes: é pago)

Desde 2026, a API do X é **paga por uso**, sem plano grátis: é preciso comprar créditos antes, e cada login provavelmente consome uma consulta de usuário (até US$ 0,01). Avaliar se vale a pena para um portal gratuito.

1. Em [console.x.com](https://console.x.com), criar o app. Em *User authentication settings*:
   - **App permissions:** *Read*; **Type of App:** *Web App*
   - **Callback URI:** a **Callback URL** do Supabase em *Sign In / Providers › X / Twitter (OAuth 2.0)*
   - **Website URL:** `https://tiodalanchaclub.com.br`
   - Ativar **Request email from users**, com os endereços de Termos e Privacidade.
2. Copiar o **OAuth 2.0 Client ID** e o **Client Secret**.
3. No Supabase, ligar **X / Twitter (OAuth 2.0)** (o novo, não o "Twitter" antigo).
4. Na Vercel: acrescentar `x` em `NEXT_PUBLIC_LOGIN_PROVEDORES` e Redeploy.

## Parte 7. Variáveis de ambiente

| Variável | Valor | Ambientes | Sensível? |
|---|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | `https://xxxx.supabase.co` (sem `/rest/v1/`) | Production e Preview | não (vai para o navegador) |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | `sb_publishable_…` | Production e Preview | não (vai para o navegador) |
| `NEXT_PUBLIC_LOGIN_PROVEDORES` | `google` (depois `google,facebook`, `google,facebook,x`) | Production e Preview | não |
| `NEXT_PUBLIC_LOGIN_EMAIL` | `sim` só depois da Parte 4 | Production e Preview | não |
| `CRON_SECRET` | texto aleatório de 40+ caracteres (letras e números) | Production | **sim** |

- **Na Vercel:** *Settings › Environment Variables*, depois Redeploy.
- **No computador:** as mesmas variáveis no `.env.local` e `npm run dev`.
- O `CRON_SECRET` é enviado pela própria Vercel quando roda a tarefa diária; quem chamar `/api/manter-ativo` sem ele recebe erro 401.

## Perfil e exclusão de conta ✓ (30/11/2026)

- Depois do login, o círculo com a inicial (canto direito do cabeçalho) abre o menu com o nome completo, **Configurações** e **Sair**.
- **Configurações** (`/conta/configuracoes`): foto do Google (remover ou voltar a usar), nome, e-mail (só leitura) e campos opcionais: telefone, ano de nascimento (18+), principal corretora, faixa de valor investido, estado e cidade.
- **Excluir conta**: confirmação e, em seguida, a função `excluir_minha_conta()` do banco apaga o usuário do login, o perfil, as sessões e os registros de login. Aparece o aviso "A remoção foi concluída com sucesso".
- Depende do SQL `supabase/migracoes/0002_perfil_configuracoes.sql` (executado em 30/11).
- O nome editado em Configurações fica em `nome_portal` nos dados do usuário, para o Google não sobrescrever a cada login.

## Como o portal protege o conteúdo

- Para quem não entrou, as páginas **Notícias**, **Estratégia** e **Busca** são montadas no servidor só com os títulos e o aviso "Entre ou crie sua conta grátis para ler". Os resumos e os links nem saem do servidor.
- A tabela `perfis` guarda nome, forma de entrada e a data do aceite dos Termos (LGPD). Com a segurança por linha, cada membro só lê e edita o próprio perfil, e o visitante sem login não enxerga nenhuma linha.
- O retorno do login só aceita endereços do próprio portal, o que impede o uso do login para levar alguém a outro site.
