// Gera o cartão 1080x1350 de uma notícia (HTML -> PNG com o Chrome sem janela).
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, writeFileSync, rmSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

const CHROMES = [
  process.env.CHROME_PATH,
  "/usr/bin/google-chrome",
  "/usr/bin/chromium-browser",
  "C:/Program Files/Google/Chrome/Application/chrome.exe",
  "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
].filter(Boolean);

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

function tamanhoTitulo(t) {
  const n = t.length;
  if (n <= 45) return 104;
  if (n <= 70) return 88;
  if (n <= 95) return 76;
  return 66;
}

// formato "post" (1080x1350, feed) ou "vertical" (1080x1920, Reels e stories).
// No vertical, o conteúdo fica dentro das margens que o Instagram tapa (topo e fundo)
// e dentro do recorte 3:4 que a grelha do perfil mostra.
export const FORMATOS = { post: { w: 1080, h: 1350, pad: "84px 80px", extra: 0 }, vertical: { w: 1080, h: 1920, pad: "275px 80px 420px", extra: 8 } };

export function htmlCartao({ titulo, categoria, fonte, rodape, data = new Date() }, formato = "post") {
  const F = FORMATOS[formato];
  const dia = new Intl.DateTimeFormat("pt-PT", { day: "numeric", month: "long", year: "numeric", timeZone: "Europe/Brussels" }).format(data);
  return `<!DOCTYPE html><html lang="pt"><head><meta charset="utf-8"><style>
  *{margin:0;padding:0;box-sizing:border-box}
  html,body{width:${F.w}px;height:${F.h}px;background:#111;color:#fff;overflow:hidden}
  body{font-family:Georgia,"Liberation Serif","DejaVu Serif",serif;padding:${F.pad};display:flex;flex-direction:column}
  .barra{display:flex;height:16px}
  .barra i{display:block;height:100%}
  .topo{display:flex;justify-content:space-between;align-items:baseline;margin:34px 0 0}
  .marca{font-size:58px;font-weight:700;letter-spacing:-1px}
  .dia{font-family:"Segoe UI",Arial,"Liberation Sans",sans-serif;font-size:27px;color:#aaa}
  .meio{flex:1;display:flex;flex-direction:column;justify-content:center}
  .cat{align-self:flex-start;font-family:"Segoe UI",Arial,"Liberation Sans",sans-serif;font-weight:700;font-size:28px;letter-spacing:4px;text-transform:uppercase;color:#111;background:#FFDF00;padding:10px 20px;margin-bottom:38px}
  h1{font-size:${tamanhoTitulo(titulo) + F.extra}px;line-height:1.08;font-weight:700;letter-spacing:-1.5px}
  .fundo{display:flex;justify-content:space-between;align-items:center;margin-bottom:30px;font-family:"Segoe UI",Arial,"Liberation Sans",sans-serif;font-size:28px;color:#bbb}
  .fundo b{color:#fff}
  .pt{position:relative}
  .pt:after{content:"";position:absolute;left:40%;top:50%;width:34px;height:34px;margin:-17px 0 0 -17px;border-radius:50%;background:#FFCC29;border:4px solid #111}
  </style></head><body>
  <div class="barra"><i style="width:40%;background:#009C3B"></i><i style="width:30%;background:#FFDF00"></i><i style="width:30%;background:#1B4FB5"></i></div>
  <div class="topo"><div class="marca">Bélgica Hoje</div><div class="dia">${esc(dia)}</div></div>
  <div class="meio"><div class="cat">${esc(categoria)}</div><h1>${esc(titulo)}</h1></div>
  <div class="fundo"><span>${rodape ? `<b>${esc(rodape)}</b>` : `Fonte: <b>${esc(fonte)}</b>`}</span><span>@belgicahoje</span></div>
  <div class="barra pt"><i style="width:40%;background:#046A38"></i><i style="width:60%;background:#DA291C"></i></div>
  </body></html>`;
}

export function gerarCartao(noticia, ficheiroPng, { formato = "post", escala = 1 } = {}) {
  const F = FORMATOS[formato];
  const chrome = CHROMES.find((c) => existsSync(c));
  if (!chrome) throw new Error("Chrome não encontrado; define CHROME_PATH.");
  mkdirSync(path.dirname(ficheiroPng), { recursive: true });
  const html = path.resolve(ficheiroPng.replace(/\.png$/, ".tmp.html"));
  writeFileSync(html, htmlCartao(noticia, formato));
  try {
    execFileSync(chrome, [
      "--headless=new", "--disable-gpu", "--no-sandbox", "--hide-scrollbars",
      `--force-device-scale-factor=${escala}`, `--window-size=${F.w},${F.h}`,
      `--screenshot=${path.resolve(ficheiroPng)}`, pathToFileURL(html).href,
    ], { stdio: "ignore", timeout: 60_000 });
  } finally {
    rmSync(html, { force: true });
  }
  if (!existsSync(ficheiroPng)) throw new Error("O Chrome não gerou o cartão.");
  return ficheiroPng;
}

// node src/cartao.js  -> cartão de exemplo em cartoes/exemplo.png
if (process.argv[1]?.replaceAll("\\", "/").endsWith("src/cartao.js")) {
  const n = JSON.parse(process.argv[2] ?? '{"titulo":"Greve nos comboios na próxima semana: o que muda para quem vai trabalhar","categoria":"Transportes","fonte":"RTBF"}');
  console.log(gerarCartao(n, "cartoes/exemplo.png"));
  console.log(gerarCartao(n, "cartoes/exemplo-vertical.png", { formato: "vertical" }));
}
