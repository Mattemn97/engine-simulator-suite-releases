"""Ricava i dati del sito dai risultati della validazione di Engine Simulator Suite (repository privata).

Uso: python sito/strumenti/metriche.py <cartella docs/validation della suite>
Scrive in sito/dati/ metriche.json (letto dalla pagina) e i CSV da scaricare. Nessun numero si scrive a mano,
tranne il confronto con il motore reale, trascritto dalle tabelle del documento di confronto (vedi confronto()).
"""

import csv
import json
import re
import sys
from pathlib import Path

OUT = Path(__file__).resolve().parent.parent / "dati"
VERDE, GIALLO = 0.05, 0.10  # soglie dei colori dello scostamento, come nel rapporto della suite


def versione_chiave(nome: str) -> tuple[int, ...]:
    return tuple(int(x) for x in nome.split("."))


def scostamento(check: dict) -> float | None:
    if "expected" not in check:
        return None
    atteso, valore = check["expected"], check["value"]
    if atteso == 0:
        return 0.0 if valore == 0 else None
    return (valore - atteso) / atteso


def colore(dev: float | None) -> str | None:
    if dev is None:
        return None
    a = abs(dev)
    return "verde" if a < VERDE else "giallo" if a <= GIALLO else "rosso"


def fonti_dal_rapporto(report: Path) -> dict[tuple[str, str], tuple[str, str]]:
    """(titolo del caso, etichetta del controllo) -> (riferimento, fonte), dalle tabelle del rapporto Markdown."""
    fonti: dict[tuple[str, str], tuple[str, str]] = {}
    caso = None
    for riga in report.read_text(encoding="utf-8").splitlines():
        m = re.match(r"^### \S+ (.+)$", riga)
        if m:
            caso = m.group(1).strip()
            continue
        if caso and riga.startswith("| ") and not riga.startswith("| Controllo"):
            celle = [c.strip() for c in riga.strip().strip("|").split("|")]
            if len(celle) == 6:
                fonti[(caso, celle[0])] = (celle[2], celle[5])
    return fonti


