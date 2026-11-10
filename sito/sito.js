// Sito di Engine Simulator Suite: legge dati/metriche.json (generato da strumenti/metriche.py) e disegna
// grafici e tabelle in SVG semplice, con il suggerimento al passaggio del mouse e la vista a tabella.
const NS = 'http://www.w3.org/2000/svg';
const COLORI = { verde: 'var(--verde)', giallo: 'var(--giallo)', rosso: 'var(--rosso)', senza_atteso: 'var(--grigio)' };
const NOMI = { verde: 'sotto il 5 %', giallo: 'dal 5 al 10 %', rosso: 'oltre il 10 %', senza_atteso: 'senza valore atteso' };
const GIUDIZI = {
  'molto buono': 'var(--verde)',
  buono: 'var(--verde)',
  discreto: 'var(--giallo)',
  'da migliorare': 'var(--giallo)',
  scarso: 'var(--rosso)',
  'sistematicamente bassa': 'var(--rosso)',
};

const fmt = (n, cifre = 1) => n.toLocaleString('it-IT', { maximumFractionDigits: cifre, minimumFractionDigits: 0 });
const esc = s =>
  String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

function el(tag, attrs = {}, parent) {
  const n = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
  if (parent) parent.append(n);
  return n;
}

function svgIn(box, w, h) {
  box.textContent = '';
  return el('svg', { viewBox: `0 0 ${w} ${h}`, preserveAspectRatio: 'xMidYMid meet' }, box);
}

function suggerimento(box) {
  const tip = document.createElement('div');
  tip.className = 'suggerimento';
  tip.hidden = true;
  box.append(tip);
  return {
    mostra(html, x, y) {
      tip.innerHTML = html;
      tip.hidden = false;
      const r = box.getBoundingClientRect();
      const left = Math.min(Math.max(x - r.left + 14, 0), r.width - tip.offsetWidth);
      tip.style.left = `${left}px`;
      tip.style.top = `${Math.max(y - r.top - tip.offsetHeight - 12, 0)}px`;
    },
    nascondi() {
      tip.hidden = true;
    },
  };
}

// Barra con gli angoli arrotondati solo in cima (il segmento più alto della pila).
function barra(g, x, y, w, h, fill, tondo) {
  if (h <= 0) return null;
  if (!tondo || h < 4) return el('rect', { x, y, width: w, height: h, fill }, g);
  const r = Math.min(4, w / 2);
  const d = `M${x},${y + h}V${y + r}Q${x},${y} ${x + r},${y}H${x + w - r}Q${x + w},${y} ${x + w},${y + r}V${y + h}Z`;
  return el('path', { d, fill }, g);
}

function graficoStorico(box, andamento) {
  const W = 760;
  const H = 300;
  const m = { s: 44, d: 8, a: 14, b: 34 };
  const svg = svgIn(box, W, H);
  const tip = suggerimento(box);
  const max = 300;
  const y = v => m.a + (H - m.a - m.b) * (1 - v / max);
  for (let v = 0; v <= max; v += 50) {
    el('line', { x1: m.s, x2: W - m.d, y1: y(v), y2: y(v), class: v ? 'griglia' : 'asse' }, svg);
    el('text', { x: m.s - 8, y: y(v) + 4, 'text-anchor': 'end' }, svg).textContent = v;
  }
  const passo = (W - m.s - m.d) / andamento.length;
  const larga = Math.min(36, passo * 0.62);
  andamento.forEach((r, i) => {
    const x = m.s + passo * i + (passo - larga) / 2;
    const g = el('g', {}, svg);
    let base = 0;
    const strati = ['verde', 'giallo', 'rosso', 'senza_atteso'].filter(k => r[k] > 0);
    strati.forEach((k, j) => {
      const alto = y(base) - y(base + r[k]);
      // 2 px di stacco tra un segmento e l'altro
      barra(g, x, y(base + r[k]) + (j ? 0 : 0), larga, Math.max(alto - (j < strati.length - 1 ? 2 : 0), 0.5), COLORI[k], j === strati.length - 1);
      base += r[k];
    });
    el('text', { x: x + larga / 2, y: H - m.b + 18, 'text-anchor': 'middle' }, svg).textContent = r.versione;
    const area = el('rect', { x: m.s + passo * i, y: m.a, width: passo, height: H - m.a - m.b, fill: 'transparent' }, svg);
    const html =
      `<strong>Versione ${esc(r.versione)}</strong><br>${r.casi} casi · ${r.controlli} controlli · <b>${r.fuori}</b> fuori<br>` +
      ['verde', 'giallo', 'rosso', 'senza_atteso'].map(k => `${NOMI[k]}: <b>${r[k]}</b>`).join('<br>');
    area.addEventListener('pointermove', e => tip.mostra(html, e.clientX, e.clientY));
    area.addEventListener('pointerleave', () => tip.nascondi());
  });
  el('text', { x: m.s, y: m.a - 2 }, svg).textContent = 'controlli';
  return {
    intestazione: ['Versione', 'Casi', 'Controlli', 'Fuori', 'Sotto il 5 %', '5-10 %', 'Oltre il 10 %', 'Senza atteso'],
    righe: andamento.map(r => [r.versione, r.casi, r.controlli, r.fuori, r.verde, r.giallo, r.rosso, r.senza_atteso]),
  };
}

