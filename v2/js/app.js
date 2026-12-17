/* Carteira v2: cartas de ações para quem está começando.
 * Interface apenas. Dados: window.V2Dados (js/dados.js). Gráficos: window.V2Graficos (js/graficos.js).
 * Armazenamento local sempre com prefixo "v2-". */
(() => {
  "use strict";
  const TOPO = 20;
  const K = { estado: "v2-estado", prefs: "v2-prefs", intro: "v2-intro" };
  const MERCADOS = { "": "Todos", BR: "Brasil", US: "EUA", CRIPTO: "Cripto" };
    const $ = (id) => document.getElementById(id);
  const reduzir = matchMedia("(prefers-reduced-motion: reduce)").matches;

  // ------------------------------------------------------------- utilidades

  let avisouArmazenamento = false;
  const guardar = {
    ler(k, p) { try { return JSON.parse(localStorage.getItem(k)) ?? p; } catch { return p; } },
    gravar(k, v) {
      try { localStorage.setItem(k, JSON.stringify(v)); return true; }
      catch {
        if (!avisouArmazenamento) { avisouArmazenamento = true; aviso("Não deu para guardar suas escolhas neste navegador."); }
        return false;
      }
    },
  };
  function el(tag, attrs = {}, ...filhos) {
    const n = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) {
      if (v == null || v === false) continue;
      if (k === "class") n.className = v;
      else if (k.startsWith("on")) n.addEventListener(k.slice(2), v);
      else n.setAttribute(k, v === true ? "" : v);
    }
    for (const f of filhos.flat(Infinity)) if (f != null && f !== false) n.append(f instanceof Node ? f : String(f));
    return n;
  }
  const NS = "http://www.w3.org/2000/svg";
  function svg(d, attrs = {}) {
    const s = document.createElementNS(NS, "svg");
    s.setAttribute("viewBox", "0 0 24 24"); s.setAttribute("aria-hidden", "true");
    const p = document.createElementNS(NS, "path");
    p.setAttribute("d", d);
    for (const [k, v] of Object.entries(attrs)) p.setAttribute(k, v);
    s.append(p);
    return s;
  }
  const num = (v, c = 1) => Number(v).toLocaleString("pt-BR", { minimumFractionDigits: c, maximumFractionDigits: c });
  const pct = (v, c = 1) => (v == null || isNaN(v) ? "—" : `${v > 0 ? "+" : ""}${num(v, c)}%`);
  const dataCurta = (iso) => (iso ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}` : "");
  const vibrar = () => navigator.vibrate?.(8);
  const anunciar = (txt) => { const n = $("anuncio"); n.textContent = ""; setTimeout(() => { n.textContent = txt; }, 50); };
  let _aviso;
  function aviso(msg) {
    clearTimeout(_aviso);
    let t = document.querySelector(".toast");
    if (!t) document.body.append((t = el("div", { class: "toast", role: "status" })));
    t.textContent = msg; t.hidden = false;
    _aviso = setTimeout(() => { t.hidden = true; }, 3800);
  }
  function tirarAviso() { clearTimeout(_aviso); const t = document.querySelector(".toast"); if (t) t.hidden = true; }
  const rot = (o) => o.rotulo ?? o.ticker;
  /** Nomes completos de criptos que o radar traz só com a sigla. */
  const NOMES_SIGLA = { ZEC: "Zcash", XRP: "XRP (Ripple)", QNT: "Quant", WLD: "Worldcoin", TIA: "Celestia", ENA: "Ethena", CRV: "Curve", STRK: "Starknet", DOOD: "Doodles" };
  const SUFIXO_NOME = /\s+(?:ON|PN[AB]?|UNT|UNIT|Unit|ADS|ADR|Spon[a-z]+red|S\.?\s?A\.?|S\/A|SA)(?:\s+(?:NM|N[12]|EJ|ED))?\s*$/;
  /** Nome para mostrar: sem " ON", " PN", " UNT", " S.A."; criptos com nome completo. */
  function nomeExibicao(a) {
    const r = String(rot(a) ?? "");
    let n = String(a.nome ?? "").trim();
    if (!n || n.toLowerCase() === r.toLowerCase()) return NOMES_SIGLA[r.toUpperCase()] ?? (n || r);
    for (let k = 0; k < 4 && SUFIXO_NOME.test(n); k++) n = n.replace(SUFIXO_NOME, "").replace(/[,\s]+$/, "");
    n = n.replace(/\s+S\.A\.?(?=\s)/g, "");
    return n || r;
  }
  /** Frases em palavras: quanto tempo depois e o que "deu certo" significa. */
  const prazoTxt = (i) => (i.tf === "W" ? "8 semanas" : i.mercado === "CRIPTO" ? "10 dias" : "10 pregões");
  /** Data de hoje (AAAA-MM-DD) no fuso de São Paulo. */
  const hojeSP = () => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date());
  const dataLocal = (iso) => { try { return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date(iso)); } catch { return ""; } };
  /** Quando o sinal apareceu: "hoje", "de 15/12" ou "da semana de 07/12". Só diz "hoje" se a data é mesmo hoje. */
  const quando = (i) => (i.tf === "W" ? `da semana de ${dataCurta(i.data)}` : i.data === hojeSP() ? "hoje" : `de ${dataCurta(i.data)}`);
  /** Versão curta para a etiqueta do gráfico: "hoje", "15/12" ou "sem. 07/12". */
  const quandoCurto = (i) => (i.tf === "W" ? `sem. ${dataCurta(i.data)}` : i.data === hojeSP() ? "hoje" : dataCurta(i.data));
  /** Quando não há sinal nenhum: o texto fala do período, não de uma data. */
  const semSinalQuando = (tf) => (tf === "W" ? "nesta semana" : "no último pregão");
  const certoEm = (i) => (i.tf === "W" ? " em 8 semanas" : "");

  // ------------------------------------------------------------- estado

  const P = Object.assign({ tf: "D", lado: "compra", mercado: "" }, guardar.ler(K.prefs, {}));
  if (P.tf !== "D" && P.tf !== "W") P.tf = "D";
  if (P.lado !== "compra" && P.lado !== "venda") P.lado = "compra";
  if (!(P.mercado in MERCADOS)) P.mercado = "";
  let E = guardar.ler(K.estado, {});
  if (!E || typeof E !== "object" || Array.isArray(E)) E = {};
  E.decisoes ??= {}; E.matches ??= []; E.favoritos ??= [];
  const gravarE = () => guardar.gravar(K.estado, E);
  const gravarP = () => guardar.gravar(K.prefs, P);

  let LOGOS = {};
  let baralho = [], historicoAcoes = [], verTodos = false, restantes = 0, animando = false, aba = "descobrir";
  let pendente = [];   // ação (voltar / mudar prazo ou filtro) clicada durante a animação de saída
  let estadoDados = "carregando";   // "carregando" | "ok" | "erro"
  let sequencia = 0;   // invalida desenhos antigos quando a tela é refeita
  const chaveDecisao = (i) => `${i.tf}|${i.data}|${i.lado}|${i.ticker}`;
  const chaveMatch = (i) => `${i.tf}|${i.data}|${i.lado}|${i.ticker}`;

  // ------------------------------------------------------------- logos

  function matiz(tk) { let h = 0; for (const c of tk) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h % 360; }
  function logo(tk, rotulo, px = 44) {
    const ini = String(rotulo ?? tk).replace(/[^A-Za-z0-9]/g, "").slice(0, 2).toUpperCase();
    const w = el("span", { class: "logo", style: `--s:${px}px;--h:${matiz(tk)}`, "aria-hidden": "true" }, ini);
    const f = LOGOS[tk];
    if (f) {
      const img = el("img", { src: `../assets/logos/${encodeURIComponent(f)}`, alt: "", loading: "lazy", decoding: "async" });
      img.addEventListener("error", () => img.remove());
      w.append(img);
    }
    return w;
  }

  // ------------------------------------------------------------- dados das cartas

  const cacheDados = new Map();
  function dadosCarta(i) {
    const k = `${i.ticker}|${i.tf}|${i.setup}`;
    if (!cacheDados.has(k)) {
      const p = Promise.all([V2Dados.candles(i.ticker, i.tf), V2Dados.casos(i.ticker, i.tf, i.setup).catch(() => null)])
        .then(([candles, casos]) => { if (!casos) cacheDados.delete(k); return { candles, casos: casos ?? [], casosErro: !casos }; });
      p.catch(() => cacheDados.delete(k));
      cacheDados.set(k, p);
    }
    return cacheDados.get(k);
  }

  // ------------------------------------------------------------- carta

  const moedaDe = (i) => i.moeda ?? V2Dados.ativo?.(i.ticker)?.moeda;
  const acertoPct = (i) => (i.n ? Math.round((i.ganhos / i.n) * 100) : 0);

  /** Destrutores dos gráficos de cada carta viva, para não vazar nada ao refazer a tela. */
  const cartasVivas = new Set();
  function limparCartas(grupo) {
    for (const c of [...cartasVivas]) {
      if (grupo && c._grupo !== grupo) continue;
      c._morta = true;
      for (const g of c._graficos) { try { g?.destruir?.(); } catch { /* ignora */ } }
      c._graficos.length = 0;
      cartasVivas.delete(c);
    }
  }

  const dataLonga = (iso) => (iso ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(2, 4)}` : "");
  const moedaSimbolo = (m) => (m === "BRL" ? "R$\u00a0" : m === "USD" ? "US$\u00a0" : "");
  const precoTxt = (v, m) => `${moedaSimbolo(m)}${num(v, Math.abs(v) < 1 ? 4 : 2)}`;
  const NOMES_FOTOS = ["o resumo do sinal", "como foi cada vez", "as velas", "sobre a empresa"];
  const N_FOTOS = 4;

  /** Carta com 4 fotos. opts: topo (interativa), folha (dentro de uma folha), grupo. */
  function carta(i, { topo = false, folha = false, grupo = "baralho" } = {}) {
    const compra = i.lado === "compra";
    const c = el("article", {
      class: `carta ${compra ? "compra" : "venda"}${folha ? " folha" : ""}`,
      "data-tk": i.ticker, "aria-hidden": topo || folha ? null : "true",
      "aria-label": `${nomeExibicao(i)}, ${rot(i)}`,
    });
    c._graficos = []; c._grupo = grupo; c._foto = 0; c._feitas = [false, false, false, false]; c._n = N_FOTOS;
    const ativa = topo || folha;
    const barrinhas = el("div", { class: "barrinhas" }, [0, 1, 2, 3].map((k) =>
      el("button", { class: k === 0 ? "on" : "", tabindex: ativa ? null : "-1", "aria-label": `Foto ${k + 1} de 4: ${NOMES_FOTOS[k]}`,
        "aria-current": k === 0 ? "true" : null, onclick: (ev) => { ev.stopPropagation(); mostrarFoto(c, k); } }, el("i"))));
    const info = el("button", { class: "info", "aria-label": `Entenda o sinal de ${nomeExibicao(i)}`, onclick: (ev) => { ev.stopPropagation(); abrirInfo(i); } }, "i");
    const cab = el("div", { class: "cab" }, logo(i.ticker, rot(i), 48),
      el("div", { class: "quem" }, el("h2", { class: "nome-emp" }, nomeExibicao(i)), el("span", { class: "sigla-chip" }, rot(i))), info);

    const resumo = () => [
      el("span", { class: `chip ${i.lado}` }, svg(compra ? "M3 17 9 9l4 5 8-9" : "M3 7l6 8 4-5 8 9", { fill: "none", stroke: "currentColor", "stroke-width": "3", "stroke-linecap": "round", "stroke-linejoin": "round" }), `Sinal de ${compra ? "compra" : "venda"} ${quando(i)}`),
      el("div", { class: "destaque" },
        el("div", { class: `grande${acertoPct(i) >= 60 ? " bom" : ""}` }, `${i.ganhos}`, el("small", {}, ` de ${i.n}`),
          el("span", { class: "pc", "aria-label": `${acertoPct(i)} por cento` }, `${acertoPct(i)}%`)),
        el("div", { class: "legenda" }, `vezes deu certo${certoEm(i)}`),
        compra ? null : el("div", { class: "dica-venda" }, "Venda: ganha se o preço cair"),
        el("div", { class: "media" }, "Média ", el("b", { class: i.medio >= 0 ? "alta" : "baixa" }, pct(i.medio)), " por vez, sem custos")),
      el("div", { class: "cmp" })];
    // no computador o resumo fica numa coluna própria (resumo-lado); no celular fica dentro da foto 1 (resumo-foto)
    const foto1 = el("div", { class: "foto", "data-foto": "0" },
      el("div", { class: "resumo resumo-foto" }, resumo()),
      el("div", { class: "grafico" }));
    const foto2 = el("div", { class: "foto foto-vezes", "data-foto": "1", hidden: true },
      el("div", { class: "legenda-foto" }, "Como foi cada vez"),
      el("div", { class: "barras-caixa" }),
      el("p", { class: "reais", hidden: true }),
      el("div", { class: "replay-caixa", "data-sem-arrastar": "" }),
      el("div", { class: "replay-linha" },
        el("p", { class: "replay-txt", "aria-live": "polite" }),
        el("div", { class: "replay-tipo", role: "group", "aria-label": "Tipo de gráfico", "data-sem-arrastar": "", hidden: true,
          onpointerdown: (ev) => ev.stopPropagation(), onclick: (ev) => ev.stopPropagation() },
          ...["linha", "velas"].map((t) => el("button", { class: "tipo-btn", "data-tipo": t, type: "button", "aria-pressed": String(tipoReplay() === t),
            onclick: (ev) => { ev.stopPropagation(); gravarTipo(t); c.querySelectorAll(".tipo-btn").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.tipo === t))); if (c._d?.casos?.length) iniciarReplay(c); } }, t === "linha" ? "Linha" : "Velas"))),
        el("button", { class: "ver-de-novo", hidden: true, onclick: (ev) => { ev.stopPropagation(); c._replay?.repetir?.(); } }, "↻ ver de novo")));
    const foto3 = el("div", { class: "foto", "data-foto": "2", hidden: true },
      el("div", { class: "legenda-foto" }, i.tf === "W" ? "Preço semana a semana" : "Preço dia a dia",
        el("span", {}, `Cada vela é ${i.tf === "W" ? "uma semana" : "um dia"}. Verde subiu, vermelha caiu.`)),
      el("div", { class: "grafico" }));
    const foto4 = el("div", { class: "foto", "data-foto": "3", hidden: true },
      el("div", { class: "sobre" }));
    const fotos = el("div", { class: "fotos" }, foto1, foto2, foto3, foto4);
    c.append(barrinhas, cab, el("div", { class: "resumo resumo-lado", "aria-hidden": "true" }, resumo()), fotos, el("p", { class: "aviso-carta" }, "Histórico não é garantia. Não é recomendação."));
    if (topo) c.append(el("div", { class: "carimbo match", "aria-hidden": "true" }, "MATCH"), el("div", { class: "carimbo nao", "aria-hidden": "true" }, "NÃO"));
    c._item = i;
    cartasVivas.add(c);
    comparar(c);
    if (ativa) {
      c._dados = dadosCarta(i);
      requestAnimationFrame(() => montarFoto(c, 0));
      // pré-carga discreta dos textos da foto 4 só para a carta do topo, depois que o gráfico principal já apareceu
      if (topo) setTimeout(() => { if (!c._morta) sobreDados(c); }, 1800);
    }
    return c;
  }

  /** Foto 1: "com este sinal X%" contra "num dia qualquer Y%". Só aparece quando os dados chegam; a altura já está reservada. */
  function comparar(c) {
    const i = c._item;
    Promise.resolve().then(() => V2Dados.diaQualquer(i.ticker, i.tf, i.lado)).catch(() => null).then((r) => {
      if (c._morta || !r || r.acerto == null || !r.n || !i.n) return;
      const com = acertoPct(i), qq = Math.round(r.acerto), parecido = Math.abs(com - qq) < 5;
      const barra = (rot, v, cls) => el("div", { class: `cmp-l ${cls}` }, el("span", { class: "cmp-r" }, rot),
        el("span", { class: "cmp-b", "aria-hidden": "true" }, el("i", { style: `width:${Math.max(2, Math.min(100, v))}%` })), el("b", {}, `${v}%`));
      c.querySelectorAll(".cmp").forEach((n) => {
        n.replaceChildren(barra("Com este sinal", com, "com"), barra("Num dia qualquer", qq, "qq"),
          ...(parecido ? [el("div", { class: "cmp-n" }, "parecido com um dia qualquer")] : []));
        n.classList.add("on");
      });
    });
  }

  /** Dados da foto 4 (setups do ativo e texto da empresa); só pedidos quando a foto abre ou na pré-carga do topo. */
  function sobreDados(c) {
    if (!c._sobre) {
      const i = c._item;
      c._sobre = Promise.all([
        Promise.resolve().then(() => V2Dados.setupsDoAtivo(i.ticker, i.tf)).catch(() => null),
        Promise.resolve().then(() => V2Dados.empresa(i.ticker)).catch(() => null),
      ]).then(([setups, empresa]) => ({ setups, empresa }));
    }
    return c._sobre;
  }

  async function montarFoto(c, k) {
    if (c._morta) return;
    if (k === 1) return montarVezes(c);
    if (c._feitas[k]) return;
    c._feitas[k] = true;
    if (k === 3) return montarSobre(c);
    const i = c._item, caixa = c.querySelector(`.foto[data-foto="${k}"] .grafico`) ?? c.querySelectorAll(".grafico")[0];
    if (!caixa) return;
    caixa.classList.add("carregando-g");
    let d;
    try { d = await c._dados; } catch { d = null; }
    caixa.classList.remove("carregando-g");
    if (c._morta) return;
    if (!d || !d.candles?.length) return falha(caixa);
    try {
      let g;
      if (k === 0) g = V2Graficos.linha(caixa, { candles: d.candles, casos: d.casos, lado: i.lado, tf: i.tf, sinalHoje: i.data, rotulo: quandoCurto(i), moeda: moedaDe(i) });
      else g = await V2Graficos.velas(caixa, { candles: d.candles, casos: d.casos, lado: i.lado, tf: i.tf, moeda: moedaDe(i) });
      if (d.casosErro && !c._morta) caixa.insertAdjacentElement("afterend", el("p", { class: "nota-grafico" }, "Histórico detalhado indisponível agora"));
      if (c._morta) { g?.destruir?.(); return; }
      if (g) c._graficos.push(g);
    } catch { falha(caixa); }
  }
  function falha(caixa, msg = "Gráfico indisponível agora") { caixa.classList.add("vazio"); caixa.replaceChildren(msg); }

  // ---- foto 2: barras clicáveis + replay do caso escolhido

  const tipoReplay = () => { try { return localStorage.getItem("v2-replay-tipo") === "velas" ? "velas" : "linha"; } catch { return "linha"; } };
  const gravarTipo = (t) => { try { localStorage.setItem("v2-replay-tipo", t); } catch { /* ignora */ } };
  async function montarVezes(c) {
    const foto = c.querySelector('.foto[data-foto="1"]');
    const bcx = foto.querySelector(".barras-caixa"), rcx = foto.querySelector(".replay-caixa");
    if (!c._feitas[1]) {
      c._feitas[1] = true;
      rcx.classList.add("carregando-g");
      let d; try { d = await c._dados; } catch { d = null; }
      rcx.classList.remove("carregando-g");
      if (c._morta) return;
      c._d = d;
      const i = c._item;
      if (!d || !d.candles?.length) { bcx.hidden = true; return falha(rcx); }
      if (d.casosErro) { bcx.hidden = true; return falha(rcx, "Histórico detalhado indisponível agora"); }
      if (!d.casos.length) { bcx.hidden = true; return falha(rcx, "Ainda não há vezes anteriores para mostrar."); }
      c._sel = d.casos.length - 1;
      const escolher = (caso, idx) => {
        if (typeof idx !== "number") idx = d.casos.indexOf(caso);
        if (idx < 0) return;
        c._sel = idx;
        if (c._barras?.selecionar) c._barras.selecionar(idx); else desenharBarras(c);
        iniciarReplay(c);
      };
      c._escolher = escolher;
      desenharBarras(c);
      const rr = V2Dados.reais(d.casos, 1000), moeda = (v) => "R$ " + Math.round(v).toLocaleString("pt-BR");
      const pr = foto.querySelector(".reais");
      if (rr.n > 0 && pr) { pr.hidden = false; pr.replaceChildren("R$ 1.000 em cada vez → em média ", el("b", {}, moeda(rr.media)),
        ` · pior ${moeda(rr.pior)} · melhor ${moeda(rr.melhor)} · sem custos`.replace(/R\$ /g, "R$\u00a0")); }
    } else if (!c._d?.casos?.length || c._d.casosErro) return;
    if (!c._replay) iniciarReplay(c);
  }
  function desenharBarras(c) {
    const i = c._item, d = c._d, caixa = c.querySelector(".barras-caixa");
    if (c._barras) { try { c._barras.destruir?.(); } catch { /* ignora */ } c._graficos = c._graficos.filter((g) => g !== c._barras); c._barras = null; }
    caixa.replaceChildren();
    try {
      const g = V2Graficos.barras(caixa, { casos: d.casos, lado: i.lado, tf: i.tf, selecionado: c._sel, aoEscolher: c._escolher });
      if (c._morta) { g?.destruir?.(); return; }
      if (g) { c._barras = g; c._graficos.push(g); }
    } catch { caixa.hidden = true; }
  }
  function fimReplay(c) {
    if (c._replay) { try { c._replay.destruir?.(); } catch { /* ignora */ } c._graficos = c._graficos.filter((g) => g !== c._replay); c._replay = null; }
  }
  async function iniciarReplay(c) {
    const i = c._item, d = c._d;
    if (!d?.casos?.length || c._morta) return;
    const foto = c.querySelector('.foto[data-foto="1"]');
    const rcx = foto.querySelector(".replay-caixa"), txt = foto.querySelector(".replay-txt"), btn = foto.querySelector(".ver-de-novo");
    const eu = (c._tokenReplay = (c._tokenReplay ?? 0) + 1);
    fimReplay(c);
    rcx.classList.remove("vazio"); rcx.replaceChildren();
    const caso = d.casos[c._sel], m = moedaDe(i);
    txt.textContent = `${i.tf === "W" ? "Sinal da semana de" : "Sinal de"} ${dataLonga(caso.sinal)} · entrada ${precoTxt(caso.entrada, m)} → saída ${precoTxt(caso.saida, m)}`;
    btn.hidden = false; foto.querySelector(".replay-tipo").hidden = false;
    try {
      const g = await V2Graficos.replay(rcx, { candles: d.candles, caso, lado: i.lado, tf: i.tf, moeda: m, tipo: tipoReplay() });
      if (c._morta || eu !== c._tokenReplay || c._foto !== 1) { g?.destruir?.(); return; }
      if (g) { c._replay = g; c._graficos.push(g); }
    } catch { if (eu === c._tokenReplay) { btn.hidden = true; falha(rcx, "Não deu para mostrar esta vez"); } }
  }

  // ---- foto 4: sobre a empresa e os outros sinais

  const placar = (s) => (s.n < 10 ? `poucas vezes (${s.ganhos} de ${s.n})` : `deu certo ${s.ganhos} de ${s.n}`);
  async function montarSobre(c) {
    const i = c._item, raiz = c.querySelector(".sobre");
    raiz.classList.add("carregando-g");
    let r; try { r = await sobreDados(c); } catch { r = null; }
    raiz.classList.remove("carregando-g");
    if (c._morta) return;
    const { setups, empresa } = r ?? {};
    const hoje = (setups ?? []).find((s) => s.hoje && s.setup === i.setup) ?? (setups ?? []).find((s) => s.setup === i.setup);
    const partes = [];
    if (empresa && (empresa.descricao || empresa.setor)) {
      partes.push(el("section", { class: "bloco" }, el("h3", {}, "O que a empresa faz"),
        empresa.setor ? el("span", { class: "setor" }, empresa.setor) : null,
        empresa.descricao ? el("p", {}, empresa.descricao) : null));
    }
    const tituloSinal = i.tf === "W" ? `O sinal da semana de ${dataCurta(i.data)}` : i.data === hojeSP() ? "O sinal de hoje" : `O sinal de ${dataCurta(i.data)}`;
    const ult = hoje?.ultimo ?? (c._d?.casos?.length ? { sinal: c._d.casos.at(-1).sinal, ret: c._d.casos.at(-1).ret } : null);
    partes.push(el("section", { class: "bloco destaque-sinal" }, el("h3", {}, tituloSinal),
      el("p", { class: "forte" }, i.simples?.titulo ?? i.setupNome ?? i.setup),
      i.simples?.frase ? el("p", {}, i.simples.frase) : null,
      ult ? el("p", { class: "ultima" }, "Última vez: ", `${dataLonga(ult.sinal)} → `, el("b", { class: ult.ret >= 0 ? "alta" : "baixa" }, pct(ult.ret)), ` em ${prazoTxt(i)}`) : null));
    if (setups == null) {
      partes.push(el("p", { class: "nota-grafico" }, "A lista de outros sinais não está disponível agora."));
    } else if (setups.length) {
      let tudo = false;
      const sec = el("section", { class: "bloco" }), lista = el("ul", { class: "outros" });
      const redesenhar = () => {
        lista.replaceChildren();
        (tudo ? setups : setups.slice(0, 6)).forEach((s) => lista.append(el("li", { class: s.hoje || s.setup === i.setup ? "hoje" : "" },
          el("b", {}, s.titulo, s.hoje || s.setup === i.setup ? el("em", {}, s.setup === i.setup ? "este sinal" : "também agora") : null),
          el("span", { class: s.n < 10 ? "poucas" : "" }, placar(s), s.n >= 10 ? el("small", {}, ` · ${Math.round(s.acerto)}%`) : null))));
        mais.hidden = tudo || setups.length <= 6;
        mais.textContent = `Ver todos (${setups.length})`;
      };
      const mais = el("button", { class: "ver-todos", onclick: (ev) => { ev.stopPropagation(); tudo = true; redesenhar(); } });
      sec.append(el("h3", {}, "Outros sinais nesta ação"), lista, mais);
      redesenhar();
      partes.push(sec);
    }
    raiz.replaceChildren(...partes);
  }

  function mostrarFoto(c, k) {
    k = Math.max(0, Math.min((c._n ?? N_FOTOS) - 1, k));
    if (k === c._foto) return;
    const antes = c._foto;
    c._foto = k;
    c.querySelectorAll(".foto").forEach((f, j) => { f.hidden = j !== k; });
    c.querySelectorAll(".barrinhas button").forEach((b, j) => { b.classList.toggle("on", j <= k); if (j === k) b.setAttribute("aria-current", "true"); else b.removeAttribute("aria-current"); });
    if (antes === 1) { c._tokenReplay = (c._tokenReplay ?? 0) + 1; fimReplay(c); }   // sem animação escondida gastando bateria
    montarFoto(c, k);
    anunciar(`Foto ${k + 1} de ${c._n ?? N_FOTOS}: ${NOMES_FOTOS[k]}.`);
  }
  const trocarFoto = (c, d) => c && mostrarFoto(c, c._foto + d);

  /** Carta sem sinal (aberta a partir de "Minhas ações"): só o preço, em velas. */
  function cartaSemSinal(a, tf) {
    const c = el("article", { class: "carta folha", "aria-label": `${nomeExibicao(a)}, ${rot(a)}` });
    c._graficos = []; c._grupo = "folha"; c._feitas = [false, false, false, false]; c._foto = 0; c._n = 1;
    c._item = { ticker: a.ticker, tf, lado: "compra", data: "" };
    c.append(el("div", { class: "cab" }, logo(a.ticker, rot(a), 48),
        el("div", { class: "quem" }, el("h2", { class: "nome-emp" }, nomeExibicao(a)), el("span", { class: "sigla-chip" }, rot(a)))),
      el("p", { class: "sem-sinal" }, `Sem sinal ${semSinalQuando(tf)}. Quando aparecer, ele fica marcado na sua lista.`),
      el("div", { class: "fotos" }, el("div", { class: "foto" }, el("div", { class: "grafico" }))),
      el("p", { class: "aviso-carta" }, "Histórico não é garantia. Não é recomendação."));
    cartasVivas.add(c);
    c._dados = V2Dados.candles(a.ticker, tf).then((candles) => ({ candles, casos: [] }));
    requestAnimationFrame(async () => {
      const caixa = c.querySelector(".grafico");
      caixa.classList.add("carregando-g");
      let d; try { d = await c._dados; } catch { d = null; }
      caixa.classList.remove("carregando-g");
      if (c._morta) return;
      if (!d?.candles?.length) return falha(caixa);
      try {
        const g = await V2Graficos.velas(caixa, { candles: d.candles, casos: [], lado: "compra", tf, moeda: a.moeda });
        if (c._morta) g?.destruir?.(); else if (g) c._graficos.push(g);
      } catch { falha(caixa); }
    });
    return c;
  }

  // ------------------------------------------------------------- baralho

  function listaAtual() {
    const todas = V2Dados.itens(P.tf, P.lado, P.mercado) ?? [];
    return { todas, lista: verTodos ? todas : todas.slice(0, TOPO) };
  }

  function desenhar() {
    const meu = ++sequencia;
    limparCartas("baralho");
    if (estadoDados !== "ok") {
      $("acoes").hidden = true; $("dica-teclado").hidden = true; $("contador").textContent = "";
      $("palco").replaceChildren(estadoDados === "erro" ? blocoErro() : el("div", { class: "carregando" }, "Buscando os sinais…"));
      return;
    }
    const { todas, lista } = listaAtual();
    restantes = todas.length - lista.length;
    baralho = lista.filter((i) => !E.decisoes[chaveDecisao(i)]);
    const palco = $("palco");
    palco.replaceChildren();
    $("acoes").hidden = !baralho.length; $("dica-teclado").hidden = !baralho.length;
    $("btn-voltar").disabled = !historicoAcoes.length;
    const velho = V2Dados.referencia?.()?.velho;
    $("velho").hidden = !velho; $("velho").textContent = velho ?? "";
    $("contador").textContent = baralho.length ? `${lista.length - baralho.length + 1} de ${lista.length}` : "";
    if (!baralho.length) return palco.append(fimDoBaralho(lista.length));
    const pilha = el("div", { class: "pilha" });
    baralho.slice(0, 3).reverse().forEach((i, k, arr) => {
      const topo = k === arr.length - 1;
      const c = carta(i, { topo });
      c.style.setProperty("--fundo", String(arr.length - 1 - k));
      pilha.append(c);
      if (topo) gestos(c, true);
    });
    palco.append(pilha);
    baralho.slice(1, 4).forEach((i) => dadosCarta(i).catch(() => {}));   // pré-carrega as próximas
    if (meu !== sequencia) return;
  }

  function fimDoBaralho(total) {
    const fora = V2Dados.fora?.(P.tf, P.lado, P.mercado) ?? 0;
    const pulados = listaAtual().lista.filter((i) => E.decisoes[chaveDecisao(i)] === "nao");
    const nM = E.matches.length;
    const vazio = !total;
    return el("div", { class: "fim" },
      el("div", { class: "icone-fim" }, vazio ? "☕" : "✓"),
      el("h2", {}, vazio ? `Sem ${P.lado === "compra" ? "sinais de compra" : "sinais de venda"} ${semSinalQuando(P.tf)}` : "Você viu todas"),
      el("p", {}, vazio ? "Nem todo dia tem sinal com bom histórico. Esperar também é uma escolha."
        : restantes ? `Estas eram as ${total} melhores.` : `Eram ${total} cartas.`),
      fora ? el("p", {}, `Mais ${fora} deram sinal, mas com pouco histórico.`) : null,
      el("div", { class: "botoes" },
        nM ? el("button", { class: "botao primario", onclick: () => irPara("matches") }, `Ver acompanhando (${nM})`) : null,
        restantes ? el("button", { class: "botao", onclick: () => { verTodos = true; desenhar(); } }, `Ver mais ${restantes}`) : null,
        pulados.length ? el("button", { class: "botao", onclick: () => { pulados.forEach((i) => delete E.decisoes[chaveDecisao(i)]); gravarE(); desenhar(); } },
          `Rever as ${pulados.length} que você pulou`) : null,
        el("button", { class: "botao", onclick: () => mudar({ lado: P.lado === "compra" ? "venda" : "compra" }) },
          `Ver sinais de ${P.lado === "compra" ? "venda" : "compra"}`)));
  }

  // ------------------------------------------------------------- decisões

  function decidir(d, i) {
    if (!i) return;
    E.decisoes[chaveDecisao(i)] = d;
    const acao = { i, d, mercado: P.mercado };
    historicoAcoes.push(acao);
    if (d === "match") {
      const a = V2Dados.ativo?.(i.ticker);
      E.matches = E.matches.filter((m) => chaveMatch(m) !== chaveMatch(i));
      E.matches.unshift({ ticker: i.ticker, tf: i.tf, lado: i.lado, data: i.data, setup: i.setup, ganhos: i.ganhos, n: i.n,
        medio: i.medio, preco: i.preco ?? precoDe(a), em: new Date().toISOString() });
      E.matches = E.matches.slice(0, 200);
      if (!guardar.ler("v2-dica-match", false)) { guardar.gravar("v2-dica-match", true); aviso("Match! Veja em Acompanhando."); }
    }
    // decisões de mais de 30 dias não precisam ficar guardadas
    const corte = new Date(Date.now() - 30 * 864e5).toISOString().slice(0, 10);
    for (const k of Object.keys(E.decisoes)) if (k.split("|")[1] < corte) delete E.decisoes[k];
    gravarE();
    vibrar();
    contarMatches();
    desenhar();
    const prox = baralho[0];
    anunciar(`${d === "match" ? "Match" : "Não"}: ${nomeExibicao(i)}.` + (prox ? ` Próxima: ${nomeExibicao(prox)}.` : " Fim das cartas."));
  }

  function voltar() {
    if (animando) { pendente.push(voltar); return; }
    const u = historicoAcoes.pop();
    if (!u) return;
    delete E.decisoes[chaveDecisao(u.i)];
    if (u.d === "match") E.matches = E.matches.filter((m) => chaveMatch(m) !== chaveMatch(u.i));
    gravarE();
    contarMatches();
    P.tf = u.i.tf; P.lado = u.i.lado; P.mercado = u.mercado;
    gravarP(); sincronizar();
    desenhar();
    anunciar(`De volta: ${nomeExibicao(u.i)}.`);
  }

  const precoDe = (a) => a?.parcial?.ultimo ?? a?.ultimo ?? null;

  // ------------------------------------------------------------- gestos

  /** Um toque (pouco movimento, rápido) troca de foto; arrastar decide. Nunca os dois. */
  function gestos(c, arrastavel) {
    let x0 = 0, y0 = 0, dx = 0, ativo = false, id = null, t0 = 0, moveu = false;
    const limite = () => Math.min(120, innerWidth * 0.28);
    c.addEventListener("pointerdown", (ev) => {
      if (ev.button > 0 || ev.target.closest("a, button, [data-sem-arrastar]")) return;
      ativo = true; moveu = false; id = ev.pointerId; x0 = ev.clientX; y0 = ev.clientY; dx = 0; t0 = performance.now();
      try { c.setPointerCapture(id); } catch { /* ignora */ }
    });
    c.addEventListener("pointermove", (ev) => {
      if (!ativo || ev.pointerId !== id) return;
      dx = ev.clientX - x0;
      const dy = ev.clientY - y0;
      if (!moveu) {
        if (Math.hypot(dx, dy) < 10) return;
        moveu = true;
        if (arrastavel) c.classList.add("arrastando");
      }
      if (!arrastavel) return;
      c.style.transform = `translateX(${dx}px) rotate(${dx / (innerWidth >= 900 ? 70 : 24)}deg)`;
      c.style.setProperty("--match", String(Math.max(0, Math.min(1, dx / limite()))));
      c.style.setProperty("--nao", String(Math.max(0, Math.min(1, -dx / limite()))));
    });
    const soltar = (ev) => {
      if (!ativo || ev.pointerId !== id) return;
      ativo = false;
      c.classList.remove("arrastando");
      const dt = performance.now() - t0;
      if (ev.type === "pointerup" && !moveu && dt < 600) {
        // bordas (25% de cada lado) trocam de foto em qualquer foto; no centro, as fotos 2 e 4 deixam o toque para os elementos
        const r = (c.querySelector(".fotos") ?? c).getBoundingClientRect();
        const f = (ev.clientX - r.left) / Math.max(1, r.width);
        if (f < 0.25) trocarFoto(c, -1);
        else if (f > 0.75) trocarFoto(c, 1);
        else if (c._foto === 0 || c._foto === 2) trocarFoto(c, f >= 0.5 ? 1 : -1);
        return;
      }
      if (!arrastavel) return;
      const rapido = Math.abs(dx) / Math.max(1, dt) > 0.6 && Math.abs(dx) > 40;
      if (ev.type === "pointerup" && moveu && (Math.abs(dx) > limite() || rapido)) jogar(c, dx > 0 ? "match" : "nao");
      else { c.style.transform = ""; c.style.setProperty("--match", "0"); c.style.setProperty("--nao", "0"); }
    };
    c.addEventListener("pointerup", soltar);
    c.addEventListener("pointercancel", soltar);
  }

  /** A decisão fica presa à carta que saiu (não ao topo do baralho no instante em que a animação termina). */
  function jogar(c, d) {
    if (!c || c.dataset.saindo || animando) return;
    const item = c._item;
    c.dataset.saindo = "1";
    if (reduzir) return decidir(d, item);
    animando = true;
    c.style.setProperty(d === "match" ? "--match" : "--nao", "1");
    c.style.transition = "transform .28s ease-in, opacity .28s ease-in";
    c.style.transform = `translateX(${d === "match" ? "" : "-"}${innerWidth}px) rotate(${(d === "match" ? 1 : -1) * (innerWidth >= 900 ? 6 : 18)}deg)`;
    c.style.opacity = "0";
    setTimeout(() => {
      animando = false; decidir(d, item);
      const fila = pendente; pendente = [];
      fila.forEach((f) => f());
    }, 240);
  }
  const cartaDoTopo = () => document.querySelector("#palco .pilha .carta:last-child");

  // ------------------------------------------------------------- folhas (diálogos) com inert

  const pilhaFolhas = [];
  function atualizarInert() {
    const topo = pilhaFolhas[pilhaFolhas.length - 1]?.no;
    $("app").inert = !!topo;
    pilhaFolhas.forEach((f) => { f.no.inert = f.no !== topo; });
  }
  /** Abre um diálogo por cima de tudo. opts: titulo, corpo (Node), aoFechar, fixo (não fecha por fora). Devolve { fechar }. */
  function abrirFolha({ titulo, corpo, aoFechar, fixo = false, rotulo }) {
    const abridor = document.activeElement;
    tirarAviso();
    const no = el("div", { class: "folha" });
    const fechar = () => {
      const k = pilhaFolhas.findIndex((f) => f.no === no);
      if (k < 0) return;
      pilhaFolhas.splice(k, 1);
      no.remove();
      atualizarInert();
      aoFechar?.();
      if (abridor?.isConnected) abridor.focus?.();
    };
    if (fixo) no.append(el("div", { class: "folha-fundo" }), corpo);
    else {
      const x = el("button", { class: "fechar", "aria-label": "Fechar", onclick: fechar }, svg("m5 5 14 14M19 5 5 19", { fill: "none", stroke: "currentColor", "stroke-width": "2.5", "stroke-linecap": "round" }));
      const caixa = el("section", { class: "folha-corpo", role: "dialog", "aria-modal": "true", "aria-label": rotulo ?? titulo },
        el("div", { class: "folha-topo" }, el("h2", {}, titulo), x), corpo);
      const fundo = el("div", { class: "folha-fundo", onclick: fechar });
      no.append(fundo, caixa);
    }
    document.body.append(no);
    pilhaFolhas.push({ no, fechar, fixo });
    atualizarInert();
    (no.querySelector("[data-foco]") ?? no.querySelector(".fechar") ?? no.querySelector("button"))?.focus();
    return { fechar };
  }
  const fecharTopo = () => { const f = pilhaFolhas[pilhaFolhas.length - 1]; if (f && !f.fixo) f.fechar(); };

  function abrirInfo(i) {
    const compra = i.lado === "compra";
    const corpo = el("div", {},
      el("p", { class: "forte" }, i.simples?.titulo ?? i.setupNome ?? i.setup),
      el("p", {}, i.simples?.frase ?? ""),
      el("p", {}, `Este mesmo sinal já apareceu ${i.n} vezes em ${nomeExibicao(i)}. Em ${i.ganhos} deu certo: o preço ${compra ? "subiu" : "caiu"} até ${prazoTxt(i)} depois.`),
      el("div", { class: "legenda-pontos" }, el("i", { style: "background:var(--alta)" }), "Verde: quando o sinal apareceu"),
      el("div", { class: "legenda-pontos" }, el("i", { style: "background:var(--baixa)" }), `Vermelho: ${prazoTxt(i)} depois`),
      el("p", {}, `Média de ${pct(i.medio)} por vez, sem custos (corretagem, taxas e impostos).`),
      el("p", { class: "forte" }, "Histórico não é garantia. Não é recomendação."));
    abrirFolha({ titulo: "Como ler", corpo });
  }

  // ------------------------------------------------------------- filtros

  function abrirFiltros() {
    if (estadoDados !== "ok") { abrirFolha({ titulo: "Filtros", corpo: blocoErro() }); return; }
    const grupoLado = el("div", { class: "opcoes", role: "group", "aria-label": "Compra ou venda" });
    const grupoMerc = el("div", { class: "opcoes", role: "group", "aria-label": "Mercado" });
    const marcar = () => {
      grupoLado.querySelectorAll("button").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.v === P.lado)));
      grupoMerc.querySelectorAll("button").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.v === P.mercado)));
    };
    [["compra", "Comprar"], ["venda", "Vender"]].forEach(([v, t]) =>
      grupoLado.append(el("button", { class: v, "data-v": v, onclick: () => { mudar({ lado: v }); marcar(); } }, t)));
    Object.entries(MERCADOS).forEach(([v, t]) =>
      grupoMerc.append(el("button", { "data-v": v, onclick: () => { mudar({ mercado: v }); marcar(); } }, t)));
    marcar();
    const corpo = el("div", {},
      el("div", { class: "grupo-f" }, el("h3", {}, "O que mostrar"), grupoLado,
        el("p", { style: "margin:8px 0 0;font-size:13px" }, "Vender ganha se o preço cair.")),
      el("div", { class: "grupo-f" }, el("h3", {}, "Mercado"), grupoMerc),
      el("button", { class: "botao primario", "data-foco": "", onclick: () => pilhaFolhas[pilhaFolhas.length - 1]?.fechar() }, "Ver as cartas"));
    abrirFolha({ titulo: "Filtros", corpo });
  }

  function mudar(parte) {
    if (animando) { pendente.push(() => mudar(parte)); return; }
    Object.assign(P, parte);
    verTodos = false;
    gravarP(); sincronizar();
    if (aba === "descobrir") desenhar(); else renderAba();
  }
  function sincronizar() {
    document.querySelectorAll("#seg-tf button").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.tf === P.tf)));
    $("filtro-ponto").hidden = P.lado === "compra" && P.mercado === "";
  }

  // ------------------------------------------------------------- abas

  function irPara(nome) {
    aba = nome;
    document.querySelectorAll(".abas button").forEach((b) => { if (b.dataset.aba === nome) b.setAttribute("aria-current", "page"); else b.removeAttribute("aria-current"); });
    $("v-descobrir").hidden = nome !== "descobrir";
    $("v-minhas").hidden = nome !== "minhas";
    $("v-matches").hidden = nome !== "matches";
    document.querySelector(".topo").classList.toggle("sem-filtro", nome !== "descobrir");
    renderAba();
  }
  function renderAba() {
    if (aba === "descobrir") desenhar();
    else if (aba === "minhas") renderMinhas();
    else renderMatches();
  }
  function contarMatches() {
    const n = E.matches.length;
    $("n-matches").hidden = !n; $("n-matches").textContent = String(n);
  }

  // ------------------------------------------------------------- abrir a carta de um ativo

  function abrirAtivo(tk, opts = {}) {
    const lado = opts.lado, tf = opts.tf ?? P.tf;
    const a = V2Dados.ativo?.(tk) ?? { ticker: tk, rotulo: tk, nome: tk };
    const itens = (V2Dados.doAtivo?.(tk, tf) ?? []).slice();
    const corpo = el("div", {});
    let vivo = null;
    const grupo = "folha";
    const mostrar = (item) => {
      limparCartas(grupo);
      corpo.querySelector(".carta")?.remove();
      const c = item ? carta(item, { folha: true, grupo }) : cartaSemSinal(a, tf);
      c._grupo = grupo;
      corpo.append(c);
      gestos(c, false);
    };
    if (itens.length > 1) {
      const sel = el("div", { class: "opcoes", style: "margin-bottom:10px", role: "group", "aria-label": "Compra ou venda" });
      itens.forEach((it, k) => sel.append(el("button", { class: it.lado, "aria-pressed": String(k === 0), onclick: (ev) => {
        sel.querySelectorAll("button").forEach((b) => b.setAttribute("aria-pressed", String(b === ev.currentTarget)));
        mostrar(it);
      } }, it.lado === "compra" ? "Compra" : "Venda")));
      corpo.append(sel);
    }
    const primeiro = itens.find((x) => x.lado === lado) ?? itens[0];
    mostrar(primeiro);
    vivo = abrirFolha({ titulo: nomeExibicao(a), corpo, aoFechar: () => limparCartas(grupo), rotulo: `${nomeExibicao(a)}, ${rot(a)}` });
  }

  // ------------------------------------------------------------- Minhas ações

  function selo(tk) {
    const its = V2Dados.doAtivo?.(tk, P.tf) ?? [];
    if (!its.length) return el("span", { class: "selo nada" }, `Sem sinal ${semSinalQuando(P.tf)}`);
    const i = its.slice().sort((x, y) => (y.nota ?? 0) - (x.nota ?? 0))[0];
    const q = quandoCurto(i) === "hoje" ? " hoje" : ` · ${quandoCurto(i)}`;
    return el("span", { class: `selo ${i.lado}` }, `${i.lado === "compra" ? "Compra" : "Venda"}${q} · deu certo ${i.ganhos} de ${i.n}`);
  }
  function miniGrafico(tk) {
    const caixa = el("div", { class: "mini", "aria-hidden": "true" });
    const meu = sequencia;
    V2Dados.candles(tk, "D").then((cs) => {
      if (!caixa.isConnected || !cs?.length) return;
      const g = V2Graficos.mini(caixa, { candles: cs.slice(-60) });
      if (g) { caixa._g = g; minis.push(g); }
    }).catch(() => {});
    return caixa;
  }
  let minis = [];
  const limparMinis = () => { for (const g of minis) { try { g.destruir?.(); } catch { /* ignora */ } } minis = []; };

  const ehFavorito = (tk) => E.favoritos.includes(tk);
  /** Devolve o foco ao botão da mesma linha (ou ao vizinho) depois de refazer a lista. */
  function focoNaLista(ul, idx, seletor, tk, fallback) {
    const bs = [...ul.querySelectorAll(seletor)];
    const alvo = (tk && bs.find((b) => b.dataset.tk === tk)) || bs[Math.min(idx, bs.length - 1)] || fallback;
    alvo?.focus?.();
  }
  function alternarFavorito(tk) {
    const ul = $("lista-minhas");
    const idx = [...ul.querySelectorAll("li")].findIndex((li) => li.querySelector(`.btn-mini[data-tk="${CSS.escape(tk)}"]`));
    const a = V2Dados.ativo?.(tk) ?? { ticker: tk };
    const antes = ehFavorito(tk);
    if (antes) E.favoritos = E.favoritos.filter((t) => t !== tk); else E.favoritos.unshift(tk);
    gravarE();
    renderMinhas();
    focoNaLista(ul, idx, ".btn-mini", tk, $("busca"));
    anunciar(antes ? `${rot(a)} tirada da sua lista` : `${rot(a)} adicionada à sua lista`);
  }
  function linhaAtivo(a, { comMini }) {
    const fav = ehFavorito(a.ticker);
    return el("li", {},
      el("button", { class: "linha", onclick: () => abrirAtivo(a.ticker), "aria-label": `Abrir ${nomeExibicao(a)}, ${rot(a)}` },
        logo(a.ticker, rot(a), 44),
        el("div", { class: "meio" }, el("b", { class: "sigla" }, nomeExibicao(a)), el("div", { class: "sub" }, rot(a)), selo(a.ticker)),
        comMini ? miniGrafico(a.ticker) : null),
      el("button", { class: `btn-mini${fav ? " on" : ""}`, "data-tk": a.ticker, "aria-pressed": String(fav), "aria-label": fav ? `Tirar ${rot(a)} da lista` : `Acompanhar ${rot(a)}`,
        onclick: () => alternarFavorito(a.ticker) },
        fav ? svg("m5 12.500 4.500 4.500L19 7", { fill: "none", stroke: "currentColor", "stroke-width": "2.800", "stroke-linecap": "round", "stroke-linejoin": "round" })
          : svg("M12 5v14M5 12h14", { fill: "none", stroke: "currentColor", "stroke-width": "2.600", "stroke-linecap": "round" })));
  }
  function renderMinhas() {
    limparMinis();
    const ul = $("lista-minhas"), txt = $("busca").value.trim();
    ul.replaceChildren();
    if (estadoDados !== "ok") { ul.append(el("li", { class: "vazio-lista" }, estadoDados === "erro" ? blocoErro() : "Carregando…")); return; }
    if (txt) {
      const r = V2Dados.buscar?.(txt) ?? [];
      if (!r.length) ul.append(el("li", { class: "vazio-lista" }, `Nenhuma empresa com “${txt}”.`));
      r.forEach((a) => ul.append(linhaAtivo(a, { comMini: false })));
      return;
    }
    const favs = E.favoritos.map((tk) => V2Dados.ativo?.(tk)).filter(Boolean);
    if (!favs.length) {
      ul.append(el("li", { class: "vazio-lista" }, el("span", { class: "grande", "aria-hidden": "true" }, "☆"),
        "Busque uma empresa pelo nome e toque em + para acompanhar. Avisamos aqui quando ela der sinal."));
      return;
    }
    favs.forEach((a) => ul.append(linhaAtivo(a, { comMini: true })));
  }

  // ------------------------------------------------------------- Matches

  function andamentoTxt(m, r) {
    const falta = r.prazo - r.passados;
    const un = m.tf === "W" ? ["semana", "semanas"] : ["pregão", "pregões"];
    return `${pct(r.ret).replace("-", "−")} até agora · ${falta === 1 ? `falta 1 ${un[0]}` : `faltam ${falta} ${un[1]}`}`;
  }
  let seqMatches = 0;
  async function renderMatches() {
    const ul = $("lista-matches"), topo = $("placar-matches");
    const meu = ++seqMatches;
    ul.replaceChildren(); topo.hidden = true;
    if (estadoDados !== "ok") { ul.append(el("li", { class: "vazio-lista" }, estadoDados === "erro" ? blocoErro() : "Carregando…")); return; }
    if (!E.matches.length) {
      ul.append(el("li", { class: "vazio-lista" }, el("span", { class: "grande", "aria-hidden": "true" }, "♡"),
        "Nada por aqui ainda. Arraste uma carta para a direita ou toque em ♥ para dar match."));
      return;
    }
    const lista = await Promise.all(E.matches.map(async (m) => {
      let r; try { r = await V2Dados.acompanhar({ ticker: m.ticker, tf: m.tf, lado: m.lado, data: m.data }); } catch { r = { estado: "indisponivel" }; }
      return { m, r };
    }));
    if (meu !== seqMatches || aba !== "matches") return;
    const maisNovo = (x, y) => ((x.m.em ?? "") < (y.m.em ?? "") ? 1 : -1);
    const vivos = lista.filter((x) => x.r.estado === "andamento" || x.r.estado === "aguardando").sort(maisNovo);
    const fim = lista.filter((x) => x.r.estado === "terminou").sort(maisNovo);
    const outros = lista.filter((x) => x.r.estado === "indisponivel");
    const rets = fim.map((x) => x.r.ret), certos = rets.filter((v) => v > 0).length;
    const media = rets.length ? rets.reduce((a, b) => a + b, 0) / rets.length : 0;
    topo.hidden = false;
    topo.replaceChildren(fim.length
      ? el("p", {}, "Seus matches: ", el("b", {}, `${certos} de ${fim.length} deram certo`), " · média ", el("b", { class: media >= 0 ? "alta" : "baixa" }, pct(media).replace("-", "−")))
      : el("p", {}, "Seus matches aparecem aqui com o resultado depois de 10 pregões."));
    for (const { m, r } of [...vivos, ...fim, ...outros]) {
      const a = V2Dados.ativo?.(m.ticker) ?? { ticker: m.ticker, rotulo: m.ticker, nome: "" };
      let status, barra = null;
      if (r.estado === "aguardando") status = el("div", { class: "sub livre st" }, "Entra no próximo pregão");
      else if (r.estado === "andamento") {
        status = el("div", { class: `sub livre st ${r.ret >= 0 ? "alta" : "baixa"}` }, andamentoTxt(m, r));
        barra = el("div", { class: "prog", role: "progressbar", "aria-label": m.tf === "W" ? "Semanas passadas" : "Pregões passados", "aria-valuemin": "0", "aria-valuemax": String(r.prazo), "aria-valuenow": String(r.passados) }, el("i", { style: `width:${Math.round(r.passados / r.prazo * 100)}%` }));
      } else if (r.estado === "terminou") {
        const ok = r.ret > 0;
        status = el("div", { class: `sub livre st ${ok ? "alta" : "baixa"}` }, `${ok ? "✓" : "✗"} terminou ${pct(r.ret).replace("-", "−")}`);
      } else status = el("div", { class: "sub livre st" }, "sem dados agora");
      ul.append(el("li", {},
        el("button", { class: "linha", onclick: () => abrirAtivo(m.ticker, { lado: m.lado, tf: m.tf }), "aria-label": `Abrir ${nomeExibicao(a)}, ${rot(a)}` },
          logo(m.ticker, rot(a), 44),
          el("div", { class: "meio" },
            el("b", { class: "sigla" }, nomeExibicao(a)),
            el("div", { class: "sub livre" }, `${rot(a)} · ${m.lado === "compra" ? "Compra" : "Venda"}${m.em ? ` · desde o match (${dataCurta(dataLocal(m.em))})` : ""}`),
            status, barra),
          ),
        el("button", { class: "btn-mini", "aria-label": `Remover ${rot(a)}`, onclick: () => {
          const idx = E.matches.indexOf(m);
          E.matches = E.matches.filter((x) => x !== m); gravarE(); contarMatches(); renderMatches();
          focoNaLista(ul, idx, ".btn-mini", null, document.querySelector('.abas [data-aba="matches"]'));
          anunciar(`${rot(a)} removida dos matches`);
        } }, svg("m6 6 12 12M18 6 6 18", { fill: "none", stroke: "currentColor", "stroke-width": "2.400", "stroke-linecap": "round" }))));
    }
  }

  // ------------------------------------------------------------- boas-vindas

  function intro() {
    if (guardar.ler(K.intro, false)) return;
    const passos = [
      ["📈", "Ações que deram sinal", "Uma carta por vez, só com as que têm bom histórico."],
      ["📊", "Quantas vezes deu certo", "O número grande mostra quantas vezes o mesmo sinal já terminou no lucro. Toque na carta para ver mais."],
      ["👉", "Arraste para escolher", "Para a direita é match. Para a esquerda, não. Seus matches ficam guardados."],
    ];
    let k = 0;
    const ilu = el("div", { class: "ilu", "aria-hidden": "true" }), tit = el("h2", { id: "intro-t" }), txt = el("p"), btn = el("button", { class: "botao primario", "data-foco": "" });
    const pts = passos.map(() => el("i"));
    let f;
    const fechar = () => f.fechar();
    const mostrar = () => {
      const [i, t, p] = passos[k];
      ilu.textContent = i; tit.textContent = t; txt.textContent = p;
      pts.forEach((x, j) => x.classList.toggle("on", j === k));
      btn.textContent = k === passos.length - 1 ? "Começar" : "Continuar";
    };
    btn.addEventListener("click", () => { if (k < passos.length - 1) { k++; mostrar(); } else fechar(); });
    const corpo = el("section", { class: "intro-corpo", role: "dialog", "aria-modal": "true", "aria-labelledby": "intro-t" },
      ilu, tit, txt, el("div", { class: "intro-pontos", "aria-hidden": "true" }, pts), btn,
      el("button", { class: "intro-pular", onclick: fechar }, "Pular"));
    mostrar();
    f = abrirFolha({ corpo, fixo: true, aoFechar: () => guardar.gravar(K.intro, true) });
    const nofolha = pilhaFolhas[pilhaFolhas.length - 1];
    nofolha.fixo = false;   // Esc fecha
  }

  // ------------------------------------------------------------- ligações

  function ligar() {
    document.querySelectorAll("#seg-tf button").forEach((b) => b.addEventListener("click", () => {
      mudar({ tf: b.dataset.tf });
      if (aba === "descobrir") $("palco").focus({ preventScroll: true });   // as setas continuam valendo
    }));
    document.querySelectorAll(".abas button").forEach((b) => b.addEventListener("click", () => irPara(b.dataset.aba)));
    $("btn-filtros").addEventListener("click", abrirFiltros);
    $("btn-nao").addEventListener("click", () => jogar(cartaDoTopo(), "nao"));
    $("btn-match").addEventListener("click", () => jogar(cartaDoTopo(), "match"));
    $("btn-voltar").addEventListener("click", voltar);
    let t;
    $("busca").addEventListener("input", () => { clearTimeout(t); t = setTimeout(renderMinhas, 120); });
    document.addEventListener("keydown", (ev) => {
      if (ev.altKey || ev.ctrlKey || ev.metaKey) return;
      if (ev.key === "Escape") { if (pilhaFolhas.length) { ev.preventDefault(); const f = pilhaFolhas[pilhaFolhas.length - 1]; f.fixo ? null : f.fechar(); } return; }
      if (pilhaFolhas.length || aba !== "descobrir" || /input|select|textarea/i.test(ev.target.tagName)) return;
      if (ev.target.closest?.("[contenteditable], [role=slider], [role=tablist], [role=radiogroup], [role=listbox], [role=menu]")) return;   // só quem usa setas de verdade
      const c = cartaDoTopo();
      if (ev.key === "ArrowLeft") { ev.preventDefault(); jogar(c, "nao"); }
      else if (ev.key === "ArrowRight") { ev.preventDefault(); jogar(c, "match"); }
      else if (ev.key === "ArrowDown") { ev.preventDefault(); trocarFoto(c, 1); }
      else if (ev.key === "ArrowUp") { ev.preventDefault(); trocarFoto(c, -1); }
      else if (ev.key === "Backspace" || ev.key === "z") voltar();
    });
  }

  async function iniciar() {
    ligar();
    sincronizar();
    contarMatches();
    await carregarDados();
    renderAba();
    if (estadoDados === "ok") intro();
  }

  function controlesDados() {
    const ok = estadoDados === "ok";
    $("btn-filtros").disabled = !ok; $("busca").disabled = !ok;
  }
  async function carregarDados() {
    estadoDados = "carregando"; controlesDados();
    try {
      const logos = fetch("../assets/logos/logos.json").then((r) => (r.ok ? r.json() : {})).catch(() => ({}));
      await V2Dados.carregar({ base: "../" });
      LOGOS = (await logos) ?? {};
      estadoDados = "ok";
    } catch { estadoDados = "erro"; }
    controlesDados();
  }
  async function tentarDeNovo() {
    pilhaFolhas.slice().forEach((f) => { if (!f.fixo) f.fechar(); });
    estadoDados = "carregando"; renderAba();
    await carregarDados();
    renderAba();
    if (estadoDados === "ok") intro();
  }
  function blocoErro() {
    return el("div", { class: "fim" }, el("h2", {}, "Não deu para carregar"),
      el("p", {}, "Confira a conexão e tente de novo."), el("button", { class: "botao primario", onclick: tentarDeNovo }, "Tentar de novo"));
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", iniciar); else iniciar();
})();
