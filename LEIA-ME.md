# Bélgica Hoje

Página de Instagram automática: notícias da Bélgica em português neutro, para portugueses e brasileiros.

## Como funciona (desde 09/12/2026: três carrosséis por dia)
1. `src/ler.js` lê os feeds dos jornais belgas (`src/fontes.js`).
2. `src/escrever.js` pede ao Claude Code (`claude -p`, Opus com esforço alto, subscrição Max, sem chave da API) para escolher 4 a 6 notícias belgas e escrevê-las; um segundo pedido revê o texto contra os originais.
3. `src/correr.js` gera a capa + uma imagem por notícia (1080x1350 JPEG, `src/cartao.js`, em `cartoes/<lote>/`) e a story (capa vertical, ramo `media`), e monta a legenda (título, um parágrafo e fonte de cada notícia).
4. `src/publicar.js` publica o carrossel de fotos e a story no Instagram (sem som).
5. `src/carrossel.js` + `src/tiktok.js` enviam o mesmo carrossel (fotos verticais) para os rascunhos do TikTok; as imagens vão para o GitHub Pages (`docs/tiktok/`).
6. Horário em `src/horario.js`: 08:00, 12:30 e 19:30 na Bélgica (janela de 3 horas). O job "seguinte" do workflow espera pela próxima hora e lança a execução seguinte; `src/hora.js` decide se é altura.
   `src/reel.js` e `musica/` já não se usam (ficaram para o caso de voltarem os Reels).

## TikTok
App "Bélgica Hoje" em developers.tiktok.com, modo Sandbox "Rascunhos" (a publicação direta não é aprovada para contas próprias). Variável `TIKTOK_CLIENT_KEY`, segredo `TIKTOK_CLIENT_SECRET`; o refresh token fica cifrado em `estado/tiktok.json` (dura 180 dias e renova-se a cada uso). Para voltar a autorizar: workflow "TikTok" → autorizar, com o código da página `docs/callback.html`. Para desligar o TikTok: variável `TIKTOK` = `desligado`.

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