function graficoCoppia(box, punti) {
  const W = 760;
  const H = 320;
  const m = { s: 48, d: 12, a: 14, b: 38 };
  const svg = svgIn(box, W, H);
  const tip = suggerimento(box);
  const [x0, x1, y0, y1] = [1000, 4500, 130, 215];
  const x = v => m.s + ((W - m.s - m.d) * (v - x0)) / (x1 - x0);
  const y = v => m.a + (H - m.a - m.b) * (1 - (v - y0) / (y1 - y0));
  for (let v = 140; v <= 210; v += 10) {
    el('line', { x1: m.s, x2: W - m.d, y1: y(v), y2: y(v), class: 'griglia' }, svg);
    el('text', { x: m.s - 8, y: y(v) + 4, 'text-anchor': 'end' }, svg).textContent = v;
  }
  for (let v = 1000; v <= 4500; v += 500) {
    el('text', { x: x(v), y: H - m.b + 20, 'text-anchor': 'middle' }, svg).textContent = fmt(v, 0);
  }
  el('line', { x1: m.s, x2: W - m.d, y1: H - m.b, y2: H - m.b, class: 'asse' }, svg);
  el('text', { x: m.s, y: m.a - 2 }, svg).textContent = 'N·m';
  el('text', { x: W - m.d, y: H - 4, 'text-anchor': 'end' }, svg).textContent = 'giri/min';

  const sopra = punti.map(p => `${x(p.giri)},${y(p.misurata * 1.05)}`);
  const sotto = punti.map(p => `${x(p.giri)},${y(p.misurata * 0.95)}`).reverse();
  el('polygon', { points: [...sopra, ...sotto].join(' '), fill: 'color-mix(in srgb, var(--misura) 10%, transparent)' }, svg);
  const linea = (k, colore) =>
    el('polyline', {
      points: punti.map(p => `${x(p.giri)},${y(p[k])}`).join(' '),
      fill: 'none',
      stroke: colore,
      'stroke-width': 2,
      'stroke-linejoin': 'round',
    }, svg);
  linea('misurata', 'var(--misura)');
  linea('modello', 'var(--modello)');
  const ultimo = punti.at(-1);
  el('text', { x: x(ultimo.giri) - 4, y: y(ultimo.misurata) - 10, 'text-anchor': 'end' }, svg).textContent = 'misurata';
  el('text', { x: x(ultimo.giri) - 4, y: y(ultimo.modello) + 18, 'text-anchor': 'end' }, svg).textContent = 'simulata';

  const croce = el('line', { y1: m.a, y2: H - m.b, stroke: 'var(--bordo-forte)', 'stroke-dasharray': '3 3', visibility: 'hidden' }, svg);
  const p1 = el('circle', { r: 4, fill: 'var(--misura)', stroke: 'var(--rialzata)', 'stroke-width': 2, visibility: 'hidden' }, svg);
  const p2 = el('circle', { r: 4, fill: 'var(--modello)', stroke: 'var(--rialzata)', 'stroke-width': 2, visibility: 'hidden' }, svg);
  const area = el('rect', { x: m.s, y: m.a, width: W - m.s - m.d, height: H - m.a - m.b, fill: 'transparent' }, svg);
  area.addEventListener('pointermove', e => {
    const r = svg.getBoundingClientRect();
    const giri = x0 + ((((e.clientX - r.left) / r.width) * W - m.s) / (W - m.s - m.d)) * (x1 - x0);
    const p = punti.reduce((a, b) => (Math.abs(b.giri - giri) < Math.abs(a.giri - giri) ? b : a));
    for (const [n, k] of [[p1, 'misurata'], [p2, 'modello']]) {
      n.setAttribute('cx', x(p.giri));
      n.setAttribute('cy', y(p[k]));
      n.setAttribute('visibility', 'visible');
    }
    croce.setAttribute('x1', x(p.giri));
    croce.setAttribute('x2', x(p.giri));
    croce.setAttribute('visibility', 'visible');
    const scarto = ((p.modello - p.misurata) / p.misurata) * 100;
    tip.mostra(
      `<strong>${fmt(p.giri, 0)} giri/min</strong><br>misurata <b>${fmt(p.misurata)} N·m</b><br>simulata <b>${fmt(p.modello)} N·m</b><br>scarto <b>${scarto > 0 ? '+' : ''}${fmt(scarto)} %</b>`,
      e.clientX,
      e.clientY,
    );
  });
  area.addEventListener('pointerleave', () => {
    tip.nascondi();
    [p1, p2, croce].forEach(n => n.setAttribute('visibility', 'hidden'));
  });
  return {
    intestazione: ['Giri/min', 'Misurata (N·m)', 'Simulata (N·m)', 'Scarto (%)'],
    righe: punti.map(p => [fmt(p.giri, 0), fmt(p.misurata), fmt(p.modello), fmt(((p.modello - p.misurata) / p.misurata) * 100)]),
  };
}