def riepilogo(dati: dict) -> dict:
    controlli = [k for c in dati["cases"] for k in c["checks"]]
    colori = [colore(scostamento(k)) for k in controlli]
    devs = sorted(abs(d) for d in (scostamento(k) for k in controlli) if d is not None)
    return {
        "versione": dati["version"],
        "casi": len(dati["cases"]),
        "controlli": len(controlli),
        "fuori": sum(1 for k in controlli if not k["pass"]),
        "verde": colori.count("verde"),
        "giallo": colori.count("giallo"),
        "rosso": colori.count("rosso"),
        "senza_atteso": colori.count(None),
        "scostamento_mediano_pct": round(devs[len(devs) // 2] * 100, 3) if devs else None,
    }


def confronto() -> dict:
    """Motore reale misurato da EPA, senza taratura (docs/validation/confronto-mazda-skyactiv-g-2.0.md, 0.9.1)."""
    curva = [
        (1012, 138.7, 138.0), (1203, 150.1, 156.3), (1401, 158.4, 156.7), (1600, 165.1, 167.7),
        (1800, 176.2, 169.2), (1900, 183.4, 174.0), (2000, 187.9, 170.5), (2101, 188.5, 171.5),
        (2200, 188.5, 174.4), (2301, 186.6, 175.2), (2400, 182.6, 176.2), (2600, 186.0, 181.6),
        (2799, 192.5, 194.8), (2998, 201.8, 196.1), (3197, 200.1, 195.8), (3401, 197.4, 202.4),
        (3600, 197.5, 199.1), (3801, 196.9, 193.8), (4000, 200.2, 193.6), (4200, 198.3, 194.1),
        (4399, 196.7, 193.1), (4483, 195.3, 192.1),
    ]
    sintesi = [
        ("Coppia a pieno carico, 1000-4500 giri", 36,
         "errore medio −1,7 %, errore assoluto medio 2,8 %, 31 punti su 36 entro ±5 %", "buono"),
        ("Pressione nel collettore a pieno carico", 6, "entro 1,0 kPa in tutti i punti", "molto buono"),
        ("Rendimento effettivo a pieno carico", 6, "da 1,3 a 2,3 punti sotto la misura", "discreto"),
        ("Aria aspirata a carico parziale, a parità di BMEP", 32,
         "+15 % in media, e lo scarto cresce quando il carico scende", "da migliorare"),
        ("Rendimento effettivo a carico parziale", 32, "5,1 punti sotto la misura in media", "da migliorare"),
        ("Potenza massima di catalogo a 6000 giri", 1, "89,1 kW contro 115 kW, fuori dal campo misurato", "scarso"),
        ("Temperatura dei gas di scarico", 38, "da 100 a 320 °C più bassa della misura", "sistematicamente bassa"),
    ]
    return {
        "motore": "2.0 L benzina aspirato ad alta compressione (13:1), iniezione diretta, ciclo Atkinson",
        "fonte": "Benchmark pubblico EPA del Mazda SKYACTIV-G 2.0 (2014): 137 punti stazionari misurati al banco",
        "versione": "0.9.1",
        "taratura": "nessuna: i parametri non pubblicati li ricava il simulatore con la sua regola di similitudine",
        "curva_coppia": [{"giri": g, "misurata": m, "modello": s} for g, m, s in curva],
        "sintesi": [{"cosa": c, "punti": p, "risultato": r, "giudizio": j} for c, p, r, j in sintesi],
    }


def scrivi_csv(nome: str, righe: list[dict]) -> None:
    with open(OUT / nome, "w", newline="", encoding="utf-8-sig") as f:
        w = csv.DictWriter(f, fieldnames=list(righe[0]), delimiter=";")
        w.writeheader()
        w.writerows(righe)


def main() -> None:
    cartella = Path(sys.argv[1])
    storico = sorted(
        (p for p in (cartella / "storico").glob("*.json") if p.stem[0].isdigit()),
        key=lambda p: versione_chiave(p.stem),
    )
    ultimo = json.loads(storico[-1].read_text(encoding="utf-8"))
    fonti = fonti_dal_rapporto(cartella / "report.md")
    OUT.mkdir(parents=True, exist_ok=True)

    andamento = [riepilogo(json.loads(p.read_text(encoding="utf-8"))) for p in storico]

    aree: dict[str, dict] = {}
    righe = []
    for caso in ultimo["cases"]:
        a = aree.setdefault(
            caso["area"],
            {"area": caso["area"], "casi": 0, "controlli": 0, "verde": 0, "giallo": 0, "rosso": 0, "senza_atteso": 0},
        )
        a["casi"] += 1
        for k in caso["checks"]:
            dev = scostamento(k)
            col = colore(dev)
            a["controlli"] += 1
            a[col or "senza_atteso"] += 1
            rif, fonte = fonti.get((caso["title"], k["label"]), ("", ""))
            righe.append({
                "area": caso["area"],
                "caso": caso["title"],
                "controllo": k["label"],
                "valore": k["value"],
                "unita": k["unit"].strip(),
                "atteso": k.get("expected", ""),
                "minimo": k.get("min", ""),
                "massimo": k.get("max", ""),
                "tolleranza_relativa": k.get("relTol", ""),
                "tolleranza_assoluta": k.get("absTol", ""),
                "scostamento_pct": "" if dev is None else round(dev * 100, 3),
                "colore": col or "",
                "esito": "ok" if k["pass"] else "fuori",
                "riferimento": rif,
                "fonte": fonte,
            })

    tempo_reale = next(k["value"] for c in ultimo["cases"] if c["id"] == "engine.performance" for k in c["checks"])
    metriche = {
        "versione": ultimo["version"],
        "data": ultimo["date"][:10],
        "riepilogo": andamento[-1],
        "andamento": andamento,
        "aree": list(aree.values()),
        "fattore_tempo_reale": round(tempo_reale, 2),
        "controlli": righe,
        "limiti_spiegati": json.loads((cartella / "scarti.json").read_text(encoding="utf-8")),
        "confronto_reale": confronto(),
    }
    (OUT / "metriche.json").write_text(json.dumps(metriche, ensure_ascii=False, indent=1), encoding="utf-8")

    scrivi_csv(f"validazione-{ultimo['version']}.csv", righe)
    scrivi_csv("storico-validazione.csv", andamento)
    scrivi_csv("confronto-motore-reale.csv", [
        {
            "giri": p["giri"],
            "coppia_misurata_Nm": p["misurata"],
            "coppia_modello_Nm": p["modello"],
            "scarto_pct": round((p["modello"] - p["misurata"]) / p["misurata"] * 100, 2),
        }
        for p in metriche["confronto_reale"]["curva_coppia"]
    ])
    senza_fonte = sum(1 for r in righe if not r["fonte"])
    print(json.dumps(andamento[-1], ensure_ascii=False), "| tempo reale", round(tempo_reale, 2), "| senza fonte", senza_fonte)


if __name__ == "__main__":
    main()
