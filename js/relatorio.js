// Relatório em PDF, modelos de e-mail/WhatsApp e dados para a NFS-e.
import { minParaHHMM, minutosDoLancamento, dataBR, dataCurta, diaSemana, moeda, diaUtilDoMesSeguinte, porExtenso, minParaDecimal } from './regras.js';

const primeiroNome = (n) => (n || '').trim().split(/\s+/)[0] || '';
const numeroBR = (v) => Number(v).toFixed(2).replace('.', ',');

export function datasPagamento(f) {
  return {
    emissaoNota: diaUtilDoMesSeguinte(f.periodo.fim, 1),
    vencimento: diaUtilDoMesSeguinte(f.periodo.fim, 5),
  };
}

function linhasResumo(f, reembolsos) {
  const linhas = [
    `• Horas trabalhadas no período: ${minParaHHMM(f.minPeriodo)} em ${f.dias} ${f.dias === 1 ? 'dia' : 'dias'}`,
    `• Remuneração mínima mensal (${f.horasMinimas} h × ${moeda(f.valorHora)}): ${moeda(f.valorMinimo)}`,
  ];
  if (f.fechaTrimestre) {
    linhas.push(`• Fechamento do ${f.trimestre.numero}º trimestre (${dataBR(f.trimestre.inicio)} a ${dataBR(f.trimestre.fim)}): ${minParaHHMM(f.minTrimestre)} trabalhadas, limite de ${f.limiteTrimestreHoras} h`);
    linhas.push(`• Horas excedentes do trimestre: ${minParaHHMM(f.minExcedente)} = ${moeda(f.valorExcedente)}`);
  } else {
    linhas.push(`• Acumulado do ${f.trimestre.numero}º trimestre (${dataBR(f.trimestre.inicio)} a ${dataBR(f.trimestre.fim)}): ${minParaHHMM(f.minTrimestre)} de ${f.limiteTrimestreHoras} h`);
  }
  linhas.push(`• Valor da NFS-e: ${moeda(f.valorNota)}`);
  const totalReemb = reembolsos.reduce((t, r) => t + Number(r.valor || 0), 0);
  if (totalReemb > 0) linhas.push(`• Reembolsos (Cláusulas 10 e 13), à parte da nota, com comprovantes: ${moeda(totalReemb)}`);
  return linhas;
}

export function modeloEmail(f, cfg, reembolsos, numeroNota) {
  const { vencimento } = datasPagamento(f);
  const nome = primeiroNome(cfg.contratante.nome);
  const assunto = `Relatório de horas e NFS-e – ${f.periodo.nome} – Chef Lenita Nogueira`;
  const nota = numeroNota ? `a NFS-e nº ${numeroNota}` : 'a NFS-e correspondente';
  const corpo = [
    `Olá${nome ? ', ' + nome : ''}, tudo bem?`,
    '',
    `Segue em anexo o relatório de horas trabalhadas referente ao período de ${dataBR(f.periodo.inicio)} a ${dataBR(f.periodo.fim)} (${f.periodo.nome}), junto com ${nota}.`,
    '',
    'Resumo:',
    ...linhasResumo(f, reembolsos),
    '',
    `Pagamento até ${dataBR(vencimento)} (5º dia útil), via PIX na chave CPF ${cfg.contratada.pix || cfg.contratada.cpf || '(chave PIX)'}.`,
    '',
    'Qualquer dúvida, fico à disposição.',
    '',
    'Obrigada!',
    'Lenita Nogueira',
    `Chef de Cozinha${cfg.contratada.cnpj ? ' – CNPJ ' + cfg.contratada.cnpj : ''}`,
  ].join('\n');
  return { para: cfg.contratante.email, assunto, corpo };
}

export function modeloWhatsApp(f, cfg, numeroNota) {
  const { vencimento } = datasPagamento(f);
  const nome = primeiroNome(cfg.contratante.nome);
  return [
    `Olá${nome ? ', ' + nome : ''}! Enviei para o seu e-mail o relatório de horas de ${f.periodo.nome} (${dataBR(f.periodo.inicio)} a ${dataBR(f.periodo.fim)}) e a NFS-e${numeroNota ? ' nº ' + numeroNota : ''}.`,
    `Horas no período: ${minParaHHMM(f.minPeriodo)}. Valor da nota: ${moeda(f.valorNota)}.`,
    `Pagamento até ${dataBR(vencimento)} via PIX (chave CPF ${cfg.contratada.pix || cfg.contratada.cpf || ''}). Obrigada!`,
  ].join('\n');
}

