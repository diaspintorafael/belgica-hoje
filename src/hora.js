// Decide se esta execução publica: só quando chegou a hora de um carrossel (08:00, 12:30 ou 19:30
// na Bélgica), ele ainda não saiu e não passaram mais de 3 horas. Execuções manuais publicam sempre.
import { readFileSync, existsSync, appendFileSync } from "node:fs";
import { slotAtual, feito, JANELA_MIN } from "./horario.js";

function decidir() {
  if (process.env.MANUAL === "true") return [true, "execução manual"];
  const s = slotAtual();
  if (!s) return [false, "ainda não chegou o carrossel da manhã"];
  const publicadas = existsSync("estado/publicadas.json") ? JSON.parse(readFileSync("estado/publicadas.json", "utf8")) : [];
  if (feito(publicadas, s.lote)) return [false, `o carrossel da ${s.nome} já saiu`];
  if (s.passou > JANELA_MIN) return [false, `passou a hora do carrossel da ${s.nome}`];
  return [true, `carrossel da ${s.nome}`];
}

const [ok, motivo] = decidir();
console.log(`${ok ? "Publicar" : "Esperar"}: ${motivo}.`);
if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `ok=${ok}\n`);
