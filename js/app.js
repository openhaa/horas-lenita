import * as R from './regras.js';
import * as D from './dados.js';
import * as P from './relatorio.js';

const $ = (s, el = document) => el.querySelector(s);
const app = $('#app');
const dlg = $('#dialogo');
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const E = { usuario: null, lancamentos: [], despesas: [], fechamentos: [], config: R.CONFIG_PADRAO, periodoSel: null };

// ---------- ícones ----------
const ic = (d) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const ICONES = {
  inicio: ic('<path d="M3 11l9-7 9 7"/><path d="M5 10v10h14V10"/><path d="M10 20v-6h4v6"/>'),
  horas: ic('<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>'),
  reembolsos: ic('<path d="M6 3h12v18l-3-2-3 2-3-2-3 2z"/><path d="M9 8h6M9 12h6"/>'),
  fechamento: ic('<path d="M7 3h7l5 5v13H7z"/><path d="M14 3v5h5"/><path d="M10 14l2 2 4-4"/>'),
  ajustes: ic('<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>'),
  mais: ic('<path d="M12 5v14M5 12h14"/>'),
  pino: ic('<path d="M12 21s-7-6.2-7-11.5A7 7 0 0 1 19 9.5C19 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/>'),
  copiar: ic('<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V5a2 2 0 0 1 2-2h10"/>'),
};
const ABAS = [['inicio', 'Início'], ['horas', 'Horas'], ['reembolsos', 'Reembolsos'], ['fechamento', 'Fechamento'], ['ajustes', 'Ajustes']];

// ---------- utilidades de tela ----------
let timerAviso;
function aviso(msg, erro = false) {
  const a = $('#aviso');
  a.textContent = msg; a.className = 'visivel' + (erro ? ' erro' : '');
  clearTimeout(timerAviso); timerAviso = setTimeout(() => { a.className = ''; }, erro ? 4500 : 2400);
}
async function tenta(fn, ok) {
  try { const r = await fn(); if (ok) aviso(ok); return r; } catch (e) { console.error(e); aviso(e.message || 'Algo deu errado.', true); throw e; }
}
function abrirDialogo(html, aoMontar) {
  dlg.innerHTML = html;
  if (!dlg.open) dlg.showModal();
  aoMontar?.(dlg);
}
const fecharDialogo = () => dlg.open && dlg.close();
dlg.addEventListener('click', (e) => { if (e.target === dlg) fecharDialogo(); });

function confirmar(titulo, texto, rotulo = 'Confirmar', perigo = false) {
  return new Promise((ok) => {
    abrirDialogo(`<h2>${esc(titulo)}</h2><p class="mudo">${texto}</p>
      <div class="acoes"><button class="btn fantasma" data-r="0">Cancelar</button><button class="btn ${perigo ? 'perigo' : 'primario'}" data-r="1">${esc(rotulo)}</button></div>`, (d) => {
      d.querySelectorAll('[data-r]').forEach((b) => b.onclick = () => { fecharDialogo(); ok(b.dataset.r === '1'); });
      d.addEventListener('close', () => ok(false), { once: true });
    });
  });
}
async function copiar(txt) {
  try { await navigator.clipboard.writeText(txt); aviso('Copiado'); } catch {
    const t = document.createElement('textarea'); t.value = txt; document.body.appendChild(t); t.select();
    document.execCommand('copy'); t.remove(); aviso('Copiado');
  }
}
const scriptsCarregados = {};
function carregaScript(src) {
  scriptsCarregados[src] ||= new Promise((ok, erro) => {
    const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = () => erro(new Error('Não foi possível carregar ' + src)); document.head.appendChild(s);
  });
  return scriptsCarregados[src];
}
async function carregaPdf() { await carregaScript('vendor/jspdf.umd.min.js'); await carregaScript('vendor/jspdf.plugin.autotable.min.js'); }

// ---------- dados ----------
async function recarregar() {
  const d = await D.carregarTudo();
  Object.assign(E, d);
}
const fechamentoDe = (ref) => E.fechamentos.find((f) => f.referencia === ref);
const periodoFechado = (data) => fechamentoDe(R.periodoDe(data, E.config).referencia);
const lancsAbertos = () => E.lancamentos.filter((l) => !l.saida);
function periodosVisiveis() {
  const hoje = R.hojeLocal();
  const ultimaData = [hoje, ...E.lancamentos.map((l) => l.data)].sort().at(-1);
  return R.periodosAte(ultimaData, E.config).reverse();
}

