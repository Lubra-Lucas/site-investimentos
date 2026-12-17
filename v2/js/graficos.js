/* Carteira Terminal v2 — gráficos. window.V2Graficos: linha, velas, barras, replay, mini.
   JS puro, sem dependências (velas carrega o Lightweight Charts 5.2.1 sob demanda). */
(function () {
  "use strict";

  var C = {
    verde: "#22b07d", vermelho: "#f06a6e", azul: "#4c8dff",
    texto: "#e9edf3", fraco: "#8b96a7", fundo: "#0c1016",
    grade: "rgba(139,150,167,.14)", velaAlta: "#3c8f74", velaBaixa: "#b5686b"
  };
  var FONTE = "Inter, system-ui, -apple-system, 'Segoe UI', sans-serif";
  var NS = "http://www.w3.org/2000/svg";
  var LWC_URL = "https://unpkg.com/lightweight-charts@5.2.1/dist/lightweight-charts.standalone.production.js";
  var uid = 0;

  /* ---------- utilidades ---------- */
  function el(tag, attrs, parent, atras) {
    var n = document.createElementNS(NS, tag);
    if (attrs) for (var k in attrs) n.setAttribute(k, attrs[k]);
    if (parent) { if (atras && parent.firstChild) parent.insertBefore(n, parent.firstChild.nextSibling); else parent.appendChild(n); }
    return n;
  }
  function nf(v, d) {
    return Number(v).toLocaleString("pt-BR", { minimumFractionDigits: d, maximumFractionDigits: d });
  }
  function casasPreco(v) { v = Math.abs(v); return v >= 10000 ? 0 : v >= 1 ? 2 : v >= 0.1 ? 4 : v >= 0.01 ? 5 : 6; }
  function preco(v) { return nf(v, casasPreco(v)); }
  function simbolo(m) { return m === "BRL" ? "R$ " : m === "USD" ? "US$ " : ""; }
  function pct(v, sinal) {
    var s = nf(Math.abs(v), 1) + "%";
    return (v > 0 ? "+" : v < 0 ? "\u2212" : "") + s;
  }
  function medir(host) {
    var r = host.getBoundingClientRect();
    return { w: Math.max(0, Math.round(r.width)), h: Math.max(0, Math.round(r.height)) };
  }
  function observar(host, fn) {
    var ro = null, raf = 0, ult = "";
    function tick() {
      raf = 0;
      var m = medir(host), k = m.w + "x" + m.h;
      if (k === ult || !m.w) return;
      ult = k; fn(m);
    }
    function agenda() { if (!raf) raf = requestAnimationFrame(tick); }
    if (typeof ResizeObserver !== "undefined") { ro = new ResizeObserver(agenda); ro.observe(host); }
    else window.addEventListener("resize", agenda);
    agenda();
    return function () {
      if (ro) ro.disconnect(); else window.removeEventListener("resize", agenda);
      if (raf) cancelAnimationFrame(raf);
    };
  }
  function limpar(host) { while (host.firstChild) host.removeChild(host.firstChild); }
  function janela(candles, tf) { return candles.slice(-(tf === "W" ? 156 : 250)); }
  /* Janela da linha: a padrão, alargada (com folga de alguns candles) até incluir a entrada das 3 últimas vezes
     que o sinal apareceu, para a pessoa ver o sinal "funcionando"; no máximo ~4 anos no D e ~6 no W. */
  function janelaLinha(candles, tf, casos) {
    var padrao = tf === "W" ? 156 : 250, max = tf === "W" ? 312 : 1000;
    var ent = (casos || []).map(function (c) { return c.entradaData; }).filter(Boolean).sort();
    var alvo = ent.length ? ent[Math.max(0, ent.length - 3)] : null;
    var n = padrao;
    if (alvo) {
      var i = indiceData(candles.map(function (c) { return c.d; }), alvo);
      if (i >= 0) n = Math.max(padrao, Math.min(max, candles.length - i + 8));
    }
    return candles.slice(-n);
  }
  /* índice do candle com data == d, ou o primeiro posterior; -1 se passa do fim */
  function indiceData(datas, d) {
    var lo = 0, hi = datas.length;
    while (lo < hi) { var m = (lo + hi) >> 1; if (datas[m] < d) lo = m + 1; else hi = m; }
    return lo >= datas.length ? -1 : lo;
  }
  function resumoCasos(casos) {
    var n = casos.length, g = 0;
    casos.forEach(function (c) { if (c.ret > 0) g++; });
    return { n: n, g: g };
  }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }

  /* ---------- linha ---------- */
  function linha(host, o) {
    o = o || {};
    var candles = janelaLinha(o.candles || [], o.tf, o.casos);
    var datas = candles.map(function (c) { return c.d; });
    var casos = [];
    (o.casos || []).forEach(function (c) {
      var i = indiceData(datas, c.entradaData);
      if (i < 0 || c.entradaData < datas[0]) return;           // fora da janela
      var j = indiceData(datas, c.saidaData);
      if (j < 0 || j <= i) return;                              // saída ainda não aconteceu
      casos.push({ i: i, j: j, e: c.entrada, s: c.saida, ret: c.ret });
    });
    var resumo = resumoCasos(casos);
    var hojeIdx = datas.length - 1;
    if (o.sinalHoje) { var h = indiceData(datas, o.sinalHoje); if (h >= 0) hojeIdx = h; }
    var u = "vg" + (++uid);

    host.setAttribute("role", "img");
    var rot = candles.length
      ? "Preço de fechamento " + (o.tf === "W" ? "nas últimas semanas" : "no último ano") + ". " +
        (casos.length ? casos.length + (casos.length === 1 ? " sinal anterior, " : " sinais anteriores, ") +
          resumo.g + (resumo.g === 1 ? " com lucro." : " com lucro.") : "Nenhum sinal anterior neste período.") +
        " Último preço " + preco(candles[candles.length - 1].c) + "."
      : "Sem dados de preço.";
    host.setAttribute("aria-label", rot);

    function desenhar(m) {
      limpar(host);
      if (!candles.length) return;
      var W = m.w, H = Math.max(m.h, 90);
      var padE = 6, padD = 10, padT = 26, padB = 22;
      var svg = el("svg", { viewBox: "0 0 " + W + " " + H, width: "100%", height: m.h >= H ? "100%" : H, "aria-hidden": "true" });
      svg.style.display = "block"; svg.style.overflow = "hidden";
      svg.style.fontFamily = FONTE;

      var min = Infinity, max = -Infinity;
      candles.forEach(function (c) { if (c.c < min) min = c.c; if (c.c > max) max = c.c; });
      casos.forEach(function (c) { min = Math.min(min, c.e, c.s); max = Math.max(max, c.e, c.s); });
      if (max === min) { max += 1; min -= 1; }
      var folga = (max - min) * 0.06; min -= folga; max += folga;
      var n = candles.length;
      var cw = W - padE - padD, ch = H - padT - padB;
      function X(i) { return padE + (n < 2 ? cw : (i / (n - 1)) * cw); }
      function Y(v) { return padT + (1 - (v - min) / (max - min)) * ch; }

      var subiu = candles[n - 1].c >= candles[0].c;
      var cor = subiu ? C.verde : C.vermelho;
      cor = C.azul; // linha neutra: verde/vermelho ficam reservados para entradas/saídas

      var defs = el("defs", null, svg);
      var g = el("linearGradient", { id: u + "g", x1: 0, y1: 0, x2: 0, y2: 1 }, defs);
      el("stop", { offset: "0%", "stop-color": cor, "stop-opacity": ".32" }, g);
      el("stop", { offset: "100%", "stop-color": cor, "stop-opacity": "0" }, g);

      // grade: 3 linhas de preço discretas; os rótulos são colocados depois, fugindo dos pontos
      var rotulosEixo = [];
      [max - folga, (max + min) / 2, min + folga].forEach(function (v) {
        var y = Y(v);
        el("line", { x1: padE, x2: W - padD, y1: y, y2: y, stroke: C.grade, "stroke-width": 1, "stroke-dasharray": "2 5" }, svg);
        rotulosEixo.push({ y: y, txt: simbolo(o.moeda) + preco(v) });
      });
      var camadaEixo = el("g", null, svg);

      var pts = candles.map(function (c, i) { return X(i).toFixed(1) + "," + Y(c.c).toFixed(1); });
      var d = "M" + pts.join("L");
      el("path", { d: d + "L" + X(n - 1).toFixed(1) + "," + (H - padB) + "L" + X(0).toFixed(1) + "," + (H - padB) + "Z", fill: "url(#" + u + "g)" }, svg);
      el("path", { d: d, fill: "none", stroke: cor, "stroke-width": 2, "stroke-linejoin": "round", "stroke-linecap": "round" }, svg);

      // retângulos ocupados (para rótulos não colidirem)
      var ocupados = [];
      function bate(r) {
        for (var k = 0; k < ocupados.length; k++) {
          var o2 = ocupados[k];
          if (r.x < o2.x + o2.w && r.x + r.w > o2.x && r.y < o2.y + o2.h && r.y + r.h > o2.y) return true;
        }
        return false;
      }
      function ocupa(cx, cy, r) { ocupados.push({ x: cx - r, y: cy - r, w: 2 * r, h: 2 * r }); }

      // hoje (reserva espaço do rótulo antes dos demais)
      var hx = X(hojeIdx), hy = Y(candles[hojeIdx].c);

      // traços e pontos
      var camadaTraco = el("g", null, svg), camadaPonto = el("g", null, svg), camadaTexto = el("g", null, svg);
      casos.forEach(function (c) {
        var xe = X(c.i), ye = Y(c.e), xs = X(c.j), ys = Y(c.s);
        el("line", { x1: xe, y1: ye, x2: xs, y2: ys, stroke: c.ret > 0 ? C.verde : C.vermelho, "stroke-width": 1.8, "stroke-opacity": ".9", "stroke-dasharray": "3 3" }, camadaTraco);
        ocupa(xe, ye, 6); ocupa(xs, ys, 6);
      });
      casos.forEach(function (c) {
        var xe = X(c.i), ye = Y(c.e), xs = X(c.j), ys = Y(c.s);
        el("circle", { cx: xe, cy: ye, r: 4.6, fill: C.verde, stroke: C.fundo, "stroke-width": 1.8 }, camadaPonto);
        el("circle", { cx: xs, cy: ys, r: 4.6, fill: C.vermelho, stroke: C.fundo, "stroke-width": 1.8 }, camadaPonto);
      });

      // marcador de hoje
      var rotH = o.rotulo || (o.tf === "W" ? "esta semana" : "hoje");
      var hH = 18, wH = Math.min(W - 4, Math.ceil(rotH.length * 6.5 + 16));
      var hxl = Math.min(Math.max(hx - wH / 2, 2), W - wH - 2);
      var hyl = hy - 12 - hH; var abaixo = false;
      if (hyl < 2) { hyl = hy + 12; abaixo = true; }
      ocupados.push({ x: hxl, y: hyl, w: wH, h: hH }); ocupa(hx, hy, 9);
      var anel = el("circle", { cx: hx, cy: hy, r: 6, fill: "none", stroke: C.texto, "stroke-width": 1.5, opacity: ".55" }, camadaPonto);
      el("animate", { attributeName: "r", values: "6;12;6", dur: "2.4s", repeatCount: "indefinite" }, anel);
      el("animate", { attributeName: "opacity", values: ".55;0;.55", dur: "2.4s", repeatCount: "indefinite" }, anel);
      el("circle", { cx: hx, cy: hy, r: 5, fill: C.texto, stroke: cor, "stroke-width": 2.4 }, camadaPonto);
      el("rect", { x: hxl, y: hyl, width: wH, height: hH, rx: 9, fill: C.texto }, camadaTexto);
      var th = el("text", { x: hxl + wH / 2, y: hyl + 12.5, "text-anchor": "middle", fill: C.fundo, "font-size": 11, "font-weight": 700 }, camadaTexto);
      th.textContent = rotH;

      // rótulos de preço do eixo: à esquerda; se baterem em ponto/pílula, tenta à direita, abaixo da linha; senão some
      rotulosEixo.forEach(function (L) {
        var w = L.txt.length * 5.9 + 6, h = 13;
        var cands = [[padE + 1, L.y - h - 2], [W - padD - w, L.y - h - 2], [padE + 1, L.y + 2], [W - padD - w, L.y + 2]];
        for (var k = 0; k < cands.length; k++) {
          var r = { x: cands[k][0], y: cands[k][1], w: w, h: h };
          if (r.y < 0 || r.y + h > H - padB + 4 || bate(r)) continue;
          ocupados.push(r);
          var t = el("text", { x: r.x + 1, y: r.y + h - 3, fill: C.fraco, "font-size": 10.5, stroke: C.fundo, "stroke-width": 3, "paint-order": "stroke", "stroke-linejoin": "round" }, camadaEixo);
          t.textContent = L.txt;
          break;
        }
      });

      // resultados nos últimos 4 casos (mais recente primeiro; esconde o que colide)
      var ult = casos.slice(-4).reverse();
      ult.forEach(function (c) {
        var xe = X(c.i), ye = Y(c.e), xs = X(c.j), ys = Y(c.s);
        var txt = pct(c.ret);
        var w = txt.length * 6.6 + 14, h = 18;
        var mx = (xe + xs) / 2, my = (ye + ys) / 2;
        var topo = Math.min(ye, ys), base = Math.max(ye, ys);
        var cands = [
          [xs, ys - 15], [xs, ys + 15],   // junto da saída (onde o resultado se confirma)
          [mx, my],
          [mx, topo - 14], [mx, base + 14],
          [xe, ye - 15], [xe, ye + 15],
          [xs, ys - 32], [xs, ys + 32], [mx, topo - 30], [mx, base + 30]
        ];
        for (var k = 0; k < cands.length; k++) {
          var x = Math.min(Math.max(cands[k][0] - w / 2, 2), W - w - 2);
          var y = Math.min(Math.max(cands[k][1] - h / 2, 2), H - padB - h - 2);
          var r = { x: x, y: y, w: w, h: h };
          if (bate(r)) continue;
          ocupados.push(r);
          var cc = c.ret > 0 ? C.verde : C.vermelho;
          el("rect", { x: x, y: y, width: w, height: h, rx: 9, fill: C.fundo, "fill-opacity": ".92", stroke: cc, "stroke-opacity": ".85", "stroke-width": 1 }, camadaTexto);
          var t = el("text", { x: x + w / 2, y: y + 12.6, "text-anchor": "middle", fill: cc, "font-size": 11.5, "font-weight": 700 }, camadaTexto);
          t.textContent = txt;
          break;
        }
      });

      // datas discretas no eixo (início e fim)
      function fd(s) { var p = s.split("-"); return p[2] + "/" + p[1] + "/" + p[0].slice(2); }
      var a = el("text", { x: padE, y: H - 5, fill: C.fraco, "font-size": 10.5 }, svg); a.textContent = fd(datas[0]);
      var b = el("text", { x: W - padD, y: H - 5, fill: C.fraco, "font-size": 10.5, "text-anchor": "end" }, svg); b.textContent = fd(datas[n - 1]);

      host.appendChild(svg);
    }
    var parar = observar(host, desenhar);
    return { destruir: function () { parar(); limpar(host); host.removeAttribute("role"); host.removeAttribute("aria-label"); } };
  }

  /* ---------- velas (Lightweight Charts, sob demanda) ---------- */
  var lwcPromessa = null;
  function carregarLWC() {
    if (window.LightweightCharts) return Promise.resolve(window.LightweightCharts);
    if (lwcPromessa) return lwcPromessa;
    lwcPromessa = new Promise(function (ok, erro) {
      var s = document.createElement("script");
      s.src = LWC_URL; s.async = true;
      s.onload = function () { window.LightweightCharts ? ok(window.LightweightCharts) : erro(new Error("lwc")); };
      s.onerror = function () { erro(new Error("lwc")); };
      document.head.appendChild(s);
    }).catch(function (e) { lwcPromessa = null; throw e; });
    return lwcPromessa;
  }
  function indisponivel(host) {
    limpar(host);
    var d = document.createElement("div");
    d.textContent = "Gráfico indisponível";
    d.style.cssText = "display:flex;align-items:center;justify-content:center;height:100%;min-height:120px;color:" + C.fraco + ";font:500 14px " + FONTE;
    host.appendChild(d);
    return { destruir: function () { limpar(host); } };
  }
  function velas(host, o) {
    o = o || {};
    var candles = janela(o.candles || [], o.tf === "W" ? "W" : "D");
    var pref = simbolo(o.moeda), pmin = Infinity;
    candles.forEach(function (c) { if (c.l < pmin) pmin = c.l; });
    var dec = isFinite(pmin) ? casasPreco(pmin) : 2;
    function fmtVela(p) { return pref + Number(p).toLocaleString("pt-BR", { minimumFractionDigits: dec, maximumFractionDigits: dec }); }
    return carregarLWC().then(function (L) {
      limpar(host);
      var datas = candles.map(function (c) { return c.d; });
      var res = resumoCasos(o.casos || []);
      host.setAttribute("role", "img");
      host.setAttribute("aria-label", "Gráfico de velas. " + ((o.casos || []).length ? (o.casos.length + " sinais anteriores, " + res.g + " com lucro.") : "Sem sinais anteriores."));
      var chart = L.createChart(host, {
        autoSize: true,
        layout: { background: { type: "solid", color: "transparent" }, textColor: C.fraco, fontFamily: FONTE, fontSize: 11, attributionLogo: true },
        grid: { vertLines: { visible: false }, horzLines: { color: C.grade } },
        rightPriceScale: { borderVisible: false },
        timeScale: { borderVisible: false, rightOffset: 3 },
        crosshair: { mode: 1 },
        handleScale: { mouseWheel: false },
        localization: { locale: "pt-BR", priceFormatter: function (p) { return fmtVela(p); } }
      });
      var serie = chart.addSeries(L.CandlestickSeries, {
        upColor: C.verde, downColor: C.vermelho, borderVisible: false,
        wickUpColor: C.verde, wickDownColor: C.vermelho
      });
      serie.setData(candles.map(function (c) { return { time: c.d, open: c.o, high: c.h, low: c.l, close: c.c }; }));
      var venda = o.lado === "venda", mk = [];
      (o.casos || []).forEach(function (c) {
        if (c.entradaData >= datas[0] && datas.indexOf(c.entradaData) >= 0)
          mk.push({ time: c.entradaData, position: venda ? "aboveBar" : "belowBar", shape: "circle", color: C.verde, size: 1.4 });
        if (c.saidaData >= datas[0] && datas.indexOf(c.saidaData) >= 0)
          mk.push({ time: c.saidaData, position: venda ? "belowBar" : "aboveBar", shape: "circle", color: C.vermelho, size: 1.4 });
      });
      mk.sort(function (a, b) { return a.time < b.time ? -1 : a.time > b.time ? 1 : 0; });
      var marc = L.createSeriesMarkers(serie, mk);
      var ini = Math.max(0, candles.length - (o.tf === "W" ? 104 : 120));
      chart.timeScale().setVisibleLogicalRange({ from: ini, to: candles.length + 2 });
      return {
        destruir: function () {
          try { if (marc && marc.detach) marc.detach(); } catch (e) {}
          try { chart.remove(); } catch (e) {}
          limpar(host); host.removeAttribute("role"); host.removeAttribute("aria-label");
        }
      };
    }).catch(function () { return indisponivel(host); });
  }

  /* ---------- barras (clicáveis) ---------- */
  function dm(s) { var p = String(s).split("-"); return p[2] + "/" + p[1]; }
  function fdata(s) { var p = String(s).split("-"); return p[2] + "/" + p[1] + "/" + p[0].slice(2); }
  function barras(host, o) {
    o = o || {};
    var todos = o.casos || [];
    var r = resumoCasos(todos), n = r.n;
    var media = n ? todos.reduce(function (s, c) { return s + c.ret; }, 0) / n : 0;
    var sel = typeof o.selecionado === "number" ? o.selecionado : -1;
    var ultM = null;
    host.setAttribute("role", "group");
    host.setAttribute("aria-label", n
      ? "Resultado de cada vez que o sinal apareceu: " + r.g + " de " + n + " com lucro, média " + pct(media) + "."
      : "Nenhum sinal anterior.");
    try { if (getComputedStyle(host).position === "static") host.style.position = "relative"; } catch (e) {}
    host.style.overflow = "hidden";

    function desenhar(m) {
      ultM = m;
      limpar(host);
      var W = m.w, H = Math.max(m.h, 160);
      var svg = el("svg", { viewBox: "0 0 " + W + " " + H, width: "100%", height: "100%", "aria-hidden": "true" });
      svg.style.display = "block"; svg.style.fontFamily = FONTE; svg.style.position = "absolute"; svg.style.left = "0"; svg.style.top = "0";
      if (!n) {
        var t0 = el("text", { x: W / 2, y: H / 2, "text-anchor": "middle", fill: C.fraco, "font-size": 14 }, svg);
        t0.textContent = "Sem sinais anteriores"; host.appendChild(svg); return;
      }
      var topo = 52, base = 18, ex = 6, cw = W - 2 * ex;
      // alvo de toque >= 24 px: quantas barras cabem (no máximo 30, as mais recentes)
      var cabem = Math.max(1, Math.min(30, Math.floor(cw / 24)));
      var off = Math.max(0, n - cabem), casos = todos.slice(off), k = casos.length;

      var t1 = el("text", { x: ex, y: 24, fill: C.texto, "font-size": 22, "font-weight": 700 }, svg);
      t1.textContent = r.g + " de " + n;
      var wTxt = String(r.g + " de " + n).length * 12.5;
      var t2 = el("text", { x: ex + wTxt + 8, y: 24, fill: C.fraco, "font-size": 13 }, svg);
      t2.textContent = "deram lucro";
      var t3 = el("text", { x: W - ex, y: 24, "text-anchor": "end", fill: media >= 0 ? C.verde : C.vermelho, "font-size": 14, "font-weight": 600 }, svg);
      t3.textContent = "média " + pct(media);
      var t4 = el("text", { x: ex, y: 42, fill: C.fraco, "font-size": 11.5 }, svg);
      t4.textContent = (off > 0 ? "últimas " + k + " de " + n + " · " : "") + "toque numa barra para rever";

      var area = H - topo - base;
      var maxPos = 0, maxNeg = 0;
      casos.forEach(function (c) { if (c.ret > 0) maxPos = Math.max(maxPos, c.ret); else maxNeg = Math.max(maxNeg, -c.ret); });
      var tot = (maxPos + maxNeg) || 1;
      var zero = topo + 14 + (area - 14) * (maxPos / tot);
      var esc2 = (area - 14) / tot;
      var passo = cw / k;
      var bw = Math.max(3, Math.min(22, passo * 0.62));
      var rotulos = passo >= 26;
      el("line", { x1: ex, x2: W - ex, y1: zero, y2: zero, stroke: C.fraco, "stroke-opacity": ".45", "stroke-width": 1 }, svg);
      var temSel = sel >= off && sel < n;
      casos.forEach(function (c, i) {
        var idx = off + i, ativo = idx === sel;
        var h = Math.max(2, Math.abs(c.ret) * esc2), x = ex + passo * i + (passo - bw) / 2;
        var y = c.ret > 0 ? zero - h : zero, cor = c.ret > 0 ? C.verde : C.vermelho;
        if (ativo) {
          el("rect", { x: ex + passo * i + 1, y: topo, width: passo - 2, height: H - topo - 2, rx: 6, fill: cor, "fill-opacity": ".12", stroke: cor, "stroke-opacity": ".7", "stroke-width": 1.2 }, svg);
        }
        el("rect", { x: x, y: y, width: bw, height: h, rx: Math.min(2.5, bw / 2), fill: cor, "fill-opacity": temSel && !ativo ? ".45" : "1" }, svg);
        if (rotulos) {
          var tx = el("text", { x: x + bw / 2, y: c.ret > 0 ? y - 4 : y + h + 11, "text-anchor": "middle", fill: ativo ? C.texto : C.fraco, "font-size": 10, "font-weight": ativo ? 700 : 400 }, svg);
          tx.textContent = (c.ret < 0 ? "−" : "") + nf(Math.abs(c.ret), 1);
        }
      });
      host.appendChild(svg);
      // camada de botões: um por barra, altura toda da faixa
      casos.forEach(function (c, i) {
        var idx = off + i;
        var b = document.createElement("button");
        b.type = "button";
        b.setAttribute("aria-label", fdata(c.entradaData || c.sinal) + ": " + (c.ret > 0 ? "deu certo" : "não deu certo") + ", " + pct(c.ret));
        b.setAttribute("aria-pressed", idx === sel ? "true" : "false");
        b.style.cssText = "position:absolute;top:" + (topo - 6) + "px;bottom:0;left:" + (ex + passo * i) + "px;width:" + passo + "px;min-width:24px;" +
          "background:transparent;border:0;padding:0;margin:0;cursor:pointer;border-radius:6px;-webkit-tap-highlight-color:transparent;touch-action:manipulation;";
        b.addEventListener("click", function (ev) {
          ev.stopPropagation();
          sel = idx; desenhar(ultM);
          var nb = host.querySelectorAll("button")[i]; if (nb) try { nb.focus({ preventScroll: true }); } catch (e) {}
          if (typeof o.aoEscolher === "function") o.aoEscolher(c, idx);
        });
        b.addEventListener("focus", function () { var fv = true; try { fv = b.matches(":focus-visible"); } catch (e) {} if (fv) b.style.outline = "2px solid " + C.azul; if (fv) b.style.outlineOffset = "-2px"; });
        b.addEventListener("blur", function () { b.style.outline = "none"; });
        host.appendChild(b);
      });
    }
    var parar = observar(host, desenhar);
    return {
      selecionar: function (i) { sel = typeof i === "number" ? i : -1; if (ultM) desenhar(ultM); },
      destruir: function () { parar(); limpar(host); host.removeAttribute("role"); host.removeAttribute("aria-label"); }
    };
  }

  /* ---------- replay (câmera lenta) ---------- */
  var dicaVista = false;
  function lerDica() { try { return localStorage.getItem("v2.dicaArraste") === "1"; } catch (e) { return false; } }
  function gravarDica() { try { localStorage.setItem("v2.dicaArraste", "1"); } catch (e) {} }

  function replay(host, o) {
    o = o || {};
    var candles = o.candles || [], caso = o.caso, venda = o.lado === "venda", sem = o.tf === "W", velas = o.tipo === "velas";
    var lado = venda ? -1 : 1, vel = o.velocidade > 0 ? o.velocidade : 1;
    var n = candles.length, datas = candles.map(function (c) { return c.d; });
    if (n < 2 || !caso) { indisponivel(host); return Promise.resolve({ destruir: function () { limpar(host); }, repetir: function () {} }); }

    var i0 = indiceData(datas, caso.entradaData); if (i0 < 0) i0 = n - 1;
    var j0 = indiceData(datas, caso.saidaData); if (j0 < 0) j0 = n - 1;
    if (j0 <= i0) j0 = Math.min(n - 1, i0 + 1);
    var I = i0, J = j0;
    // caminho de preços: fechamento, com a entrada e a saída exatas do caso
    var P = candles.map(function (c) { return c.c; });
    P[I] = caso.entrada; P[J] = caso.saida;
    var resultado = caso.ret;
    var dias = J - I;
    var si = caso.sinal ? indiceData(datas, caso.sinal) : -1;
    if (si >= 0 && si < I && J - si <= (J - I) + 3) dias = J - si;   // conta a partir do dia do sinal
    var cnt = Math.max(12, Math.min(n, 30 + (J - I) + 5 + 1));
    function startPadrao() { return Math.max(0, Math.min(n - cnt, I - 30)); }
    var start = startPadrao();
    var outros = (o.casos || []).filter(function (c) { return c && c.entradaData !== caso.entradaData; }).map(function (c) {
      var a = indiceData(datas, c.entradaData), b = indiceData(datas, c.saidaData);
      return a < 0 || b < 0 || b <= a ? null : { i: a, j: b, e: c.entrada, s: c.saida, ret: c.ret };
    }).filter(Boolean);

    var cor = resultado > 0 ? C.verde : C.vermelho;
    var u = "vr" + (++uid);
    var reduz = false;
    try { reduz = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches; } catch (e) {}

    host.setAttribute("role", "img");
    host.setAttribute("aria-label", "Replay: entrada em " + fdata(caso.entradaData) + ", resultado " + pct(resultado) + " " + (sem ? dias + " semanas depois" : dias + " pregões depois") + ".");
    host.style.overflow = "hidden"; host.style.touchAction = "pan-y"; host.style.userSelect = "none";
    host.style.webkitUserSelect = "none"; host.style.cursor = "grab";
    try { if (getComputedStyle(host).position === "static") host.style.position = "relative"; } catch (e) {}

    limpar(host);
    var svg = el("svg", { width: "100%", height: "100%", "aria-hidden": "true" });
    svg.style.cssText = "display:block;overflow:hidden;position:absolute;left:0;top:0;font-family:" + FONTE + ";";
    host.appendChild(svg);
    var dica = null;
    if (!dicaVista && !lerDica()) {
      dica = document.createElement("div");
      dica.textContent = "← arraste →";
      dica.style.cssText = "position:absolute;left:50%;top:8px;transform:translateX(-50%);padding:4px 12px;border-radius:12px;background:rgba(12,16,22,.82);" +
        "color:" + C.fraco + ";font:500 12px " + FONTE + ";pointer-events:none;transition:opacity .6s;opacity:0;";
      host.appendChild(dica);
    }
    var dicaTimer = 0;
    function esconderDica() {
      if (!dica) return;
      dica.style.opacity = "0"; dicaVista = true; gravarDica();
      var d = dica; dica = null; setTimeout(function () { if (d.parentNode) d.parentNode.removeChild(d); }, 700);
      clearTimeout(dicaTimer);
    }

    var W = 0, H = 0, raf = 0, t0 = 0, prog = reduz ? 1 : 0, vivo = true, arrastou = false;
    var DELAY = 450, DUR = 2500 / vel;
    function suave(p) { return p < .5 ? 2 * p * p : 1 - 2 * (1 - p) * (1 - p); }

    function desenhar() {
      raf = 0;
      if (!vivo || !W) return;
      while (svg.firstChild) svg.removeChild(svg.firstChild);
      svg.setAttribute("viewBox", "0 0 " + W + " " + H);
      var compacto = H < 260, padE = 8, padD = 8, padT = compacto ? 52 : 66, padB = 24, cw = W - padE - padD, ch = H - padT - padB;
      var lo = Math.max(0, Math.floor(start) - 1), hi = Math.min(n - 1, Math.ceil(start + cnt - 1) + 1);
      var min = Infinity, max = -Infinity, k;
      for (k = lo; k <= hi; k++) {
        var vmin = velas ? Math.min(candles[k].l, P[k]) : P[k], vmax = velas ? Math.max(candles[k].h, P[k]) : P[k];
        if (vmin < min) min = vmin; if (vmax > max) max = vmax;
      }
      if (max === min) { max += 1; min -= 1; }
      var fp = (max - min) * 0.24;   // folga dos dois lados: cabe a etiqueta de entrada e a de saída
      max += fp; min -= fp;
      var step = cw / (cnt - 1);
      function X(i) { return padE + (i - start) * step; }
      function Y(v) { return padT + (1 - (v - min) / (max - min)) * ch; }
      function fatia(a, b) {   // trecho do caminho entre os índices a..b (inclusive), recortado à janela visível
        var pts = [];
        for (var q = Math.max(a, lo); q <= Math.min(b, hi); q++) pts.push(X(q).toFixed(1) + "," + Y(P[q]).toFixed(1));
        return pts;
      }
      var e = I + (J - I) * suave(prog);                    // posição da ponta
      var fim = prog >= 1;
      if (fim && dica) esconderDica();
      var ok = resultado > 0, dir = caso.saida >= caso.entrada ? 1 : -1;   // dir: para onde a faixa cresce (1 = para cima)
      function precoEm(x) { var q = Math.min(J, Math.floor(x)); return q >= J ? P[J] : P[q] + (P[q + 1] - P[q]) * (x - q); }
      var xe = X(I), ye = Y(caso.entrada);

      // grade + rótulos de preço
      var defs = el("defs", null, svg);
      var g = el("linearGradient", { id: u + "g", x1: 0, y1: 0, x2: 0, y2: 1 }, defs);
      el("stop", { offset: "0%", "stop-color": C.azul, "stop-opacity": ".26" }, g);
      el("stop", { offset: "100%", "stop-color": C.azul, "stop-opacity": "0" }, g);
      [0.15, 0.5, 0.85].forEach(function (f) {
        var v = max - (max - min) * ((f * ch) / ch), y = padT + f * ch;
        el("line", { x1: padE, x2: W - padD, y1: y, y2: y, stroke: C.grade, "stroke-width": 1, "stroke-dasharray": "2 5" }, svg);
        var t = el("text", { x: padE + 1, y: y - 3, fill: C.fraco, "font-size": 10.5, "fill-opacity": ".8" }, svg);
        t.textContent = simbolo(o.moeda) + preco(v);
      });

      // faixa da operação (atrás do preço): da entrada até a ponta, no tempo e na altura
      var eFaixa = fim ? J : e, xf = X(eFaixa), yf = Y(precoEm(eFaixa));
      if (xf - xe > 0.5 && !(xf < 0 || xe > W)) {
        var fx0 = Math.max(xe, 0), fx1 = Math.min(xf, W);
        el("rect", { x: fx0, y: Math.min(ye, yf), width: Math.max(0, fx1 - fx0), height: Math.max(1.5, Math.abs(yf - ye)),
          fill: cor, "fill-opacity": velas ? ".17" : ".2", stroke: cor, "stroke-opacity": ".45", "stroke-width": 1 }, svg);
      }

      if (!velas) {
        // linha do fechamento: antes da entrada (azul), durante (verde/vermelho), depois da saída (azul)
        var antes = fatia(0, I);
        if (antes.length > 1) el("path", { d: "M" + antes.join("L"), fill: "none", stroke: C.azul, "stroke-width": 2, "stroke-linejoin": "round", "stroke-linecap": "round" }, svg);
      }
      var valE = pctPonta(e);
      var corPonta = valE > 0 ? C.verde : valE < 0 ? C.vermelho : C.fraco;
      var kmax = fim ? J : Math.floor(e);
      if (!velas) {
        var durante = [];
        for (k = Math.max(I, lo); k <= Math.min(kmax, hi); k++) durante.push(X(k).toFixed(1) + "," + Y(P[k]).toFixed(1));
        if (!fim && Math.floor(e) < J && Math.floor(e) + 1 <= hi) {
          var f = e - Math.floor(e), kk = Math.floor(e);
          durante.push(X(e).toFixed(1) + "," + Y(P[kk] + (P[kk + 1] - P[kk]) * f).toFixed(1));
        }
        var corTrecho = fim ? cor : corPonta;
        var todosPts = antes.concat(durante.slice(1));
        if (fim) todosPts = todosPts.concat(fatia(J, n - 1).slice(1));
        if (todosPts.length > 1) {
          var ult = todosPts[todosPts.length - 1].split(",")[0];
          el("path", { d: "M" + todosPts.join("L") + "L" + ult + "," + (H - padB) + "L" + todosPts[0].split(",")[0] + "," + (H - padB) + "Z", fill: "url(#" + u + "g)" }, svg, true);
        }
        if (durante.length > 1) el("path", { d: "M" + durante.join("L"), fill: "none", stroke: corTrecho, "stroke-width": 2.6, "stroke-linejoin": "round", "stroke-linecap": "round" }, svg);
        if (fim) {
          var depois = fatia(J, n - 1);
          if (depois.length > 1) el("path", { d: "M" + depois.join("L"), fill: "none", stroke: C.azul, "stroke-width": 2, "stroke-linejoin": "round", "stroke-linecap": "round", "stroke-opacity": ".75" }, svg);
        }
      } else {
        // velas: até a entrada já desenhadas; depois surgem uma a uma; depois da saída só no fim
        var largura = Math.max(1.6, Math.min(step * 0.62, 16));
        for (k = lo; k <= hi; k++) {
          if (k > I && k > kmax && !(fim && k >= J)) continue;
          var c = candles[k], xc = X(k), subiu = c.c >= c.o, cc = subiu ? C.velaAlta : C.velaBaixa;
          var yo = Y(c.o), yc = Y(c.c);
          el("line", { x1: xc, x2: xc, y1: Y(c.h), y2: Y(c.l), stroke: cc, "stroke-width": 1.2, "stroke-opacity": ".9" }, svg);
          el("rect", { x: xc - largura / 2, y: Math.min(yo, yc), width: largura, height: Math.max(1.4, Math.abs(yc - yo)), fill: cc, "fill-opacity": ".92", rx: largura > 5 ? 1 : 0 }, svg);
        }
      }

      // outras vezes (discretas)
      outros.forEach(function (c) {
        if (c.j < lo - 1 || c.i > hi + 1) return;
        el("line", { x1: X(c.i), y1: Y(c.e), x2: X(c.j), y2: Y(c.s), stroke: c.ret > 0 ? C.verde : C.vermelho, "stroke-opacity": ".3", "stroke-width": 1.2, "stroke-dasharray": "2 3" }, svg);
        el("circle", { cx: X(c.i), cy: Y(c.e), r: 3, fill: C.verde, "fill-opacity": ".55", stroke: C.fundo, "stroke-width": 1 }, svg);
        el("circle", { cx: X(c.j), cy: Y(c.s), r: 3, fill: C.vermelho, "fill-opacity": ".55", stroke: C.fundo, "stroke-width": 1 }, svg);
      });

      // linha tracejada no preço de entrada
      var xTr = Math.max(xe, 0), xTr2 = Math.min(X(fim ? J : e), W);
      if (xTr2 > xTr) el("line", { x1: xTr, x2: xTr2, y1: ye, y2: ye, stroke: C.texto, "stroke-opacity": ".75", "stroke-width": 1.3, "stroke-dasharray": "5 4" }, svg);

      var caixas = [];
      function pill(cx, cy, w, h, brd, fill, yMin) {
        var x = Math.min(Math.max(cx - w / 2, 3), W - w - 3), y = Math.min(Math.max(cy - h / 2, yMin == null ? 3 : yMin), H - padB - h - 2);
        // colisão: se bater numa etiqueta já posta, desliza para o lado oposto
        for (var tent = 0; tent < 4; tent++) {
          var b = null;
          for (var q = 0; q < caixas.length; q++) { var z = caixas[q]; if (x < z.x + z.w + 4 && x + w + 4 > z.x && y < z.y + z.h + 3 && y + h + 3 > z.y) { b = z; break; } }
          if (!b) break;
          var ny = y < b.y ? b.y - h - 4 : b.y + b.h + 4;
          if (ny < (yMin == null ? 3 : yMin) || ny > H - padB - h - 2) ny = y < b.y ? b.y + b.h + 4 : b.y - h - 4;
          y = Math.min(Math.max(ny, yMin == null ? 3 : yMin), H - padB - h - 2);
        }
        el("rect", { x: x, y: y, width: w, height: h, rx: h / 2 > 14 ? 14 : h / 2, fill: fill || C.fundo, "fill-opacity": ".95", stroke: brd, "stroke-width": 1.4 }, svg);
        var bx = { x: x, y: y, w: w, h: h }; caixas.push(bx); return bx;
      }
      var xs = X(J), ys = Y(caso.saida), moeda = simbolo(o.moeda);
      var big = (ok ? "✓ " : "✗ ") + pct(resultado);
      var quando = dias + (sem ? (dias === 1 ? " semana depois" : " semanas depois") : (dias === 1 ? " pregão depois" : " pregões depois"));
      var wB = Math.max(big.length * (compacto ? 11 : 13.5) + 26, quando.length * 6.6 + 24), hB = compacto ? 42 : 52;
      if (fim) {
        // selo grande primeiro: ocupa o topo e as etiquetas desviam dele
        var bB = pill(W / 2, 8 + hB / 2, wB, hB, cor, C.fundo);
        var t1 = el("text", { x: bB.x + wB / 2, y: bB.y + (compacto ? 21 : 26), "text-anchor": "middle", fill: cor, "font-size": compacto ? 18 : 22, "font-weight": 800 }, svg);
        t1.textContent = big;
        var t2 = el("text", { x: bB.x + wB / 2, y: bB.y + (compacto ? 36 : 43), "text-anchor": "middle", fill: C.fraco, "font-size": 11.5 }, svg);
        t2.textContent = quando;
        // texto dentro da faixa (venda: o lucro vem da queda)
        if (venda && ok && xs - xe > 120 && Math.abs(ys - ye) > 20) {
          var tv = el("text", { x: (Math.max(xe, 0) + Math.min(xs, W)) / 2, y: (ye + ys) / 2 + 4, "text-anchor": "middle", fill: C.verde, "font-size": 11.5, "font-weight": 700, "fill-opacity": ".95" }, svg);
          tv.textContent = "preço caiu = lucro";
        }
      }
      // pontos de entrada (sempre) e de saída (no fim)
      if (xe > -40 && xe < W + 40) el("circle", { cx: xe, cy: ye, r: 6, fill: C.verde, stroke: C.fundo, "stroke-width": 2 }, svg);
      if (fim) {
        var yMinL = padT - 4;
        var dE = dm(caso.entradaData), dS = dm(caso.saidaData);
        var txtE = "Entrada " + dE + " · " + moeda + preco(caso.entrada), txtS = "Saída " + dS + " · " + moeda + preco(caso.saida);
        var wE = txtE.length * 6.3 + 18, wS = txtS.length * 6.3 + 18;
        if (xs > -60 && xs < W + 60) {
          pill(xs, dir > 0 ? ys - 20 : ys + 20, wS, 22, C.vermelho, null, yMinL);
          var bS = caixas[caixas.length - 1];
          var tS = el("text", { x: bS.x + wS / 2, y: bS.y + 15, "text-anchor": "middle", fill: C.vermelho, "font-size": 11.5, "font-weight": 700 }, svg);
          tS.textContent = txtS;
          el("circle", { cx: xs, cy: ys, r: 6.5, fill: C.vermelho, stroke: C.fundo, "stroke-width": 2 }, svg);
        }
        if (xe > -60 && xe < W + 60) {
          pill(xe, dir > 0 ? ye + 20 : ye - 20, wE, 22, C.verde, null, yMinL);
          var bE = caixas[caixas.length - 1];
          var tE = el("text", { x: bE.x + wE / 2, y: bE.y + 15, "text-anchor": "middle", fill: C.verde, "font-size": 11.5, "font-weight": 700 }, svg);
          tE.textContent = txtE;
        }
      } else {
        var xt = X(e), yt = Y(precoEm(e));
        var txt = pct(Math.abs(valE) < 0.05 ? 0 : valE), wt = txt.length * 8 + 18;
        var acima = yt - 28 > padT - 14;
        var bt = pill(xt, acima ? yt - 24 : yt + 24, wt, 24, corPonta);
        var tt = el("text", { x: bt.x + wt / 2, y: bt.y + 16.5, "text-anchor": "middle", fill: corPonta, "font-size": 13.5, "font-weight": 700 }, svg);
        tt.textContent = txt;
        el("circle", { cx: xt, cy: yt, r: 5.5, fill: C.texto, stroke: corPonta, "stroke-width": 2.6 }, svg);
      }
      // datas das pontas visíveis
      var a = el("text", { x: padE, y: H - 6, fill: C.fraco, "font-size": 10.5 }, svg);
      a.textContent = fdata(datas[Math.max(0, Math.min(n - 1, Math.round(start)))]);
      var b2 = el("text", { x: W - padD, y: H - 6, fill: C.fraco, "font-size": 10.5, "text-anchor": "end" }, svg);
      b2.textContent = fdata(datas[Math.max(0, Math.min(n - 1, Math.round(start + cnt - 1)))]);
    }
    function pctPonta(e) {
      var k = Math.min(J, Math.floor(e)), f = e - k, v = P[k] + ((P[k + 1] != null && k < J ? P[k + 1] : P[k]) - P[k]) * f;
      if (e >= J) return resultado;
      return lado * (v / caso.entrada - 1) * 100;
    }
    function agenda() { if (!raf && vivo) raf = requestAnimationFrame(desenhar); }

    function quadro(t) {
      raf = 0;
      if (!vivo) return;
      var p = Math.max(0, Math.min(1, (t - t0 - DELAY) / DUR));
      prog = p;
      desenhar();
      if (p < 1) raf = requestAnimationFrame(quadro);
      else raf = 0;
    }
    function tocar() {
      if (raf) { cancelAnimationFrame(raf); raf = 0; }
      if (reduz) { prog = 1; agenda(); return; }
      prog = 0; t0 = performance.now(); raf = requestAnimationFrame(quadro);
    }

    // arrastar / roda
    var drag = null;
    function limitar(v) { return Math.max(0, Math.min(n - cnt, v)); }
    function onDown(ev) {
      ev.stopPropagation();
      if (ev.pointerType === "mouse" && ev.button !== 0) return;
      drag = { id: ev.pointerId, x: ev.clientX, s: start };
      try { host.setPointerCapture(ev.pointerId); } catch (e) {}
      host.style.cursor = "grabbing";
    }
    function onMove(ev) {
      ev.stopPropagation();
      if (!drag || ev.pointerId !== drag.id || !W) return;
      var dx = ev.clientX - drag.x;
      if (!arrastou && Math.abs(dx) > 3) { arrastou = true; esconderDica(); }
      start = limitar(drag.s - dx / ((W - 16) / (cnt - 1)));
      if (!raf) desenhar();
    }
    function onUp(ev) {
      ev.stopPropagation();
      if (drag && ev.pointerId === drag.id) { try { host.releasePointerCapture(ev.pointerId); } catch (e) {} }
      drag = null; host.style.cursor = "grab";
    }
    function onWheel(ev) {
      var d = Math.abs(ev.deltaX) > Math.abs(ev.deltaY) ? ev.deltaX : ev.deltaY;
      if (!d) return;
      ev.preventDefault(); ev.stopPropagation();
      if (!arrastou) { arrastou = true; esconderDica(); }
      start = limitar(start + d / ((W - 16) / (cnt - 1)) * (ev.deltaMode === 1 ? 16 : 1));
      if (!raf) desenhar();
    }
    ["pointerdown", "pointermove", "pointerup", "pointercancel"].forEach(function (nome, q) {
      host.addEventListener(nome, [onDown, onMove, onUp, onUp][q]);
    });
    host.addEventListener("wheel", onWheel, { passive: false });

    var primeiro = true;
    var parar = observar(host, function (m) {
      W = m.w; H = Math.max(m.h, 150);
      if (primeiro) {
        primeiro = false; tocar();
        if (dica) { dicaTimer = setTimeout(function () { if (dica) dica.style.opacity = "1"; }, DELAY + 200);
          setTimeout(esconderDica, DELAY + 5200); }
      } else agenda();
    });
    return Promise.resolve({
      repetir: function () { start = startPadrao(); tocar(); },
      destruir: function () {
        vivo = false; parar(); if (raf) cancelAnimationFrame(raf); clearTimeout(dicaTimer);
        ["pointerdown", "pointermove", "pointerup", "pointercancel"].forEach(function (nome, q) {
          host.removeEventListener(nome, [onDown, onMove, onUp, onUp][q]);
        });
        host.removeEventListener("wheel", onWheel);
        limpar(host); host.removeAttribute("role"); host.removeAttribute("aria-label");
        host.style.touchAction = ""; host.style.cursor = "";
      }
    });
  }

  /* ---------- mini ---------- */
  function mini(host, o) {
    var cs = ((o && o.candles) || []).slice(-60);
    host.setAttribute("role", "img");
    var sobe = cs.length > 1 && cs[cs.length - 1].c >= cs[0].c;
    host.setAttribute("aria-label", cs.length > 1 ? "Preço nos últimos pregões: " + (sobe ? "em alta" : "em queda") : "Sem dados");
    var u = "vm" + (++uid);
    function desenhar(m) {
      limpar(host);
      if (cs.length < 2) return;
      var W = m.w, H = Math.max(m.h, 16), p = 3;
      var svg = el("svg", { viewBox: "0 0 " + W + " " + H, width: "100%", height: "100%", "aria-hidden": "true" });
      svg.style.display = "block";
      var min = Infinity, max = -Infinity;
      cs.forEach(function (c) { min = Math.min(min, c.c); max = Math.max(max, c.c); });
      if (max === min) { max += 1; min -= 1; }
      var cor = sobe ? C.verde : C.vermelho, n = cs.length;
      function X(i) { return p + (i / (n - 1)) * (W - 2 * p); }
      function Y(v) { return p + (1 - (v - min) / (max - min)) * (H - 2 * p); }
      var d = "M" + cs.map(function (c, i) { return X(i).toFixed(1) + "," + Y(c.c).toFixed(1); }).join("L");
      var defs = el("defs", null, svg);
      var g = el("linearGradient", { id: u, x1: 0, y1: 0, x2: 0, y2: 1 }, defs);
      el("stop", { offset: "0%", "stop-color": cor, "stop-opacity": ".28" }, g);
      el("stop", { offset: "100%", "stop-color": cor, "stop-opacity": "0" }, g);
      el("path", { d: d + "L" + X(n - 1) + "," + H + "L" + X(0) + "," + H + "Z", fill: "url(#" + u + ")" }, svg);
      el("path", { d: d, fill: "none", stroke: cor, "stroke-width": 1.6, "stroke-linejoin": "round", "stroke-linecap": "round" }, svg);
      el("circle", { cx: X(n - 1), cy: Y(cs[n - 1].c), r: 2.4, fill: cor }, svg);
      host.appendChild(svg);
    }
    var parar = observar(host, desenhar);
    return { destruir: function () { parar(); limpar(host); host.removeAttribute("role"); host.removeAttribute("aria-label"); } };
  }

  window.V2Graficos = { linha: linha, velas: velas, barras: barras, replay: replay, mini: mini };
})();
