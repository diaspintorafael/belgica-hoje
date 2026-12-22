// Ligação ao TikTok (Content Posting API, modo rascunho: o vídeo ou carrossel vai para a caixa
// de entrada da conta e publica-se na app com um toque).
// O refresh token muda a cada uso: fica em estado/tiktok.json, cifrado com uma chave tirada do
// client secret (que só existe nos segredos do GitHub), por isso o repositório público não o expõe.
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";

const API = "https://open.tiktokapis.com";
const FICHEIRO = "estado/tiktok.json";
export const REDIRECT = "https://diaspintorafael.github.io/belgica-hoje/callback.html";

function credenciais() {
  const key = process.env.TIKTOK_CLIENT_KEY?.trim();
  const secret = process.env.TIKTOK_CLIENT_SECRET?.replace(/[\s"']+/g, "");
  if (!key || !secret) throw new Error("Faltam TIKTOK_CLIENT_KEY e TIKTOK_CLIENT_SECRET.");
  return { key, secret, chave: createHash("sha256").update(`belgica-hoje:${secret}`).digest() };
}

function guardar(dados) {
  const { chave } = credenciais();
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", chave, iv);
  const corpo = Buffer.concat([c.update(JSON.stringify(dados), "utf8"), c.final()]);
  writeFileSync(FICHEIRO, JSON.stringify({ iv: iv.toString("base64"), tag: c.getAuthTag().toString("base64"), dados: corpo.toString("base64"), atualizado: new Date().toISOString() }, null, 2) + "\n");
}

function abrir() {
  if (!existsSync(FICHEIRO)) throw new Error("O TikTok ainda não foi autorizado (falta estado/tiktok.json).");
  const { chave } = credenciais();
  const f = JSON.parse(readFileSync(FICHEIRO, "utf8"));
  const d = createDecipheriv("aes-256-gcm", chave, Buffer.from(f.iv, "base64"));
  d.setAuthTag(Buffer.from(f.tag, "base64"));
  return JSON.parse(Buffer.concat([d.update(Buffer.from(f.dados, "base64")), d.final()]).toString("utf8"));
}

async function pedirToken(params) {
  const { key, secret } = credenciais();
  // O TikTok às vezes responde com uma página HTML de erro: tenta até 5 vezes.
  let j;
  for (let t = 1; ; t++) {
    const r = await fetch(`${API}/v2/oauth/token/`, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded", "Cache-Control": "no-cache" },
      body: new URLSearchParams({ client_key: key, client_secret: secret, ...params }),
      signal: AbortSignal.timeout(30_000),
    });
    const texto = await r.text();
    try { j = JSON.parse(texto); break; } catch {
      if (t >= 5) throw new Error(`TikTok (token) respondeu ${r.status}: ${texto.slice(0, 200)}`);
      console.log(`TikTok (token) respondeu ${r.status} sem JSON; nova tentativa daqui a ${t * 20} s.`);
      await new Promise((res) => setTimeout(res, t * 20_000));
    }
  }
  if (!j.access_token) throw new Error(`TikTok (token): ${j.error_description || j.error || JSON.stringify(j).slice(0, 300)}`);
  return j;
}

// Troca o código da página de retorno pelos tokens e guarda-os.
export async function autorizar(codigo) {
  const j = await pedirToken({ code: decodeURIComponent(codigo.trim()), grant_type: "authorization_code", redirect_uri: REDIRECT });
  guardar({ refresh_token: j.refresh_token, open_id: j.open_id, scope: j.scope, refresh_expira: Date.now() + j.refresh_expires_in * 1000 });
  console.log(`TikTok autorizado (permissões: ${j.scope}).`);
}

// Devolve um access token novo e guarda o refresh token que vem com ele.
async function acesso() {
  const atual = abrir();
  const j = await pedirToken({ grant_type: "refresh_token", refresh_token: atual.refresh_token });
  guardar({ ...atual, refresh_token: j.refresh_token, refresh_expira: Date.now() + j.refresh_expires_in * 1000 });
  const dias = Math.round(j.refresh_expires_in / 86400);
  if (dias < 20) console.log(`AVISO: a autorização do TikTok acaba daqui a ${dias} dias.`);
  return j.access_token;
}

async function api(token, caminho, corpo) {
  const r = await fetch(`${API}${caminho}`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json; charset=UTF-8" },
    body: JSON.stringify(corpo),
    signal: AbortSignal.timeout(60_000),
  });
  const j = await r.json();
  if (j.error?.code && j.error.code !== "ok") throw new Error(`TikTok: ${j.error.code} ${j.error.message ?? ""}`.trim());
  return j.data;
}

