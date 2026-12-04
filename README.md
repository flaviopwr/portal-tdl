# Portal Tio da Lancha

Portal dos membros do grupo: cotações, Tesouro Direto, maiores altas e baixas do Ibovespa, notícias, relatórios e estratégia.
Feito em Next.js 15, com o visual da versão creme aprovada na fase 1.

**No ar em https://tiodalanchaclub.com.br** desde 30/11/2026.

**Situação:** dados reais em todos os blocos (fase 3) e login de verdade com Supabase e Google (fase 4). E-mail e senha, Facebook e X ainda desligados. Os relatórios ainda estão no código (fase 5, pausada).

- Como cada serviço está configurado em produção: [`docs/CONFIGURACAO.md`](docs/CONFIGURACAO.md)
- Passo a passo do login (Supabase, Google, e-mail, Facebook e X): [`docs/GUIA-LOGIN.md`](docs/GUIA-LOGIN.md)

Sem as variáveis do Supabase (por exemplo, no seu computador), o site usa o login simulado.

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
| `NEXT_PUBLIC_SUPABASE_URL` e `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Login e contas | Supabase › botão **Connect** do projeto (a URL sem `/rest/v1/`) | Sim, para contas reais |
| `NEXT_PUBLIC_LOGIN_PROVEDORES` | Quais botões sociais aparecem | você define: `google`, depois `google,x,facebook` | Não (padrão: `google`) |
| `NEXT_PUBLIC_LOGIN_EMAIL` | Liga e-mail e senha | `sim` só depois do SMTP próprio | Não (padrão: desligado) |
| `CRON_SECRET` | Protege a tarefa diária que mantém o Supabase ativo | qualquer texto longo e aleatório (marcar como *Sensitive*) | Sim, na Vercel (Production) |

Sem uma chave, ou se uma fonte cair, o bloco correspondente mostra o fechamento de 27/11/2026 e um aviso em amarelo. O resto do site continua funcionando.

**Nunca** coloque as chaves no código nem no GitHub: elas ficam só no `.env.local` (no seu computador) e nas variáveis de ambiente da Vercel. Depois de criar ou mudar uma variável na Vercel, faça **Redeploy**.

## 3. De onde vem cada dado

| Bloco | Fonte | Atualização | Observações |
|---|---|---|---|
| Ticker | HG Brasil `/finance` (uma chamada) | a cada 15 min | A HG atualiza de 15 a 45 min no pregão. Plano grátis: 400 chamadas/dia; o site usa no máximo 96. |
| Altas e baixas | brapi `/api/quote/list` + carteira do Ibovespa da B3 | a cada 30 min | Plano grátis da brapi tem cerca de 30 min de atraso. Só entram ações da carteira do Ibovespa. |
| Carteira do Ibovespa | B3 (carteira do dia) | 1 vez por dia | Se a B3 não responder, usa a lista gravada em `lib/carteira-ibovespa.json` (76 ações, set–dez/2026). Atualize essa lista em janeiro, maio e setembro. |
| Tesouro Direto | CSV oficial do Tesouro Transparente (~14 MiB) | a cada 6 h | O arquivo sai uma vez por dia, com as taxas da manhã. O site guarda só o resultado (poucos KB). O arquivo traz taxa também de títulos que saíram de venda, por isso o site mostra só a lista `TESOURO_PREFERIDOS` (`lib/fontes/leitores.ts`); atualize em janeiro. Se a lista ficar velha, cada tipo aparece com os vencimentos mais longos. |
| Portfolio: ações e ETFs | brapi `/api/quote/list`, todas as páginas (sem token) | a cada 30 min | Preço de qualquer código da B3. |
| Portfolio: cripto | CoinGecko `simple/price` (sem chave; `COINGECKO_DEMO_KEY` opcional) | a cada 10 min | 25 criptos em reais; a CoinGecko exige citar a fonte (o link aparece na sessão Cripto). |
| Portfolio: Tesouro | o mesmo CSV do Tesouro | a cada 6 h | Preço de resgate (PU de venda) de todos os títulos do dia. |
| Portfolio: dólar das operações de cripto | Banco Central, API Olinda `CotacaoDolarPeriodo` (PTAX de venda) | a cada 6 h | A operação de cripto é informada em US$ e convertida pelo PTAX da data (fim de semana e feriado: último dia útil). |
| Início: top 10 cripto | CoinGecko `coins/markets` em reais, por valor de mercado | a cada 10 min | Preço, variação de 24 h e valor de mercado; cita a CoinGecko com link. |
| Estratégia: relatório semanal | Google Drive, pasta Finance › Report › reports (e subpastas por ano), com conta de serviço só leitura via federação OIDC da Vercel (sem chave) | a cada 10 min | Só arquivos `Relatorio_Semanal_AAAA-MM-DD.pdf`; o PDF é entregue por `/relatorios/[id]` só para membros logados. |
| Notícias | RSS do InfoMoney (feed geral, filtrado pelas categorias de mercado) e de Mercados do Money Times | a cada 15 min | Mostra título, resumo do portal e link para a matéria original. Loterias, futebol e afins ficam de fora. |

O navegador do visitante **nunca** chama essas fontes: o servidor busca, guarda em cache e entrega a página pronta. Isso protege as chaves, respeita os limites gratuitos e deixa o site rápido.

Para trocar ou acrescentar fontes de notícias, edite `FEEDS` em `lib/dados.ts` (com `categorias` para filtrar um feed geral).

## 4. Testes

```bash
npm test          # testa os leitores de cada fonte com as respostas gravadas em fixtures/
npm run typecheck
```

Para ver o site inteiro com as respostas gravadas (valores de teste, não reais):

```bash
DADOS_MODO=fixtures npm run dev
```

## 5. Publicação

Publicado na Vercel a partir deste repositório: cada envio à `main` vai ao ar sozinho em 1 a 2 minutos. Domínio, DNS, variáveis de ambiente e contas externas estão em [`docs/CONFIGURACAO.md`](docs/CONFIGURACAO.md).

- As páginas que buscam dados pedem a região de São Paulo (`gru1`), mais perto da B3 e do Tesouro.
- O plano gratuito da Vercel é para uso não comercial; serve enquanto o portal for gratuito.

## 6. Mapa do código

```
app/                 páginas (início, notícias, mercado, estratégia, busca)
app/auth/            retorno do login (Google, X, Facebook) e links de e-mail
app/conta/           configurações do perfil (com excluir conta) e criar nova senha
app/portfolio/       carteira do membro (login obrigatório): operações com data, Dashboard, alocação; acoes.ts roda no servidor
app/relatorios/[id]  entrega o PDF do relatório semanal (só para membros)
app/api/diario/      tarefa diária: mantém o Supabase ativo e grava o histórico das carteiras
app/api/manter-ativo tarefa diária que evita a pausa do Supabase grátis
middleware.ts        renova a sessão a cada visita
supabase/migracoes/  SQL do banco (rodar cada arquivo uma vez no Supabase, em ordem)
public/municipios/   cidades de cada estado (IBGE), para o campo Cidade
docs/GUIA-LOGIN.md   passo a passo do Supabase, Google, e-mail, Facebook e X
docs/CONFIGURACAO.md configuração de produção (sem segredos)
components/          cabeçalho, rodapé, popup de login, ticker, cartões
lib/dados.ts         busca cada fonte, guarda em cache e cai para o exemplo se falhar
lib/operacoes.ts     operações de compra e venda: preço médio, fluxos e validação (testável)
lib/carteira-servidor.ts  carteira anônima: código do membro (HMAC) e chamadas ao banco, só no servidor
lib/relatorios.ts    relatórios semanais no Google Drive (conta de serviço só leitura, federação OIDC da Vercel, sem chave)
lib/fontes/          leitores de cada fonte (sem rede, testáveis) e acesso à rede
lib/exemplo.ts       dados de exemplo (fechamento de 27/11/2026)
lib/conteudo.ts      relatórios e análises (vão para o banco na fase 5)
content/legal/       Termos de uso e Política de privacidade (Markdown; edite aqui e a data no topo)
fixtures/            respostas gravadas para os testes
```

Conteúdo educacional. Não é recomendação de investimento.
