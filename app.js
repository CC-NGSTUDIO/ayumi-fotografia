import { DESENHOS } from "./desenhos.js?v=1";
import { calcular } from "./fases.js?v=1";
const $ = (s, e = document) => e.querySelector(s), $$ = (s, e = document) => [...e.querySelectorAll(s)];
const reduzido = matchMedia("(prefers-reduced-motion: reduce)").matches;
const limita = (v) => Math.min(1, Math.max(0, v)), entre = (a, b, t) => a + (b - a) * t, suave = (t) => t * t * (3 - 2 * t);

/* 1. Palco: um caminho único emenda os desenhos; a rolagem anda o trilho e desenha a linha */
const palco = $(".palco"), tela = $(".palco-tela"), trilho = $(".trilho"), cenas = $$(".cena"), ULT = cenas.length - 1;
const linha = $(".linha"), traco = $("path", linha), ponta = $(".ponta"), clarao = $(".clarao"), passos = $(".passos");
const desenhos = $$(".desenho").map((el) => ({ el, ...DESENHOS[el.dataset.desenho] }));
for (const d of desenhos) {
  d.el.style.aspectRatio = `${d.w} / ${d.h}`;
  if (d.d.length) d.el.insertAdjacentHTML("beforeend", `<svg viewBox="0 0 ${d.w} ${d.h}" aria-hidden="true">${d.d.map((p, i) => `<path pathLength="1" style="--i:${i}" d="${p}"/>`).join("")}${d.c.map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}"/>`).join("")}</svg>`);
}
// doze bandeirinhas nas três voltas do varal (ida, volta, ida)
const CORES = ["#fff", "#f9e07c", "#f7a9b8", "#6cb9de"], varal = $('[data-desenho="meses"]');
const bandeiras = Array.from({ length: 12 }, (_, i) => {
  const volta = Math.floor(i / 4), k = (i % 4 + .5) / 4, t = volta === 1 ? 1 - k : k, b = document.createElement("span");
  b.className = "bandeira"; b.textContent = i + 1; b.setAttribute("aria-hidden", "true");
  b.style.cssText = `left:${t * 100}%;top:${(40 + volta * 175 + 330 * t * (1 - t)) / 5.6}%;--g:${Math.atan(.434 * (1 - 2 * t)) * 57.3}deg;background:${CORES[(i + volta) % 4]}`;
  return varal.appendChild(b);
});

let W = 1, marcos = [], total = 0, pos = -1, alvo = 0, abertura = 0, rodando = false, cenaAtual = -1;
function montar() {
  W = tela.clientWidth;
  const base = trilho.getBoundingClientRect(), H = tela.clientHeight;
  linha.setAttribute("width", W * cenas.length); linha.setAttribute("height", H);
  const medir = (d) => { traco.setAttribute("d", d); return traco.getTotalLength(); };
  let d = `M-20 ${H * .87}`, fim = [-20, H * .87];
  marcos = desenhos.map((z) => {
    const r = z.el.getBoundingClientRect(), s = r.width / z.w, x0 = r.left - base.left, y0 = r.top - base.top, pts = [];
    const c = z.t.replace(/-?[\d.]+/g, (n) => { const v = (pts.length % 2 ? y0 : x0) + n * s; pts.push(v); return v.toFixed(1) + " "; });
    // pontos de passagem (data-via, em fração da cena) desviam a linha do texto nas telas deitadas
    const cena = z.el.closest(".cena").getBoundingClientRect(), [dx, dy] = [pts[2] - pts[0], pts[3] - pts[1]], n = Math.hypot(dx, dy);
    const via = z.el.dataset.via && W > H ? z.el.dataset.via.split(" ").map((v) => v.split(",").map(Number)).map(([x, y]) => [cena.left - base.left + x * W, Math.max(y * H, 92)]) : [];
    for (const [x, y] of via) { const m = (x - fim[0]) / 2; d += `C${fim[0] + m} ${fim[1]} ${x - m} ${y} ${x} ${y}`; fim = [x, y]; }
    const meio = (pts[0] - fim[0]) / 2;
    d += `C${fim[0] + meio} ${fim[1]} ${pts[0] - dx / n * meio} ${pts[1] - dy / n * meio} ${pts[0]} ${pts[1]}`; // chega na direção em que o desenho começa, sem quina
    const ini = medir(d);
    d += c.replace(/^M[^C]*/, "");
    fim = pts.slice(-2);
    // detalhes com a mesma grossura da linha principal, em qualquer tamanho
    const det = $("svg", z.el); if (det) det.style.strokeWidth = parseFloat(getComputedStyle(linha).strokeWidth) * .86 / s;
    return [ini, medir(d)];
  });
  total = medir(d);
  pintar();
}
function estado(x) { // x de 0 a 4: anda o fundo, depois a linha termina o desenho da cena
  const k = Math.min(Math.floor(x), ULT - 1), t = x - k;
  const len = t < .55 ? entre(marcos[k][1], marcos[k + 1][0], t / .55) : entre(marcos[k + 1][0], marcos[k + 1][1], limita((t - .55) / .35));
  return { pan: k + suave(limita(t / .62)), len: x < .001 ? marcos[0][1] * abertura : len };
}
function pintar() {
  const { pan, len } = estado(pos < 0 ? alvo : pos);
  trilho.style.transform = `translate3d(${-pan * W}px,0,0)`;
  traco.style.strokeDasharray = `${len} ${total + 9}`;
  const p = traco.getPointAtLength(len), q = traco.getPointAtLength(Math.max(0, len - 12));
  ponta.style.transform = `translate3d(${p.x}px,${p.y}px,0) rotate(${Math.max(-16, Math.min(16, (p.y - q.y) * 1.3))}deg)`;
  desenhos.forEach((z, i) => z.el.classList.toggle("pronto", len >= entre(marcos[i][0], marcos[i][1], .8)));
  const [a, b] = marcos[3]; bandeiras.forEach((f, i) => f.classList.toggle("solta", len >= entre(a, b, (i + .75) / 12.2)));
  const clicou = len >= marcos[ULT][1] - 2;
  if (clicou !== palco.classList.contains("clicou")) {
    palco.classList.toggle("clicou", clicou);
    if (clicou && !reduzido) clarao.animate([{ opacity: .85 }, { opacity: 0 }], { duration: 700, easing: "ease-out" });
  }
  const c = Math.round(pan);
  if (c !== cenaAtual) { cenaAtual = c; $$("button", passos).forEach((b, i) => i === c ? b.setAttribute("aria-current", "step") : b.removeAttribute("aria-current")); }
}
const curso = () => (palco.offsetHeight - tela.clientHeight) * .97; // os 3% finais seguram a última cena
const ler = () => { alvo = limita((scrollY - palco.offsetTop) / curso()) * ULT; };
function girar() {
  if (pos < 0 || reduzido) pos = alvo;
  pos = Math.abs(alvo - pos) < .0008 ? alvo : pos + (alvo - pos) * .16;
  pintar();
  if (pos !== alvo) requestAnimationFrame(girar); else rodando = false;
}
const acordar = () => { ler(); if (!rodando && pos !== alvo) { rodando = true; requestAnimationFrame(girar); } };

const irPara = (k, modo = reduzido ? "instant" : "smooth") => scrollTo({ top: palco.offsetTop + curso() * k / ULT, behavior: modo });
cenas.forEach((c, k) => { const b = document.createElement("button"); b.type = "button"; b.textContent = c.dataset.cena; b.onclick = () => irPara(k); passos.append(b); });
const cenaDe = (hash) => hash === "#inicio" ? 0 : cenas.findIndex((c) => "#" + c.id === hash);
document.addEventListener("click", (e) => {
  const a = e.target.closest('a[href^="#"]'), k = a ? cenaDe(a.hash) : -1;
  if (k >= 0) { e.preventDefault(); irPara(k); history.replaceState(null, "", a.hash); }
});
// quem navega por Tab chega a um botão fora da tela: o palco anda até a cena dele
trilho.addEventListener("focusin", (e) => { const k = cenas.indexOf(e.target.closest(".cena")); if (k >= 0 && k !== cenaAtual && e.target.matches(":focus-visible")) irPara(k, "instant"); });

ler(); montar();
addEventListener("scroll", acordar, { passive: true });
let medida = "";
new ResizeObserver(() => { const m = `${tela.clientWidth}x${tela.clientHeight}`; if (m !== medida) { medida = m; ler(); montar(); } }).observe(tela);
addEventListener("load", () => { montar(); if (cenaDe(location.hash) > 0) irPara(cenaDe(location.hash), "instant"); });

// a primeira linha se desenha sozinha quando a abertura sai
(function esperar() {
  if (document.documentElement.classList.contains("cg-on")) return setTimeout(esperar, 120);
  if (reduzido) { abertura = 1; return pintar(); }
  const t0 = performance.now();
  requestAnimationFrame(function passo(t) { abertura = suave(limita((t - t0) / 1900)); if (!rodando) pintar(); if (abertura < 1) requestAnimationFrame(passo); });
})();

/* 2. Pétalas do topo: só transform, e param fora da tela */
const caixa = $(".petalas");
const petalas = Array.from({ length: innerWidth < 760 ? 9 : 18 }, (_, i) => {
  const el = document.createElement("i"), perto = i % 6 === 0, s = perto ? 34 : 12 + (i * 7) % 12;
  el.style.cssText = `width:${s}px;height:${s * .78}px;${perto ? "filter:blur(3px)" : ""}`;
  caixa.append(el);
  return { el, x: (i * .381 + .12) % 1, f: (i * .618) % 1, v: .035 + (i % 5) * .009 };
});
let vista = true, quadro = 0;
const anda = () => vista && !document.hidden && !reduzido;
function cair(t) {
  const w = caixa.clientWidth, h = caixa.clientHeight + 80;
  for (const p of petalas) { const y = (p.f + t / 1000 * p.v) % 1; p.el.style.transform = `translate3d(${(p.x * w + Math.sin(t / 1500 + p.f * 20) * 40).toFixed(1)}px,${(y * h - 40).toFixed(1)}px,0) rotate(${(t / 26 + p.f * 360).toFixed(0)}deg) rotateX(${(t / 18 + p.x * 360).toFixed(0)}deg)`; }
  quadro = anda() ? requestAnimationFrame(cair) : 0;
}
const soltar = () => { if (!quadro && anda()) quadro = requestAnimationFrame(cair); };
quadro = requestAnimationFrame(cair);
new IntersectionObserver(([e]) => { vista = e.isIntersecting; soltar(); }).observe(caixa);
document.addEventListener("visibilitychange", soltar);

/* 3. Em que fase vocês estão? */
const fase = $(".fase"), form = $("form", fase), data = $("#data"), erro = $("#data-erro"), zap = $(".resultado .btn", fase);
const vazio = { titulo: $(".res-titulo").textContent, href: zap.href, txt: $(".btn-txt", zap).textContent };
const NOMES = { gestante: "Pedir gestante", newborn: "Pedir newborn", meses: "Pedir mês a mês", ano: "Pedir 1 ano", infantil: "Pedir infantil" };
const item = ([a, b]) => { const l = document.createElement("div"), dt = document.createElement("dt"), dd = document.createElement("dd"); dt.textContent = a; dd.textContent = b; l.append(dt, dd); return l; };
function atualizar(mostraErro) {
  const tipo = form.elements.tipo.value, r = data.value ? calcular(tipo, data.value) : {}, ok = !!r.fase;
  $("#data-rotulo").textContent = tipo === "barriga" ? "Data prevista do parto" : "Data de nascimento";
  erro.textContent = (mostraErro && r.erro) || "";
  data.setAttribute("aria-invalid", String(!!erro.textContent));
  fase.dataset.fase = r.fase || "vazia";
  fase.style.setProperty("--pos", ok ? r.pos : 0);
  $(".res-titulo").textContent = ok ? r.titulo : vazio.titulo;
  $(".res-linhas").replaceChildren(...(r.linhas || []).map(item));
  zap.href = ok ? `https://wa.me/5511957132859?text=${encodeURIComponent(r.msg)}` : vazio.href;
  $(".btn-txt", zap).textContent = ok ? NOMES[r.fase] : vazio.txt;
}
form.addEventListener("submit", (e) => { e.preventDefault(); atualizar(true); });
// enquanto a pessoa digita o ano (0002, 0020...) não acusa erro; só ao sair do campo
data.addEventListener("input", () => atualizar(data.value >= "1900"));
data.addEventListener("blur", () => atualizar(true));
form.addEventListener("change", (e) => e.target.name === "tipo" && atualizar(true));