// ---------- casca ----------
function rotaAtual() {
  const h = location.hash.replace(/^#\/?/, '') || 'inicio';
  const [nome, arg] = h.split('/');
  return { nome, arg };
}
function casca(conteudo, rota) {
  const nav = (cls) => ABAS.map(([id, nome]) => `<a href="#${id}" class="${rota === id ? 'ativa' : ''}">${ICONES[id]}<span>${nome}</span></a>`).join('');
  return `<div class="casca">
    <nav class="lateral"><img src="assets/logo-lilas.png" alt="Chef Lenita Nogueira">${nav()}
      <div class="rodape">${esc(E.usuario?.email || '')}</div></nav>
    <main class="principal">
      <header class="topo"><img class="marca" src="assets/logo-lilas.png" alt="Chef Lenita Nogueira"><div class="usuario">${D.modoLocal ? '<span class="selo alerta">modo local</span>' : ''}</div></header>
      ${D.modoLocal ? '<div class="faixa alerta">Modo local: os dados ficam só neste aparelho até o banco online ser configurado.</div>' : ''}
      ${conteudo}
    </main>
    <nav class="abas">${nav()}</nav>
  </div>`;
}

async function render() {
  const rota = rotaAtual();
  const telas = { inicio: telaInicio, horas: telaHoras, reembolsos: telaReembolsos, fechamento: telaFechamento, ajustes: telaAjustes };
  const fn = telas[rota.nome] || telaInicio;
  app.innerHTML = casca(fn(rota.arg), rota.nome in telas ? rota.nome : 'inicio');
  ligar[rota.nome]?.(rota.arg);
}
window.addEventListener('hashchange', () => { render(); window.scrollTo(0, 0); });

// ======================================================================
// INÍCIO
// ======================================================================
function telaInicio() {
  const hoje = R.hojeLocal();
  const cfg = E.config;
  const per = R.periodoDe(hoje < cfg.inicioContrato ? cfg.inicioContrato : hoje, cfg);
  const f = R.calculaFechamento(per, E.lancamentos, cfg);
  const tri = R.resumoTrimestre(per.fim, E.lancamentos, cfg);
  const pct = Math.min(100, (tri.min / tri.limiteMin) * 100);
  const semanas = Math.max(1, Math.ceil((Date.parse(R.somaDias(hoje, 1)) - Date.parse(tri.inicio)) / 6048e5));
  const ritmo = tri.min / semanas;

  const abertos = lancsAbertos();
  const aberto = abertos.find((l) => l.data === hoje) || abertos.at(-1);
  const pendentesFechar = R.periodosAte(hoje, cfg).filter((p) => p.fim < hoje && !fechamentoDe(p.referencia));

  let estado, botoes, extras = '';
  if (!aberto) {
    estado = 'Nenhum trabalho em andamento';
    botoes = `<button class="btn primario grande" data-ponto="iniciar">Iniciar trabalho</button>`;
    extras = `<button class="btn pequeno destacado" id="esqueciEntrada">Esqueci de marcar a entrada</button>
      <button class="btn pequeno fantasma" id="diaCompleto">Lançar dia completo</button>`;
  } else if (aberto.intervalo_inicio && !aberto.intervalo_fim) {
    estado = `Em intervalo desde ${aberto.intervalo_inicio} · entrada ${aberto.entrada}`;
    botoes = `<button class="btn primario grande" data-ponto="voltar">Voltar do intervalo</button>`;
  } else {
    estado = `Trabalhando desde ${aberto.entrada}${aberto.intervalo_fim ? ` · intervalo ${aberto.intervalo_inicio}–${aberto.intervalo_fim}` : ''}`;
    botoes = `${aberto.intervalo_inicio ? '' : '<button class="btn grande" data-ponto="pausar">Iniciar intervalo</button>'}
      <button class="btn primario grande" data-ponto="encerrar">Encerrar o dia</button>`;
  }
  const outroDia = aberto && aberto.data !== hoje
    ? `<div class="faixa alerta">O lançamento de ${R.dataBR(aberto.data)} está sem horário de saída. <a href="#" data-editar="${aberto.id}">Corrigir</a></div>` : '';

  return `
    ${pendentesFechar.map((p) => `<div class="faixa info">O período de <b>${esc(p.nome)}</b> terminou. <a href="#fechamento/${p.referencia}">Fechar e gerar o relatório</a></div>`).join('')}
    <section class="cartao destaque ponto">
      <div class="fraco">${R.diaSemana(hoje)}, ${R.dataBR(hoje)}</div>
      <div class="relogio" id="relogio">${R.agoraHHMM()}</div>
      <div class="estado">${esc(estado)}</div>
      ${outroDia}
      <div class="botoes">${botoes}</div>
      ${extras ? `<div class="botoes" style="margin-top:10px">${extras}</div>` : ''}
      ${aberto ? `<p class="fraco" style="margin:12px 0 0"><a href="#" data-editar="${aberto.id}">Esqueceu algum horário? Ajustar horários</a></p>` : ''}
    </section>

    <section class="cartao">
      <div class="linha"><h2>Período de ${esc(per.nome)}</h2><a class="btn pequeno fantasma" href="#horas">Ver horas</a></div>
      <p class="fraco" style="margin:2px 0 12px">${R.dataBR(per.inicio)} a ${R.dataBR(per.fim)}</p>
      <div class="grade-3">
        <div class="metrica"><div class="rotulo">Horas</div><div class="valor">${R.minParaHHMM(f.minPeriodo)}</div><div class="sub">${f.dias} dias</div></div>
        <div class="metrica"><div class="rotulo">Nota do mês</div><div class="valor">${R.moeda(f.valorNota)}</div><div class="sub">${f.fechaTrimestre ? 'inclui excedente' : 'mínimo contratual'}</div></div>
        <div class="metrica"><div class="rotulo">Emitir NFS-e</div><div class="valor">${R.dataCurta(P.datasPagamento(f).emissaoNota)}</div><div class="sub">1º dia útil</div></div>
      </div>
    </section>

    <section class="cartao">
      <div class="linha"><h2>${tri.numero}º trimestre</h2><span class="fraco">${R.dataBR(tri.inicio)} a ${R.dataBR(tri.fim)}</span></div>
      <div class="linha" style="margin:12px 0 6px"><span class="num"><b>${R.minParaHHMM(tri.min)}</b> de ${cfg.limiteTrimestreHoras} h</span>
        <span class="selo ${tri.excedenteMin ? 'ok' : 'lilas'}">${tri.excedenteMin ? `+${R.minParaHHMM(tri.excedenteMin)} excedentes` : `faltam ${R.minParaHHMM(tri.faltaMin)}`}</span></div>
      <div class="barra"><i style="width:${pct}%"></i></div>
      <p class="fraco" style="margin:10px 0 0">Média de ${R.minParaHHMM(ritmo)} por semana (referência do contrato: 30 h). O que passar de ${cfg.limiteTrimestreHoras} h entra na nota de ${esc(R.periodoDe(tri.fim, cfg).nome)}.</p>
    </section>`;
}

const ligar = {};
ligar.inicio = () => {
  const r = $('#relogio');
  const t = setInterval(() => { if (!document.body.contains(r)) return clearInterval(t); r.textContent = R.agoraHHMM(); }, 15000);
  app.querySelectorAll('[data-ponto]').forEach((b) => b.onclick = () => ponto(b.dataset.ponto));
  const ee = $('#esqueciEntrada'); if (ee) ee.onclick = esqueciEntrada;
  const dc = $('#diaCompleto'); if (dc) dc.onclick = () => formLancamento();
  ligarEditar();
};

// ---------- localização (GPS) ----------
const EVENTOS = [['entrada', 'Entrada'], ['intervalo_inicio', 'Início do intervalo'], ['intervalo_fim', 'Fim do intervalo'], ['saida', 'Saída']];
function obterPosicao(timeout = 12000) {
  return new Promise((ok) => {
    if (!navigator.geolocation) return ok({ erro: 'GPS indisponível neste aparelho' });
    navigator.geolocation.getCurrentPosition(
      (p) => ok({ lat: +p.coords.latitude.toFixed(6), lng: +p.coords.longitude.toFixed(6), precisao: Math.round(p.coords.accuracy) }),
      (e) => ok({ erro: e.code === 1 ? 'permissão de localização negada' : e.code === 3 ? 'GPS demorou para responder' : 'sem sinal de GPS' }),
      { enableHighAccuracy: true, timeout, maximumAge: 0 });
  });
}
async function enderecoDe(lat, lng) {
  const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), 5000);
  try {
    const r = await fetch(`https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${lat}&lon=${lng}&zoom=18&accept-language=pt-BR`, { signal: ctl.signal });
    const j = await r.json(); const a = j.address || {};
    const rua = [a.road, a.house_number].filter(Boolean).join(', ');
    return [rua, a.suburb || a.neighbourhood || a.quarter, a.city || a.town || a.village || a.municipality].filter(Boolean).join(' – ') || j.display_name || null;
  } catch { return null; } finally { clearTimeout(t); }
}
async function capturarLocal() {
  const pos = await obterPosicao();
  if (pos.erro) return { erro: pos.erro, em: new Date().toISOString() };
  const loc = { ...pos, em: new Date().toISOString() };
  loc.endereco = await enderecoDe(pos.lat, pos.lng);
  if (E.config.localPrincipal) loc.distancia_m = R.distanciaM(E.config.localPrincipal, pos);
  return loc;
}
const mapaUrl = (l) => `https://maps.apple.com/?ll=${l.lat},${l.lng}&q=${encodeURIComponent('Registro de ponto')}`;
function resumoLocal(loc) {
  if (!loc) return '';
  if (loc.erro) return `sem localização (${loc.erro})`;
  const raio = E.config.raioLocalM || 300;
  const onde = loc.distancia_m == null ? (loc.endereco || `${loc.lat}, ${loc.lng}`)
    : loc.distancia_m <= raio + Math.min(loc.precisao || 0, 500) ? 'no local principal' : `a ${R.distanciaTexto(loc.distancia_m)} do local principal`;
  return onde;
}

function esqueciEntrada() {
  const hoje = R.hojeLocal();
  if (periodoFechado(hoje)) return aviso('O período de hoje já foi fechado. Reabra-o em Fechamento.', true);
  abrirDialogo(`<h2>A que horas você começou?</h2>
    <form id="fe" class="pilha">
      <p class="fraco" style="margin:0">Informe a entrada de hoje. Se teve intervalo, informe também. Depois é só tocar em “Encerrar o dia” quando terminar (ou marque abaixo se já terminou).</p>
      <label class="campo"><span>Entrada</span><input type="time" name="entrada" required></label>
      <label class="linha" style="justify-content:flex-start;gap:10px"><input type="checkbox" name="temInt" style="width:22px;min-height:22px"> <span>Já tive intervalo</span></label>
      <div class="grade-2" id="ints" hidden>
        <label class="campo"><span>Início do intervalo</span><input type="time" name="intervalo_inicio"></label>
        <label class="campo"><span>Fim do intervalo</span><input type="time" name="intervalo_fim"></label>
      </div>
      <label class="linha" style="justify-content:flex-start;gap:10px"><input type="checkbox" name="jaSaiu" style="width:22px;min-height:22px"> <span>Já terminei: encerrar agora (${R.agoraHHMM()})</span></label>
      <div class="acoes"><button type="button" class="btn fantasma" id="cancelar">Cancelar</button><button class="btn primario">Salvar</button></div>
    </form>`, (d) => {
    const fm = $('#fe', d);
    fm.temInt.onchange = () => { $('#ints', d).hidden = !fm.temInt.checked; };
    $('#cancelar', d).onclick = fecharDialogo;
    fm.onsubmit = async (e) => {
      e.preventDefault();
      const v = Object.fromEntries(new FormData(fm));
      const agora = R.agoraHHMM();
      if (R.paraMin(v.entrada) > R.paraMin(agora)) return aviso('A entrada não pode ser depois de agora.', true);
      if (v.temInt && (!v.intervalo_inicio || !v.intervalo_fim)) return aviso('Preencha início e fim do intervalo.', true);
      fecharDialogo();
      aviso('Salvando · buscando localização…');
      const loc = await capturarLocal();
      const reg = { data: hoje, entrada: v.entrada, local: 'principal', obs: 'entrada informada depois',
        intervalo_inicio: v.temInt ? v.intervalo_inicio : null, intervalo_fim: v.temInt ? v.intervalo_fim : null };
      if (v.jaSaiu) { reg.saida = agora; reg.localizacoes = { saida: loc }; }
      await tenta(async () => {
        try { await D.salvar('lancamentos', reg); } catch (er) {
          if (!/localizacoes/i.test(er.message)) throw er; delete reg.localizacoes; await D.salvar('lancamentos', reg);
        }
        await recarregar(); render();
      }, v.jaSaiu ? `Dia salvo: ${v.entrada} às ${agora}` : `Entrada às ${v.entrada} registrada. Toque em “Encerrar o dia” ao terminar.`);
    };
  });
}

