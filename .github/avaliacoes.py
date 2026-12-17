"""Lê as avaliações públicas da Ayumi no Google Maps e atualiza avaliacoes.json + fotos (assets/avaliacoes/).
Roda todo dia pelo GitHub Actions; também roda no PC: python .github/avaliacoes.py
Junta com o que já estava salvo: o Google sem login mostra 5 avaliações, então a lista cresce com o tempo."""
import hashlib, io, json, os, pathlib, re, sys, urllib.request
from datetime import date
from PIL import Image
from playwright.sync_api import sync_playwright

R = pathlib.Path(__file__).resolve().parents[1]
ARQ, FOTOS = R / "avaliacoes.json", R / "assets/avaliacoes"
URL = "https://www.google.com/maps/search/?api=1&query=Ayumi%20Fotografia%20R.%20Souto%20Soares%20374%20Guarulhos"

def ler_google():
    with sync_playwright() as p:
        b = p.chromium.launch(channel=os.environ.get("CANAL") or None)
        g = b.new_context(locale="pt-BR", viewport={"width": 1300, "height": 1000}).new_page()
        g.goto(URL, wait_until="domcontentloaded"); g.wait_for_timeout(6000)
        for t in ("Aceitar tudo", "Accept all"):
            if g.locator(f"button:has-text('{t}')").count(): g.locator(f"button:has-text('{t}')").first.click(); g.wait_for_timeout(3000)
        g.get_by_role("tab", name=re.compile("Avalia")).first.click(); g.wait_for_timeout(4000)
        # shortcut: sem login o Google só mostra as 5 "mais relevantes" e não deixa ordenar; para pegar sempre as mais novas, trocar pela Places API (precisa de chave)
        for _ in range(40):
            g.evaluate("""() => { let e = document.querySelector('[data-review-id]'); while (e && !(e.scrollHeight > e.clientHeight + 50 && getComputedStyle(e).overflowY !== 'visible')) e = e.parentElement; if (e) e.scrollTop = e.scrollHeight; }""")
            g.wait_for_timeout(800)
        g.evaluate("""() => document.querySelectorAll("div[data-review-id] button[aria-label='Ver mais']").forEach(b => b.click())""")
        g.wait_for_timeout(1200)
        lista = g.evaluate("""() => [...document.querySelectorAll('div[data-review-id][aria-label]')].map(r => ({
            id: r.getAttribute('data-review-id'), nome: r.getAttribute('aria-label').trim(),
            foto: (r.querySelector('button img, img') || {}).src || '',
            estrelas: parseInt(((r.querySelector('[role=img][aria-label*=strela]') || {}).ariaLabel || '0')),
            perfil: ((r.querySelector('.RfnDt') || {}).textContent || '').trim(),
            quando: ((r.querySelector('.rsqaWe') || {}).textContent || '').trim(),
            texto: ((r.querySelector('.wiI7pd') || {}).textContent || '').trim() }))""")
        cab = g.evaluate("""() => { const a = document.querySelector('.fontDisplayLarge'); const t = document.body.innerText.match(/([\\d.]+)\\s+avalia/); const d = {}; document.querySelectorAll('[aria-label]').forEach(e => { const m = e.getAttribute('aria-label').match(/^(\\d) estrelas?, ([\\d.]+) avalia/); if (m) d[m[1]] = +m[2].replace('.', ''); });
            return { nota: a ? a.textContent.trim() : '', total: t ? t[1].replace('.', '') : '', distribuicao: d }; }""")
        b.close()
    return lista, cab

def baixar_foto(url):
    if not url.startswith("https://lh3.googleusercontent.com/"): return ""
    nome = hashlib.sha1(url.split("=")[0].encode()).hexdigest()[:16] + ".webp"
    if not (FOTOS / nome).exists():
        u = re.sub(r"=[^/]*$", "=w96-h96-p-rp-mo-br100", url)
        with urllib.request.urlopen(urllib.request.Request(u, headers={"User-Agent": "Mozilla/5.0"}), timeout=20) as r:
            im = Image.open(io.BytesIO(r.read())).convert("RGB").resize((96, 96))
        FOTOS.mkdir(parents=True, exist_ok=True); im.save(FOTOS / nome, quality=82)
    return "assets/avaliacoes/" + nome

def juntar(velho, novas, cab, hoje):
    por_id = {a["id"]: dict(a) for a in velho.get("avaliacoes", [])}  # cópia: o velho fica intacto para comparar
    for n in novas:
        if not n["texto"] or n["id"] in velho.get("esconder", []): continue
        a = por_id.get(n["id"], {"id": n["id"], "desde": hoje})
        if re.search(r"(…|\.\.\.)\s*$", n["texto"]) and a.get("texto"): n["texto"] = a["texto"]  # não troca texto inteiro por cortado
        a.update({k: n.get(k, "") for k in ("nome", "perfil", "estrelas", "quando", "texto")}, foto=n.get("foto_local") or a.get("foto", ""))
        por_id[n["id"]] = a
    ordem = sorted(por_id.values(), key=lambda a: a["desde"], reverse=True)  # sort estável: mesma data mantém a ordem antiga
    return {"nota": cab.get("nota") or velho.get("nota", "5,0"), "total": int(cab.get("total") or velho.get("total", 0)),
            "distribuicao": cab.get("distribuicao") or velho.get("distribuicao", {}), "atualizado": hoje, "esconder": velho.get("esconder", []), "avaliacoes": ordem}

def teste():
    v = {"esconder": ["x"], "avaliacoes": [{"id": "a", "desde": "2026-01-01", "nome": "A", "texto": "inteiro", "estrelas": 5, "quando": "", "foto": ""}]}
    r = juntar(v, [{"id": "a", "nome": "A", "texto": "cort…", "estrelas": 5, "quando": "1 ano"}, {"id": "x", "nome": "X", "texto": "oi", "estrelas": 5, "quando": ""},
                   {"id": "b", "nome": "B", "texto": "novo", "estrelas": 5, "quando": "agora"}], {}, "2026-02-01")
    assert [a["id"] for a in r["avaliacoes"]] == ["b", "a"] and r["avaliacoes"][1]["texto"] == "inteiro", r
    assert v["avaliacoes"][0]["quando"] == "", "juntar() não pode mexer no velho"

if __name__ == "__main__":
    teste()
    velho = json.loads(ARQ.read_text(encoding="utf-8")) if ARQ.exists() else {}
    novas, cab = ler_google()
    print(len(novas), "lidas no Google;", cab)
    if not novas: sys.exit("nenhuma avaliação lida: o Google mudou a página? nada foi alterado")
    for n in novas:
        try: n["foto_local"] = baixar_foto(n["foto"])
        except Exception as e: print("foto falhou:", n["nome"], e)
    novo = juntar(velho, novas, cab, date.today().isoformat())
    if {**novo, "atualizado": ""} != {**velho, "atualizado": ""}:
        ARQ.write_text(json.dumps(novo, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
        print("atualizado:", len(novo["avaliacoes"]), "avaliações")
    else: print("sem novidade")
