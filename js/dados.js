// Camada de dados: Supabase (padrão) ou "modo local" (só neste aparelho),
// usado quando config.js ainda não tem as chaves do Supabase.
import { CONFIG_PADRAO } from './regras.js';

const cfgSite = window.CONFIG_SITE || {};
export const modoLocal = !cfgSite.supabaseUrl || !cfgSite.supabaseAnonKey;

let sb = null;
if (!modoLocal) {
  sb = window.supabase.createClient(cfgSite.supabaseUrl, cfgSite.supabaseAnonKey, {
    // lock simples: o lock padrão (navigator.locks) às vezes trava no iPhone quando o app
    // instalado na Tela de Início volta do segundo plano, e o login fica "parado" sem erro.
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, lock: async (_n, _t, fn) => fn() },
  });
}

const TABELAS = ['lancamentos', 'despesas', 'fechamentos'];
const uid = () => (crypto.randomUUID ? crypto.randomUUID() : String(Date.now()) + Math.random().toString(16).slice(2));

// ---------- modo local ----------
const CHAVE = 'horas-lenita-v1';
function lerLocal() {
  try {
    const d = JSON.parse(localStorage.getItem(CHAVE) || '{}');
    for (const t of TABELAS) d[t] = d[t] || [];
    d.configuracao = d.configuracao || {};
    return d;
  } catch { return { lancamentos: [], despesas: [], fechamentos: [], configuracao: {} }; }
}
function gravarLocal(d) { try { localStorage.setItem(CHAVE, JSON.stringify(d)); } catch { /* sem espaço */ } }

function mesclaConfig(salva) {
  const c = { ...CONFIG_PADRAO, ...(salva || {}) };
  c.contratada = { ...CONFIG_PADRAO.contratada, ...(salva?.contratada || {}) };
  c.contratante = { ...CONFIG_PADRAO.contratante, ...(salva?.contratante || {}) };
  c.nfse = { ...CONFIG_PADRAO.nfse, ...Object.fromEntries(Object.entries(salva?.nfse || {}).filter(([k, v]) => v !== '' || k === 'descricaoModelo')) };
  return c;
}

// ---------- autenticação ----------
// Nenhuma chamada fica esperando para sempre: depois do prazo vira erro visível.
export function comPrazo(promessa, ms = 15000, msg = 'O servidor demorou para responder. Verifique a internet e tente de novo.') {
  let t; const prazo = new Promise((_, erro) => { t = setTimeout(() => erro(new Error(msg)), ms); });
  return Promise.race([promessa, prazo]).finally(() => clearTimeout(t));
}
export async function usuarioAtual() {
  if (modoLocal) return { email: 'modo local' };
  const { data } = await comPrazo(sb.auth.getSession());
  return data.session?.user || null;
}
export async function entrar(email, senha) {
  const { error } = await comPrazo(sb.auth.signInWithPassword({ email, password: senha }));
  if (error) throw traduzErro(error);
}
export async function sair() { if (sb) await sb.auth.signOut(); }
export async function recuperarSenha(email) {
  const { error } = await sb.auth.resetPasswordForEmail(email, { redirectTo: location.origin + location.pathname });
  if (error) throw traduzErro(error);
}
export async function trocarSenha(nova) {
  const { error } = await sb.auth.updateUser({ password: nova });
  if (error) throw traduzErro(error);
}
export function aoMudarSessao(fn) {
  if (sb) sb.auth.onAuthStateChange((evento, sessao) => fn(evento, sessao));
}
function traduzErro(e) {
  const m = String(e.message || e);
  if (/Invalid login/i.test(m)) return new Error('E-mail ou senha incorretos.');
  if (/Email not confirmed/i.test(m)) return new Error('E-mail ainda não confirmado.');
  if (/rate limit/i.test(m)) return new Error('Muitas tentativas. Aguarde alguns minutos.');
  if (/Failed to fetch|NetworkError/i.test(m)) return new Error('Sem conexão com a internet.');
  if (/row-level security|permission denied/i.test(m)) return new Error('Seu usuário não tem permissão (não está na lista de membros).');
  return new Error(m);
}

// ---------- leitura ----------
export async function carregarTudo() {
  if (modoLocal) {
    const d = lerLocal();
    return { lancamentos: d.lancamentos, despesas: d.despesas, fechamentos: d.fechamentos, config: mesclaConfig(d.configuracao) };
  }
  const [l, d, f, c] = await comPrazo(Promise.all([
    sb.from('lancamentos').select('*').order('data').order('entrada'),
    sb.from('despesas').select('*').order('data'),
    sb.from('fechamentos').select('*').order('inicio'),
    sb.from('configuracao').select('dados').eq('id', 1).maybeSingle(),
  ]));
  for (const r of [l, d, f, c]) if (r.error) throw traduzErro(r.error);
  const limpa = (x) => ({ ...x, entrada: x.entrada?.slice(0, 5), saida: x.saida?.slice(0, 5) || null,
    intervalo_inicio: x.intervalo_inicio?.slice(0, 5) || null, intervalo_fim: x.intervalo_fim?.slice(0, 5) || null });
  return { lancamentos: l.data.map(limpa), despesas: d.data, fechamentos: f.data, config: mesclaConfig(c.data?.dados) };
}

// ---------- gravação ----------
export async function salvar(tabela, registro) {
  const agora = new Date().toISOString();
  if (modoLocal) {
    const d = lerLocal();
    const lista = d[tabela];
    if (registro.id) {
      const i = lista.findIndex((x) => x.id === registro.id);
      const novo = { ...lista[i], ...registro, atualizado_em: agora };
      if (i >= 0) lista[i] = novo; else lista.push(novo);
      gravarLocal(d); return novo;
    }
    const novo = { ...registro, id: uid(), criado_em: agora, criado_por: 'modo local' };
    lista.push(novo); gravarLocal(d); return novo;
  }
  const r = { ...registro };
  if (r.id) {
    r.atualizado_em = agora;
    const { data, error } = await sb.from(tabela).update(r).eq('id', r.id).select().single();
    if (error) throw traduzErro(error);
    return data;
  }
  delete r.id;
  const { data, error } = await sb.from(tabela).insert(r).select().single();
  if (error) throw traduzErro(error);
  return data;
}

export async function salvarVarios(tabela, registros) {
  if (!registros.length) return;
  if (modoLocal) { for (const r of registros) await salvar(tabela, r); return; }
  const { error } = await sb.from(tabela).insert(registros);
  if (error) throw traduzErro(error);
}

export async function excluir(tabela, id) {
  if (modoLocal) {
    const d = lerLocal(); d[tabela] = d[tabela].filter((x) => x.id !== id); gravarLocal(d); return;
  }
  const { error } = await sb.from(tabela).delete().eq('id', id);
  if (error) throw traduzErro(error);
}

export async function salvarConfig(cfg) {
  if (modoLocal) { const d = lerLocal(); d.configuracao = cfg; gravarLocal(d); return; }
  const { error } = await sb.from('configuracao').upsert({ id: 1, dados: cfg, atualizado_em: new Date().toISOString() });
  if (error) throw traduzErro(error);
}