async function ponto(acao) {
  const hoje = R.hojeLocal(), agora = R.agoraHHMM();
  const abertos = lancsAbertos();
  const aberto = abertos.find((l) => l.data === hoje) || abertos.at(-1);
  if (acao === 'iniciar' && periodoFechado(hoje)) return aviso('O período de hoje já foi fechado. Reabra-o em Fechamento.', true);
  const campo = { iniciar: 'entrada', pausar: 'intervalo_inicio', voltar: 'intervalo_fim', encerrar: 'saida' }[acao];
  app.querySelectorAll('[data-ponto]').forEach((b) => { b.disabled = true; });
  aviso(`${campo === 'entrada' ? 'Entrada' : campo === 'saida' ? 'Saída' : 'Intervalo'} às ${agora} · buscando localização…`);
  const loc = await capturarLocal();
  const reg = acao === 'iniciar' ? { data: hoje, entrada: agora, local: 'principal' } : { id: aberto.id, [campo]: agora };
  reg.localizacoes = { ...(aberto && acao !== 'iniciar' ? aberto.localizacoes || {} : {}), [campo]: loc };
  const raio = E.config.raioLocalM || 300;
  if (acao === 'iniciar' && loc.distancia_m != null && loc.precisao <= 200 && loc.distancia_m > raio + 500) reg.local = 'outro';
  const msgs = { iniciar: `Entrada às ${agora}`, pausar: `Intervalo às ${agora}`, voltar: `Volta às ${agora}`, encerrar: `Saída às ${agora}. Bom descanso!` };
  const sufixo = loc.erro ? ` · sem localização (${loc.erro})` : reg.local === 'outro' ? ' · fora do local principal: marcado como outro endereço' : ` · ${resumoLocal(loc)}`;
  await tenta(async () => {
    try { await D.salvar('lancamentos', reg); } catch (e) {
      if (!/localizacoes/i.test(e.message)) throw e;
      delete reg.localizacoes; await D.salvar('lancamentos', reg); // banco ainda sem a coluna nova
    }
    await recarregar(); render();
  }, msgs[acao] + sufixo);
}

// ======================================================================
// HORAS
// ======================================================================
function seletorPeriodo() {
  const lista = periodosVisiveis();
  if (!E.periodoSel || !lista.some((p) => p.referencia === E.periodoSel)) E.periodoSel = lista[0]?.referencia;
  return { lista, per: lista.find((p) => p.referencia === E.periodoSel) || lista[0],
    html: `<div class="seletor-periodo"><select id="selPeriodo" aria-label="Período">${lista.map((p) =>
      `<option value="${p.referencia}" ${p.referencia === E.periodoSel ? 'selected' : ''}>${esc(p.nome)} (${R.dataCurta(p.inicio)} a ${R.dataCurta(p.fim)})${fechamentoDe(p.referencia) ? ' · fechado' : ''}</option>`).join('')}</select></div>` };
}

function telaHoras() {
  const { per, html } = seletorPeriodo();
  const lancs = E.lancamentos.filter((l) => l.data >= per.inicio && l.data <= per.fim).sort((a, b) => (b.data + b.entrada).localeCompare(a.data + a.entrada));
  const total = R.somaMinutos(lancs.filter((l) => l.saida));
  const fechado = fechamentoDe(per.referencia);
  return `
    <div class="linha" style="margin-bottom:12px"><h1>Horas</h1>${fechado ? '<span class="selo ok">período fechado</span>' : ''}</div>
    ${html}
    <section class="cartao">
      <div class="linha"><span class="mudo">${lancs.length} lançamentos</span><span class="num" style="font-size:1.3rem;font-weight:700">${R.minParaHHMM(total)}</span></div>
    </section>
    <section class="cartao">
      ${lancs.length ? `<ul class="lista">${lancs.map(itemLanc).join('')}</ul>` : '<div class="vazio">Nenhuma hora lançada neste período.</div>'}
    </section>
    ${fechado ? '' : `<button class="fab" id="novo" aria-label="Lançar horas">${ICONES.mais}</button>`}`;
}
function itemLanc(l) {
  const temInt = l.intervalo_inicio && l.intervalo_fim && l.intervalo_inicio !== l.intervalo_fim;
  const det = [temInt ? `intervalo ${l.intervalo_inicio}–${l.intervalo_fim}` : (l.intervalo_inicio && !l.intervalo_fim ? 'em intervalo' : 'sem intervalo'),
    l.local === 'outro' ? 'outro endereço' : '', l.obs].filter(Boolean).join(' · ');
  const locE = l.localizacoes?.entrada;
  const pino = locE && !locE.erro ? `<span class="pino" title="${esc(resumoLocal(locE))}">${ICONES.pino}</span>` : '';
  return `<li class="clicavel" data-editar="${l.id}">
    <div class="dia"><b>${l.data.slice(8, 10)}</b><small>${R.diaSemana(l.data).slice(0, 3)}</small></div>
    <div class="det"><div class="h">${l.entrada} – ${l.saida || '<span class="selo alerta">em andamento</span>'}</div><div class="o">${pino}${esc(det)}</div></div>
    <div class="tot">${l.saida ? R.minParaHHMM(R.minutosDoLancamento(l)) : '—'}</div></li>`;
}
function blocoLocalizacoes(l) {
  const locs = l.localizacoes || {};
  const itens = EVENTOS.filter(([k]) => locs[k]).map(([k, nome]) => {
    const x = locs[k];
    if (x.erro) return `<li><b>${nome}</b> (${esc(l[k] || '')}): <span class="fraco">sem localização, ${esc(x.erro)}</span></li>`;
    return `<li><b>${nome}</b> (${esc(l[k] || '')}): ${esc(x.endereco || `${x.lat}, ${x.lng}`)}
      <span class="fraco">· ${esc(resumoLocal(x))} · precisão ${x.precisao} m</span> · <a href="${mapaUrl(x)}" target="_blank" rel="noopener">ver no mapa</a></li>`;
  });
  return itens.length ? `<details class="locs"><summary>${ICONES.pino} Localização registrada</summary><ul>${itens.join('')}</ul></details>` : '';
}
function ligarEditar() {
  app.querySelectorAll('[data-editar]').forEach((el) => el.onclick = (e) => {
    e.preventDefault(); formLancamento(E.lancamentos.find((l) => l.id === el.dataset.editar));
  });
}
ligar.horas = () => {
  $('#selPeriodo').onchange = (e) => { E.periodoSel = e.target.value; render(); };
  const n = $('#novo'); if (n) n.onclick = () => formLancamento();
  ligarEditar();
};

