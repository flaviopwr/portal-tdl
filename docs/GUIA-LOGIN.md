# Guia da fase 4: login de verdade com Supabase

Este guia liga as contas reais no portal. Enquanto o Supabase não estiver configurado, o site usa o **login simulado**, como na prévia, e tudo continua funcionando.

## O que funciona em cada etapa

| Forma de entrar | Quando funciona | Por quê |
|---|---|---|
| **Google** | Já: com o endereço da Vercel, mesmo sem domínio | Só pede o endereço de retorno do Supabase |
| **X** | Quando o site estiver publicado com as páginas de Termos e Privacidade | O X pede essas páginas para liberar o e-mail da pessoa |
| **Facebook** | Depois do domínio e da Política de privacidade (fase 6) | Para sair do modo de desenvolvimento, a Meta exige Política de privacidade, domínio e uma revisão do app (de 1 a 5 dias úteis) |
| **E-mail e senha** | Depois do domínio (fase 6) | Sem um servidor de e-mail próprio, o Supabase só envia e-mails para a equipe do projeto. O serviço de e-mail precisa de um domínio verificado |

O popup só mostra o que estiver ligado, conforme duas variáveis de ambiente:

- `NEXT_PUBLIC_LOGIN_PROVEDORES`: lista dos provedores já ativados no Supabase, separados por vírgula. Comece com `google` e acrescente `x` e `facebook` quando cada um estiver pronto. Um botão de provedor desligado levaria a uma página de erro do Supabase.
- `NEXT_PUBLIC_LOGIN_EMAIL`: `sim` só depois do SMTP próprio (Parte 6). Antes disso, o popup mostra "Entrar com e-mail e senha: em breve".

---

## Parte 1. Criar o projeto no Supabase (10 min)

