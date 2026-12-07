// node src/correr.js preparar  -> escolhe, reescreve e gera o cartão (fica em estado/pendente.json)
// node src/correr.js publicar  -> publica o pendente no Instagram e regista-o
import { readFileSync, writeFileSync, existsSync, rmSync } from "node:fs";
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
  const novas = (await lerTudo({ horas: 8 })).filter((n) => !vistos.has(n.link)).slice(0, 60);
  if (!novas.length) { console.log("Sem notícias novas."); process.exit(0); }

  const escolhida = await escolherEEscrever(novas, publicadas.slice(-40).map((p) => p.titulo));
  if (!escolhida) { console.log("Nenhuma notícia serviu desta vez."); process.exit(0); }

  const id = new Date().toISOString().replace(/[-:]/g, "").slice(0, 13);
  const imagem = `cartoes/${id}.png`;
  gerarCartao(escolhida, imagem);
  gravar(PENDENTE, { ...escolhida, id, imagem, preparadaEm: new Date().toISOString() });
  console.log(`Preparada: ${escolhida.titulo} (${escolhida.fonte})`);
} else if (modo === "publicar") {
  const p = ler(PENDENTE, null);
  if (!p) { console.log("Nada pendente."); process.exit(0); }
  const { publicarNoInstagram, renovarToken } = await import("./publicar.js");
  const base = process.env.IMAGENS_URL?.replace(/\/$/, "");
  if (!base) throw new Error("Falta IMAGENS_URL (endereço público da pasta do repositório).");
  const legenda = `${p.titulo}\n\n${p.texto}\n\nFonte: ${p.fonte}\n\n#belgica #bruxelas #noticias #portuguesesnabelgica #brasileirosnabelgica`;
  const post = await publicarNoInstagram({ imagemUrl: `${base}/${p.imagem}`, legenda });
  const publicadas = ler(PUBLICADAS, []);
  publicadas.push({ id: p.id, titulo: p.titulo, fonte: p.fonte, link: p.link, post, data: new Date().toISOString() });
  gravar(PUBLICADAS, publicadas.slice(-500));
  rmSync(PENDENTE);
  console.log(`Publicada: ${p.titulo}`);
  await renovarToken();
} else {
  console.error("Uso: node src/correr.js preparar|publicar");
  process.exit(1);
}
