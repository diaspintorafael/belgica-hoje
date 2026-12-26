// node src/correr.js preparar  -> escolhe e escreve as notícias do carrossel e gera as imagens (estado/pendente.json)
// node src/correr.js publicar  -> publica o carrossel e as stories (uma por notícia) no Instagram e regista as notícias
// Três carrosséis por dia (ver src/horario.js): capa + uma imagem por notícia, sem som.
import { readFileSync, writeFileSync, existsSync, rmSync, mkdirSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { lerTudo } from "./ler.js";
import { gerarCartao } from "./cartao.js";
import { slotAtual, feito, belgica, PROMO, comPromo } from "./horario.js";

const PUBLICADAS = "estado/publicadas.json";
const PENDENTE = "estado/pendente.json";
const ler = (f, d) => (existsSync(f) ? JSON.parse(readFileSync(f, "utf8")) : d);
const gravar = (f, v) => writeFileSync(f, JSON.stringify(v, null, 2) + "\n");
const LIMITE_LEGENDA = 2200;
const HASHTAGS = "#belgica #bruxelas #noticiasbelgica #portuguesesnabelgica #brasileirosnabelgica #comunidadeportuguesa #brasileirosnoexterior";

const modo = process.argv[2];

if (process.env.PAUSA === "1" || existsSync("PAUSA")) {
  console.log("Em pausa: nada a fazer.");
  process.exit(0);
}

const dataLonga = () => new Intl.DateTimeFormat("pt-PT", { day: "numeric", month: "long", timeZone: "Europe/Brussels" }).format(new Date());

// Legenda: cada notícia com título, um parágrafo e a fonte. Sem "tu" nem "você".
function legendaDe(capa, noticias, promo = false) {
  return [
    `${capa} · ${dataLonga()}`,
    ...noticias.map((n, i) => `${i + 1}. ${n.titulo}\n${n.texto}\nFonte: ${n.fonte}`),
    ...(promo ? [PROMO.legenda] : []),
    "Notícias da Bélgica e de Bruxelas em português, três vezes por dia: @belgicahoje",
    HASHTAGS,
  ].join("\n\n");
}

// Carrossel desta execução: o da hora atual; numa execução manual fora de horas, um "extra".
function loteAtual(publicadas) {
  const s = slotAtual();
  if (s && !feito(publicadas, s.lote)) return s;
  const { dia, h, m } = belgica();
  const base = s ?? { id: "manha", nome: "manhã", capa: "As notícias da manhã na Bélgica" };
  return { ...base, dia, lote: `${dia}-extra-${String(h).padStart(2, "0")}${String(m).padStart(2, "0")}` };
}

if (modo === "preparar") {
  const { escolherEEscrever } = await import("./escrever.js");
  const publicadas = ler(PUBLICADAS, []);
  const vistos = new Set(publicadas.map((p) => p.link));
  // Notícias desde o carrossel anterior (entre 6 e 16 horas para trás).
  const ultima = publicadas.at(-1)?.data ? Date.parse(publicadas.at(-1).data) : 0;
  const horas = Math.min(16, Math.max(6, Math.ceil((Date.now() - ultima) / 3600_000) + 1));
  const novas = (await lerTudo({ horas })).filter((n) => !vistos.has(n.link)).slice(0, 100);
  if (!novas.length) { console.log("Sem notícias novas."); process.exit(0); }

  // Execuções automáticas: se outra execução já publicou o carrossel desta hora, não repetir.
  const agora = slotAtual();
  if (process.env.MANUAL !== "true" && (!agora || feito(publicadas, agora.lote))) {
    console.log("O carrossel desta hora já saiu (ou ainda não é hora): nada a fazer.");
    process.exit(0);
  }
  const slot = loteAtual(publicadas);
  let noticias = await escolherEEscrever(novas, publicadas.slice(-60).map((p) => p.titulo), { periodo: slot.nome });

  // No máximo um terço sobre crime ou acidentes (os assuntos quentes não contam para o limite).
  const maxCrime = Math.max(1, Math.floor(noticias.length / 3));
  let crimes = 0;
  noticias = noticias.filter((n) => !n.crime || n.quente || ++crimes <= maxCrime);
  // A legenda tem de caber no limite do Instagram: tira as menos importantes se for preciso.
  const promo = comPromo(slot.lote);
  while (noticias.length > 1 && legendaDe(slot.capa, noticias, promo).length > LIMITE_LEGENDA) noticias.pop();
  if (noticias.length < 2) { console.log(`Só ${noticias.length} notícia(s) boa(s) para o carrossel; tenta mais tarde.`); process.exit(0); }

  // Imagens: capa + uma por notícia (1080x1350, JPEG) e uma story vertical por notícia.
  const pasta = `cartoes/${slot.lote}`;
  rmSync(pasta, { recursive: true, force: true });
  mkdirSync(pasta, { recursive: true });
  const capa = { titulo: slot.capa, categoria: "Resumo", fonte: "jornais belgas" };
  const imagens = [capa, ...noticias, ...(promo ? [PROMO] : [])].map((n, i) => {
    const nome = `${pasta}/${String(i).padStart(2, "0")}`;
    gerarCartao(n, `${nome}.png`);
    execFileSync("ffmpeg", ["-v", "error", "-y", "-i", `${nome}.png`, "-q:v", "2", `${nome}.jpg`]);
    rmSync(`${nome}.png`);
    return `${nome}.jpg`;
  });
  rmSync("media", { recursive: true, force: true });
  mkdirSync("media");
  const stories = [...noticias, ...(promo ? [PROMO] : [])].map((n, i) => {
    const nome = `media/${slot.lote}-${String(i + 1).padStart(2, "0")}`;
    gerarCartao(n, `${nome}.png`, { formato: "vertical" });
    execFileSync("ffmpeg", ["-v", "error", "-y", "-i", `${nome}.png`, "-q:v", "2", `${nome}.jpg`]);
    rmSync(`${nome}.png`);
    return `${nome}.jpg`;
  });

  gravar(PENDENTE, { lote: slot.lote, periodo: slot.nome, capa: slot.capa, noticias, imagens, stories, promo, legenda: legendaDe(slot.capa, noticias, promo), preparadaEm: new Date().toISOString() });
  console.log(`Carrossel da ${slot.nome} preparado (${noticias.length} notícias):\n${noticias.map((n) => `- ${n.titulo} (${n.fonte})`).join("\n")}`);
} else if (modo === "publicar") {
  const p = ler(PENDENTE, null);
  if (!p) { console.log("Nada pendente."); process.exit(0); }
  const { publicarCarrossel, publicarStory, renovarToken, quota } = await import("./publicar.js");
  const base = process.env.IMAGENS_URL?.replace(/\/$/, "");
  const media = process.env.MEDIA_URL?.replace(/\/$/, "");
  if (!base) throw new Error("Falta IMAGENS_URL (endereço público da pasta do repositório).");
  // Margem de segurança: nunca chegar ao limite da Meta (50 em 24 horas).
  const MARGEM = 10;
  const q = await quota();
  if (q) console.log(`Quota da Meta: ${q.usado} de ${q.total} nas últimas 24 horas.`);
  if (q && q.usado + 1 > q.total - MARGEM) { console.log("Perto do limite da Meta: fica para mais tarde."); process.exit(0); }
  // Stories: as que couberem na quota depois do carrossel.
  const livres = q ? Math.max(0, q.total - MARGEM - q.usado - 1) : 99;

  const post = await publicarCarrossel({ imagens: p.imagens.map((f) => `${base}/${f}`), legenda: p.legenda });
  const stories = [];
  for (const [i, f] of (p.stories ?? []).entries()) {
    if (!media || i >= livres) break;
    try { stories[i] = await publicarStory({ imagemUrl: `${media}/${f.replace(/^media\//, "")}` }); }
    catch (e) { console.log(`A story ${i + 1} falhou: ${e.message}`); }
  }
  const publicadas = ler(PUBLICADAS, []);
  const data = new Date().toISOString();
  publicadas.push(...p.noticias.map((n, i) => ({
    id: `${p.lote}-${i + 1}`, lote: p.lote, titulo: n.titulo, texto: n.texto, categoria: n.categoria, fonte: n.fonte, link: n.link,
    crime: n.crime, quente: n.quente, assunto: n.assunto || null, tipo: "carrossel", post, story: stories[i] ?? null, data,
  })));
  gravar(PUBLICADAS, publicadas.slice(-600));
  rmSync(PENDENTE);
  console.log(`Publicado o carrossel da ${p.periodo} (${p.noticias.length} notícias${stories.filter(Boolean).length ? ` + ${stories.filter(Boolean).length} stories` : ""}).`);
  await renovarToken();
} else {
  console.error("Uso: node src/correr.js preparar|publicar");
  process.exit(1);
}
