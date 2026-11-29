import assert from 'node:assert/strict';
import * as R from '../js/regras.js';
const cfg = { ...R.CONFIG_PADRAO };
const plan = [
  ['2026-10-29','09:50',null,null,'11:40'],
  ['2026-10-30','11:15','12:30','13:00','15:40'],
  ['2026-10-31','07:19','15:33','15:55','16:15'],
  ['2026-11-01','08:15','13:22','13:40','17:01'],
  ['2026-11-02','08:40','12:00','12:00','12:00'],
].map(([data,entrada,intervalo_inicio,intervalo_fim,saida])=>({data,entrada,intervalo_inicio,intervalo_fim,saida}));
assert.equal(R.minParaHHMM(R.somaMinutos(plan)), '26h07');
const p1 = R.periodoDe('2026-10-29', cfg);
assert.deepEqual([p1.inicio,p1.fim], ['2026-10-27','2026-11-30']);
assert.deepEqual(R.periodosAte('2027-02-10', cfg).map(p=>p.referencia), ['2026-11','2026-12','2027-01','2027-02']);
assert.deepEqual(R.trimestreDe('2027-02-01', cfg), {numero:2, inicio:'2027-02-01', fim:'2027-04-30'});
assert.deepEqual(R.trimestreDe('2027-05-15', cfg), {numero:3, inicio:'2027-05-01', fim:'2027-07-31'});
const f = R.calculaFechamento(p1, plan, cfg);
assert.equal(f.valorNota, 7000.80); assert.equal(f.fechaTrimestre, false);
// trimestre com excedente: 370h -> 10h extras
const muitos = []; for (let i=0;i<37;i++){ const d=R.somaDias('2026-11-01',i*2); muitos.push({data:d,entrada:'08:00',saida:'18:00'}); }
const jan = R.periodoDe('2027-01-15', cfg); const fj = R.calculaFechamento(jan, muitos, cfg);
assert.equal(fj.fechaTrimestre, true); assert.equal(fj.minExcedente, 600); assert.equal(fj.valorExcedente, 583.40); assert.equal(fj.valorNota, 7584.20);
assert.equal(R.minutosDoLancamento({entrada:'22:00',saida:'01:30'}), 210);
assert.equal(R.diaUtilDoMesSeguinte('2026-11-30',1), '2026-12-01');
assert.equal(R.diaUtilDoMesSeguinte('2026-11-30',5), '2026-12-07');
assert.equal(R.diaUtilDoMesSeguinte('2026-12-31',1), '2027-01-04');
assert.equal(R.porExtenso(7000.80), 'sete mil reais e oitenta centavos');
assert.equal(R.porExtenso(7584.20), 'sete mil quinhentos e oitenta e quatro reais e vinte centavos');
assert.equal(R.porExtenso(1100), 'mil e cem reais');
assert.equal(R.valorHoraEm('2027-11-01', {...cfg, reajustes:[{aPartirDe:'2027-10-27', valorHora:61}]}), 61);
console.log('ok');
