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

async function obter(caminho, params) {
  const u = new URL(`${graph()}/${caminho}`);
  for (const [k, v] of Object.entries({ ...params, access_token: process.env.IG_TOKEN.replace(/[\s"']+/g, "") })) u.searchParams.set(k, v);
  const j = await fetch(u, { signal: AbortSignal.timeout(30_000) }).then((r) => r.json());
  if (j.error) throw new Error(`Instagram: ${j.error.message}`);
  return j;
}

// Os vídeos são processados pelo Instagram antes de se poderem publicar.
async function esperarContentor(id, minutos = 5) {
  const fim = Date.now() + minutos * 60_000;
  while (Date.now() < fim) {
    const { status_code, status } = await obter(id, { fields: "status_code,status" });
    if (status_code === "FINISHED") return;
    if (status_code === "ERROR" || status_code === "EXPIRED") throw new Error(`Instagram recusou o vídeo: ${status ?? status_code}`);
    await new Promise((ok) => setTimeout(ok, 8000));
  }
  throw new Error("O Instagram demorou demasiado a processar o vídeo.");
}

function conta() {
  const id = process.env.IG_USER_ID;
  if (!id || !process.env.IG_TOKEN) throw new Error("Faltam IG_USER_ID e IG_TOKEN.");
  return id;
}

export async function publicarNoInstagram({ imagemUrl, legenda }) {
  const id = conta();
  await esperarImagem(imagemUrl);
  const { id: creation_id } = await chamar(`${id}/media`, { image_url: imagemUrl, caption: legenda });
  // O Instagram precisa de uns segundos para processar a imagem antes de publicar.
  await new Promise((ok) => setTimeout(ok, 10_000));
  const { id: post } = await chamar(`${id}/media_publish`, { creation_id });
  return post;
}

// Reel que também aparece no feed e na grelha do perfil.
export async function publicarReel({ videoUrl, legenda }) {
  const id = conta();
  await esperarImagem(videoUrl);
  const { id: creation_id } = await chamar(`${id}/media`, {
    media_type: "REELS", video_url: videoUrl, caption: legenda, share_to_feed: "true", thumb_offset: "3500",
  });
  await esperarContentor(creation_id);
  const { id: post } = await chamar(`${id}/media_publish`, { creation_id });
  return post;
}

// Carrossel de fotos (2 a 10 imagens JPEG): um contentor por imagem e depois o do carrossel.
export async function publicarCarrossel({ imagens, legenda }) {
  const id = conta();
  if (imagens.length < 2 || imagens.length > 10) throw new Error(`Um carrossel leva entre 2 e 10 imagens (vieram ${imagens.length}).`);
  for (const u of imagens) await esperarImagem(u);
  const filhos = [];
  for (const u of imagens) {
    const { id: c } = await chamar(`${id}/media`, { image_url: u, is_carousel_item: "true" });
    filhos.push(c);
  }
  for (const c of filhos) await esperarContentor(c, 2);
  const { id: creation_id } = await chamar(`${id}/media`, { media_type: "CAROUSEL", children: filhos.join(","), caption: legenda });
  await esperarContentor(creation_id, 3);
  const { id: post } = await chamar(`${id}/media_publish`, { creation_id });
  return post;
}

export async function publicarStory({ imagemUrl }) {
  const id = conta();
  await esperarImagem(imagemUrl);
  const { id: creation_id } = await chamar(`${id}/media`, { media_type: "STORIES", image_url: imagemUrl });
  await esperarContentor(creation_id, 2);
  const { id: story } = await chamar(`${id}/media_publish`, { creation_id });
  return story;
}

// Renova o token do Instagram Login (dura 60 dias e só renova depois de 24 h de idade).
// Corre depois de cada publicação; não mostra o token, só os dias que faltam.
// Quanto da quota diária da Meta já foi usado (publicações pela API nas últimas 24 horas).
// Devolve { usado, total } ou null se não der para saber.
export async function quota() {
  try {
    const j = await obter(`${conta()}/content_publishing_limit`, { fields: "quota_usage,config" });
    const d = j.data?.[0];
    if (!d) return null;
    return { usado: Number(d.quota_usage ?? 0), total: Number(d.config?.quota_total ?? 50) };
  } catch (e) {
    console.log(`Não deu para ver a quota: ${e.message}`);
    return null;
  }
}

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
