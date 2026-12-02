// Regras de cálculo do contrato (Chef Lenita).
// Funções puras, sem acesso a tela ou banco, para poderem ser testadas.

export const CONFIG_PADRAO = {
  valorHora: 58.34,               // Cláusula 4
  horasMinimasMes: 120,           // Cláusula 4 (mínimo R$ 7.000,80)
  limiteTrimestreHoras: 360,      // Cláusula 6 (3 x 120 h) — ajustável
  inicioContrato: '2026-10-27',   // data de assinatura
  fimPrimeiroPeriodo: '2026-11-30', // outubro entra no fechamento de novembro
  fimPrimeiroTrimestre: '2027-01-31',
  reajustes: [],                  // [{ aPartirDe: 'AAAA-MM-DD', valorHora: 60.12 }] (Cláusula 5)
  contratada: { nome: '', cnpj: '', cpf: '', email: '', pix: '', endereco: '' },
  contratante: { nome: '', cpf: '', email: '', whatsapp: '', endereco: '', cep: '', municipio: 'Itu/SP' },
  localPrincipal: null,          // { lat, lng } – casa da contratante (Cláusula 9)
  raioLocalM: 300,
  nfse: { cnae: '56.20-1-01', codigoTributacao: '17.11.02', nbs: '1.0301.39.00 (103013900)', indicadorOperacao: '030102', descricaoModelo: '' }, // CNAE: Cláusula 24
};

// ---------- horas ----------
export function paraMin(hhmm) {
  if (!hhmm) return null;
  const [h, m] = String(hhmm).slice(0, 5).split(':').map(Number);
  if (Number.isNaN(h) || Number.isNaN(m)) return null;
  return h * 60 + m;
}

export function minParaHHMM(min) {
  const sinal = min < 0 ? '-' : '';
  const a = Math.abs(Math.round(min));
  return `${sinal}${Math.floor(a / 60)}h${String(a % 60).padStart(2, '0')}`;
}

export function minParaDecimal(min) {
  return Math.round((min / 60) * 100) / 100;
}

/** Minutos trabalhados num lançamento: (saída − entrada) − intervalo. */
export function minutosDoLancamento(l) {
  const e = paraMin(l.entrada);
  let s = paraMin(l.saida);
  if (e == null || s == null) return 0;
  if (s < e) s += 24 * 60; // passou da meia-noite
  let total = s - e;
  const ii = paraMin(l.intervalo_inicio);
  let fi = paraMin(l.intervalo_fim);
  if (ii != null && fi != null) {
    if (fi < ii) fi += 24 * 60;
    total -= fi - ii;
  }
  return Math.max(0, total);
}

export function somaMinutos(lancs) {
  return lancs.reduce((t, l) => t + minutosDoLancamento(l), 0);
}

// ---------- datas (sempre 'AAAA-MM-DD', sem fuso) ----------
const d2s = (d) => d.toISOString().slice(0, 10);
const s2d = (s) => new Date(s + 'T00:00:00Z');

export function somaDias(s, n) {
  const d = s2d(s); d.setUTCDate(d.getUTCDate() + n); return d2s(d);
}
export function fimDoMes(s) {
  const d = s2d(s); return d2s(new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)));
}
export function somaMeses(s, n) {
  // soma meses mantendo "fim do mês" quando a data é o último dia
  const d = s2d(s);
  const ehFim = fimDoMes(s) === s;
  const alvo = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + n, 1));
  if (ehFim) return fimDoMes(d2s(alvo));
  const ultimo = s2d(fimDoMes(d2s(alvo))).getUTCDate();
  alvo.setUTCDate(Math.min(d.getUTCDate(), ultimo));
  return d2s(alvo);
}
export function hojeLocal() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
export function agoraHHMM() {
  const d = new Date();
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}
const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const DIAS = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];
export const nomeMes = (s) => MESES[s2d(s).getUTCMonth()];
export const diaSemana = (s) => DIAS[s2d(s).getUTCDay()];
export const dataBR = (s) => (s ? `${s.slice(8, 10)}/${s.slice(5, 7)}/${s.slice(0, 4)}` : '');
export const dataCurta = (s) => `${s.slice(8, 10)}/${s.slice(5, 7)}`;

