// Contas de data do "em que fase você está?". Só calendário: nenhuma recomendação inventada.
const DIA = 864e5;
export const ler = (s) => { const [a, m, d] = s.split("-").map(Number); return new Date(a, m - 1, d); };
const dias = (a, b) => Math.round((b - a) / DIA); // round absorve horário de verão
// soma meses sem pular de mês (31 de janeiro + 1 mês = 28 de fevereiro)
export const maisMeses = (d, n) => { const r = new Date(d.getFullYear(), d.getMonth() + n, 1); r.setDate(Math.min(d.getDate(), new Date(r.getFullYear(), r.getMonth() + 1, 0).getDate())); return r; };
const pl = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;
const dma = (d) => d.toLocaleDateString("pt-BR");
const longa = (d) => d.toLocaleDateString("pt-BR", { day: "numeric", month: "long", year: "numeric" });

// devolve { erro } ou { fase, titulo, linhas, pos (0 a 1 na régua), msg }
export function calcular(tipo, texto, hoje = new Date()) {
  hoje = new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate());
  const d = texto && ler(texto);
  if (!d || isNaN(d)) return { erro: "Escolha uma data no calendário." };
  const oi = "Oi, Ayumi! Vim pelo site.";

  if (tipo === "barriga") {
    const falta = dias(hoje, d);
    if (falta < 0) return { erro: "Essa data já passou. Se o bebê nasceu, escolha “Já nasceu”." };
    if (falta > 294) return { erro: "Essa data está longe demais para um parto. Confira o ano." };
    const sem = Math.floor(falta / 7);
    const titulo = falta === 0 ? "É hoje!" : sem ? `Falta${sem > 1 ? "m" : ""} ${pl(sem, "semana", "semanas")}` : `Falta${falta > 1 ? "m" : ""} ${pl(falta, "dia", "dias")}`;
    return { fase: "gestante", titulo, pos: .25 * (1 - Math.min(falta, 280) / 280),
      linhas: [["Agora", "ensaio gestante"], ["Depois do parto", "newborn, nos primeiros dias"], ["Primeiro aninho", longa(maisMeses(d, 12))]],
      msg: `${oi} Quero um ensaio gestante. A data prevista do parto é ${dma(d)}.` };
  }

  const vida = dias(d, hoje);
  if (vida < 0) return { erro: "Essa data ainda não chegou. Se o bebê não nasceu, escolha “Na barriga”." };
  let m = (hoje.getFullYear() - d.getFullYear()) * 12 + hoje.getMonth() - d.getMonth();
  if (maisMeses(d, m) > hoje) m--;
  if (m >= 216) return { erro: "Confira o ano da data de nascimento." };
  const resto = dias(maisMeses(d, m), hoje), anos = Math.floor(m / 12);
  const idade = vida === 0 ? "Nasceu hoje" : m === 0 ? pl(vida, "dia", "dias")
    : m < 12 ? pl(m, "mês", "meses") + (resto ? ` e ${pl(resto, "dia", "dias")}` : "")
    : pl(anos, "ano", "anos") + (m % 12 ? ` e ${pl(m % 12, "mês", "meses")}` : "");
  const nasceu = `O bebê nasceu em ${dma(d)}.`;
  const pos = .25 + .75 * Math.min(1, (m + resto / 31) / 12);
  const prox = longa(maisMeses(d, m + 1)), um = longa(maisMeses(d, 12));
  if (vida <= 28) return { fase: "newborn", titulo: idade, pos, linhas: [["Agora", "ensaio newborn"], ["Primeiro mês", longa(maisMeses(d, 1))], ["Primeiro aninho", um]], msg: `${oi} Quero um ensaio newborn. ${nasceu}` };
  if (m < 11) return { fase: "meses", titulo: idade, pos, linhas: [["Agora", "acompanhamento mês a mês"], ["Próximo mêsversário", prox], ["Primeiro aninho", um]], msg: `${oi} Quero o acompanhamento mês a mês. ${nasceu}` };
  if (m < 14) return { fase: "ano", titulo: idade, pos, linhas: [["Agora", "ensaio de 1 ano"], [m < 12 ? "Primeiro aninho" : "Fez 1 ano em", um]], msg: `${oi} Quero um ensaio de 1 ano. ${nasceu}` };
  return { fase: "infantil", titulo: idade, pos: 1, linhas: [["Agora", "ensaio infantil ou de aniversário"], ["Próximo aniversário", longa(maisMeses(d, (anos + 1) * 12))]], msg: `${oi} Quero um ensaio infantil. A criança nasceu em ${dma(d)}.` };
}
