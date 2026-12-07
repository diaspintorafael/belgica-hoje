// Publica uma imagem no Instagram pela API oficial da Meta ("Instagram API with Instagram Login"):
// basta uma conta profissional, sem página de Facebook. O token é o do login do Instagram.
const GRAPH = "https://graph.instagram.com";

async function chamar(caminho, params) {
  const r = await fetch(`${GRAPH}/${caminho}`, {
    method: "POST",
    body: new URLSearchParams({ ...params, access_token: process.env.IG_TOKEN }),
    signal: AbortSignal.timeout(60_000),
  });
  const j = await r.json();
  if (!r.ok || j.error) throw new Error(`Instagram: ${j.error?.message ?? r.status}`);
  return j;
}

export async function esperarImagem(url, tentativas = 20) {
  for (let i = 0; i < tentativas; i++) {
    const r = await fetch(url, { method: "HEAD" }).catch(() => null);
    if (r?.ok) return;
    await new Promise((ok) => setTimeout(ok, 6000));
  }
  throw new Error(`A imagem não ficou acessível: ${url}`);
}

export async function publicarNoInstagram({ imagemUrl, legenda }) {
  const id = process.env.IG_USER_ID;
  if (!id || !process.env.IG_TOKEN) throw new Error("Faltam IG_USER_ID e IG_TOKEN.");
  await esperarImagem(imagemUrl);
  const { id: creation_id } = await chamar(`${id}/media`, { image_url: imagemUrl, caption: legenda });
  const { id: post } = await chamar(`${id}/media_publish`, { creation_id });
  return post;
}