function formLancamento(l) {
  const novo = !l;
  l = l || { data: R.hojeLocal(), entrada: '', saida: '', local: 'principal' };
  const bloqueado = !novo && periodoFechado(l.data);
  const temInt = !!(l.intervalo_inicio || l.intervalo_fim);
  abrirDialogo(`
    <h2>${novo ? 'Lançar horas' : 'Editar lançamento'}</h2>
    ${bloqueado ? '<div class="faixa alerta">Este dia está num período já fechado. Para alterar, reabra o período em Fechamento.</div>' : ''}
    <form id="fl" class="pilha">
      <label class="campo"><span>Data</span><input type="date" name="data" value="${l.data}" required></label>
      <div class="grade-2">
        <label class="campo"><span>Entrada</span><input type="time" name="entrada" value="${l.entrada || ''}" required></label>
        <label class="campo"><span>Saída</span><input type="time" name="saida" value="${l.saida || ''}"></label>
      </div>
      <label class="linha" style="justify-content:flex-start;gap:10px"><input type="checkbox" name="temInt" ${temInt ? 'checked' : ''} style="width:22px;min-height:22px"> <span>Teve intervalo</span></label>
      <div class="grade-2" id="ints" ${temInt ? '' : 'hidden'}>
        <label class="campo"><span>Início do intervalo</span><input type="time" name="intervalo_inicio" value="${l.intervalo_inicio || ''}"></label>
        <label class="campo"><span>Fim do intervalo</span><input type="time" name="intervalo_fim" value="${l.intervalo_fim || ''}"></label>
      </div>
      <div class="segmento" role="radiogroup" aria-label="Local">
        <label><input type="radio" name="local" value="principal" ${l.local !== 'outro' ? 'checked' : ''}>Local principal</label>
        <label><input type="radio" name="local" value="outro" ${l.local === 'outro' ? 'checked' : ''}>Outro endereço</label>
      </div>
      <label class="campo"><span>Observação (opcional)</span><input type="text" name="obs" value="${esc(l.obs || '')}" placeholder="Ex.: jantar de aniversário"></label>
      <div class="linha"><span class="mudo">Total do dia</span><b class="num" id="totalDia">—</b></div>
      ${blocoLocalizacoes(l)}
      <div class="acoes">
        ${novo ? '' : '<button type="button" class="btn perigo fantasma esq" id="excluir">Excluir</button>'}
        <button type="button" class="btn fantasma" id="cancelar">Cancelar</button>
        <button class="btn primario" ${bloqueado ? 'disabled' : ''}>Salvar</button>
      </div>
    </form>`, (d) => {
    const fm = $('#fl', d);
    const ler = () => {
      const fd = Object.fromEntries(new FormData(fm));
      const r = { data: fd.data, entrada: fd.entrada, saida: fd.saida || null, local: fd.local, obs: fd.obs.trim() || null,
        intervalo_inicio: fd.temInt ? fd.intervalo_inicio || null : null, intervalo_fim: fd.temInt ? fd.intervalo_fim || null : null };
      if (!novo) r.id = l.id;
      return r;
    };
    const atualiza = () => { const r = ler(); $('#totalDia', d).textContent = r.entrada && r.saida ? R.minParaHHMM(R.minutosDoLancamento(r)) : '—'; };
    fm.addEventListener('input', atualiza); atualiza();
    fm.temInt.onchange = () => { $('#ints', d).hidden = !fm.temInt.checked; atualiza(); };
    $('#cancelar', d).onclick = fecharDialogo;
    fm.onsubmit = async (e) => {
      e.preventDefault();
      const r = ler();
      if (periodoFechado(r.data)) return aviso('Essa data está num período fechado. Reabra o período antes.', true);
      if (r.data < E.config.inicioContrato) return aviso(`A data é anterior ao início do contrato (${R.dataBR(E.config.inicioContrato)}).`, true);
      if (r.saida && R.paraMin(r.saida) < R.paraMin(r.entrada) &&
        !(await confirmar('Passou da meia-noite?', `A saída (${r.saida}) é menor que a entrada (${r.entrada}). Considerar que terminou no dia seguinte?`, 'Sim, salvar'))) return;
      if ((r.intervalo_inicio && !r.intervalo_fim && r.saida) || (!r.intervalo_inicio && r.intervalo_fim)) return aviso('Preencha início e fim do intervalo.', true);
      await tenta(async () => { await D.salvar('lancamentos', r); fecharDialogo(); await recarregar(); render(); }, 'Lançamento salvo');
    };
    const ex = $('#excluir', d);
    if (ex) ex.onclick = async () => {
      if (bloqueado) return aviso('Período fechado. Reabra antes de excluir.', true);
      if (!(await confirmar('Excluir lançamento?', `${R.dataBR(l.data)}, ${l.entrada} – ${l.saida || '…'}`, 'Excluir', true))) return;
      await tenta(async () => { await D.excluir('lancamentos', l.id); await recarregar(); render(); }, 'Lançamento excluído');
    };
  });
}

// ======================================================================
// REEMBOLSOS
// ======================================================================
function telaReembolsos() {
  const { per, html } = seletorPeriodo();
  const lista = E.despesas.filter((x) => x.data >= per.inicio && x.data <= per.fim).sort((a, b) => b.data.localeCompare(a.data));
  const total = lista.reduce((t, x) => t + Number(x.valor || 0), 0);
  return `
    <h1 style="margin-bottom:6px">Reembolsos</h1>
    <p class="fraco" style="margin:0 0 14px">Deslocamentos fora do local principal (Cláusula 10) e insumos pagos pela Lenita (Cláusula 13). Ficam fora da NFS-e e vão listados no relatório, com comprovantes.</p>
    ${html}
    <section class="cartao"><div class="linha"><span class="mudo">Total do período</span><b class="num" style="font-size:1.25rem">${R.moeda(total)}</b></div></section>
    <section class="cartao">${lista.length ? `<ul class="lista">${lista.map((x) => `
      <li class="clicavel" data-desp="${x.id}"><div class="dia"><b>${x.data.slice(8, 10)}</b><small>${R.nomeMes(x.data).slice(0, 3)}</small></div>
      <div class="det"><div>${esc(x.descricao || '')}</div><div class="o">${x.tipo === 'insumos' ? 'Insumos' : 'Deslocamento'}</div></div>
      <div class="tot">${R.moeda(x.valor)}</div></li>`).join('')}</ul>` : '<div class="vazio">Nenhum reembolso neste período.</div>'}</section>
    <button class="fab" id="novaDesp" aria-label="Adicionar reembolso">${ICONES.mais}</button>`;
}
ligar.reembolsos = () => {
  $('#selPeriodo').onchange = (e) => { E.periodoSel = e.target.value; render(); };
  $('#novaDesp').onclick = () => formDespesa();
  app.querySelectorAll('[data-desp]').forEach((el) => el.onclick = () => formDespesa(E.despesas.find((x) => x.id === el.dataset.desp)));
};
function formDespesa(x) {
  const novo = !x;
  x = x || { data: R.hojeLocal(), tipo: 'deslocamento', descricao: '', valor: '' };
  abrirDialogo(`<h2>${novo ? 'Novo reembolso' : 'Editar reembolso'}</h2>
    <form id="fd" class="pilha">
      <label class="campo"><span>Data</span><input type="date" name="data" value="${x.data}" required></label>
      <div class="segmento"><label><input type="radio" name="tipo" value="deslocamento" ${x.tipo !== 'insumos' ? 'checked' : ''}>Deslocamento</label>
        <label><input type="radio" name="tipo" value="insumos" ${x.tipo === 'insumos' ? 'checked' : ''}>Insumos</label></div>
      <label class="campo"><span>Descrição</span><input type="text" name="descricao" value="${esc(x.descricao)}" placeholder="Ex.: pedágio + combustível, evento em São Paulo" required></label>
      <label class="campo"><span>Valor (R$)</span><input type="text" inputmode="decimal" name="valor" value="${x.valor !== '' ? String(x.valor).replace('.', ',') : ''}" placeholder="0,00" required></label>
      <div class="acoes">${novo ? '' : '<button type="button" class="btn perigo fantasma esq" id="excluir">Excluir</button>'}
        <button type="button" class="btn fantasma" id="cancelar">Cancelar</button><button class="btn primario">Salvar</button></div>
    </form>`, (d) => {
    const fm = $('#fd', d);
    $('#cancelar', d).onclick = fecharDialogo;
    fm.onsubmit = async (e) => {
      e.preventDefault();
      const fd = Object.fromEntries(new FormData(fm));
      const valor = Number(String(fd.valor).replace(/\./g, '').replace(',', '.'));
      if (!(valor > 0)) return aviso('Informe um valor válido.', true);
      const r = { data: fd.data, tipo: fd.tipo, descricao: fd.descricao.trim(), valor: R.centavos(valor) };
      if (!novo) r.id = x.id;
      await tenta(async () => { await D.salvar('despesas', r); fecharDialogo(); await recarregar(); render(); }, 'Reembolso salvo');
    };
    const ex = $('#excluir', d);
    if (ex) ex.onclick = async () => {
      if (!(await confirmar('Excluir reembolso?', esc(x.descricao), 'Excluir', true))) return;
      await tenta(async () => { await D.excluir('despesas', x.id); await recarregar(); render(); }, 'Reembolso excluído');
    };
  });
}

// ======================================================================
// FECHAMENTO
// ======================================================================
const ETAPAS = [['fechado', 'Relatório gerado'], ['nota_emitida', 'NFS-e emitida'], ['enviado', 'Enviado'], ['pago', 'Pago']];
const nomeEtapa = (s) => (ETAPAS.find((e) => e[0] === s) || ETAPAS[0])[1];