// Envia um carrossel de fotos para a caixa de entrada (rascunho). As imagens têm de estar
// num endereço verificado na app (https://diaspintorafael.github.io/belgica-hoje/).
export async function carrosselParaRascunho({ imagens, titulo, descricao }) {
  const token = await acesso();
  const { publish_id } = await api(token, "/v2/post/publish/content/init/", {
    post_mode: "MEDIA_UPLOAD",
    media_type: "PHOTO",
    post_info: { title: titulo.slice(0, 90), description: descricao.slice(0, 4000) },
    source_info: { source: "PULL_FROM_URL", photo_cover_index: 0, photo_images: imagens.slice(0, 35) },
  });
  console.log(`Carrossel enviado (${publish_id}); a aguardar o TikTok...`);
  for (let i = 0; i < 30; i++) {
    await new Promise((r) => setTimeout(r, 10_000));
    const s = await api(token, "/v2/post/publish/status/fetch/", { publish_id });
    if (s.status === "SEND_TO_USER_INBOX" || s.status === "PUBLISH_COMPLETE") return { publish_id, estado: s.status };
    if (s.status === "FAILED") throw new Error(`O TikTok recusou o carrossel: ${s.fail_reason}`);
  }
  return { publish_id, estado: "PROCESSING_DOWNLOAD" };
}

// Vídeo (diapositivos, sem som) para a caixa de entrada: alternativa ao carrossel de fotos.
export async function videoParaRascunho({ video }) {
  const token = await acesso();
  const { publish_id } = await api(token, "/v2/post/publish/inbox/video/init/", {
    source_info: { source: "PULL_FROM_URL", video_url: video },
  });
  console.log(`Vídeo enviado (${publish_id}); a aguardar o TikTok...`);
  for (let i = 0; i < 30; i++) {
    await new Promise((r) => setTimeout(r, 10_000));
    const s = await api(token, "/v2/post/publish/status/fetch/", { publish_id });
    if (s.status === "SEND_TO_USER_INBOX" || s.status === "PUBLISH_COMPLETE") return { publish_id, estado: s.status };
    if (s.status === "FAILED") throw new Error(`O TikTok recusou o vídeo: ${s.fail_reason}`);
  }
  return { publish_id, estado: "PROCESSING_DOWNLOAD" };
}

// Estado no TikTok dos últimos envios (para perceber erros ao abrir os rascunhos).
export async function estadoDosEnvios(ids) {
  const token = await acesso();
  for (const publish_id of ids) console.log(publish_id, JSON.stringify(await api(token, "/v2/post/publish/status/fetch/", { publish_id }).catch((e) => e.message)));
}

// node src/tiktok.js estado  -> mostra o estado dos últimos 5 envios
if (process.argv[1]?.replaceAll("\\", "/").endsWith("src/tiktok.js") && process.argv[2] === "estado") {
  const { readFileSync } = await import("node:fs");
  const e = JSON.parse(readFileSync("estado/tiktok-enviadas.json", "utf8"));
  await estadoDosEnvios(e.lotes.slice(-5).map((l) => l.publish_id));
}

// node src/tiktok.js autorizar <código>
if (process.argv[1]?.replaceAll("\\", "/").endsWith("src/tiktok.js") && process.argv[2] === "autorizar") {
  await autorizar(process.argv[3] ?? process.env.CODIGO ?? "");
}
