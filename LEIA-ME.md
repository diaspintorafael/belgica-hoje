# Bélgica Hoje

Página de Instagram automática: notícias da Bélgica em português neutro, para portugueses e brasileiros.

## Como funciona
1. `src/ler.js` lê os feeds dos jornais belgas (`src/fontes.js`).
2. `src/escrever.js` pede ao Claude Code (`claude -p`, com a subscrição Max, sem chave da API) para escolher a notícia mais útil e reescrevê-la.
3. `src/cartao.js` gera o cartão 1080x1350 (arquivo e reserva) e o cartão vertical 1080x1920.
4. `src/reel.js` faz o Reel de 7 segundos (aproximação lenta + música CC0 de `musica/`, ver `musica/LICENCAS.md`).
5. `src/publicar.js` publica o Reel (também no feed) e a story; se o Reel falhar, publica a imagem.
6. `.github/workflows/noticias.yml` acorda a cada 20 minutos; `src/hora.js` só deixa publicar se passaram 50 minutos desde a última notícia e se forem 07:00–21:59 na Bélgica (até 15 por dia, hora de verão incluída).
   O Reel e a story vão para o ramo `media`, que é substituído a cada execução (o repositório não cresce com vídeos).

## Pausar
Criar a variável `PAUSA` = `1` no repositório (Settings → Variables), ou desativar o workflow.

## Ligações (a funcionar desde 07/12/2026)
- App da Meta "Bélgica Hoje" (ID 3094760117531166), no portfólio de empresa "Bélgica Hoje", com a @belgicahoje como Instagram Tester.
- ID da conta de Instagram: 17841459215665610 (está no workflow; não é segredo).
- Segredos no repositório: `CLAUDE_CODE_OAUTH_TOKEN` (gerado com `claude setup-token`) e `IG_TOKEN` (gerado no painel da Meta → Casos de utilização → Instagram API → "Generate token").
- O repositório tem de ser público (o Instagram vai buscar a imagem a um endereço público).
- Primeiro post: 07/12/2026, run 7 (imagem). Primeiro Reel + story: run 8.

## A vigiar
- Token do Instagram: é um token de utilizador de sistema da Meta, que não expira (confirmado na run 8). Se um dia a publicação falhar por causa do token, gera-se outro no painel e troca-se o segredo `IG_TOKEN`; o GitHub manda email quando uma run falha.
