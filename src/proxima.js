// Quantos segundos esperar até lançar a próxima execução (escreve o número no ecrã).
// Se o carrossel desta hora ainda não saiu (e está dentro da janela), tenta outra vez daqui a
// 20 minutos; senão, espera pela próxima hora de carrossel. Máximo 5h50 por espera (limite de
// uma execução no GitHub; à noite encadeia duas esperas).
import { readFileSync, existsSync } from "node:fs";
import { slotAtual, feito, proximoSlot, JANELA_MIN } from "./horario.js";

const MIN = 20 * 60, MAX = 350 * 60;
const publicadas = existsSync("estado/publicadas.json") ? JSON.parse(readFileSync("estado/publicadas.json", "utf8")) : [];
const s = slotAtual();
let segundos;
if (s && !feito(publicadas, s.lote) && s.passou <= JANELA_MIN) segundos = MIN;
else segundos = Math.round((proximoSlot() - Date.now()) / 1000) + 60;
console.log(Math.min(MAX, Math.max(MIN, segundos)));