function telaFechamento(ref) {
  if (ref) return telaFechamentoDetalhe(ref);
  const hoje = R.hojeLocal();
  const lista = periodosVisiveis();
  return `<h1 style="margin-bottom:6px">Fechamento</h1>
    <p class="fraco" style="margin:0 0 14px">No fim de cada período, feche o mês para gerar o relatório em PDF, o e-mail para a contratante e os dados da NFS-e.</p>
    <section class="cartao"><ul class="lista">${lista.map((p) => {
      const fx = fechamentoDe(p.referencia);
      const min = R.somaMinutos(E.lancamentos.filter((l) => l.saida && l.data >= p.inicio && l.data <= p.fim));
      const selo = fx ? `<span class="selo ${fx.status === 'pago' ? 'ok' : 'lilas'}">${nomeEtapa(fx.status)}</span>`
        : p.fim < hoje ? '<span class="selo alerta">pronto para fechar</span>' : '<span class="selo">em andamento</span>';
      return `<li class="clicavel" onclick="location.hash='#fechamento/${p.referencia}'">
        <div class="dia"><b>${p.fim.slice(5, 7)}</b><small>${p.fim.slice(0, 4)}</small></div>
        <div class="det"><div style="text-transform:capitalize">${esc(p.nome)}</div><div class="o">${R.dataBR(p.inicio)} a ${R.dataBR(p.fim)} · ${R.minParaHHMM(min)}</div></div>
        <div>${selo}</div></li>`;
    }).join('')}</ul></section>`;
}

function calculoDe(ref) {
  const fx = fechamentoDe(ref);
  if (fx) return { fx, f: fx.dados.calculo, reemb: fx.dados.reembolsos || [], cfg: E.config } // cálculo congelado; dados das partes e da NFS-e sempre dos Ajustes atuais;
  const per = periodosVisiveis().find((p) => p.referencia === ref) || R.periodoDe(ref + '-01', E.config);
  const f = R.calculaFechamento(per, E.lancamentos, E.config);
  const reemb = E.despesas.filter((x) => x.data >= per.inicio && x.data <= per.fim).sort((a, b) => a.data.localeCompare(b.data));
  return { fx: null, f, reemb, cfg: E.config };
}

function tabelaResumo(f, reemb) {
  const totReemb = reemb.reduce((t, x) => t + Number(x.valor || 0), 0);
  return `<table class="tabela-dados">
    <tr><td>Horas trabalhadas</td><td>${R.minParaHHMM(f.minPeriodo)} · ${f.dias} dias</td></tr>
    <tr><td>Equivalente em horas (× ${R.moeda(f.valorHora)})</td><td>${R.moeda(f.valorHorasTrabalhadas)}</td></tr>
    <tr><td>Mínimo mensal (${f.horasMinimas} h)</td><td>${R.moeda(f.valorMinimo)}</td></tr>
    <tr><td>${f.trimestre.numero}º trimestre (${R.dataCurta(f.trimestre.inicio)}/${f.trimestre.inicio.slice(2, 4)} a ${R.dataCurta(f.trimestre.fim)}/${f.trimestre.fim.slice(2, 4)})</td><td>${R.minParaHHMM(f.minTrimestre)} de ${f.limiteTrimestreHoras} h</td></tr>
    ${f.fechaTrimestre ? `<tr><td>Excedente do trimestre</td><td>${R.minParaHHMM(f.minExcedente)} = ${R.moeda(f.valorExcedente)}</td></tr>` : ''}
    ${totReemb ? `<tr><td>Reembolsos (fora da nota)</td><td>${R.moeda(totReemb)}</td></tr>` : ''}
    <tr class="total"><td>Valor da NFS-e</td><td>${R.moeda(f.valorNota)}</td></tr>
  </table>
  ${f.fechaTrimestre ? '' : `<p class="fraco" style="margin:10px 0 0">Este mês não fecha trimestre: a nota é o mínimo contratual. Horas acima de ${f.limiteTrimestreHoras} h no trimestre entram na nota de ${esc(R.periodoDe(f.trimestre.fim, E.config).nome)}.</p>`}`;
}

function telaFechamentoDetalhe(ref) {
  const { fx, f, reemb, cfg } = calculoDe(ref);
  const hoje = R.hojeLocal();
  const voltar = '<a href="#fechamento" class="btn pequeno fantasma" style="margin-bottom:8px">‹ Períodos</a>';
  if (!fx) {
    const abertos = E.lancamentos.filter((l) => !l.saida && l.data >= f.periodo.inicio && l.data <= f.periodo.fim);
    const faltaCfg = !cfg.contratada.cnpj || !cfg.contratante.cpf;
    return `${voltar}<h1 style="text-transform:capitalize;margin-bottom:4px">${esc(f.periodo.nome)}</h1>
      <p class="fraco" style="margin:0 0 14px">${R.dataBR(f.periodo.inicio)} a ${R.dataBR(f.periodo.fim)}</p>
      ${f.periodo.fim >= hoje ? `<div class="faixa alerta">O período ainda não terminou (vai até ${R.dataBR(f.periodo.fim)}). Feche só depois do último dia de trabalho.</div>` : ''}
      ${abertos.length ? `<div class="faixa alerta">${abertos.length} lançamento(s) sem horário de saída não entram na conta. <a href="#horas">Corrigir</a></div>` : ''}
      ${faltaCfg ? '<div class="faixa alerta">Faltam dados da Lenita ou da contratante para a nota. <a href="#ajustes">Preencher em Ajustes</a></div>' : ''}
      <section class="cartao"><h2>Prévia do fechamento</h2>${tabelaResumo(f, reemb)}</section>
      <section class="cartao pilha">
        <p class="mudo" style="margin:0">Ao fechar, os números ficam registrados, as horas deste período ficam travadas e você recebe o relatório em PDF, o modelo de e-mail e o passo a passo da NFS-e.</p>
        <button class="btn primario largo grande" id="fechar">Fechar período e gerar relatório</button>
        <button class="btn largo" id="previa">Ver prévia do PDF</button>
      </section>`;
  }
  const etapaIdx = ETAPAS.findIndex((e) => e[0] === fx.status);
  const nf = P.dadosNfse(f, cfg);
  const email = P.modeloEmail(f, cfg, reemb, fx.nfse_numero);
  const wpp = P.modeloWhatsApp(f, cfg, fx.nfse_numero);
  const { vencimento } = P.datasPagamento(f);
  const telWpp = String(cfg.contratante.whatsapp || '').replace(/\D/g, '');
  return `${voltar}
    <div class="linha"><h1 style="text-transform:capitalize">${esc(f.periodo.nome)}</h1><span class="selo ${fx.status === 'pago' ? 'ok' : 'lilas'}">${nomeEtapa(fx.status)}</span></div>
    <p class="fraco" style="margin:2px 0 12px">${R.dataBR(f.periodo.inicio)} a ${R.dataBR(f.periodo.fim)} · fechado em ${new Date(fx.criado_em).toLocaleDateString('pt-BR')}</p>
    <div class="etapas">${ETAPAS.map((e, i) => `<span class="selo ${i <= etapaIdx ? 'ok' : ''}">${i + 1}. ${e[1]}</span>`).join('')}</div>

    <section class="cartao destaque"><h2>Resumo</h2>${tabelaResumo(f, reemb)}</section>

    <section class="cartao pilha">
      <h2>1. Relatório em PDF</h2>
      <div class="botoes"><button class="btn primario" id="compartilhar">Compartilhar PDF</button><button class="btn" id="baixar">Baixar PDF</button></div>
      <p class="fraco" style="margin:0">Pelo iPhone, “Compartilhar” abre o menu para salvar em Arquivos, mandar por e-mail ou WhatsApp.</p>
    </section>

    <section class="cartao">
      <h2>2. Emitir a NFS-e no portal MEI</h2>
      <p class="mudo" style="margin:0 0 10px">Emitir em <b>${R.dataBR(nf.emissaoNota)}</b> (1º dia útil, Cláusula 7). <a href="https://www.nfse.gov.br/EmissorNacional" target="_blank" rel="noopener">Abrir o Emissor Nacional</a></p>
      <ol class="passos">${P.PASSOS_NFSE.map((p) => `<li>${p}</li>`).join('')}</ol>
      <hr class="sep"><h3 style="margin-bottom:4px">Dados para copiar</h3>
      ${nf.campos.map(([r, v], i) => `<div class="copiavel"><div><div class="r">${esc(r)}</div><div class="v">${esc(v || '—')}</div></div>
        ${v ? `<button class="btn pequeno" data-copiar="${i}" aria-label="Copiar ${esc(r)}">${ICONES.copiar}</button>` : ''}</div>`).join('')}
      <hr class="sep">
      <form id="fnota" class="linha" style="align-items:flex-end">
        <label class="campo" style="flex:1"><span>Número da NFS-e emitida</span><input name="numero" inputmode="numeric" value="${esc(fx.nfse_numero || '')}" placeholder="Ex.: 12"></label>
        <button class="btn primario">Salvar</button>
      </form>
    </section>

    <section class="cartao pilha">
      <h2>3. E-mail para a contratante</h2>
      <p class="fraco" style="margin:0">Anexe o PDF do relatório e o PDF da NFS-e antes de enviar.</p>
      <div class="copiavel"><div><div class="r">Para</div><div class="v">${esc(email.para || '(preencha em Ajustes)')}</div></div></div>
      <div class="copiavel"><div><div class="r">Assunto</div><div class="v">${esc(email.assunto)}</div></div><button class="btn pequeno" id="copAssunto">${ICONES.copiar}</button></div>
      <div class="texto-modelo">${esc(email.corpo)}</div>
      <div class="botoes"><button class="btn" id="copEmail">Copiar texto</button>
        <a class="btn primario" href="mailto:${encodeURIComponent(email.para || '')}?subject=${encodeURIComponent(email.assunto)}&body=${encodeURIComponent(email.corpo)}">Abrir no e-mail</a></div>
      <hr class="sep"><h3>Aviso por WhatsApp</h3>
      <div class="texto-modelo">${esc(wpp)}</div>
      <div class="botoes"><button class="btn" id="copWpp">Copiar</button>
        ${telWpp ? `<a class="btn" target="_blank" rel="noopener" href="https://wa.me/${telWpp}?text=${encodeURIComponent(wpp)}">Abrir no WhatsApp</a>` : ''}
        <button class="btn primario" data-status="enviado">Marcar como enviado</button></div>
    </section>

    <section class="cartao pilha">
      <h2>4. Pagamento</h2>
      <p class="mudo" style="margin:0">Vencimento: <b>${R.dataBR(vencimento)}</b> (5º dia útil, PIX na chave CPF). Em atraso: multa de 2% e juros de 1% ao mês pro rata die.</p>
      ${fx.pago_em ? `<p style="margin:0">Pago em <b>${R.dataBR(fx.pago_em)}</b>.</p>` : `<form id="fpago" class="linha" style="align-items:flex-end">
        <label class="campo" style="flex:1"><span>Data do pagamento</span><input type="date" name="pago_em" value="${hoje}"></label>
        <button class="btn primario">Marcar como pago</button></form>`}
    </section>

    <section class="cartao"><details><summary>Reabrir este período</summary>
      <p class="fraco">Reabrir apaga o registro deste fechamento e libera a edição das horas. Depois feche de novo para gerar um relatório atualizado.</p>
      <button class="btn perigo" id="reabrir">Reabrir período</button></details></section>`;
}

