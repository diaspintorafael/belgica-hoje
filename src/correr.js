// node src/correr.js preparar  -> escolhe, reescreve e gera o cartão (fica em estado/pendente.json)
// node src/correr.js publicar  -> publica o pendente no Instagram e regista-o
import { readFileSync, writeFileSync, existsSync, rmSync, mkdirSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { lerTudo } from "./ler.js";
import { gerarCartao } from "./cartao.js";

const PUBLICADAS = "estado/publicadas.json";
const PENDENTE = "estado/pendente.json";
const ler = (f, d) => (existsSync(f) ? JSON.parse(readFileSync(f, "utf8")) : d);
const gravar = (f, v) => writeFileSync(f, JSON.stringify(v, null, 2) + "\n");

const modo = process.argv[2];

if (process.env.PAUSA === "1" || existsSync("PAUSA")) {
  console.log("Em pausa: nada a fazer.");
  process.exit(0);
}

if (modo === "preparar") {
  const { escolherEEscrever } = await import("./escrever.js");
  const publicadas = ler(PUBLICADAS, []);
  const vistos = new Set(publicadas.map((p) => p.link));
  const novas = (await lerTudo({ horas: 8 })).filter((n) => !vistos.has(n.link)).slice(0, 80);
  if (!novas.length) { console.log("Sem notícias novas."); process.exit(0); }

  // No máximo 1 em cada 3 publicações sobre crime ou acidentes (exceto assuntos quentes).
  const semCrime = publicadas.slice(-2).some((p) => p.crime);
  // Menos de 50 minutos desde a última: só sai um assunto crítico (execuções manuais não contam).
  const ultima = publicadas.at(-1)?.data;
  const pressa = process.env.MANUAL !== "true" && !!ultima && Date.now() - Date.parse(ultima) < 50 * 60_000;
  // Quantas vezes cada assunto já saiu hoje (dia da Bélgica), para o limite de 4 por assunto.
  const dia = (d) => new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Brussels" }).format(new Date(d));
  const assuntosHoje = {};
  for (const p of publicadas) if (p.assunto && p.data && dia(p.data) === dia(Date.now())) assuntosHoje[p.assunto] = (assuntosHoje[p.assunto] ?? 0) + 1;
  const escolhida = await escolherEEscrever(novas, publicadas.slice(-40).map((p) => p.titulo), { semCrime, pressa, assuntosHoje });
  if (!escolhida) { console.log("Nenhuma notícia serviu desta vez."); process.exit(0); }

  const id = new Date().toISOString().replace(/[-:]/g, "").slice(0, 13);
  const imagem = `cartoes/${id}.png`;
  gerarCartao(escolhida, imagem);

  // Reel e story (pasta media/, que vai para o ramo "media" sem histórico).
  let reel = null, story = null;
  try {
    const { gerarReel, escolherMusica } = await import("./reel.js");
    rmSync("media", { recursive: true, force: true });
    mkdirSync("media");
    const grande = `media/${id}-2x.png`;
    gerarCartao(escolhida, grande, { formato: "vertical", escala: 2 });
    reel = gerarReel(grande, `media/${id}.mp4`, escolherMusica(id));
    story = `media/${id}-story.jpg`;
    execFileSync("ffmpeg", ["-v", "error", "-y", "-i", grande, "-vf", "scale=1080:1920", "-q:v", "2", story]);
    rmSync(grande);
  } catch (e) {
    console.log(`Sem Reel desta vez (${e.message.split(/\r?\n/)[0]}); publica-se a imagem.`);
    reel = null; story = null;
  }
  gravar(PENDENTE, { ...escolhida, id, imagem, reel, story, preparadaEm: new Date().toISOString() });
  console.log(`Preparada: ${escolhida.titulo} (${escolhida.fonte})`);
} else if (modo === "publicar") {
  const p = ler(PENDENTE, null);
  if (!p) { console.log("Nada pendente."); process.exit(0); }
  const { publicarNoInstagram, publicarReel, publicarStory, renovarToken, quota } = await import("./publicar.js");
  // Margem de segurança: nunca chegar ao limite da Meta (50 em 24 horas, contando posts e stories).
  const MARGEM = 10;
  const q = await quota();
  if (q) console.log(`Quota da Meta: ${q.usado} de ${q.total} nas últimas 24 horas.`);
  if (q && q.usado + 1 > q.total - MARGEM) { console.log("Perto do limite da Meta: fica para mais tarde."); process.exit(0); }
  const comStory = !q || q.usado + 2 <= q.total - MARGEM;
  const base = process.env.IMAGENS_URL?.replace(/\/$/, "");
  const media = process.env.MEDIA_URL?.replace(/\/$/, "");
  if (!base) throw new Error("Falta IMAGENS_URL (endereço público da pasta do repositório).");
  // Legenda: notícia, fonte, uma linha com as palavras que as pessoas pesquisam e hashtags.
  // Sem "tu" nem "você", para soar bem a portugueses e a brasileiros.
  const semAcentos = (t) => t.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]/g, "");
  const tagCategoria = p.categoria ? ` #${semAcentos(p.categoria)}` : "";
  const legenda = [
    p.titulo,
    p.texto,
    `Fonte: ${p.fonte}`,
    "Notícias da Bélgica e de Bruxelas em português, várias vezes por dia: @belgicahoje",
    `#belgica #bruxelas #noticiasbelgica #portuguesesnabelgica #brasileirosnabelgica #comunidadeportuguesa #brasileirosnoexterior${tagCategoria}`,
  ].join("\n\n");
  let post = null, tipo = "imagem";
  if (p.reel && media) {
    try {
      post = await publicarReel({ videoUrl: `${media}/${p.reel.replace(/^media\//, "")}`, legenda });
      tipo = "reel";
    } catch (e) {
      console.log(`O Reel falhou (${e.message}); publica-se a imagem.`);
    }
  }
  if (!post) post = await publicarNoInstagram({ imagemUrl: `${base}/${p.imagem}`, legenda });
  let story = null;
  if (p.story && media && comStory) {
    try { story = await publicarStory({ imagemUrl: `${media}/${p.story.replace(/^media\//, "")}` }); }
    catch (e) { console.log(`A story falhou: ${e.message}`); }
  }
  const publicadas = ler(PUBLICADAS, []);
  publicadas.push({ id: p.id, titulo: p.titulo, categoria: p.categoria, fonte: p.fonte, link: p.link, crime: Boolean(p.crime), quente: Boolean(p.quente), critico: Boolean(p.critico), assunto: p.assunto || null, tipo, post, story, data: new Date().toISOString() });
  gravar(PUBLICADAS, publicadas.slice(-500));
  rmSync(PENDENTE);
  console.log(`Publicada (${tipo}${story ? " + story" : ""}): ${p.titulo}`);
  await renovarToken();
} else {
  console.error("Uso: node src/correr.js preparar|publicar");
  process.exit(1);
}