/* 4. O logo se escreve no fim da página */
const assina = $(".assinatura");
new IntersectionObserver(([e], o) => { if (e.isIntersecting) { assina.classList.add("vai"); o.disconnect(); } }, { threshold: .45 }).observe(assina);

/* 5. Avaliações do Google: avaliacoes.json é atualizado todo dia por um robô (.github/avaliacoes.py) */
fetch("avaliacoes.json", { cache: "no-cache" }).then((r) => r.json()).then((d) => {
  $$("[data-nota]").forEach((e) => (e.textContent = d.nota));
  if (d.total) $$("[data-total]").forEach((e) => (e.textContent = d.total));
  const maior = Math.max(1, ...Object.values(d.distribuicao || {}));
  $$("[data-estrelas]").forEach((e) => (e.style.width = ((d.distribuicao || {})[e.dataset.estrelas] || 0) / maior * 100 + "%"));
  $(".aval-lista").replaceChildren(...d.avaliacoes.map((a) => {
    const li = document.createElement("li"); li.className = "aval";
    li.innerHTML = '<div class="aval-quem"><img alt="" width="40" height="40" loading="lazy" decoding="async"><div><cite class="aval-nome"></cite><span class="aval-perfil"></span></div></div><div class="aval-meta"><span class="estrelas" role="img"></span><span></span></div><p class="curto"></p>';
    const img = $("img", li); if (a.foto) img.src = a.foto; else img.remove();
    $(".aval-nome", li).textContent = a.nome;
    $(".aval-perfil", li).textContent = a.perfil || "";
    const est = $(".estrelas", li); est.textContent = "★".repeat(a.estrelas); est.setAttribute("aria-label", a.estrelas + " de 5 estrelas");
    est.nextElementSibling.textContent = a.quando;
    $("p", li).textContent = a.texto;
    return li;
  }));
  $$(".aval p.curto").forEach((p) => { // "Mais" só quando o texto passa de 5 linhas
    if (p.scrollHeight <= p.clientHeight + 2) return p.classList.remove("curto");
    const b = document.createElement("button"); b.type = "button"; b.className = "aval-mais"; b.textContent = "Mais"; b.setAttribute("aria-expanded", "false");
    b.addEventListener("click", () => { const aberto = p.classList.toggle("curto"); b.textContent = aberto ? "Mais" : "Menos"; b.setAttribute("aria-expanded", String(!aberto)); });
    p.after(b);
  });
}).catch(() => {}); // sem a lista, fica o link para o Google

/* 6. Aviso de cookies: aparece depois da abertura */
const avisoCookies = $(".cookies");
let escolha = null;
try { escolha = localStorage.getItem("ayumi-cookies"); } catch {}
if (!escolha) {
  const esperar = () => (document.getElementById("carregando") ? setTimeout(esperar, 300) : setTimeout(() => { avisoCookies.hidden = false; requestAnimationFrame(() => requestAnimationFrame(() => avisoCookies.classList.add("mostra"))); }, 700));
  esperar();
}
$$("[data-cookies]").forEach((b) => b.addEventListener("click", () => {
  try { localStorage.setItem("ayumi-cookies", b.dataset.cookies); } catch {}
  avisoCookies.classList.remove("mostra");
  setTimeout(() => (avisoCookies.hidden = true), reduzido ? 0 : 500);
}));