function graficoAree(box, aree) {
  const riga = 26;
  const W = 520;
  const sx = 170;
  const H = aree.length * riga + 10;
  const svg = svgIn(box, W, H);
  const tip = suggerimento(box);
  const max = Math.max(...aree.map(a => a.controlli));
  const scala = v => ((W - sx - 34) * v) / max;
  aree.forEach((a, i) => {
    const y = i * riga + 4;
    el('text', { x: sx - 10, y: y + 13, 'text-anchor': 'end' }, svg).textContent = a.area;
    let base = sx;
    const strati = ['verde', 'giallo', 'rosso', 'senza_atteso'].filter(k => a[k] > 0);
    strati.forEach((k, j) => {
      const w = scala(a[k]) - (j < strati.length - 1 ? 2 : 0);
      el('rect', { x: base, y, width: Math.max(w, 1), height: 16, rx: j === strati.length - 1 ? 3 : 0, fill: COLORI[k] }, svg);
      base += scala(a[k]);
    });
    el('text', { x: base + 6, y: y + 13 }, svg).textContent = a.controlli;
    const area = el('rect', { x: 0, y: y - 4, width: W, height: riga, fill: 'transparent' }, svg);
    const html =
      `<strong>${esc(a.area)}</strong><br>${a.casi} casi · ${a.controlli} controlli<br>` +
      ['verde', 'giallo', 'rosso', 'senza_atteso'].map(k => `${NOMI[k]}: <b>${a[k]}</b>`).join('<br>');
    area.addEventListener('pointermove', e => tip.mostra(html, e.clientX, e.clientY));
    area.addEventListener('pointerleave', () => tip.nascondi());
  });
}

// Pulsante "Mostra tabella": sostituisce il grafico con i suoi stessi dati.
function vistaTabella(id, dati) {
  const btn = document.querySelector(`[data-tabella="${id}"]`);
  const box = document.getElementById(id);
  const tabella = document.createElement('div');
  tabella.className = 'scorre';
  tabella.hidden = true;
  tabella.innerHTML = `<table class="tabella"><thead><tr>${dati.intestazione.map(h => `<th scope="col">${esc(h)}</th>`).join('')}</tr></thead><tbody>${dati.righe
    .map(r => `<tr>${r.map(c => `<td class="num">${esc(c)}</td>`).join('')}</tr>`)
    .join('')}</tbody></table>`;
  box.after(tabella);
  btn.addEventListener('click', () => {
    const mostra = tabella.hidden;
    tabella.hidden = !mostra;
    box.hidden = mostra;
    btn.textContent = mostra ? 'Mostra grafico' : 'Mostra tabella';
  });
}

function valore(r) {
  const v = Number(r.valore);
  const testo = Math.abs(v) >= 1000 || Number.isInteger(v) ? fmt(v, 1) : v.toLocaleString('it-IT', { maximumSignificantDigits: 5 });
  return `${testo} ${r.unita}`.trim();
}

