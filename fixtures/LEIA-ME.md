# Respostas gravadas para teste

Estes arquivos seguem o formato documentado de cada fonte, mas os valores são **de teste**:
alguns copiam o fechamento de 27/11/2026, outros foram inventados para exercitar os leitores
(por exemplo, OIBR3 e AMER3 estão na lista da brapi com variações extremas para provar que
ações fora do Ibovespa não entram no ranking).

Use `DADOS_MODO=fixtures npm run dev` para ver o site com eles. Nunca publique o site nesse modo.

## Portfolio (adicionadas em 04/12/2026)

- `brapi-quote-list-todos.json`: a lista de ações da brapi acima, mais alguns ETFs e FIIs com preços **inventados** para teste (formato da brapi com paginação).
- `coingecko-simple-price.json`: preços em reais **inventados** para teste, no formato da CoinGecko (`simple/price` com `include_24hr_change`).

## Operações, top 10 cripto e relatórios (adicionadas em 04/12/2026)

- `coingecko-markets.json`: top 10 por valor de mercado em reais, valores **inventados** para teste, no formato da CoinGecko (`coins/markets`).
- `bcb-ptax.json`: dólar PTAX de venda de 24/11 a 04/12/2026 com valores **inventados** para teste, no formato da API Olinda do Banco Central (`CotacaoDolarPeriodo`).
- `drive-relatorios.json`: lista de arquivos no formato do Google Drive (`files.list`) com ids **inventados**; o download do PDF não funciona no modo de teste.