// ---------- períodos mensais ----------
/** Período mensal que contém a data. O 1º vai do início do contrato ao fim do 1º período. */
export function periodoDe(data, cfg) {
  if (data <= cfg.fimPrimeiroPeriodo) {
    return montaPeriodo(cfg.inicioContrato, cfg.fimPrimeiroPeriodo);
  }
  const inicio = data.slice(0, 8) + '01';
  return montaPeriodo(inicio, fimDoMes(inicio));
}
function montaPeriodo(inicio, fim) {
  const ref = fim.slice(0, 7);
  return { inicio, fim, referencia: ref, nome: `${nomeMes(fim)}/${fim.slice(0, 4)}` };
}
/** Todos os períodos do início do contrato até a data. */
export function periodosAte(data, cfg) {
  const lista = [];
  let p = periodoDe(cfg.inicioContrato, cfg);
  while (p.inicio <= data) {
    lista.push(p);
    p = periodoDe(somaDias(p.fim, 1), cfg);
  }
  return lista;
}

// ---------- trimestres ----------
/** Trimestre de apuração (Cláusula 6) que contém a data. */
export function trimestreDe(data, cfg) {
  let inicio = cfg.inicioContrato;
  let fim = cfg.fimPrimeiroTrimestre;
  let n = 1;
  while (data > fim) {
    inicio = somaDias(fim, 1);
    fim = somaMeses(fim, 3);
    n += 1;
  }
  return { numero: n, inicio, fim };
}

