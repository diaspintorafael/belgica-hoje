// Lê os feeds e devolve as notícias recentes: { fonte, titulo, resumo, link, data }.
import { FONTES } from "./fontes.js";

const ENT = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };
function limpar(s = "") {
  return s
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/<[^>]+>/g, " ")
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(+d))
    .replace(/&(\w+);/g, (m, n) => ENT[n] ?? m)
    .replace(/\s+/g, " ")
    .trim();
}
const campo = (bloco, nomes) => {
  for (const n of nomes) {
    const m = bloco.match(new RegExp(String.raw`<${n}(?:\s[^>]*)?>([\s\S]*?)</${n}>`, "i"));
    if (m) return limpar(m[1]);
  }
  return "";
};

export function analisar(xml, fonte) {
  const blocos = xml.match(/<(item|entry)[\s>][\s\S]*?<\/\1>/gi) ?? [];
  return blocos.map((b) => {
    const link = campo(b, ["link"]) || (b.match(/<link[^>]*href="([^"]+)"/i)?.[1] ?? "");
    const data = new Date(campo(b, ["pubDate", "published", "updated", "dc:date"]));
    return {
      fonte,
      titulo: campo(b, ["title"]),
      resumo: campo(b, ["description", "summary", "content"]).slice(0, 600),
      link: link.trim(),
      data: isNaN(data) ? null : data.toISOString(),
    };
  }).filter((n) => n.titulo && n.link);
}

export async function lerTudo({ horas = 8 } = {}) {
  const limite = Date.now() - horas * 3600_000;
  const listas = await Promise.all(FONTES.map(async (f) => {
    try {
      const r = await fetch(f.url, {
        headers: { "User-Agent": "Mozilla/5.0 (compatible; feed-reader)" },
        signal: AbortSignal.timeout(20_000),
      });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return analisar(await r.text(), f.nome);
    } catch (e) {
      console.error(`[ler] ${f.nome} falhou: ${e.message}`);
      return [];
    }
  }));
  return listas.flat()
    .filter((n) => !n.data || Date.parse(n.data) >= limite)
    .sort((a, b) => (b.data ?? "").localeCompare(a.data ?? ""));
}

if (process.argv[1]?.replaceAll("\\", "/").endsWith("src/ler.js")) {
  const n = await lerTudo();
  const porFonte = Object.groupBy(n, (x) => x.fonte);
  for (const [f, l] of Object.entries(porFonte)) console.log(`${f}: ${l.length}`);
  console.log(n.slice(0, 12).map((x) => `- [${x.fonte}] ${x.titulo}`).join("\n"));
}