function tabellaControlli(controlli) {
  const corpo = document.querySelector('#tabella-controlli tbody');
  const area = document.getElementById('filtro-area');
  const testo = document.getElementById('filtro-testo');
  const conteggio = document.getElementById('filtro-conteggio');
  [...new Set(controlli.map(r => r.area))].forEach(a => area.add(new Option(a, a)));
  const disegna = () => {
    const q = testo.value.trim().toLowerCase();
    const scelti = controlli.filter(
      r => (!area.value || r.area === area.value) && (!q || `${r.caso} ${r.controllo} ${r.fonte}`.toLowerCase().includes(q)),
    );
    corpo.innerHTML = scelti
      .map(r => {
        const dev = r.scostamento_pct === '' ? '—' : `${r.scostamento_pct > 0 ? '+' : ''}${fmt(Number(r.scostamento_pct), 2)} %`;
        const col = r.colore ? `style="--colore: ${COLORI[r.colore]}"` : '';
        return `<tr><td>${esc(r.caso)}</td><td>${esc(r.controllo)}</td><td class="num">${esc(valore(r))}</td><td class="num">${esc(r.riferimento)}</td><td class="num"><span class="giudizio" ${col}>${dev}</span></td><td>${esc(r.fonte)}</td></tr>`;
      })
      .join('');
    conteggio.textContent = `${scelti.length} controlli su ${controlli.length}`;
  };
  area.addEventListener('change', disegna);
  testo.addEventListener('input', disegna);
  disegna();
}

async function avvia() {
  let m;
  try {
    const res = await fetch('dati/metriche.json');
    m = await res.json();
  } catch {
    document.querySelectorAll('.grafico').forEach(g => (g.textContent = 'Dati non disponibili: scarica i CSV qui sotto.'));
    return;
  }
  const r = m.riepilogo;
  const valori = {
    casi: r.casi,
    controlli: r.controlli,
    fuori: r.fuori,
    verdi: `${r.verde} su ${r.verde + r.giallo + r.rosso}`,
    mediano: `${fmt(r.scostamento_mediano_pct, 2)} %`,
    'tempo-reale': `${fmt(m.fattore_tempo_reale)} ×`,
  };
  document.querySelectorAll('[data-metrica]').forEach(n => (n.textContent = valori[n.dataset.metrica]));

  vistaTabella('grafico-storico', graficoStorico(document.getElementById('grafico-storico'), m.andamento));
  vistaTabella('grafico-coppia', graficoCoppia(document.getElementById('grafico-coppia'), m.confronto_reale.curva_coppia));
  graficoAree(document.getElementById('grafico-aree'), m.aree);

  const c = m.confronto_reale;
  document.querySelector('#tabella-confronto tbody').innerHTML = c.sintesi
    .map(
      s =>
        `<tr><td>${esc(s.cosa)} <span class="nota">(${s.punti} ${s.punti === 1 ? 'punto' : 'punti'})</span></td><td>${esc(s.risultato)}</td><td><span class="giudizio" style="--colore: ${GIUDIZI[s.giudizio] ?? 'var(--grigio)'}">${esc(s.giudizio)}</span></td></tr>`,
    )
    .join('');
  document.getElementById('fonte-confronto').textContent = `Fonte: ${c.fonte}. Motore: ${c.motore}. Taratura: ${c.taratura}. Calcolato con la ${c.versione}.`;

  const spiegazioni = new Map(m.limiti_spiegati.map(s => [s.check, s.reason]));
  const fuori = m.controlli.filter(x => x.colore === 'giallo' || x.colore === 'rosso');
  document.getElementById('limiti').innerHTML = fuori
    .map(x => {
      const chiave = x.controllo.startsWith('Regime') ? 'torqueSpeed' : x.controllo.startsWith('Potenza') ? 'power' : null;
      const perche =
        spiegazioni.get(chiave) ??
        'Non è uno scarto da una misura: il caso chiede che con ogni combustibile il rendimento resti entro il 20 % di quello a benzina, e con l’idrogeno il modello dà il 6,4 % in meno. Resta ampiamente nella tolleranza.';
      return `<li style="--colore: ${COLORI[x.colore]}"><strong>${esc(x.controllo)}: ${x.scostamento_pct > 0 ? '+' : ''}${fmt(Number(x.scostamento_pct), 1)} %</strong><span>${esc(x.caso)}. ${esc(perche)}</span></li>`;
    })
    .join('');

  tabellaControlli(m.controlli);
}

avvia();
