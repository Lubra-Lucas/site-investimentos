/* Carteira Terminal, versão 2: camada de dados (window.V2Dados). JS puro, sem dependências.
 * Contrato em docs/v2.md. Lógica reaproveitada de assets/js/app.js (versão diária), generalizada para o semanal.
 *
 * Regras (as do Top do dia):
 *  - ativo ok: mercado BR/US/CRIPTO, liquido !== false, sem verificacao.pendente depois de `data`;
 *  - pregão de referência (D) de cada mercado = a data em que está a maior parte dos ativos do mercado;
 *    se esse pregão está em `em_formacao`, vale o anterior;
 *  - SEMANA DE REFERÊNCIA (W), decisão documentada: parte-se do pregão de referência D do mercado e da
 *    segunda-feira da semana dele (S). A semana corrente ainda está aberta, e um sinal semanal só vale com a
 *    semana fechada. Então vale a semana mais recente com algum evento W do mercado e segunda-feira < S.
 *    Exceção: se o pregão de referência é o último dia da semana do mercado (sexta em BR/US, domingo em
 *    cripto), a semana está fechada e vale a própria S. Se o radar não tem eventos nem para essa semana,
 *    vale a mais recente que ele tem (<= S). Quem entra: sinais W de entrada dessa data, de ativos ok
 *    (no W não se exige a.data === data, pois a data do ativo é a do último candle diário);
 *  - por (ativo, lado): o setup com melhor nota (limite inferior de Wilson 95% do acerto, 1 casa) entre os
 *    que têm >= 10 casos e média > 0; desempate pela média. Quem não tem nenhum conta em fora();
 *  - ordem: nota desc, média desc, ticker. */
