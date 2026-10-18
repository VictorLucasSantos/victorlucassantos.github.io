// Mapa do portfólio: uma planta de loja em grade de 1 m, com Dijkstra em 8 direções
// (diagonal custa √2 e não corta quina), a mesma regra do Rota de Gôndola.
(() => {
  'use strict';

  const W = 26, H = 16, C = 20; // grade em células e tamanho da célula no SVG
  const NS = 'http://www.w3.org/2000/svg';
  const reduzMovimento = matchMedia('(prefers-reduced-motion: reduce)').matches;

  const ENTRADA = [3, 14];
  const SAIDA = [23, 14];

  // Móveis da planta. Os que têm "secao" são clicáveis e levam a uma parte da página.
  const MOVEIS = [
    { id: 'refr', code: 'REFRIGERADOS', x: 3, y: 1, w: 16, h: 1, cat: 'refr' },
    { id: 'g1', code: 'G1', nome: 'Sobre', secao: 'sobre', end: 'G1-B-2', x: 4, y: 4, w: 1, h: 7, cat: 'merc', pick: [5, 6] },
    { id: 'g2', code: 'G2', nome: 'Stack', secao: 'stack', end: 'G2-B-3', x: 8, y: 4, w: 1, h: 7, cat: 'hort', pick: [9, 8] },
    { id: 'g3', code: 'G3', nome: 'Projetos', secao: 'projetos', end: 'G3-B-1', x: 12, y: 4, w: 2, h: 7, cat: 'refr', pick: [14, 5] },
    { id: 'g4', code: 'G4', nome: 'Trajetória', secao: 'trajetoria', end: 'G4-B-2', x: 17, y: 4, w: 1, h: 7, cat: 'pad', pick: [18, 7] },
    { id: 'cong', code: 'CONG', x: 21, y: 3, w: 2, h: 6, cat: 'cong' },
    { id: 'hort', code: 'HORTI', x: 8, y: 12, w: 4, h: 1, cat: 'hort' },
    { id: 'cx', code: 'CX', nome: 'Contato', secao: 'contato', end: 'CX-1', x: 19, y: 11, w: 3, h: 1, cat: 'limp', pick: [20, 12] },
  ];
  const SECOES = MOVEIS.filter(m => m.secao);
  const porSecao = Object.fromEntries(SECOES.map(m => [m.secao, m]));

  // ---------- Grade e Dijkstra ----------
  const livre = new Uint8Array(W * H);
  for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) livre[y * W + x] = 1;
  for (const m of MOVEIS) {
    for (let y = m.y; y < m.y + m.h; y++) for (let x = m.x; x < m.x + m.w; x++) livre[y * W + x] = 0;
  }
  const idx = ([x, y]) => y * W + x;
  const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];

  const cacheDijkstra = new Map();
  function dijkstra(origem) {
    const o = idx(origem);
    if (cacheDijkstra.has(o)) return cacheDijkstra.get(o);
    const n = W * H;
    const dist = new Float64Array(n).fill(Infinity);
    const ant = new Int32Array(n).fill(-1);
    const feito = new Uint8Array(n);
    dist[o] = 0;
    for (;;) {
      // A grade é pequena: busca linear pelo menor, desempatando pelo menor índice.
      let u = -1, du = Infinity;
      for (let i = 0; i < n; i++) if (!feito[i] && dist[i] < du) { du = dist[i]; u = i; }
      if (u < 0) break;
      feito[u] = 1;
      const ux = u % W, uy = (u - ux) / W;
      for (const [dx, dy] of DIRS) {
        const vx = ux + dx, vy = uy + dy;
        if (vx < 0 || vy < 0 || vx >= W || vy >= H) continue;
        const v = vy * W + vx;
        if (!livre[v]) continue;
        const diagonal = dx !== 0 && dy !== 0;
        if (diagonal && (!livre[uy * W + vx] || !livre[vy * W + ux])) continue; // não corta quina
        const nd = du + (diagonal ? Math.SQRT2 : 1);
        if (nd < dist[v]) { dist[v] = nd; ant[v] = u; }
      }
    }
    const r = { dist, ant };
    cacheDijkstra.set(o, r);
    return r;
  }
  function caminho(a, b) {
    const { dist, ant } = dijkstra(a);
    const cells = [];
    for (let v = idx(b); v >= 0; v = ant[v]) cells.push([v % W, Math.floor(v / W)]);
    cells.reverse();
    return { cells, dist: dist[idx(b)] };
  }

  // Ordem ótima por força bruta (5 paradas = 120 permutações), da entrada até a saída.
  function permutacoes(arr) {
    if (arr.length <= 1) return [arr];
    return arr.flatMap((x, i) => permutacoes([...arr.slice(0, i), ...arr.slice(i + 1)]).map(p => [x, ...p]));
  }
  function custoOrdem(inicio, ordem) {
    const pontos = [inicio, ...ordem.map(m => m.pick), SAIDA];
    let total = 0;
    for (let i = 1; i < pontos.length; i++) total += dijkstra(pontos[i - 1]).dist[idx(pontos[i])];
    return total;
  }

  // ---------- Desenho ----------
  const svg = document.getElementById('mapa');
  const leitura = document.querySelector('.leitura');
  svg.setAttribute('viewBox', `0 0 ${W * C} ${H * C}`);

  const el = (tag, attrs = {}, pai = svg) => {
    const e = document.createElementNS(NS, tag);
    for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
    pai.appendChild(e);
    return e;
  };

  const grade = el('g', { 'aria-hidden': 'true' });
  for (let x = 2; x < W - 1; x++) el('line', { class: 'm-grade', x1: x * C, y1: C, x2: x * C, y2: (H - 1) * C }, grade);
  for (let y = 2; y < H - 1; y++) el('line', { class: 'm-grade', x1: C, y1: y * C, x2: (W - 1) * C, y2: y * C }, grade);
  el('rect', { class: 'm-parede', x: C, y: C, width: (W - 2) * C, height: (H - 2) * C, rx: 4, 'aria-hidden': 'true' });
  // portas
  for (const [[x], rotulo] of [[ENTRADA, 'ENTRADA'], [SAIDA, 'SAÍDA']]) {
    el('line', { class: 'm-porta', x1: (x - 1) * C + 4, y1: (H - 1) * C, x2: (x + 2) * C - 4, y2: (H - 1) * C, 'aria-hidden': 'true' });
    const t = el('text', { class: 'm-porta-rotulo', x: (x + 0.5) * C, y: H * C - 4, 'text-anchor': 'middle', 'aria-hidden': 'true' });
    t.textContent = rotulo;
  }

  const rastro = el('polyline', { class: 'm-rastro', points: '' });
  const rota = el('polyline', { class: 'm-rota', points: '' });

  const gMoveis = new Map();
  for (const m of MOVEIS) {
    const g = el('g', { class: `m-movel ${m.secao ? 'secao' : 'decor'}`, style: `--c: var(--cat-${m.cat})` });
    el('rect', { class: 'corpo', x: m.x * C + 1, y: m.y * C + 1, width: m.w * C - 2, height: m.h * C - 2, rx: 4 }, g);
    // faixa colorida na face B (direita em móvel vertical, em cima em horizontal)
    const vertical = m.h > m.w;
    if (vertical) el('rect', { class: 'faixa', x: (m.x + m.w) * C - 5, y: m.y * C + 3, width: 3, height: m.h * C - 6, rx: 1.5 }, g);
    else el('rect', { class: 'faixa', x: m.x * C + 3, y: m.y * C + 2, width: m.w * C - 6, height: 3, rx: 1.5 }, g);
    const t = el('text', {
      x: (m.x + m.w / 2) * C - (vertical ? 1 : 0), y: (m.y + m.h / 2) * C + 4, 'text-anchor': 'middle',
    }, g);
    t.textContent = m.code;
    if (m.secao) {
      el('circle', { class: 'm-pick', cx: (m.pick[0] + 0.5) * C, cy: (m.pick[1] + 0.5) * C, r: 4 }, svg);
      const rot = el('text', { class: 'm-porta-rotulo', x: (m.x + m.w / 2) * C, y: (m.y - 0.6) * C, 'text-anchor': 'middle', 'aria-hidden': 'true' });
      rot.textContent = m.nome.toUpperCase();
      g.setAttribute('tabindex', '0');
      g.setAttribute('role', 'link');
      g.setAttribute('aria-label', `${m.code} ${m.nome}`);
      const tt = el('title', {}, g);
      tt.textContent = `${m.code} · ${m.nome}`;
      const ir = () => irPara(m.secao, true);
      g.addEventListener('click', ir);
      g.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); ir(); } });
      gMoveis.set(m.secao, g);
    }
  }

  const halo = el('circle', { class: 'm-voce-halo', r: 11 });
  const voce = el('circle', { class: 'm-voce', r: 6 });

  // ---------- Animação ----------
  const centro = ([x, y]) => [(x + 0.5) * C, (y + 0.5) * C];
  const pts = cells => cells.map(c => centro(c).join(',')).join(' ');
  const metros = d => `${d.toFixed(1).replace('.', ',')} m`;

  let pos = ENTRADA;
  let animacao = 0;

  function colocarVoce([px, py]) {
    for (const c of [voce, halo]) { c.setAttribute('cx', px); c.setAttribute('cy', py); }
  }
  colocarVoce(centro(pos));

  function animar(cells, aoTerminar) {
    cancelAnimationFrame(animacao);
    rastro.setAttribute('points', rota.getAttribute('points'));
    rota.setAttribute('points', pts(cells));
    const p = cells.map(centro);
    const seg = [0];
    for (let i = 1; i < p.length; i++) seg.push(seg[i - 1] + Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]));
    const total = seg[seg.length - 1];
    rota.style.strokeDasharray = `${total} ${total}`;
    const dur = reduzMovimento ? 0 : Math.min(1800, 260 + total * 2.4);
    const t0 = performance.now();
    const passo = agora => {
      const k = dur ? Math.min(1, (agora - t0) / dur) : 1;
      const e = k < .5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2; // ease in-out
      const s = e * total;
      let i = 1;
      while (i < seg.length - 1 && seg[i] < s) i++;
      const f = seg[i] === seg[i - 1] ? 1 : (s - seg[i - 1]) / (seg[i] - seg[i - 1]);
      const a = p[i - 1], b = p[i] || a;
      colocarVoce([a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f]);
      rota.style.strokeDashoffset = total - s;
      if (k < 1) animacao = requestAnimationFrame(passo);
      else if (aoTerminar) aoTerminar();
    };
    animacao = requestAnimationFrame(passo);
  }

  let secaoAtual = null;
  function marcar(secao) {
    secaoAtual = secao;
    for (const [s, g] of gMoveis) g.classList.toggle('ativo', s === secao);
    document.querySelectorAll('[data-secao]').forEach(a => a.classList.toggle('ativo', a.dataset.secao === secao));
  }

  function rotaAte(secao) {
    const m = porSecao[secao];
    const r = caminho(pos, m.pick);
    marcar(secao);
    if (r.dist === 0) {
      leitura.innerHTML = `Você está em <strong>${m.end}</strong> · ${m.nome}.`;
      return;
    }
    leitura.innerHTML = `Rota até <strong>${m.end}</strong> · ${m.nome} · ${metros(r.dist)}`;
    pos = m.pick; // a posição lógica muda na hora; a animação é só o desenho
    animar(r.cells);
  }

  // ---------- Página ----------
  let travaAte = 0; // enquanto a rolagem de um clique acontece, ignora as seções do meio
  function irPara(secao, rolar) {
    rotaAte(secao);
    if (rolar) {
      travaAte = performance.now() + 1200;
      document.getElementById(secao).scrollIntoView({ behavior: reduzMovimento ? 'auto' : 'smooth' });
      history.replaceState(null, '', `#${secao}`);
    }
  }

  // Cópia do índice presa no topo no celular
  const barra = document.createElement('nav');
  barra.className = 'barra-movel';
  barra.setAttribute('aria-label', 'Seções');
  barra.appendChild(document.querySelector('.indice ol').cloneNode(true));
  document.querySelector('.layout').insertBefore(barra, document.getElementById('conteudo'));

  document.querySelectorAll('a[data-secao]').forEach(a => a.addEventListener('click', e => {
    e.preventDefault();
    irPara(a.dataset.secao, true);
  }));

  const observador = new IntersectionObserver(entradas => {
    if (performance.now() < travaAte) return;
    const visivel = entradas.filter(e => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)[0];
    if (visivel && visivel.target.id !== secaoAtual) rotaAte(visivel.target.id);
  }, { rootMargin: '-35% 0px -60% 0px' });
  SECOES.forEach(m => observador.observe(document.getElementById(m.secao)));
  // A última seção é curta e nunca chega à faixa do observador: no fim da página, vai para o caixa.
  addEventListener('scroll', () => {
    const noFim = innerHeight + scrollY >= document.documentElement.scrollHeight - 8;
    if (noFim && performance.now() >= travaAte && secaoAtual !== 'contato') rotaAte('contato');
  }, { passive: true });

  // Rota completa: visita as cinco gôndolas na melhor ordem, de onde você está até a saída.
  function rotaCompleta() {
    const inicio = pos;
    const melhor = permutacoes(SECOES).reduce((a, b) => (custoOrdem(inicio, b) < custoOrdem(inicio, a) ? b : a));
    const custo = custoOrdem(inicio, melhor);
    const custoPagina = custoOrdem(inicio, SECOES);
    const pontos = [inicio, ...melhor.map(m => m.pick), SAIDA];
    let cells = [];
    for (let i = 1; i < pontos.length; i++) cells = cells.concat(caminho(pontos[i - 1], pontos[i]).cells.slice(i > 1 ? 1 : 0));
    pos = SAIDA;
    gMoveis.forEach(g => g.classList.add('ativo'));
    const comparacao = custoPagina - custo > 0.05
      ? `na ordem da página seriam ${metros(custoPagina)}`
      : 'aqui a ordem da página já é a melhor';
    leitura.innerHTML = `Daqui até a saída: <strong>${melhor.map(m => m.code).join(' → ')}</strong> · ${metros(custo)} (${comparacao})`;
    animar(cells, () => gMoveis.forEach((g, s) => g.classList.toggle('ativo', s === secaoAtual)));
  }
  document.getElementById('rota-completa').addEventListener('click', rotaCompleta);
  document.querySelectorAll('[data-demo]').forEach(b => b.addEventListener('click', () => {
    if (matchMedia('(max-width: 960px)').matches) {
      document.querySelector('.mapa-wrap').scrollIntoView({ behavior: reduzMovimento ? 'auto' : 'smooth', block: 'center' });
      travaAte = performance.now() + 1500;
    }
    rotaCompleta();
  }));

  // Tema claro/escuro
  document.querySelector('.tema').addEventListener('click', () => {
    const raiz = document.documentElement;
    const escuroAgora = raiz.dataset.theme ? raiz.dataset.theme === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches;
    raiz.dataset.theme = escuroAgora ? 'light' : 'dark';
    try { localStorage.setItem('tema', escuroAgora ? 'claro' : 'escuro'); } catch (e) {}
  });

  // Chegou por um link com âncora: já começa a rota até ela.
  const inicial = location.hash.slice(1);
  if (porSecao[inicial]) rotaAte(inicial);
})();
