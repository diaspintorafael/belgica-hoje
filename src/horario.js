// Horário dos carrosséis (hora da Bélgica): manhã, meio-dia e noite.
// Um carrossel pode sair até 3 horas depois da sua hora (se falhar, tenta de 20 em 20 minutos).
export const SLOTS = [
  { id: "manha", h: 8, m: 0, nome: "manhã", capa: "As notícias da manhã na Bélgica" },
  { id: "meio-dia", h: 12, m: 30, nome: "meio-dia", capa: "As notícias do meio-dia na Bélgica" },
  { id: "noite", h: 19, m: 30, nome: "noite", capa: "As notícias da noite na Bélgica" },
];
export const JANELA_MIN = 180;

export function belgica(d = new Date()) {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Brussels", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23",
  }).formatToParts(d).map((x) => [x.type, x.value]));
  return { dia: `${p.year}-${p.month}-${p.day}`, h: Number(p.hour), m: Number(p.minute) };
}

// O carrossel cuja hora já chegou hoje (o mais recente), com os minutos que passaram desde então.
export function slotAtual(d = new Date()) {
  const { dia, h, m } = belgica(d);
  const agora = h * 60 + m;
  const s = [...SLOTS].reverse().find((x) => x.h * 60 + x.m <= agora);
  return s ? { ...s, dia, lote: `${dia}-${s.id}`, passou: agora - (s.h * 60 + s.m) } : null;
}

export const feito = (publicadas, lote) => publicadas.some((p) => p.lote === lote);

// Instante (Date) da próxima hora de carrossel depois de d.
export function proximoSlot(d = new Date()) {
  const t = new Date(Math.ceil(d.getTime() / 60_000) * 60_000 + 60_000);
  for (let i = 0; i < 48 * 60; i++) {
    const { h, m } = belgica(t);
    if (SLOTS.some((s) => s.h === h && s.m === m)) return t;
    t.setTime(t.getTime() + 60_000);
  }
  return new Date(d.getTime() + 3600_000);
}

// Slide da app Portugueses.be: último slide do carrossel da noite, dia sim, dia não (a partir de 18/12/2026).
export const PROMO = {
  titulo: "Em breve haverá uma app para portugueses na Bélgica. Portugueses.be",
  categoria: "Novidade",
  rodape: "portugueses.be",
  legenda: "Em breve haverá uma app para portugueses na Bélgica: portugueses.be",
};
export function comPromo(lote) {
  const m = /^(\d{4})-(\d{2})-(\d{2})-noite$/.exec(lote ?? "");
  return Boolean(m) && (Date.UTC(+m[1], +m[2] - 1, +m[3]) / 86400000) % 2 === 1;
}