1. Entre em [supabase.com](https://supabase.com) e crie uma conta (pode usar o GitHub ou o Google).
2. Clique em **New project**.
   - **Name:** `portal-tdl`
   - **Database password:** clique em *Generate* e guarde a senha no seu gerenciador de senhas.
   - **Region:** *South America (São Paulo)*.
   - Plano: **Free**.
3. Espere o projeto ficar pronto (uns 2 minutos).
4. Pegue as duas chaves: botão **Connect** no topo do projeto (ou *Project Settings › API Keys*).
   - **Project URL** → vai em `NEXT_PUBLIC_SUPABASE_URL`
   - **Publishable key** (começa com `sb_publishable_`) → vai em `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`
   - **Nunca** use a *secret key* (`sb_secret_`) no portal.
5. Crie a tabela de perfis: menu **SQL Editor › New query**, cole todo o conteúdo de `supabase/migracoes/0001_perfis.sql` e clique em **Run**. Deve aparecer *Success*.

**Atenção:** no plano grátis, o Supabase pausa projetos com pouca atividade por 7 dias. O portal já traz uma tarefa diária (`vercel.json`) que faz uma consulta ao banco para evitar isso. Ela só roda depois de publicado na Vercel. Se o projeto pausar mesmo assim, entre no painel e clique em **Resume project**.

## Parte 2. Endereços permitidos

No Supabase: **Authentication › URL Configuration**.

1. **Site URL:** por enquanto, o endereço da Vercel (ex.: `https://portal-tdl.vercel.app`). Quando tiver o domínio, troque por ele.
2. **Redirect URLs:** clique em *Add URL* e inclua:
   - `http://localhost:3000/**` (testes no seu computador)
   - `https://portal-tdl.vercel.app/**` (troque pelo seu endereço da Vercel)
   - depois: `https://SEU-DOMINIO/**`

## Parte 3. Login com Google (pode fazer já)

1. No Supabase, abra **Authentication › Sign In / Providers › Google** e copie a **Callback URL** (algo como `https://xxxx.supabase.co/auth/v1/callback`). Deixe essa aba aberta.
2. Em outra aba, entre no [Google Cloud Console](https://console.cloud.google.com) e crie um projeto chamado `Portal TDL`.
3. Abra **Google Auth Platform** (busque por "OAuth" na barra de cima) e preencha:
   - **Branding:** nome do app `Tio da Lancha`, seu e-mail de suporte e um e-mail de contato.
   - **Audience:** *External*. Enquanto estiver em teste, adicione como *Test users* os e-mails que vão testar.
   - **Data Access:** deixe os escopos básicos (`email`, `profile`) e acrescente `openid`.
4. Em **Clients › Create client**:
   - **Application type:** *Web application*
   - **Authorized JavaScript origins:** `https://portal-tdl.vercel.app` (e `http://localhost:3000` só para testes)
   - **Authorized redirect URIs:** cole a **Callback URL** do Supabase (passo 1)
   - Clique em **Create** e copie o **Client ID** e o **Client Secret**.
5. Volte ao Supabase, ligue o **Google**, cole o Client ID e o Client Secret e clique em **Save**.
6. Para abrir o login a qualquer conta Google, volte em **Audience** e clique em **Publish app**. Com só os escopos básicos, normalmente não é preciso passar pela verificação completa. Se o Google pedir verificação da marca, o nome e o logo só aparecem na tela de login depois que ela for aprovada.

## Parte 4. Login com X (depois de publicar o site)

1. Entre no [X Developer Portal](https://developer.x.com) com a conta do X que vai administrar o app.
2. Crie um **Project** e um **App**. Em *User authentication settings*:
   - **App permissions:** *Read*
   - **Type of App:** *Web App*
   - **Callback URI:** a **Callback URL** do Supabase em *Sign In / Providers › X / Twitter (OAuth 2.0)*
   - **Website URL:** o endereço do portal
   - Ative **Request email from users**. Para isso, informe os endereços de Termos (`/termos`) e Privacidade (`/privacidade`) do portal.
3. Em **Keys and tokens**, copie o **OAuth 2.0 Client ID** e o **Client Secret**.
4. No Supabase, ligue **X / Twitter (OAuth 2.0)**, que é o novo (não o "Twitter" antigo). Cole as chaves e salve.

## Parte 5. Login com Facebook (fase 6, com domínio)

1. Em [developers.facebook.com](https://developers.facebook.com): **My Apps › Create App**. Escolha o caso de uso de autenticação/login.
2. Em **Facebook Login › Settings**, cole a **Callback URL** do Supabase em *Valid OAuth Redirect URIs* e salve.
3. Em **Use Cases › Authentication and Account Creation**, confira se `public_profile` e `email` estão incluídos.
4. Em **Settings › Basic**, copie o **App ID** e o **App Secret** e preencha ícone, **Privacy Policy URL**, **Terms of Service URL** e **App Domain**.
5. No Supabase, ligue **Facebook**, cole o App ID (Client ID) e o App Secret e salve.
6. Para abrir a todos: **App Review › Permissions and Features**, peça `email` e envie para revisão com um vídeo curto do login. Depois da aprovação, mude o app para **Live**.

## Parte 6. E-mail e senha (fase 6, com domínio)

1. Crie uma conta num serviço de envio de e-mail com SMTP (ex.: Resend ou Brevo, ambos com plano grátis) e verifique o domínio do portal.
2. No Supabase: **Authentication › Emails › SMTP Settings**, ligue o *Custom SMTP* e preencha com os dados do serviço. O remetente pode ser, por exemplo, `nao-responda@SEU-DOMINIO`.
3. Em **Authentication › Emails › Templates**, troque os textos para português:
   - **Confirm signup**, botão com o link
     `{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=email&next=/`
   - **Reset password**, botão com o link
     `{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=recovery&next=/conta/nova-senha`
4. Teste: crie uma conta com um e-mail seu, confirme pelo link e depois use **Esqueci minha senha**.

---

## Parte 7. Colocar as chaves no portal

- **No seu computador:** no arquivo `.env.local`, preencha `NEXT_PUBLIC_SUPABASE_URL` e `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` e rode `npm run dev`.
- **Na Vercel:** *Settings › Environment Variables*. Cadastre as mesmas duas variáveis, `NEXT_PUBLIC_LOGIN_PROVEDORES=google` e também `CRON_SECRET`, com qualquer texto longo e aleatório, que protege a tarefa diária. Depois, faça um novo deploy. A cada provedor novo ligado, atualize `NEXT_PUBLIC_LOGIN_PROVEDORES` e faça outro deploy.

Com as variáveis preenchidas, a faixa amarela "Login simulado" some e as contas passam a ser de verdade.

## Como o portal protege o conteúdo

- Para quem não entrou, as páginas **Notícias**, **Estratégia** e **Busca** são montadas no servidor só com os títulos. Os resumos e os links nem saem do servidor.
- A tabela `perfis` guarda nome, forma de entrada e a data do aceite dos Termos (LGPD). Cada membro só consegue ler e editar o próprio perfil.
- O retorno do login só aceita endereços do próprio portal, o que impede o uso do login para levar alguém a outro site.
