// Transforma o cartão vertical num Reel de 7 segundos: aproximação lenta, entrada suave e música CC0.
// Usa o ffmpeg. O cartão deve vir com o dobro da resolução (2160x3840) para a aproximação não tremer.
import { execFileSync } from "node:child_process";
import { readdirSync, existsSync } from "node:fs";
import path from "node:path";

const SEGUNDOS = 7;
const FPS = 30;

export function escolherMusica(id) {
  const faixas = readdirSync("musica").filter((f) => f.endsWith(".mp3")).sort();
  if (!faixas.length) throw new Error("Sem música na pasta musica/.");
  const n = [...String(id)].reduce((a, c) => a + c.charCodeAt(0), 0);
  return path.join("musica", faixas[n % faixas.length]);
}

export function gerarReel(cartaoVertical2x, ficheiroMp4, musica) {
  const quadros = SEGUNDOS * FPS;
  const video = [
    `zoompan=z='1+0.05*on/${quadros}':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=${quadros}:s=1080x1920:fps=${FPS}`,
    "fade=t=in:st=0:d=0.4",
    "format=yuv420p",
  ].join(",");
  const audio = `atrim=0:${SEGUNDOS},afade=t=in:d=0.6,afade=t=out:st=${SEGUNDOS - 1.2}:d=1.2,volume=0.8`;
  execFileSync("ffmpeg", [
    "-v", "error", "-y",
    "-i", cartaoVertical2x,
    "-i", musica,
    "-filter_complex", `[0:v]${video}[v];[1:a]${audio}[a]`,
    "-map", "[v]", "-map", "[a]",
    "-t", String(SEGUNDOS),
    "-c:v", "libx264", "-preset", "medium", "-crf", "21", "-profile:v", "high", "-r", String(FPS),
    "-c:a", "aac", "-b:a", "128k", "-ar", "48000",
    "-movflags", "+faststart",
    ficheiroMp4,
  ], { stdio: ["ignore", "ignore", "pipe"], timeout: 180_000 });
  if (!existsSync(ficheiroMp4)) throw new Error("O ffmpeg não gerou o Reel.");
  return ficheiroMp4;
}

// node src/reel.js  -> Reel de exemplo em media/exemplo.mp4
if (process.argv[1]?.replaceAll("\\", "/").endsWith("src/reel.js")) {
  const { gerarCartao } = await import("./cartao.js");
  const n = { titulo: "Greve nos comboios na próxima semana: o que muda para quem vai trabalhar", categoria: "Transportes", fonte: "RTBF" };
  gerarCartao(n, "media/exemplo-2x.png", { formato: "vertical", escala: 2 });
  console.log(gerarReel("media/exemplo-2x.png", "media/exemplo.mp4", escolherMusica("exemplo")));
}