export function dadosNfse(f, cfg) {
  const { emissaoNota } = datasPagamento(f);
  const partes = [
    'Prestação de serviços de Chef de Cozinha (planejamento de cardápios, compras, organização da cozinha e preparo de refeições), conforme contrato de prestação de serviços de 27/10/2026.',
    `Período: ${dataBR(f.periodo.inicio)} a ${dataBR(f.periodo.fim)}. Horas trabalhadas no período: ${minParaHHMM(f.minPeriodo)}.`,
    `Remuneração mínima mensal: ${f.horasMinimas} h x ${moeda(f.valorHora)} = ${moeda(f.valorMinimo)}.`,
  ];
  if (f.fechaTrimestre && f.minExcedente > 0) {
    partes.push(`Horas excedentes do ${f.trimestre.numero}º trimestre (${dataBR(f.trimestre.inicio)} a ${dataBR(f.trimestre.fim)}): ${minParaHHMM(f.minExcedente)} x ${moeda(f.valorHora)} = ${moeda(f.valorExcedente)}.`);
  }
  partes.push('Relatório de horas em anexo.');
  const descricao = cfg.nfse.descricaoModelo
    ? cfg.nfse.descricaoModelo
      .replaceAll('{inicio}', dataBR(f.periodo.inicio)).replaceAll('{fim}', dataBR(f.periodo.fim))
      .replaceAll('{horas}', minParaHHMM(f.minPeriodo)).replaceAll('{valor}', moeda(f.valorNota))
    : partes.join(' ');
  const c = cfg.contratante;
  return {
    emissaoNota,
    campos: [
      ['Data de competência', dataBR(f.periodo.fim)],
      ['Prestador (CNPJ MEI)', cfg.contratada.cnpj],
      ['Tomador – CPF', c.cpf],
      ['Tomador – nome', c.nome],
      ['Tomador – CEP', c.cep],
      ['Tomador – endereço', c.endereco],
      ['Tomador – telefone', c.whatsapp ? c.whatsapp.replace(/^55(\d{2})(\d{4,5})(\d{4})$/, '($1) $2-$3') : ''],
      ['Tomador – e-mail', c.email],
      ['Município da prestação', c.municipio || 'Itu/SP'],
      ['CNAE da atividade (Cláusula 24)', cfg.nfse.cnae || '56.20-1-01'],
      ['Código de tributação nacional', cfg.nfse.codigoTributacao || '17.11.02'],
      ['Item da NBS', cfg.nfse.nbs || '1.0301.39.00 (103013900)'],
      ['Descrição do serviço', descricao],
      ['Informações complementares', `Relatório de horas do período ${dataBR(f.periodo.inicio)} a ${dataBR(f.periodo.fim)} enviado em anexo ao e-mail. Pagamento via PIX, chave CPF ${cfg.contratada.pix || cfg.contratada.cpf || ''}, até ${dataBR(diaUtilDoMesSeguinte(f.periodo.fim, 5))}.`],
      ['Valor do serviço', numeroBR(f.valorNota)],
      ['Valor por extenso', porExtenso(f.valorNota)],
    ],
  };
}

export const PASSOS_NFSE = [
  'Abra <b>nfse.gov.br/EmissorNacional</b> e entre com a conta gov.br da Lenita (a mesma do MEI).',
  'Toque em <b>Emitir NFS-e</b> (emissão completa).',
  '<b>Pessoas – Informações gerais:</b> em “Preencher as informações IBS/CBS?” marque <b>Não</b> (MEI/Simples Nacional é dispensado em 2026). Data de competência: a indicada abaixo. Deixe “Informar série e número da DPS” desmarcado.',
  '<b>Pessoas – Emitente:</b> “Você irá emitir esta NFS-e como” <b>Prestador/Fornecedor</b>; Município <b>Itu/SP</b>.',
  '<b>Pessoas – Compras governamentais:</b> <b>Não</b>.',
  '<b>Pessoas – Tomador:</b> <b>Brasil</b>. Cole o CPF e toque na lupa (o nome costuma vir sozinho; se não vier, cole). <b>Indicador Municipal</b> em branco (pessoa física). Cole telefone e e-mail. Marque <b>Informar endereço</b> e preencha CEP e endereço. Intermediário: não informar. Toque em <b>Avançar</b>.',
  '<b>Serviço:</b> local da prestação <b>Brasil</b>, município <b>Itu/SP</b>. Em <b>Código de Tributação Nacional</b>, digite o código abaixo (17.11.02 – Bufê). “Imunidade, exportação ou não incidência”: <b>Não</b>. Em <b>Item da NBS</b>, digite 103013900 (fornecimento de alimentação sob contrato). Código indicador da operação: fica bloqueado quando IBS/CBS = Não (normal). Em <b>Informações complementares</b>, cole o texto abaixo; os demais campos dessa parte (responsabilidade técnica, documento de referência, pedido B2B) ficam em branco. Código de tributação municipal: em branco, se aparecer. Cole a <b>descrição do serviço</b>. Toque em <b>Avançar</b>.',
  '<b>Valores – Valores do serviço:</b> em <b>Valor da operação/serviço prestado</b> cole o valor abaixo. “Valor recebido pelo intermediário” fica bloqueado; <b>Desconto incondicionado</b> e <b>Desconto condicionado</b> em branco.',
  '<b>Valores – Tributação municipal:</b> já vem travada pelo Simples Nacional (Operação Tributável; Regime Especial “Nenhum”). Confira: exigibilidade suspensa <b>Não</b>; retenção do ISSQN <b>Não</b>; benefício municipal <b>Não</b>; dedução/redução <b>Não</b> (se perguntar). Alíquota, BC e valor do ISSQN ficam vazios.',
  '<b>Valores – Tributação federal:</b> travada pelo Simples Nacional; deixe PIS/COFINS e retenções como estão (“Selecione…”/vazio).',
  '<b>Valores – IBS/CBS:</b> deixe “Código de Situação Tributária” e “Código de Classificação Tributária” em branco (marcamos Não no IBS/CBS) e não inclua documentos.',
  '<b>Valores – Valor aproximado dos tributos:</b> marque <b>Não informar nenhum valor estimado para os Tributos (Decreto 8.264/2014)</b>. Toque em <b>Avançar</b>.',
  '<b>Emitir NFS-e:</b> confira o resumo (tomador, valor, descrição), toque em <b>Emitir</b> e baixe o PDF (DANFSe).',
  'Volte aqui, informe o número da nota e envie o e-mail com o relatório e a nota em anexo. Mande também o aviso por WhatsApp (Cláusula 7).',
];

