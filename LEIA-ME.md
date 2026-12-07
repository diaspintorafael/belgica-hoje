# Bélgica Hoje

Página de Instagram automática: notícias da Bélgica em português neutro, para portugueses e brasileiros.

## Como funciona
1. `src/ler.js` lê os feeds dos jornais belgas (`src/fontes.js`).
2. `src/escrever.js` pede ao Claude Code (`claude -p`, com a subscrição Max, sem chave da API) para escolher a notícia mais útil e reescrevê-la.
3. `src/cartao.js` gera o cartão 1080x1350 com o design da marca.
4. `src/publicar.js` publica no Instagram pela API oficial da Meta.
5. `.github/workflows/noticias.yml` corre tudo 7 vezes por dia.

## Pausar
Criar a variável `PAUSA` = `1` no repositório (Settings → Variables), ou desativar o workflow.

## Falta para arrancar
- Conta de Instagram profissional @belgicahoje (não precisa de página de Facebook: usa a "Instagram API with Instagram Login").
- Segredos no repositório: `CLAUDE_CODE_OAUTH_TOKEN` (gerado com `claude setup-token`), `IG_USER_ID`, `IG_TOKEN`.
- O repositório tem de ser público (o Instagram vai buscar a imagem a um endereço público).

## Por testar
- `src/escrever.js` e `src/publicar.js` ainda não correram: faltam o token do Claude (o `claude` do terminal não tem sessão iniciada) e a conta de Instagram.
- O tipo de letra do cartão no servidor (Linux) pode ser diferente do do Windows; confirmar no primeiro cartão.
- Os horários do workflow estão em UTC para a hora de inverno; no verão saem uma hora mais tarde.