ligar.fechamento = (ref) => {
  if (!ref) return;
  const { fx, f, reemb, cfg } = calculoDe(ref);
  const pdf = async (acao) => {
    await tenta(async () => {
      await carregaPdf();
      const blob = await P.gerarPdf(f, cfg, reemb, { numeroNota: fx?.nfse_numero });
      const nome = P.nomeArquivoPdf(f);
      const arquivo = new File([blob], nome, { type: 'application/pdf' });
      if (acao === 'compartilhar' && navigator.canShare?.({ files: [arquivo] })) {
        try { await navigator.share({ files: [arquivo], title: nome }); } catch (e) { if (e.name !== 'AbortError') throw e; }
        return;
      }
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a'); a.href = url; a.download = nome;
      if (acao === 'previa') { a.removeAttribute('download'); a.target = '_blank'; }
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 60000);
    });
  };
  if (!fx) {
    $('#previa').onclick = () => pdf('previa');
    $('#fechar').onclick = async () => {
      const ok = await confirmar(`Fechar ${f.periodo.nome}?`,
        `${R.minParaHHMM(f.minPeriodo)} trabalhadas · nota de <b>${R.moeda(f.valorNota)}</b>. As horas deste período ficam travadas.`, 'Fechar período');
      if (!ok) return;
      await tenta(async () => {
        await D.salvar('fechamentos', { referencia: f.periodo.referencia, inicio: f.periodo.inicio, fim: f.periodo.fim, status: 'fechado',
          valor_nota: f.valorNota, minutos: f.minPeriodo, dados: { calculo: f, reembolsos: reemb, config: E.config } });
        await recarregar(); render(); window.scrollTo(0, 0);
      }, 'Período fechado');
    };
    return;
  }
  const nf = P.dadosNfse(f, cfg);
  const email = P.modeloEmail(f, cfg, reemb, fx.nfse_numero);
  $('#compartilhar').onclick = () => pdf('compartilhar');
  $('#baixar').onclick = () => pdf('baixar');
  app.querySelectorAll('[data-copiar]').forEach((b) => b.onclick = () => copiar(nf.campos[b.dataset.copiar][1]));
  $('#copAssunto').onclick = () => copiar(email.assunto);
  $('#copEmail').onclick = () => copiar(email.corpo);
  $('#copWpp').onclick = () => copiar(P.modeloWhatsApp(f, cfg, fx.nfse_numero));
  const atualiza = (mud, msg) => tenta(async () => { await D.salvar('fechamentos', { id: fx.id, ...mud }); await recarregar(); render(); }, msg);
  $('#fnota').onsubmit = (e) => {
    e.preventDefault(); const n = e.target.numero.value.trim(); if (!n) return aviso('Informe o número da nota.', true);
    atualiza({ nfse_numero: n, status: ['pago', 'enviado'].includes(fx.status) ? fx.status : 'nota_emitida' }, 'Número da nota salvo');
  };
  app.querySelector('[data-status="enviado"]').onclick = () => atualiza({ status: fx.status === 'pago' ? 'pago' : 'enviado' }, 'Marcado como enviado');
  const fp = $('#fpago'); if (fp) fp.onsubmit = (e) => { e.preventDefault(); atualiza({ status: 'pago', pago_em: e.target.pago_em.value }, 'Pagamento registrado'); };
  $('#reabrir').onclick = async () => {
    if (!(await confirmar('Reabrir período?', 'O registro do fechamento (incluindo número da nota e pagamento) será apagado.', 'Reabrir', true))) return;
    await tenta(async () => { await D.excluir('fechamentos', fx.id); await recarregar(); render(); }, 'Período reaberto');
  };
};

