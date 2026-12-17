// TikTok: depois de cada carrossel do Instagram, envia as mesmas notícias para os rascunhos do
// TikTok, num vídeo vertical sem som (o Rafael publica e escreve a legenda).
// node src/carrossel.js   -> envia o último carrossel do Instagram, se ainda não foi
import { readFileSync, writeFileSync, existsSync, mkdirSync, rmSync, readdirSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { gerarCartao } from "./cartao.js";
import { carrosselParaRascunho, videoParaRascunho } from "./tiktok.js";
import { SLOTS, PROMO, comPromo } from "./horario.js";

const PUBLICADAS = "estado/publicadas.json";
const ENVIADAS = "estado/tiktok-enviadas.json";
const SITE = "https://diaspintorafael.github.io/belgica-hoje";
const ler = (f, d) => (existsSync(f) ? JSON.parse(readFileSync(f, "utf8")) : d);

if (process.env.PAUSA === "1" || existsSync("PAUSA")) { console.log("Em pausa."); process.exit(0); }

const publicadas = ler(PUBLICADAS, []);
const enviadas = ler(ENVIADAS, { ids: [], lotes: [] });
const lote = publicadas.at(-1)?.lote;
if (!lote) { console.log("Ainda não há carrosséis para o TikTok."); process.exit(0); }
const FORCAR = process.argv.includes("--forcar"); // reenviar (ex.: o TikTok deu erro ao abrir o rascunho)
if (!FORCAR && enviadas.lotes.some((l) => l.lote === lote)) { console.log(`O carrossel ${lote} já está nos rascunhos do TikTok.`); process.exit(0); }
const noticias = publicadas.filter((p) => p.lote === lote);
if (!FORCAR && Date.now() - Date.parse(noticias[0].data) > 6 * 3600_000) { console.log("O último carrossel já é antigo; não se envia."); process.exit(0); }

const slot = SLOTS.find((s) => lote.includes(`-${s.id}`)) ?? SLOTS[0];
mkdirSync("docs/tiktok", { recursive: true });
for (const d of readdirSync("docs/tiktok")) rmSync(`docs/tiktok/${d}`, { recursive: true, force: true });
const pasta = `docs/tiktok/${lote}`;
mkdirSync(pasta, { recursive: true });
const slides = [
  { titulo: slot.capa, categoria: "Resumo", fonte: "jornais belgas" },
  ...noticias.map((p) => ({ titulo: p.titulo, categoria: p.categoria || "Bélgica", fonte: p.fonte, data: new Date(p.data) })),
  ...(comPromo(lote) ? [PROMO] : []),
];
const imagens = slides.map((s, i) => {
  const nome = String(i).padStart(2, "0");
  gerarCartao(s, `${pasta}/${nome}.png`, { formato: "vertical" });
  execFileSync("ffmpeg", ["-v", "error", "-y", "-i", `${pasta}/${nome}.png`, "-q:v", "2", `${pasta}/${nome}.jpg`]);
  rmSync(`${pasta}/${nome}.png`);
  return `${SITE}/tiktok/${lote}/${nome}.jpg`;
});

// Vídeo vertical sem som com os mesmos diapositivos (4 s cada). Desde 17/12 é o padrão: os rascunhos
// de fotos davam «Something went wrong» ao abrir no telemóvel. Fotos só com --fotos ou TIKTOK_MODO=fotos.
const VIDEO = !process.argv.includes("--fotos") && process.env.TIKTOK_MODO !== "fotos";
let video = null;
if (VIDEO) {
  execFileSync("ffmpeg", ["-v", "error", "-y", "-framerate", "1/4", "-i", `${pasta}/%02d.jpg`,
    "-f", "lavfi", "-i", "anullsrc=r=44100:cl=stereo", "-shortest",
    "-vf", "fps=30,scale=1080:1920,format=yuv420p", "-c:v", "libx264", "-preset", "medium", "-crf", "20",
    "-c:a", "aac", "-b:a", "64k", "-movflags", "+faststart", `${pasta}/carrossel.mp4`]);
  video = `${SITE}/tiktok/${lote}/carrossel.mp4`;
}

const dataLonga = new Intl.DateTimeFormat("pt-PT", { day: "numeric", month: "long", timeZone: "Europe/Brussels" }).format(new Date());
// Legenda: a notícia principal como gancho, depois cada notícia com o seu parágrafo, as fontes
// verdadeiras e o convite para seguir. Sem "tu" nem "você".
const quando = { manha: "desta manhã", "meio-dia": "do meio-dia", noite: "desta noite" }[slot.id] ?? "de hoje";
const fontes = [...new Set(noticias.map((p) => p.fonte).filter(Boolean))].join(", ");
const descricao = [
  `${noticias[0].titulo}. E mais ${noticias.length - 1} notícias ${quando} na Bélgica, em português.`,
  ...noticias.map((p, i) => (p.texto ? `${i + 1}. ${p.titulo}\n${p.texto}` : `${i + 1}. ${p.titulo}`)),
  `Fontes: ${fontes}.`,
  ...(comPromo(lote) ? [PROMO.legenda] : []),
  "Notícias da Bélgica em português todos os dias às 8h, 12h30 e 19h30. Siga a Bélgica Hoje para não perder nada.",
  "#belgica #bruxelas #noticias #portuguesesnabelgica #brasileirosnabelgica #belgicahoje",
].join("\n\n")
  // O TikTok dava erro ao abrir rascunhos com aspas retas ou com a menção à própria conta.
  .replace(/"([^"]*)"/g, "«$1»").replace(/"/g, "");
