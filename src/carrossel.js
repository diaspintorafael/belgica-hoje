// Carrossel do TikTok: duas vezes por dia junta as notícias publicadas no Instagram que ainda
// não foram para o TikTok e envia-as como rascunho de fotos (o Rafael publica com um toque).
//   depois das 12:00 -> carrossel da manhã;   depois das 21:00 -> carrossel da tarde e noite.
// node src/carrossel.js            -> só envia se for altura
// node src/carrossel.js --forcar   -> envia já o que houver (teste)
import { readFileSync, writeFileSync, existsSync, mkdirSync, rmSync, readdirSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { gerarCartao } from "./cartao.js";
import { carrosselParaRascunho } from "./tiktok.js";

const PUBLICADAS = "estado/publicadas.json";
const ENVIADAS = "estado/tiktok-enviadas.json";
const SITE = "https://diaspintorafael.github.io/belgica-hoje";
const ler = (f, d) => (existsSync(f) ? JSON.parse(readFileSync(f, "utf8")) : d);
const forcar = process.argv.includes("--forcar");

if (process.env.PAUSA === "1" || existsSync("PAUSA")) { console.log("Em pausa."); process.exit(0); }

const partes = Object.fromEntries(new Intl.DateTimeFormat("en-CA", {
  timeZone: "Europe/Brussels", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", hourCycle: "h23",
}).formatToParts(new Date()).map((x) => [x.type, x.value]));
const dia = `${partes.year}-${partes.month}-${partes.day}`;
const hora = Number(partes.hour);

const enviadas = ler(ENVIADAS, { ids: [], lotes: [] });
const feitosHoje = enviadas.lotes.filter((l) => l.dia === dia).map((l) => l.periodo);
let periodo = null;
if (hora >= 21 && !feitosHoje.includes("noite")) periodo = "noite";
else if (hora >= 12 && hora < 21 && !feitosHoje.includes("manha")) periodo = "manha";
if (forcar) periodo = hora < 17 ? "manha" : "noite";
if (!periodo) { console.log("Ainda não é altura do carrossel do TikTok."); process.exit(0); }

const limite = Date.now() - 36 * 3600_000;
const pendentes = ler(PUBLICADAS, []).filter((p) => !enviadas.ids.includes(p.id) && Date.parse(p.data) > limite).slice(-34);
if (pendentes.length < (forcar ? 1 : 2)) { console.log(`Só ${pendentes.length} notícia(s) por enviar; fica para o próximo carrossel.`); process.exit(0); }

// Imagens verticais (1080x1920, JPEG) numa pasta do GitHub Pages, que o TikTok vai buscar.
const lote = `${dia}-${periodo}`;
mkdirSync("docs/tiktok", { recursive: true });
for (const d of readdirSync("docs/tiktok")) rmSync(`docs/tiktok/${d}`, { recursive: true, force: true });
const pasta = `docs/tiktok/${lote}`;
mkdirSync(pasta, { recursive: true });
const quando = periodo === "manha" ? "manhã" : "tarde e noite";
const dataLonga = new Intl.DateTimeFormat("pt-PT", { day: "numeric", month: "long", timeZone: "Europe/Brussels" }).format(new Date());
const slides = [
  { titulo: `As notícias da ${periodo === "manha" ? "manhã" : "tarde e da noite"} na Bélgica`, categoria: "Resumo", fonte: "jornais belgas", data: new Date() },
  ...pendentes.map((p) => ({ titulo: p.titulo, categoria: p.categoria || "Bélgica", fonte: p.fonte, data: new Date(p.data) })),
];
const imagens = slides.map((s, i) => {
  const nome = String(i).padStart(2, "0");
  const png = `${pasta}/${nome}.png`;
  gerarCartao(s, png, { formato: "vertical" });
  execFileSync("ffmpeg", ["-v", "error", "-y", "-i", png, "-q:v", "2", `${pasta}/${nome}.jpg`]);
  rmSync(png);
  return `${SITE}/tiktok/${lote}/${nome}.jpg`;
});

// Publica as imagens no GitHub Pages e espera que fiquem online.
const git = (...a) => execFileSync("git", a, { stdio: "inherit" });
git("add", "-A", "docs/tiktok");
git("commit", "-q", "-m", `Carrossel do TikTok (${lote})`);
git("pull", "-q", "--rebase");
git("push", "-q");
const ultima = imagens.at(-1);
let online = false;
for (let i = 0; i < 60 && !online; i++) {
  await new Promise((r) => setTimeout(r, 10_000));
  try { online = (await fetch(ultima, { method: "HEAD", cache: "no-store" })).ok; } catch {}
}
if (!online) throw new Error(`As imagens não ficaram online a tempo (${ultima}).`);

const lista = pendentes.map((p, i) => `${i + 1}. ${p.titulo}`).join("\n");
const descricao = [
  `Notícias da Bélgica em português · ${quando} de ${dataLonga}`,
  lista,
  "Fontes: jornais belgas. Notícias da Bélgica em português, todos os dias: @belgicahoje",
  "#belgica #bruxelas #noticiasbelgica #portuguesesnabelgica #brasileirosnabelgica #comunidadeportuguesa",
].join("\n\n");
const r = await carrosselParaRascunho({ imagens, titulo: `Bélgica Hoje · ${quando}, ${dataLonga}`, descricao });

enviadas.ids.push(...pendentes.map((p) => p.id));
enviadas.ids = enviadas.ids.slice(-300);
enviadas.lotes.push({ dia, periodo, noticias: pendentes.length, publish_id: r.publish_id, estado: r.estado, data: new Date().toISOString() });
enviadas.lotes = enviadas.lotes.slice(-60);
writeFileSync(ENVIADAS, JSON.stringify(enviadas, null, 2) + "\n");
console.log(`Carrossel da ${quando} enviado para os rascunhos do TikTok: ${pendentes.length} notícias (${r.estado}).`);