// ======================================================================
// AJUSTES
// ======================================================================
const campo = (rot, nome, val, tipo = 'text', extra = '') => `<label class="campo"><span>${rot}</span><input type="${tipo}" name="${nome}" value="${esc(val ?? '')}" ${extra}></label>`;
function telaAjustes() {
  const c = E.config, k = c.contratada, t = c.contratante;
  return `<h1 style="margin-bottom:14px">Ajustes</h1>
  <form id="fcfg">
    <section class="cartao pilha"><h2>Contrato</h2>
      <div class="grade-2">${campo('Valor da hora (R$)', 'valorHora', String(c.valorHora).replace('.', ','), 'text', 'inputmode="decimal"')}
        ${campo('Horas mínimas por mês', 'horasMinimasMes', c.horasMinimasMes, 'number')}</div>
      <div class="grade-2">${campo('Limite do trimestre (h)', 'limiteTrimestreHoras', c.limiteTrimestreHoras, 'number')}
        ${campo('Início do contrato', 'inicioContrato', c.inicioContrato, 'date')}</div>
      <div class="grade-2">${campo('Fim do 1º período', 'fimPrimeiroPeriodo', c.fimPrimeiroPeriodo, 'date')}
        ${campo('Fim do 1º trimestre', 'fimPrimeiroTrimestre', c.fimPrimeiroTrimestre, 'date')}</div>
      <p class="fraco" style="margin:0">Mínimo mensal atual: ${R.moeda(c.horasMinimasMes * c.valorHora)}. Mudanças valem para períodos ainda não fechados.</p>
      <details><summary>Reajuste anual pelo IPCA (Cláusula 5)</summary>
        <p class="fraco">Informe o novo valor da hora e a partir de quando vale (a partir do 13º mês).</p>
        <div class="grade-2">${campo('A partir de', 'reajusteData', c.reajustes?.at(-1)?.aPartirDe || '', 'date')}
          ${campo('Novo valor da hora', 'reajusteValor', c.reajustes?.at(-1)?.valorHora ? String(c.reajustes.at(-1).valorHora).replace('.', ',') : '', 'text', 'inputmode="decimal"')}</div>
      </details>
    </section>
    <section class="cartao pilha"><h2>Local principal (Cláusula 9)</h2>
      <p class="fraco" style="margin:0">Usado para saber, pelo GPS, se o registro foi feito no local principal ou em outro endereço. Para gravar, toque no botão estando na casa da contratante.</p>
      <p style="margin:0" id="lpTexto">${c.localPrincipal ? `Gravado: ${c.localPrincipal.lat}, ${c.localPrincipal.lng} · <a href="${mapaUrl(c.localPrincipal)}" target="_blank" rel="noopener">ver no mapa</a>` : '<span class="fraco">Ainda não gravado.</span>'}</p>
      <div class="grade-2">${campo('Raio do local (metros)', 'raioLocalM', c.raioLocalM || 300, 'number')}
        <div style="align-self:end"><button type="button" class="btn largo" id="usarLocal">${ICONES.pino} Usar localização atual</button></div></div>
    </section>
    <section class="cartao pilha"><h2>Lenita (prestadora)</h2>
      ${campo('Nome', 'k_nome', k.nome)}
      <div class="grade-2">${campo('CNPJ (MEI)', 'k_cnpj', k.cnpj)}${campo('CPF', 'k_cpf', k.cpf)}</div>
      <div class="grade-2">${campo('Chave PIX', 'k_pix', k.pix)}${campo('E-mail', 'k_email', k.email, 'email')}</div>
    </section>
    <section class="cartao pilha"><h2>Contratante (tomadora)</h2>
      ${campo('Nome', 't_nome', t.nome)}
      <div class="grade-2">${campo('CPF', 't_cpf', t.cpf)}${campo('CEP', 't_cep', t.cep)}</div>
      ${campo('Endereço', 't_endereco', t.endereco)}
      <div class="grade-2">${campo('E-mail', 't_email', t.email, 'email')}${campo('WhatsApp (com DDD)', 't_whatsapp', t.whatsapp, 'tel')}</div>
      ${campo('Município', 't_municipio', t.municipio)}
    </section>
    <section class="cartao pilha"><h2>NFS-e</h2>
      <div class="grade-2">${campo('CNAE', 'n_cnae', c.nfse.cnae)}
        ${campo('Código de tributação nacional', 'n_codigo', c.nfse.codigoTributacao)}</div>
      <div class="grade-2">${campo('Item da NBS', 'n_nbs', c.nfse.nbs)}${campo('Indicador da operação', 'n_ind', c.nfse.indicadorOperacao)}</div>
      <label class="campo"><span>Descrição padrão (opcional)</span><textarea name="n_desc" placeholder="Deixe vazio para usar o texto automático. Pode usar {inicio}, {fim}, {horas} e {valor}.">${esc(c.nfse.descricaoModelo)}</textarea></label>
    </section>
    <button class="btn primario largo" style="margin-bottom:14px">Salvar ajustes</button>
  </form>
  <section class="cartao pilha"><h2>Dados</h2>
    <p class="fraco" style="margin:0">Importe a planilha antiga do Excel (lançamentos repetidos são ignorados) ou baixe uma cópia de tudo.</p>
    <div class="botoes"><label class="btn">Importar planilha (.xlsx)<input type="file" id="arqXlsx" accept=".xlsx,.xls" hidden></label>
      <button class="btn" id="exportar">Baixar cópia (.xlsx)</button></div>
  </section>
  <section class="cartao pilha"><h2>Conta</h2>
    <p class="mudo" style="margin:0">${esc(E.usuario?.email || '')}</p>
    ${D.modoLocal ? '' : '<div class="botoes"><button class="btn" id="trocaSenha">Trocar senha</button><button class="btn perigo" id="sair">Sair</button></div>'}
    <p class="fraco" style="margin:0">Para instalar no iPhone: abra no Safari, toque em Compartilhar e depois em “Adicionar à Tela de Início”.</p>
  </section>`;
}
const numBR = (s) => Number(String(s).replace(/\./g, '').replace(',', '.'));
ligar.ajustes = () => {
  $('#fcfg').onsubmit = async (e) => {
    e.preventDefault();
    const v = Object.fromEntries(new FormData(e.target));
    const c = structuredClone(E.config);
    c.valorHora = numBR(v.valorHora); c.horasMinimasMes = Number(v.horasMinimasMes); c.limiteTrimestreHoras = Number(v.limiteTrimestreHoras);
    c.inicioContrato = v.inicioContrato; c.fimPrimeiroPeriodo = v.fimPrimeiroPeriodo; c.fimPrimeiroTrimestre = v.fimPrimeiroTrimestre;
    if (!(c.valorHora > 0) || !(c.horasMinimasMes > 0) || !(c.limiteTrimestreHoras > 0)) return aviso('Confira os números do contrato.', true);
    c.reajustes = (c.reajustes || []).filter((r) => r.aPartirDe !== v.reajusteData);
    if (v.reajusteData && numBR(v.reajusteValor) > 0) c.reajustes.push({ aPartirDe: v.reajusteData, valorHora: numBR(v.reajusteValor) });
    c.contratada = { ...c.contratada, nome: v.k_nome, cnpj: v.k_cnpj, cpf: v.k_cpf, pix: v.k_pix, email: v.k_email };
    c.contratante = { ...c.contratante, nome: v.t_nome, cpf: v.t_cpf, cep: v.t_cep, endereco: v.t_endereco, email: v.t_email, whatsapp: v.t_whatsapp, municipio: v.t_municipio };
    c.raioLocalM = Number(v.raioLocalM) || 300;
    c.nfse = { cnae: v.n_cnae, codigoTributacao: v.n_codigo, nbs: v.n_nbs, indicadorOperacao: v.n_ind, descricaoModelo: v.n_desc };
    await tenta(async () => { await D.salvarConfig(c); await recarregar(); render(); }, 'Ajustes salvos');
  };
  $('#usarLocal').onclick = async () => {
    aviso('Buscando localização…');
    const pos = await obterPosicao(20000);
    if (pos.erro) return aviso('Não foi possível: ' + pos.erro, true);
    if (pos.precisao > 150) aviso(`Precisão baixa (${pos.precisao} m). Se puder, tente perto de uma janela.`);
    const c = structuredClone(E.config); c.localPrincipal = { lat: pos.lat, lng: pos.lng };
    await tenta(async () => { await D.salvarConfig(c); await recarregar(); render(); }, `Local principal gravado (precisão ${pos.precisao} m)`);
  };
  $('#arqXlsx').onchange = (e) => importarPlanilha(e.target.files[0]);
  $('#exportar').onclick = exportar;
  const s = $('#sair'); if (s) s.onclick = async () => { await D.sair(); location.reload(); };
  const ts = $('#trocaSenha'); if (ts) ts.onclick = () => formNovaSenha();
};