(() => {
  "use strict";
  const MIN_CASOS = 10, MERCADOS = ["BR", "US", "CRIPTO"], LADOS = ["compra", "venda"];

  /* Título e frase em português simples de cada setup de entrada (frases escritas para o diário;
   * para o semanal, ver simplesW()). Cobre todos os setups de entrada de data/setups.json. */
  const SIMPLES = {
    "pb-mme9": ["Pequena correção numa alta", "Vinha subindo, recuou até a média curta e fechou acima dela."],
    "pb-mm20": ["Correção numa alta", "Vinha subindo, recuou até a média de 20 dias e fechou acima dela."],
    "pb-mm50": ["Correção maior numa alta", "Recuou até a média de 50 dias, que está acima da de 200, e fechou acima dela."],
    "pb-mm200": ["Correção até a média longa", "Recuou até a média de 200 dias, que vem subindo, e fechou acima dela."],
    "pb-mme9-venda": ["Pequeno repique numa queda", "Vinha caindo, subiu até a média curta e fechou abaixo dela."],
    "pb-mm20-venda": ["Repique numa queda", "Vinha caindo, subiu até a média de 20 dias e fechou abaixo dela."],
    "pb-mm50-venda": ["Repique maior numa queda", "Subiu até a média de 50 dias, que está abaixo da de 200, e fechou abaixo dela."],
    "pb-mm200-venda": ["Repique até a média longa", "Subiu até a média de 200 dias, que vem caindo, e fechou abaixo dela."],
    "mtf-compra": ["Respiro numa alta", "Está em alta e teve uma queda curta e forte no prazo menor."],
    "mtf-venda": ["Esticada numa queda", "Está em queda e teve uma alta curta e forte no prazo menor."],
    "bb-inf": ["Caiu além do normal", "Fechou abaixo da faixa em que o preço costuma oscilar."],
    "bb-sup": ["Subiu além do normal", "Fechou acima da faixa em que o preço costuma oscilar."],
    "ifr-sv": ["Caiu muito em pouco tempo", "Caiu tão rápido que o medidor de força das quedas passou do ponto de exagero."],
    "ifr-sc": ["Subiu muito em pouco tempo", "Subiu tão rápido que o medidor de força das altas passou do ponto de exagero."],
    "ifr-estoc": ["Queda exagerada, dois sinais", "Dois medidores diferentes apontam que a queda foi exagerada."],
    "ifr2": ["Queda curta numa alta longa", "Caiu forte em poucos dias, mas segue acima da média de 200 dias."],
    "longe-baixo": ["Muito abaixo da média", "Está bem mais abaixo da média de 20 dias do que costuma ficar."],
    "longe-cima": ["Muito acima da média", "Está bem mais acima da média de 20 dias do que costuma ficar."],
    "maiores-quedas": ["Entre as maiores quedas", "Um dos ativos que mais caíram no último mês no seu mercado."],
    "maiores-altas": ["Entre as maiores altas", "Um dos ativos que mais subiram no último mês no seu mercado."],
    "boca-alta": ["Saiu da calmaria para cima", "Depois de dias andando de lado, disparou para cima."],
    "boca-baixa": ["Saiu da calmaria para baixo", "Depois de dias andando de lado, despencou."],
    "comprimida-alta": ["Calmaria dentro de uma alta", "Está em alta e oscilando pouco, como quem junta força."],
    "romp-max": ["Bateu a máxima do mês", "Fechou acima do maior preço dos últimos 20 pregões."],
    "romp-max-vol": ["Bateu a máxima com volume", "Fechou acima da máxima do mês, com volume bem acima do normal."],
    "perde-min": ["Perdeu a mínima do mês", "Fechou abaixo do menor preço dos últimos 20 pregões."],
    "max52": ["Perto da máxima do ano", "Está a menos de 3% do maior preço das últimas 52 semanas."],
    "cruzou-mm20": ["Voltou para cima da média", "Fechou acima da média de 20 dias depois de estar abaixo dela."],
    "golden": ["Virada de longo prazo", "A média de 50 dias cruzou para cima a de 200 dias."],
  };
  /* No gráfico semanal cada candle é uma semana: troca "dias/pregões/mês" por semanas. */
  const SIMPLES_W = {
    "maiores-quedas": ["Entre as maiores quedas", "Um dos ativos que mais caíram nas últimas semanas no seu mercado."],
    "maiores-altas": ["Entre as maiores altas", "Um dos ativos que mais subiram nas últimas semanas no seu mercado."],
    "romp-max": ["Bateu a máxima de 20 semanas", "Fechou a semana acima do maior preço das últimas 20 semanas."],
    "romp-max-vol": ["Bateu a máxima com volume", "Fechou a semana acima da máxima de 20 semanas, com volume bem acima do normal."],
    "perde-min": ["Perdeu a mínima de 20 semanas", "Fechou a semana abaixo do menor preço das últimas 20 semanas."],
    "ifr2": ["Queda curta numa alta longa", "Caiu forte em poucas semanas, mas segue acima da média de 200 semanas."],
    "max52": ["Perto da máxima de 52 semanas", "Está a menos de 3% do maior preço das últimas 52 semanas."],
  };
  function simplesW(id) {
    if (SIMPLES_W[id]) return SIMPLES_W[id];
    const s = SIMPLES[id];
    if (!s) return null;
    return [s[0], s[1].replace(/(\d+) dias/g, "$1 semanas").replace(/dias andando/g, "semanas andando")
      .replace(/em poucos dias/g, "em poucas semanas")];
  }

  // ------------------------------------------------------------------ estado
  let BASE = "../", R = null;
  const NOMES = new Map(), DESCS = new Map(), ENTRADA = new Set(), porTicker = new Map();
  let REF = { D: {}, W: {}, velho: null };
  let ITENS = {}, FORA = {}, PORATIVO = {}, OK = [];
  const cacheArq = new Map(), cacheCasos = new Map(), cacheCandles = new Map(), cacheEmp = new Map(), EVT = new Map();
  /* Nomes "bonitos" de criptos (a API só traz a sigla). Copiado de NOMES_SIGLA em app.js; entram na busca como apelidos. */
  const APELIDOS = { ZEC: "Zcash", XRP: "XRP (Ripple)", QNT: "Quant", WLD: "Worldcoin", TIA: "Celestia", ENA: "Ethena", CRV: "Curve", STRK: "Starknet", DOOD: "Doodles" };

  // ------------------------------------------------------------------ utilidades
  const norm = (s) => String(s ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();
  const iso = (ms) => new Date(ms).toISOString().slice(0, 10);
  const ms = (d) => Date.parse(d + "T00:00:00Z");
  const segunda = (d) => { const t = ms(d), wd = (new Date(t).getUTCDay() + 6) % 7; return iso(t - wd * 864e5); };
  const somaDias = (d, n) => iso(ms(d) + n * 864e5);
  /** Último dia da semana do mercado? (sexta nas bolsas, domingo na cripto.) */
  const fimDeSemana = (d, m) => { const wd = new Date(ms(d)).getUTCDay(); return m === "CRIPTO" ? wd === 0 : wd === 5 || wd === 6 || wd === 0; };
  function wilson(ganhos, n, z = 1.96) {
    if (n <= 0) return 0;
    const p = ganhos / n, z2 = z * z;
    return Math.max(0, (p + z2 / (2 * n) - z * Math.sqrt(p * (1 - p) / n + z2 / (4 * n * n))) / (1 + z2 / n) * 100);
  }
  const historico = (bt) => {
    if (!Array.isArray(bt) || bt[1] == null || !(bt[0] > 0)) return null;
    const [n, acerto, medio] = bt;
    return { n, ganhos: Math.round(acerto / 100 * n), acerto, medio: medio ?? 0 };
  };
  function expandir(t) {
    if (!t || Array.isArray(t)) return t ?? [];
    if (!Array.isArray(t.e)) return [];
    const [A = [], B = [], C = [], D = [], E = [], P = [], I = []] = t.e;
    return A.map((a, k) => ({ ticker: t.tickers?.[a], setup: t.setups?.[B[k]], tf: t.tfs?.[C[k]], data: t.datas?.[D[k]],
      lado: t.lados?.[E[k]], preco: P[k], bt: (I[k] ?? -1) >= 0 ? t.bt?.[I[k]] : null }));
  }
  async function pegar(url, vazio) {
    try { const r = await fetch(url, { cache: "no-cache" }); return r.ok ? await r.json() : vazio; } catch { return vazio; }
  }
  const ativoOk = (a) => !!a && MERCADOS.includes(a.mercado) && a.liquido !== false &&
    !(a.verificacao?.pendente && a.verificacao.pendente > a.data);
  const simples = (id, tf) => {
    const s = (tf === "W" ? simplesW(id) : SIMPLES[id]);
    if (s) return { titulo: s[0], frase: s[1] };
    return { titulo: NOMES.get(id) ?? id, frase: DESCS.get(id) ?? "" };   // setup novo ainda sem texto leigo
  };

  // ------------------------------------------------------------------ carregar
  async function carregar(opcoes = {}) {
    BASE = opcoes.base ?? "../";
    if (BASE && !BASE.endsWith("/")) BASE += "/";
    const [radar, setups] = await Promise.all([pegar(BASE + "data/radar.json", null), pegar(BASE + "data/setups.json", null)]);
    if (!radar?.ativos?.length) throw new Error("radar sem ativos");
    const sinais = expandir(radar.sinais);
    if (!sinais.length) throw new Error("radar sem sinais");
    R = radar; R.sinais = sinais;
    NOMES.clear(); DESCS.clear(); ENTRADA.clear(); porTicker.clear();
    cacheArq.clear(); cacheCasos.clear(); cacheCandles.clear(); cacheEmp.clear(); EVT.clear(); cacheDia.clear();
    for (const g of setups?.grupos ?? []) for (const s of g.itens ?? []) {
      NOMES.set(s.id, s.nome); DESCS.set(s.id, s.desc ?? "");
      if (g.nome !== "Tendência" && s.vies !== "neutro") ENTRADA.add(s.id);
    }
    if (!ENTRADA.size) for (const id of Object.keys(SIMPLES)) ENTRADA.add(id);   // setups.json fora do ar
    for (const a of R.ativos) porTicker.set(a.ticker, a);
    OK = R.ativos.filter(ativoOk);
    referencias();
    montar();
  }

  function referencias() {
    REF = { D: {}, W: {}, velho: null };
    for (const m of MERCADOS) {
      const conta = new Map();
      for (const a of R.ativos) if (a.mercado === m && a.data) conta.set(a.data, (conta.get(a.data) ?? 0) + 1);
      const melhor = [...conta].sort((x, y) => y[1] - x[1] || (y[0] > x[0] ? 1 : -1))[0];
      if (melhor) REF.D[m] = melhor[0];
      const f = R.em_formacao?.[m];
      if (f && REF.D[m] === f.data) {
        const ant = [...conta.keys()].filter((d) => d < f.data).sort();
        if (ant.length) REF.D[m] = ant[ant.length - 1]; else delete REF.D[m];
      }
      // semana de referência (ver o cabeçalho do arquivo)
      if (!REF.D[m]) continue;
      const datasW = new Set();
      for (const e of R.sinais) if (e.tf === "W" && e.data && porTicker.get(e.ticker)?.mercado === m) datasW.add(e.data);
      const S = segunda(REF.D[m]), fechada = fimDeSemana(REF.D[m], m);
      const cand = [...datasW].filter((d) => (fechada ? d <= S : d < S)).sort();
      if (cand.length) REF.W[m] = cand[cand.length - 1];
    }
    const datas = Object.entries(REF.D).filter(([m]) => m !== "CRIPTO").map(([, d]) => d).sort();
    const ult = datas[datas.length - 1];
    if (ult) {
      const dias = (Date.now() - Date.parse(ult + "T21:00:00Z")) / 864e5;
      if (dias > 4) REF.velho = `Atenção: os dados são do pregão de ${ult.slice(8, 10)}/${ult.slice(5, 7)} e não foram atualizados desde então.`;
    }
  }

  function montar() {
    ITENS = {}; FORA = {}; PORATIVO = {};
    for (const tf of ["D", "W"]) {
      // eventos de entrada do tf, na data de referência do mercado, de ativos ok
      const mapa = { compra: new Map(), venda: new Map() };
      for (const e of R.sinais) {
        if (e.tf !== tf || !LADOS.includes(e.lado) || !ENTRADA.has(e.setup)) continue;
        const a = porTicker.get(e.ticker);
        if (!ativoOk(a) || REF[tf][a.mercado] !== e.data) continue;
        if (tf === "D" && a.data !== e.data) continue;
        let i = mapa[e.lado].get(e.ticker);
        if (!i) mapa[e.lado].set(e.ticker, (i = { ticker: e.ticker, data: e.data, eventos: [] }));
        if (!i.eventos.some((x) => x.setup === e.setup)) i.eventos.push(e);
      }
      for (const lado of LADOS) {
        const lista = [], fora = { "": 0, BR: 0, US: 0, CRIPTO: 0 };
        for (const i of mapa[lado].values()) {
          const a = porTicker.get(i.ticker);
          let melhor = null;
          for (const e of i.eventos) {
            const h = historico(e.bt);
            if (!h || h.n < MIN_CASOS || h.medio <= 0) continue;
            const nota = Math.round(wilson(h.ganhos, h.n) * 10) / 10;
            if (!melhor || nota > melhor.nota || (nota === melhor.nota && h.medio > melhor.h.medio)) melhor = { nota, h, e };
          }
          if (!melhor) { fora[""]++; fora[a.mercado]++; continue; }
          const outros = i.eventos.filter((e) => e !== melhor.e).map((e) => ({ e, h: historico(e.bt) }))
            .sort((x, y) => (y.h?.n >= MIN_CASOS) - (x.h?.n >= MIN_CASOS) || (y.h?.acerto ?? -1) - (x.h?.acerto ?? -1))
            .map(({ e, h }) => ({ setup: e.setup, titulo: simples(e.setup, tf).titulo, n: h?.n ?? 0, ganhos: h?.ganhos ?? 0, acerto: h?.acerto ?? null }));
          const p = a.parcial ?? null, { h, e } = melhor;
          lista.push({ ticker: a.ticker, rotulo: a.rotulo ?? a.ticker, nome: a.nome ?? a.ticker, mercado: a.mercado, moeda: a.moeda,
            preco: p ? p.ultimo : a.ultimo, varDia: p ? p.var_pct : a.var_dia_pct, lado, tf, data: i.data,
            setup: e.setup, setupNome: NOMES.get(e.setup) ?? e.setup, simples: simples(e.setup, tf),
            n: h.n, ganhos: h.ganhos, acerto: h.acerto, medio: h.medio, nota: melhor.nota, rank: 0, outros });
        }
        lista.sort((x, y) => y.nota - x.nota || y.medio - x.medio || x.ticker.localeCompare(y.ticker));
        lista.forEach((it, k) => { it.rank = k + 1; (PORATIVO[`${tf}|${it.ticker}`] ??= []).push(it); });
        ITENS[`${tf}|${lado}`] = lista;
        FORA[`${tf}|${lado}`] = fora;
      }
    }
  }

  // ------------------------------------------------------------------ consultas
  const itens = (tf, lado, mercado = "") =>
    (ITENS[`${tf}|${lado}`] ?? []).filter((i) => !mercado || i.mercado === mercado);
  const fora = (tf, lado, mercado = "") => FORA[`${tf}|${lado}`]?.[mercado || ""] ?? 0;
  const ativos = () => OK.map((a) => ({ ticker: a.ticker, rotulo: a.rotulo ?? a.ticker, nome: a.nome ?? a.ticker, mercado: a.mercado, moeda: a.moeda }));
  function buscar(texto) {
    const q = norm(texto);
    if (!q) return [];
    // 0: nome igual ao texto, ou nome que começa com o texto + espaço ("bitcoin" antes de "bitcoin cash"); depois sigla igual
    const pts = (a) => { const r = norm(a.rotulo ?? a.ticker), t = norm(a.ticker), n = norm(a.nome);
      const ap = norm(APELIDOS[String(a.rotulo ?? a.ticker).toUpperCase()] ?? "");
      if (ap && (ap === q || ap.startsWith(q + " "))) return 0;
      if (n === q || n.startsWith(q + " ")) return 0;
      if (r === q || t === q) return 1; if (r.startsWith(q)) return 2; if (n.startsWith(q) || (ap && ap.startsWith(q))) return 3;
      if (r.includes(q) || t.includes(q) || n.includes(q) || (ap && ap.includes(q))) return 4; return -1; };
    return ativos().map((a) => [pts(a), a]).filter(([p]) => p >= 0)
      .sort((x, y) => x[0] - y[0] || norm(x[1].nome).length - norm(y[1].nome).length || x[1].rotulo.localeCompare(y[1].rotulo))
      .slice(0, 20).map(([, a]) => a);
  }
  const doAtivo = (ticker, tf) => (PORATIVO[`${tf}|${ticker}`] ?? []).slice().sort((x, y) => (x.lado === y.lado ? 0 : x.lado === "compra" ? -1 : 1));
  const ativo = (ticker) => porTicker.get(ticker) ?? null;
  const referencia = () => REF;

  // ------------------------------------------------------------------ candles e casos
  function arquivo(ticker) {
    if (!cacheArq.has(ticker)) {
      const a = porTicker.get(ticker);
      cacheArq.set(ticker, pegar(`${BASE}data/ativos/${encodeURIComponent(a?.arquivo ?? ticker)}.json`, null));
    }
    return cacheArq.get(ticker);
  }
  /** Agrega diário em semanal com a chave na segunda-feira (como agregar() de comum.js). */
  function agregarSemanas(dia) {
    const out = []; let atual = null;
    for (const c of dia) {
      const k = segunda(c.d);
      if (!atual || atual.d !== k) { atual = { d: k, o: c.o, h: c.h, l: c.l, c: c.c }; out.push(atual); }
      else { if (c.h > atual.h) atual.h = c.h; if (c.l < atual.l) atual.l = c.l; atual.c = c.c; }
    }
    return out;
  }
  /** Só candles fechados: o diário sem o `parcial`; o semanal sem a semana ainda aberta. */
  function candles(ticker, tf = "D") {
    const chave = `${ticker}|${tf}`;
    if (!cacheCandles.has(chave)) {
      cacheCandles.set(chave, arquivo(ticker).then((d) => {
        const mercado = porTicker.get(ticker)?.mercado;
        let dia = (d?.c ?? []).filter((v) => Array.isArray(v) && v[0] && v[4] != null)
          .map((v) => ({ d: v[0], o: v[1] ?? v[4], h: v[2] ?? v[4], l: v[3] ?? v[4], c: v[4] }));
        if (d?.parcial) dia = dia.filter((c) => c.d < d.parcial);
        if (tf !== "W") return dia;
        const sem = agregarSemanas(dia), u = dia[dia.length - 1];
        // a última semana está aberta se o último dia não fecha a semana e ela ainda não terminou
        if (u && !fimDeSemana(u.d, mercado) && ms(somaDias(segunda(u.d), 7)) > Date.now()) sem.pop();
        return sem;
      }));
    }
    return cacheCandles.get(chave);
  }
  async function casos(ticker, tf, setup) {
    if (!cacheCasos.has(ticker)) {
      // falha (404, rede, JSON ruim) REJEITA, para a tela mostrar erro em vez de "sem casos"; não guarda a falha no cache
      const p = fetch(`${BASE}data/casos/${encodeURIComponent(ticker)}.json`, { cache: "no-cache" })
        .then((r) => { if (!r.ok) throw new Error("casos " + ticker + ": HTTP " + r.status); return r.json(); });
      p.catch(() => { if (cacheCasos.get(ticker) === p) cacheCasos.delete(ticker); });
      cacheCasos.set(ticker, p);
    }
    const [arq, cs] = await Promise.all([cacheCasos.get(ticker), candles(ticker, tf)]);
    const lista = arq?.casos?.[tf]?.[setup];
    if (!Array.isArray(lista)) return [];
    const bruto = await arquivo(ticker), mercado = porTicker.get(ticker)?.mercado;
    const parcial = bruto?.parcial ? (tf === "W" ? segunda(bruto.parcial) : bruto.parcial) : null;
    const seguinte = (sinal) => {
      let lo = 0, hi = cs.length;
      while (lo < hi) { const m = (lo + hi) >> 1; if (cs[m].d > sinal) hi = m; else lo = m + 1; }
      if (lo < cs.length) return cs[lo].d;
      if (parcial && parcial > sinal) return parcial;       // o candle seguinte ainda está em formação
      if (tf === "W") return somaDias(sinal, 7);
      let d = somaDias(sinal, 1);                            // sem candle: próximo dia útil (cripto: o dia seguinte)
      while (mercado !== "CRIPTO" && [0, 6].includes(new Date(ms(d)).getUTCDay())) d = somaDias(d, 1);
      return d;
    };
    return lista.filter((c) => Array.isArray(c) && c[0]).map((c) => ({ sinal: c[0], entradaData: seguinte(c[0]),
      entrada: c[1], saidaData: c[2], saida: c[3], ret: c[4] })).sort((x, y) => (x.sinal < y.sinal ? -1 : x.sinal > y.sinal ? 1 : 0));
  }

  // ------------------------------------------------------------------ fase 2: setups do ativo e empresa
  /** Todos os setups de entrada com casos do ativo no tf: placar, último sinal e se deu sinal hoje (data de referência).
   *  Ordem: hoje; depois n >= 10 por acerto; depois o resto por n. Sem arquivo de casos: rejeita (como casos()). */
  async function setupsDoAtivo(ticker, tf = "D") {
    await casos(ticker, tf, "");                    // carrega (ou rejeita) o arquivo, no mesmo cache de casos()
    const arq = await cacheCasos.get(ticker);
    const a = porTicker.get(ticker), ref = a ? REF[tf]?.[a.mercado] : null;
    if (!EVT.size) for (const e of R.sinais) { let l = EVT.get(e.ticker); if (!l) EVT.set(e.ticker, (l = [])); l.push(e); }
    const hojeSet = new Set();
    if (ref) for (const e of EVT.get(ticker) ?? []) if (e.tf === tf && e.data === ref && (tf !== "D" || a.data === e.data)) hojeSet.add(e.setup);
    const out = [];
    for (const id of Object.keys(arq?.casos?.[tf] ?? {})) {
      if (!ENTRADA.has(id)) continue;
      const lista = await casos(ticker, tf, id);
      if (!lista.length) continue;
      const n = lista.length, ganhos = lista.filter((c) => c.ret > 0).length;
      const u = lista[lista.length - 1], t = simples(id, tf);
      out.push({ setup: id, titulo: t.titulo, frase: t.frase, n, ganhos, acerto: ganhos / n * 100,
        medio: lista.reduce((s, c) => s + (c.ret ?? 0), 0) / n, ultimo: { sinal: u.sinal, ret: u.ret }, hoje: hojeSet.has(id) });
    }
    const grupo = (x) => (x.hoje ? 0 : x.n >= MIN_CASOS ? 1 : 2);
    return out.sort((x, y) => grupo(x) - grupo(y) || (grupo(x) === 2 ? y.n - x.n : y.acerto - x.acerto || y.n - x.n));
  }
  /** { setor, descricao } ou null (arquivo ausente/ruim ou ticker fora dele; nunca rejeita).
   *  Lê `${base}v2/empresas/<MERCADO>.json` (base de carregar(), hoje "../" => "../v2/empresas/BR.json"), uma vez por mercado. */
  async function empresa(ticker) {
    const m = porTicker.get(ticker)?.mercado;
    if (!m) return null;
    if (!cacheEmp.has(m)) cacheEmp.set(m, pegar(`${BASE}v2/empresas/${m}.json`, null));
    const e = (await cacheEmp.get(m))?.[ticker];
    return e && (e.setor || e.descricao) ? { setor: e.setor ?? "", descricao: e.descricao ?? "" } : null;
  }

  // ------------------------------------------------------------------ fase 3: dia qualquer, acompanhar, reais
  const PRAZO = { D: 10, W: 8 };
  const sgn = (lado) => (lado === "venda" ? -1 : 1);
  const r1 = (x) => Math.round(x * 10) / 10, r2 = (x) => Math.round(x * 100) / 100;
  const cacheDia = new Map();
  /** "Entrar num dia qualquer" no mesmo ativo e tf, com a regra do backtest (scripts/backtest.py, `bases`): todo candle fechado t
   *  com t+PRAZO existente, ret = s * (fechamento[t+PRAZO] / abertura[t+1] - 1) * 100, sem filtro de sobreposição.
   *  { n, ganhos, acerto (%, 1 casa), medio (%, 2 casas) }; sem candles: { n: 0, ganhos: 0, acerto: null, medio: null }. */
  function diaQualquer(ticker, tf = "D", lado = "compra") {
    const chave = `${ticker}|${tf}|${lado}`;
    if (!cacheDia.has(chave)) {
      cacheDia.set(chave, candles(ticker, tf).then((cs) => {
        const P = PRAZO[tf] ?? PRAZO.D, s = sgn(lado);
        let n = 0, ganhos = 0, soma = 0;
        for (let t = 0; t + P < cs.length; t++) {
          const r = s * (cs[t + P].c / cs[t + 1].o - 1) * 100;
          if (!Number.isFinite(r)) continue;
          n++; soma += r; if (r > 0) ganhos++;
        }
        return n ? { n, ganhos, acerto: r1(ganhos / n * 100), medio: r2(soma / n) } : { n: 0, ganhos: 0, acerto: null, medio: null };
      }).catch((e) => { cacheDia.delete(chave); throw e; }));
    }
    return cacheDia.get(chave);
  }

  /** Andamento de um sinal: ver docs/v2.md (Fase 3). Só candles fechados. */
  async function acompanhar({ ticker, tf = "D", lado = "compra", data }) {
    const P = PRAZO[tf] ?? PRAZO.D;
    const vazio = (estado, passados = 0) => ({ estado, prazo: P, passados, entradaData: null, entrada: null,
      ultimoData: null, ultimo: null, ret: null, saidaData: null, saida: null });
    let cs;
    try { cs = await candles(ticker, tf); } catch { return vazio("indisponivel"); }
    const i = cs.findIndex((c) => c.d === data);
    if (!cs.length || i < 0) return vazio("indisponivel");
    const passados = Math.min(P, cs.length - 1 - i);
    if (passados <= 0) return vazio("aguardando");
    const e = cs[i + 1], u = cs[i + passados], terminou = passados >= P;
    const ret = r2(sgn(lado) * (u.c / e.o - 1) * 100);
    return { estado: terminou ? "terminou" : "andamento", prazo: P, passados, entradaData: e.d, entrada: e.o,
      ultimoData: u.d, ultimo: u.c, ret, saidaData: terminou ? u.d : null, saida: terminou ? u.c : null };
  }

  /** "Se tivesse colocado `valor` reais em cada vez": valor * (1 + ret/100), sem custos. { media, pior, melhor, n } (2 casas). */
  function reais(lista, valor = 1000) {
    const v = (lista ?? []).map((c) => (typeof c === "number" ? c : c?.ret)).filter((r) => Number.isFinite(r)).map((r) => valor * (1 + r / 100));
    if (!v.length) return { media: null, pior: null, melhor: null, n: 0 };
    return { media: r2(v.reduce((a, b) => a + b, 0) / v.length), pior: r2(Math.min(...v)), melhor: r2(Math.max(...v)), n: v.length };
  }

  window.V2Dados = { carregar, referencia, itens, fora, ativos, buscar, doAtivo, ativo, candles, casos, setupsDoAtivo, empresa, diaQualquer, acompanhar, reais,
    /** Texto leigo de um setup (para telas que só têm o id). */
    simples: (id, tf = "D") => simples(id, tf) };
})();