// ---------- valores ----------
export function valorHoraEm(data, cfg) {
  let v = Number(cfg.valorHora);
  for (const r of [...(cfg.reajustes || [])].sort((a, b) => a.aPartirDe.localeCompare(b.aPartirDe))) {
    if (r.aPartirDe <= data) v = Number(r.valorHora);
  }
  return v;
}
export const centavos = (v) => Math.round(v * 100) / 100;
export const moeda = (v) => (Number(v) || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

const noPeriodo = (l, ini, fim) => l.data >= ini && l.data <= fim;

/**
 * Cálculo do fechamento de um período mensal.
 * Nota mensal = mínimo contratual. No mês que fecha o trimestre soma-se
 * o excedente do trimestre: máx(0; horas do trimestre − limite) × valor hora.
 */
export function calculaFechamento(periodo, lancamentos, cfg) {
  const vh = valorHoraEm(periodo.fim, cfg);
  const lancs = lancamentos.filter((l) => noPeriodo(l, periodo.inicio, periodo.fim) && l.saida)
    .sort((a, b) => (a.data + a.entrada).localeCompare(b.data + b.entrada));
  const minPeriodo = somaMinutos(lancs);
  const valorMinimo = centavos(cfg.horasMinimasMes * vh);
  const tri = trimestreDe(periodo.fim, cfg);
  const fechaTrimestre = tri.fim === periodo.fim;
  const minTrimestre = somaMinutos(lancamentos.filter((l) => l.saida && noPeriodo(l, tri.inicio, periodo.fim)));
  const limiteMin = cfg.limiteTrimestreHoras * 60;
  const minExcedente = fechaTrimestre ? Math.max(0, minTrimestre - limiteMin) : 0;
  const valorExcedente = centavos((minExcedente / 60) * vh);
  return {
    periodo,
    valorHora: vh,
    lancamentos: lancs,
    dias: new Set(lancs.map((l) => l.data)).size,
    minPeriodo,
    valorHorasTrabalhadas: centavos((minPeriodo / 60) * vh),
    horasMinimas: cfg.horasMinimasMes,
    valorMinimo,
    trimestre: tri,
    fechaTrimestre,
    minTrimestre,
    limiteTrimestreHoras: cfg.limiteTrimestreHoras,
    minExcedente,
    valorExcedente,
    valorNota: centavos(valorMinimo + valorExcedente),
  };
}

/** Resumo do trimestre até uma data (para o painel). */
export function resumoTrimestre(data, lancamentos, cfg) {
  const tri = trimestreDe(data, cfg);
  const min = somaMinutos(lancamentos.filter((l) => l.saida && noPeriodo(l, tri.inicio, tri.fim)));
  const limiteMin = cfg.limiteTrimestreHoras * 60;
  return { ...tri, min, limiteMin, excedenteMin: Math.max(0, min - limiteMin), faltaMin: Math.max(0, limiteMin - min) };
}

// ---------- dias úteis (feriados nacionais) ----------
function pascoa(ano) {
  const a = ano % 19, b = Math.floor(ano / 100), c = ano % 100, d = Math.floor(b / 4), e = b % 4;
  const f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
  const mes = Math.floor((h + l - 7 * m + 114) / 31), dia = ((h + l - 7 * m + 114) % 31) + 1;
  return `${ano}-${String(mes).padStart(2, '0')}-${String(dia).padStart(2, '0')}`;
}
export function feriadosNacionais(ano) {
  const fixos = ['01-01', '04-21', '05-01', '09-07', '10-12', '11-02', '11-15', '11-20', '12-25'].map((md) => `${ano}-${md}`);
  return new Set([...fixos, somaDias(pascoa(ano), -2)]); // + Sexta-feira Santa
}
export function ehDiaUtil(s) {
  const dow = s2d(s).getUTCDay();
  return dow !== 0 && dow !== 6 && !feriadosNacionais(Number(s.slice(0, 4))).has(s);
}
/** n-ésimo dia útil do mês seguinte ao da data. */
export function diaUtilDoMesSeguinte(dataFim, n) {
  let d = somaDias(fimDoMes(dataFim), 1);
  let cont = 0;
  for (;;) {
    if (ehDiaUtil(d)) { cont += 1; if (cont === n) return d; }
    d = somaDias(d, 1);
  }
}

/** Valor por extenso (reais e centavos), para a descrição da nota. */
export function porExtenso(valor) {
  const u = ['', 'um', 'dois', 'três', 'quatro', 'cinco', 'seis', 'sete', 'oito', 'nove', 'dez', 'onze', 'doze', 'treze', 'quatorze', 'quinze', 'dezesseis', 'dezessete', 'dezoito', 'dezenove'];
  const dz = ['', '', 'vinte', 'trinta', 'quarenta', 'cinquenta', 'sessenta', 'setenta', 'oitenta', 'noventa'];
  const ct = ['', 'cento', 'duzentos', 'trezentos', 'quatrocentos', 'quinhentos', 'seiscentos', 'setecentos', 'oitocentos', 'novecentos'];
  const ate999 = (n) => {
    if (n === 0) return '';
    if (n === 100) return 'cem';
    const partes = [];
    if (n >= 100) partes.push(ct[Math.floor(n / 100)]);
    const r = n % 100;
    if (r >= 20) { partes.push(dz[Math.floor(r / 10)]); if (r % 10) partes.push(u[r % 10]); } else if (r) partes.push(u[r]);
    return partes.join(' e ');
  };
  const inteiro = Math.floor(valor + 1e-9);
  const cent = Math.round((valor - inteiro) * 100);
  const mil = Math.floor(inteiro / 1000), resto = inteiro % 1000;
  let txt = '';
  if (mil) txt = (mil === 1 ? 'mil' : `${ate999(mil)} mil`);
  if (resto) txt += (txt ? (resto < 100 || resto % 100 === 0 ? ' e ' : ' ') : '') + ate999(resto);
  if (inteiro) txt += inteiro === 1 ? ' real' : ' reais';
  if (cent) txt += (inteiro ? ' e ' : '') + ate999(cent) + (cent === 1 ? ' centavo' : ' centavos');
  return txt || 'zero reais';
}

/** Distância em metros entre dois pontos {lat, lng}. */
export function distanciaM(a, b) {
  if (!a || !b) return null;
  const rad = (x) => (x * Math.PI) / 180, R = 6371000;
  const dLat = rad(b.lat - a.lat), dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return Math.round(2 * R * Math.asin(Math.sqrt(h)));
}
export const distanciaTexto = (m) => (m == null ? '' : m < 1000 ? `${m} m` : `${(m / 1000).toFixed(1).replace('.', ',')} km`);
