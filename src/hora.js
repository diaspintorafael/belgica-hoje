// Decide se esta execução tenta publicar: entre as 07:00 e as 21:59 na Bélgica e pelo menos
// 28 minutos desde a última notícia. Entre os 28 e os 50 minutos só sai um assunto crítico
// (isso decide-se no correr.js). Execuções manuais publicam sempre.
import { readFileSync, existsSync, appendFileSync } from "node:fs";

const MINUTOS = 28, PRIMEIRA = 7, ULTIMA = 21;

function decidir(agora = new Date()) {
  if (process.env.MANUAL === "true") return [true, "execução manual"];
  const hora = Number(new Intl.DateTimeFormat("en-GB", { hour: "numeric", hourCycle: "h23", timeZone: "Europe/Brussels" }).format(agora));
  if (hora < PRIMEIRA || hora > ULTIMA) return [false, `são ${hora}h na Bélgica, fora do horário`];
  const publicadas = existsSync("estado/publicadas.json") ? JSON.parse(readFileSync("estado/publicadas.json", "utf8")) : [];
  const ultima = publicadas.at(-1)?.data;
  if (ultima) {
    const passaram = (agora - new Date(ultima)) / 60_000;
    if (passaram < MINUTOS) return [false, `a última foi há ${Math.round(passaram)} minutos`];
  }
  return [true, `são ${hora}h na Bélgica`];
}

const [ok, motivo] = decidir();
console.log(`${ok ? "Publicar" : "Esperar"}: ${motivo}.`);
if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `ok=${ok}\n`);
