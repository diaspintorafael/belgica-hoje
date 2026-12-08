// Quantos segundos esperar até lançar a próxima execução (escreve o número no ecrã).
// Ideia: 30 minutos depois da última notícia (só sai algo se for crítico; senão volta ~20 min depois); à noite, salta para as 07:05 da Bélgica.
// Nunca menos de 20 minutos (para não ficar em ciclo quando não há notícias) nem mais de
// 5h50 (limite de uma execução no GitHub; à noite encadeia duas esperas).
import { readFileSync, existsSync } from "node:fs";

const MIN = 20 * 60, MAX = 350 * 60, INTERVALO = 30 * 60, PRIMEIRA = 7, ULTIMA = 21;

function horaBelgica(d) {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-GB", {
    timeZone: "Europe/Brussels", hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit",
  }).formatToParts(d).map((x) => [x.type, x.value]));
  return { h: Number(p.hour), m: Number(p.minute) };
}

const agora = new Date();
const publicadas = existsSync("estado/publicadas.json") ? JSON.parse(readFileSync("estado/publicadas.json", "utf8")) : [];
const ultima = publicadas.at(-1)?.data ? new Date(publicadas.at(-1).data) : null;
let alvo = ultima ? new Date(ultima.getTime() + INTERVALO * 1000) : agora;

// Se o alvo cair fora do horário, passa para as 07:05 seguintes.
const { h } = horaBelgica(alvo);
if (h > ULTIMA || h < PRIMEIRA) {
  const t = new Date(alvo);
  for (let i = 0; i < 24 * 12; i++) {
    t.setTime(t.getTime() + 5 * 60_000);
    const b = horaBelgica(t);
    if (b.h === PRIMEIRA && b.m >= 5) break;
  }
  alvo = t;
}

const segundos = Math.round((alvo - agora) / 1000);
console.log(Math.min(MAX, Math.max(MIN, segundos)));