// ---------- PDF ----------
async function imagemDataUrl(url) {
  const r = await fetch(url);
  const b = await r.blob();
  return new Promise((ok) => { const fr = new FileReader(); fr.onload = () => ok(fr.result); fr.readAsDataURL(b); });
}

export async function gerarPdf(f, cfg, reembolsos, info = {}) {
  const { jsPDF } = window.jspdf;
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  const W = 210, M = 16;
  const roxo = [64, 30, 80], lilas = [201, 169, 232], cinza = [90, 90, 100];

  try {
    const logo = await imagemDataUrl('assets/logo-roxo.png');
    doc.addImage(logo, 'PNG', M, 10, 42, 28.4);
  } catch { /* segue sem logo */ }

  doc.setTextColor(...roxo);
  doc.setFont('helvetica', 'bold'); doc.setFontSize(16);
  doc.text('Relatório de Horas Trabalhadas', W - M, 18, { align: 'right' });
  doc.setFont('helvetica', 'normal'); doc.setFontSize(11);
  doc.text(`${f.periodo.nome[0].toUpperCase() + f.periodo.nome.slice(1)} · ${dataBR(f.periodo.inicio)} a ${dataBR(f.periodo.fim)}`, W - M, 25, { align: 'right' });
  doc.setFontSize(9); doc.setTextColor(...cinza);
  const k = cfg.contratada;
  doc.text([`Contratada: ${k.nome || 'Lenita Santos Nogueira'}${k.cnpj ? ' · CNPJ ' + k.cnpj : ''}`,
    `Contratante: ${cfg.contratante.nome || ''}${cfg.contratante.cpf ? ' · CPF ' + cfg.contratante.cpf : ''}`], W - M, 31, { align: 'right' });

  doc.setDrawColor(...lilas); doc.setLineWidth(0.6); doc.line(M, 42, W - M, 42);

  // Quadro resumo
  const resumo = [
    ['Horas trabalhadas no período', `${minParaHHMM(f.minPeriodo)} (${String(minParaDecimal(f.minPeriodo)).replace('.', ',')} h) em ${f.dias} dias`],
    ['Valor da hora (Cláusula 4)', moeda(f.valorHora)],
    [`Remuneração mínima mensal (${f.horasMinimas} h)`, moeda(f.valorMinimo)],
    [`${f.trimestre.numero}º trimestre de apuração (Cláusula 6)`, `${dataBR(f.trimestre.inicio)} a ${dataBR(f.trimestre.fim)}`],
    [f.fechaTrimestre ? 'Horas no trimestre (fechado)' : 'Horas acumuladas no trimestre', `${minParaHHMM(f.minTrimestre)} de ${f.limiteTrimestreHoras} h`],
  ];
  if (f.fechaTrimestre) resumo.push(['Horas excedentes do trimestre', `${minParaHHMM(f.minExcedente)} = ${moeda(f.valorExcedente)}`]);
  resumo.push(['Valor da NFS-e', moeda(f.valorNota)]);

  doc.autoTable({
    startY: 47, margin: { left: M, right: M }, theme: 'plain',
    body: resumo, styles: { fontSize: 10, cellPadding: 1.8, textColor: [40, 30, 50] },
    columnStyles: { 0: { cellWidth: 95 }, 1: { halign: 'right', fontStyle: 'bold' } },
    didParseCell: (d) => {
      if (d.row.index === resumo.length - 1) { d.cell.styles.fillColor = [243, 236, 250]; d.cell.styles.textColor = roxo; d.cell.styles.fontStyle = 'bold'; d.cell.styles.fontSize = 11.5; }
    },
  });

  // Tabela de lançamentos
  const corpo = f.lancamentos.map((l) => {
    const temInt = l.intervalo_inicio && l.intervalo_fim && l.intervalo_inicio !== l.intervalo_fim;
    return [dataCurta(l.data) + '/' + l.data.slice(2, 4), diaSemana(l.data), l.entrada,
      temInt ? `${l.intervalo_inicio}–${l.intervalo_fim}` : '—', l.saida, minParaHHMM(minutosDoLancamento(l)),
      [l.local === 'outro' ? 'Outro endereço' : '', l.obs || ''].filter(Boolean).join(' · ')];
  });
  doc.autoTable({
    startY: doc.lastAutoTable.finalY + 7, margin: { left: M, right: M },
    head: [['Data', 'Dia', 'Entrada', 'Intervalo', 'Saída', 'Horas', 'Observação']],
    body: corpo,
    foot: [['Total', '', '', '', '', minParaHHMM(f.minPeriodo), '']],
    styles: { fontSize: 9, cellPadding: 1.6, lineColor: [225, 215, 235], lineWidth: 0.1 },
    headStyles: { fillColor: roxo, textColor: 255 },
    footStyles: { fillColor: [243, 236, 250], textColor: roxo, fontStyle: 'bold' },
    alternateRowStyles: { fillColor: [250, 247, 253] },
    columnStyles: { 0: { cellWidth: 20 }, 1: { cellWidth: 18 }, 2: { halign: 'center' }, 3: { halign: 'center', cellWidth: 26 }, 4: { halign: 'center' }, 5: { halign: 'right', fontStyle: 'bold' }, 6: { cellWidth: 50 } },
  });

  if (reembolsos.length) {
    const total = reembolsos.reduce((t, r) => t + Number(r.valor || 0), 0);
    doc.setFontSize(11); doc.setTextColor(...roxo); doc.setFont('helvetica', 'bold');
    doc.text('Reembolsos (Cláusulas 10 e 13) – pagos à parte da NFS-e, com comprovantes', M, doc.lastAutoTable.finalY + 10);
    doc.autoTable({
      startY: doc.lastAutoTable.finalY + 13, margin: { left: M, right: M },
      head: [['Data', 'Tipo', 'Descrição', 'Valor']],
      body: reembolsos.map((r) => [dataBR(r.data), r.tipo === 'insumos' ? 'Insumos' : 'Deslocamento', r.descricao || '', moeda(r.valor)]),
      foot: [['Total', '', '', moeda(total)]],
      styles: { fontSize: 9, cellPadding: 1.6 }, headStyles: { fillColor: roxo }, footStyles: { fillColor: [243, 236, 250], textColor: roxo },
      columnStyles: { 3: { halign: 'right' } },
    });
  }

  const { vencimento } = datasPagamento(f);
  let y = doc.lastAutoTable.finalY + 10;
  if (y > 260) { doc.addPage(); y = 20; }
  doc.setFont('helvetica', 'normal'); doc.setFontSize(9); doc.setTextColor(...cinza);
  doc.text(doc.splitTextToSize(
    `Horas apuradas como (saída - entrada) - intervalo. Remuneração mínima mensal garantida (Cláusula 4); horas excedentes apuradas por trimestre e pagas na nota do mês que fecha o trimestre (Cláusula 6). ` +
    `Pagamento até ${dataBR(vencimento)} (5º dia útil) via PIX na chave CPF ${k.pix || k.cpf || ''} (Cláusula 7).` +
    (info.numeroNota ? ` NFS-e nº ${info.numeroNota}.` : ''), W - 2 * M), M, y);

  const n = doc.getNumberOfPages();
  for (let i = 1; i <= n; i++) {
    doc.setPage(i); doc.setFontSize(8); doc.setTextColor(150);
    doc.text(`Chef Lenita Nogueira · gerado em ${new Date().toLocaleDateString('pt-BR')}`, M, 290);
    doc.text(`${i}/${n}`, W - M, 290, { align: 'right' });
  }
  return doc.output('blob');
}

export function nomeArquivoPdf(f) {
  return `Relatorio de Horas ${f.periodo.referencia.replace('-', '')} - Chef Lenita Nogueira.pdf`;
}