function horaDeCelula(v) {
  if (v == null || v === '') return null;
  if (v instanceof Date) return `${String(v.getHours()).padStart(2, '0')}:${String(v.getMinutes()).padStart(2, '0')}`;
  if (typeof v === 'number') { const m = Math.round((v % 1) * 1440); return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`; }
  const m = String(v).match(/(\d{1,2}):(\d{2})/); return m ? `${m[1].padStart(2, '0')}:${m[2]}` : null;
}
function dataDeCelula(v) {
  if (v instanceof Date) return `${v.getFullYear()}-${String(v.getMonth() + 1).padStart(2, '0')}-${String(v.getDate()).padStart(2, '0')}`;
  if (typeof v === 'number') return new Date(Date.UTC(1899, 11, 30) + Math.round(v) * 864e5).toISOString().slice(0, 10);
  const m = String(v || '').match(/(\d{2})\/(\d{2})\/(\d{4})/); return m ? `${m[3]}-${m[2]}-${m[1]}` : null;
}
async function importarPlanilha(arq) {
  if (!arq) return;
  await tenta(async () => {
    await carregaScript('vendor/xlsx.full.min.js');
    const wb = window.XLSX.read(await arq.arrayBuffer(), { cellDates: true });
    const ws = wb.Sheets['Controle de Horas'] || wb.Sheets[wb.SheetNames[0]];
    const linhas = window.XLSX.utils.sheet_to_json(ws, { header: 1, raw: true });
    const iCab = linhas.findIndex((l) => l.some((c) => String(c).trim() === 'Data') && l.some((c) => /Entrada/i.test(String(c))));
    if (iCab < 0) throw new Error('Não encontrei a tabela com as colunas Data / Hora de Entrada.');
    const cab = linhas[iCab].map((c) => String(c || '').trim().toLowerCase());
    const col = (re) => cab.findIndex((c) => re.test(c));
    const cD = col(/^data/), cE = col(/entrada/), cIi = col(/in[ií]cio.*intervalo/), cIf = col(/fim.*intervalo/), cS = col(/sa[ií]da/);
    const existentes = new Set(E.lancamentos.map((l) => l.data + l.entrada));
    const novos = [];
    for (const l of linhas.slice(iCab + 1)) {
      const data = dataDeCelula(l[cD]); const entrada = horaDeCelula(l[cE]);
      if (!data || !entrada) continue;
      let ii = horaDeCelula(l[cIi]), fi = horaDeCelula(l[cIf]);
      const saida = horaDeCelula(l[cS]);
      if (ii === fi) { ii = null; fi = null; }
      if (existentes.has(data + entrada)) continue;
      existentes.add(data + entrada);
      novos.push({ data, entrada, intervalo_inicio: ii, intervalo_fim: fi, saida, local: 'principal', obs: null });
    }
    if (!novos.length) { aviso('Nada novo para importar: todos os lançamentos já existem.'); return; }
    const min = R.somaMinutos(novos);
    if (!(await confirmar('Importar planilha?', `${novos.length} lançamentos novos, ${R.minParaHHMM(min)} no total (de ${R.dataBR(novos[0].data)} a ${R.dataBR(novos.at(-1).data)}).`, 'Importar'))) return;
    await D.salvarVarios('lancamentos', novos);
    await recarregar(); render(); aviso(`${novos.length} lançamentos importados`);
  });
}
async function exportar() {
  await tenta(async () => {
    await carregaScript('vendor/xlsx.full.min.js');
    const X = window.XLSX, wb = X.utils.book_new();
    const lanc = [...E.lancamentos].sort((a, b) => (a.data + a.entrada).localeCompare(b.data + b.entrada)).map((l) => ({
      Data: R.dataBR(l.data), Entrada: l.entrada, 'Início intervalo': l.intervalo_inicio || '', 'Fim intervalo': l.intervalo_fim || '', Saída: l.saida || '',
      Horas: l.saida ? R.minParaHHMM(R.minutosDoLancamento(l)) : '', 'Horas (decimal)': l.saida ? R.minParaDecimal(R.minutosDoLancamento(l)) : '', Local: l.local === 'outro' ? 'Outro endereço' : 'Principal', Observação: l.obs || '',
      ...Object.fromEntries(EVENTOS.map(([k, nome]) => { const x = l.localizacoes?.[k]; return [`GPS ${nome.toLowerCase()}`, !x ? '' : x.erro ? x.erro : `${x.endereco || ''} (${x.lat}, ${x.lng}; ±${x.precisao} m)`]; })) }));
    X.utils.book_append_sheet(wb, X.utils.json_to_sheet(lanc), 'Lançamentos');
    X.utils.book_append_sheet(wb, X.utils.json_to_sheet(E.despesas.map((x) => ({ Data: R.dataBR(x.data), Tipo: x.tipo, Descrição: x.descricao, Valor: Number(x.valor) }))), 'Reembolsos');
    X.utils.book_append_sheet(wb, X.utils.json_to_sheet(E.fechamentos.map((f) => ({ Período: f.referencia, Início: R.dataBR(f.inicio), Fim: R.dataBR(f.fim), Horas: R.minParaHHMM(f.minutos || 0), 'Valor da nota': Number(f.valor_nota), Situação: nomeEtapa(f.status), 'Nº NFS-e': f.nfse_numero || '', 'Pago em': R.dataBR(f.pago_em) }))), 'Fechamentos');
    X.writeFile(wb, `Horas Chef Lenita - copia ${R.hojeLocal()}.xlsx`);
  });
}

// ======================================================================
// LOGIN
// ======================================================================
function telaLogin(msg = '') {
  let ultimo = ''; try { ultimo = localStorage.getItem('ultimo-email') || ''; } catch { /* ok */ }
  app.innerHTML = `<div class="login"><div class="caixa">
    <img src="assets/logo-lilas.png" alt="Chef Lenita Nogueira">
    <form id="flogin" class="cartao pilha">
      <h2>Entrar</h2>
      <div id="loginMsg">${msg ? `<div class="faixa info">${msg}</div>` : ''}</div>
      ${campo('E-mail', 'email', ultimo, 'email', 'autocomplete="username" autocapitalize="none" autocorrect="off" spellcheck="false" required')}
      ${campo('Senha', 'senha', '', 'password', 'autocomplete="current-password" required')}
      <button class="btn primario largo" id="btEntrar">Entrar</button>
      <button type="button" class="btn fantasma largo pequeno" id="esqueci">Esqueci a senha</button>
    </form></div></div>`;
  // Mensagens aparecem dentro do formulário (no iPhone o teclado escondia o aviso de baixo).
  const msgLogin = (t, erro = true) => { $('#loginMsg').innerHTML = `<div class="faixa ${erro ? 'alerta' : 'info'}">${esc(t)}</div>`; };
  $('#flogin').onsubmit = async (e) => {
    e.preventDefault();
    document.activeElement?.blur();
    const bt = $('#btEntrar'); bt.disabled = true; bt.textContent = 'Entrando…';
    const { email, senha } = Object.fromEntries(new FormData(e.target));
    try {
      await D.entrar(email.trim().toLowerCase(), senha);
      try { localStorage.setItem('ultimo-email', email.trim().toLowerCase()); } catch { /* ok */ }
      await iniciarSessao();
    } catch (er) {
      console.error(er); msgLogin(er.message || 'Não foi possível entrar.');
      bt.disabled = false; bt.textContent = 'Entrar';
    }
  };
  $('#esqueci').onclick = async () => {
    const email = $('#flogin').email.value.trim().toLowerCase();
    if (!email) return msgLogin('Digite seu e-mail primeiro.');
    try { await D.recuperarSenha(email); msgLogin('Enviamos um link para o seu e-mail. Abra-o neste aparelho.', false); } catch (er) { msgLogin(er.message); }
  };
}
function formNovaSenha() {
  abrirDialogo(`<h2>Nova senha</h2><form id="fs" class="pilha">
    ${campo('Nova senha (mínimo 8 caracteres)', 'senha', '', 'password', 'autocomplete="new-password" minlength="8" required')}
    <div class="acoes"><button type="button" class="btn fantasma" id="cancelar">Cancelar</button><button class="btn primario">Salvar</button></div></form>`, (d) => {
    $('#cancelar', d).onclick = fecharDialogo;
    $('#fs', d).onsubmit = async (e) => {
      e.preventDefault();
      await tenta(async () => { await D.trocarSenha(e.target.senha.value); fecharDialogo(); }, 'Senha alterada');
    };
  });
}

// ======================================================================
// PARTIDA
// ======================================================================
function telaErro(msg) {
  app.innerHTML = `<div class="login"><div class="caixa cartao pilha"><h2>Não foi possível carregar</h2><p class="mudo">${esc(msg)}</p>
    <button class="btn primario largo" id="denovo">Tentar de novo</button><button class="btn fantasma largo pequeno" id="relogar">Entrar com outra conta</button></div></div>`;
  $('#denovo').onclick = () => location.reload();
  $('#relogar').onclick = async () => { try { await D.sair(); } catch { /* ok */ } telaLogin(); };
}
async function iniciarSessao() {
  try { E.usuario = await D.usuarioAtual(); } catch (e) { return telaErro(e.message); }
  if (!E.usuario) return telaLogin();
  try { await recarregar(); } catch (e) {
    if (/permiss/i.test(e.message)) { await D.sair(); return telaLogin(esc(e.message)); }
    return telaErro(e.message);
  }
  render();
}

D.aoMudarSessao((evento) => {
  if (evento === 'PASSWORD_RECOVERY') setTimeout(formNovaSenha, 300);
  if (evento === 'SIGNED_OUT') telaLogin();
});
document.addEventListener('visibilitychange', async () => {
  if (document.visibilityState === 'visible' && E.usuario && !dlg.open) { try { await recarregar(); render(); } catch { /* sem rede */ } }
});
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js');
iniciarSessao();
