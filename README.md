# Portal Tio da Lancha

Portal dos membros do grupo: cotações, Tesouro Direto, maiores altas e baixas do Ibovespa, notícias, relatórios e estratégia.
Feito em Next.js 15, com o visual da versão creme aprovada na fase 1.

**Situação (fase 4):** dados reais ligados (fase 3) e login real com Supabase pronto no código (fase 4). Sem as variáveis do Supabase, o site usa o login simulado. Os relatórios ainda estão no código (fase 5).

**Para ligar o login de verdade, siga [`docs/GUIA-LOGIN.md`](docs/GUIA-LOGIN.md).**

---

## 1. Rodar no seu computador

Precisa do Node.js 20 ou mais novo.

```bash
npm install
cp .env.example .env.local   # depois preencha as chaves (passo 2)
npm run dev                  # abre em http://localhost:3000
```

Para ver o site sem chave nenhuma, use os dados de exemplo:

```bash
DADOS_MODO=exemplo npm run dev
```

## 2. Chaves das fontes de dados

| Variável | Para quê | Onde pegar | Obrigatória? |
|---|---|---|---|
| `HG_BRASIL_KEY` | Ticker: Ibovespa, Nasdaq, Dow Jones, dólar e bitcoin | [console.hgbrasil.com](https://console.hgbrasil.com): crie uma chave do tipo **"para uso interno"** | Sim, para o ticker ao vivo |
| `BRAPI_TOKEN` | Altas e baixas do Ibovespa | [brapi.dev/dashboard](https://brapi.dev/dashboard) | Não: a lista de ações funciona sem token |
| `NEXT_PUBLIC_SUPABASE_URL` e `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Login e contas | Supabase › botão **Connect** do projeto | Sim, para contas reais |
| `NEXT_PUBLIC_LOGIN_PROVEDORES` | Quais botões sociais aparecem | você define: `google`, depois `google,x,facebook` | Não (padrão: `google`) |
| `NEXT_PUBLIC_LOGIN_EMAIL` | Liga e-mail e senha | `sim` só depois do SMTP próprio | Não (padrão: desligado) |
| `CRON_SECRET` | Protege a tarefa diária que mantém o Supabase ativo | qualquer texto longo e aleatório | Recomendado na Vercel |

Sem uma chave, ou se uma fonte cair, o bloco correspondente mostra o fechamento de 27/11/2026 e um aviso em amarelo. O resto do site continua funcionando.

**Nunca** coloque as chaves no código nem no GitHub: elas ficam só no `.env.local` (no seu computador) e nas variáveis de ambiente da Vercel.

## 3. De onde vem cada dado

| Bloco | Fonte | Atualização | Observações |
|---|---|---|---|
| Ticker | HG Brasil `/finance` (uma chamada) | a cada 15 min | A HG atualiza de 15 a 45 min no pregão. Plano grátis: 400 chamadas/dia; o site usa no máximo 96. |
| Altas e baixas | brapi `/api/quote/list` + carteira do Ibovespa da B3 | a cada 30 min | Plano grátis da brapi tem cerca de 30 min de atraso. Só entram ações da carteira do Ibovespa. |
| Carteira do Ibovespa | B3 (carteira do dia) | 1 vez por dia | Se a B3 não responder, usa a lista gravada em `lib/carteira-ibovespa.json` (76 ações, set–dez/2026). Atualize essa lista em janeiro, maio e setembro. |
| Tesouro Direto | CSV oficial do Tesouro Transparente (~14 MiB) | a cada 6 h | O arquivo sai uma vez por dia, com as taxas da manhã. O site guarda só o resultado (poucos KB). Mostra Selic, Prefixado e IPCA+ sem cupom à venda, e o Renda+ mais longo. |
| Notícias | RSS de Mercados do InfoMoney e do Money Times | a cada 15 min | Mostra título, resumo do portal e link para a matéria original. |

O navegador do visitante **nunca** chama essas fontes: o servidor busca, guarda em cache e entrega a página pronta. Isso protege as chaves, respeita os limites gratuitos e deixa o site rápido.

Para trocar ou acrescentar fontes de notícias, edite `FEEDS` em `lib/dados.ts`.

## 4. Testes

```bash
npm test          # testa os leitores de cada fonte com as respostas gravadas em fixtures/
npm run typecheck
```

Para ver o site inteiro com as respostas gravadas (valores de teste, não reais):

```bash
DADOS_MODO=fixtures npm run dev
```

## 5. Publicar (fase 6, resumo)

1. Suba este projeto para um repositório **privado** no GitHub.
2. Na Vercel, clique em **Add New › Project** e importe o repositório.
3. Em **Settings › Environment Variables**, cadastre `HG_BRASIL_KEY` (e `BRAPI_TOKEN`, se tiver).
4. As páginas que buscam dados já pedem a região de São Paulo (`gru1`), mais perto da B3 e do Tesouro.
5. Depois, ligue o domínio em **Settings › Domains**.

O plano gratuito da Vercel é para uso não comercial; serve enquanto o portal for gratuito.

## 6. Mapa do código

```
app/                 páginas (início, notícias, mercado, estratégia, busca)
app/auth/            retorno do login (Google, X, Facebook) e links de e-mail
app/conta/           criar nova senha
app/api/manter-ativo tarefa diária que evita a pausa do Supabase grátis
middleware.ts        renova a sessão a cada visita
supabase/migracoes/  SQL da tabela de perfis (rodar uma vez no Supabase)
docs/GUIA-LOGIN.md   passo a passo do Supabase, Google, X, Facebook e e-mail
components/          cabeçalho, rodapé, popup de login, ticker, cartões
lib/dados.ts         busca cada fonte, guarda em cache e cai para o exemplo se falhar
lib/fontes/          leitores de cada fonte (sem rede, testáveis) e acesso à rede
lib/exemplo.ts       dados de exemplo (fechamento de 27/11/2026)
lib/conteudo.ts      relatórios e análises (vão para o banco na fase 5)
fixtures/            respostas gravadas para os testes
```

Conteúdo educacional. Não é recomendação de investimento.