// Página com a legenda pronta a copiar (os vídeos em rascunho chegam ao TikTok sem texto).
const esc = (t) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;");
writeFileSync("docs/tiktok/legenda.html", `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Legenda TikTok</title><body style="font:16px system-ui;margin:16px;background:#111;color:#eee">
<textarea id="t" style="width:100%;height:60vh;font:15px system-ui;background:#222;color:#eee;border:0;padding:10px">${esc(descricao)}</textarea>
<button onclick="navigator.clipboard.writeText(document.getElementById('t').value);this.textContent='Copiada'" style="width:100%;padding:16px;font-size:18px;margin-top:10px;background:#fd0;border:0;border-radius:8px">Copiar legenda</button></body>`);

// Publica as imagens no GitHub Pages e espera que fiquem online.
const git = (...a) => execFileSync("git", a, { stdio: "inherit" });
git("add", "-A", "docs/tiktok");
try { execFileSync("git", ["diff", "--cached", "--quiet"]); } catch {
  git("commit", "-q", "-m", `Carrossel do TikTok (${lote})`);
  git("pull", "-q", "--rebase");
  git("push", "-q");
}
let online = false;
for (let i = 0; i < 60 && !online; i++) {
  await new Promise((r) => setTimeout(r, 10_000));
  try { online = (await fetch(video ?? imagens.at(-1), { method: "HEAD", cache: "no-store" })).ok; } catch {}
}
if (!online) throw new Error(`As imagens não ficaram online a tempo (${imagens.at(-1)}).`);

const r = video
  ? await videoParaRascunho({ video })
  : await carrosselParaRascunho({ imagens, titulo: `Bélgica Hoje · ${slot.nome}, ${dataLonga}`, descricao });

enviadas.ids.push(...noticias.map((p) => p.id));
enviadas.ids = enviadas.ids.slice(-300);
enviadas.lotes.push({ lote, noticias: noticias.length, publish_id: r.publish_id, estado: r.estado, data: new Date().toISOString() });
enviadas.lotes = enviadas.lotes.slice(-60);
writeFileSync(ENVIADAS, JSON.stringify(enviadas, null, 2) + "\n");
console.log(`Carrossel ${lote} enviado para os rascunhos do TikTok (${r.estado}).`);
