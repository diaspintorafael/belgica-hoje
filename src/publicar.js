// Publica uma imagem no Instagram pela API oficial da Meta.
// O token do Instagram Login começa por "IGAA" e usa graph.instagram.com;
// um token de utilizador de sistema (Facebook) começa por "EAA" e usa graph.facebook.com.
function graph() {
  const t = (process.env.IG_TOKEN || "").trim();
  return t.startsWith("EAA") ? "https://graph.facebook.com/v23.0" : "https://graph.instagram.com";
}

async function chamar(caminho, params) {
  const r = await fetch(`${graph()}/${caminho}`, {
    method: "POST",
    body: new URLSearchParams({ ...params, access_token: process.env.IG_TOKEN.replace(/[\s"']+/g, "") }),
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
  // O Instagram precisa de uns segundos para processar a imagem antes de publicar.
  await new Promise((ok) => setTimeout(ok, 10_000));
  const { id: post } = await chamar(`${id}/media_publish`, { creation_id });
  return post;
}

// Renova o token do Instagram Login (dura 60 dias e só renova depois de 24 h de idade).
// Corre depois de cada publicação; não mostra o token, só os dias que faltam.
export async function renovarToken() {
  const t = (process.env.IG_TOKEN || "").replace(/[\s"']+/g, "");
  if (!t.startsWith("IG")) { console.log("Token sem prazo de 60 dias: nada a renovar."); return; }
  const u = new URL("https://graph.instagram.com/refresh_access_token");
  u.searchParams.set("grant_type", "ig_refresh_token");
  u.searchParams.set("access_token", t);
  const j = await fetch(u, { signal: AbortSignal.timeout(30_000) }).then((r) => r.json()).catch((e) => ({ error: { message: e.message } }));
  if (j.error) { console.log(`Renovação do token: ${j.error.message}`); return; }
  const dias = Math.round((j.expires_in || 0) / 86400);
  console.log(`Token renovado: válido por mais ${dias} dias${j.access_token === t ? " (mesmo token)" : " (a Meta devolveu um token novo: atualizar o segredo IG_TOKEN)"}.`);
}
