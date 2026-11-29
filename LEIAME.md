# Horas · Chef Lenita

Site (PWA) para lançar as horas de trabalho da Chef Lenita pelo iPhone ou computador e, no fim de cada período, gerar o relatório em PDF, o e-mail para a contratante e os dados da NFS-e (emitida à parte no Emissor Nacional do MEI).

- Endereço: https://horas.ynfra.pro
- Hospedagem: GitHub Pages (gratuito). Dados: Supabase (gratuito), com login só para André e Lenita.
- Não depende do Claude para funcionar.

## Como funciona o cálculo (contrato de 27/10/2026)

- Horas do dia = (saída − entrada) − intervalo.
- Nota mensal = mínimo de 120 h × R$ 58,34 = R$ 7.000,80 (Cláusula 4).
- Horas extras apuradas por trimestre (Cláusula 6): o que passar do limite do trimestre (360 h, ajustável) entra na nota do mês que fecha o trimestre.
- 1º período: 27/10 a 30/11/2026. 1º trimestre: 27/10/2026 a 31/01/2027 (ajustáveis em Ajustes).
- NFS-e no 1º dia útil do mês seguinte; pagamento até o 5º dia útil (feriados nacionais considerados).

## Estrutura

- `index.html`, `styles.css`, `js/` – o site (JavaScript puro, sem etapa de build).
- `js/regras.js` – regras do contrato (testes em `tests/regras.test.mjs`, rodar com `node tests/regras.test.mjs`).
- `config.js` – URL e chave pública (anon) do Supabase. Vazio = modo local (dados só no aparelho).
- `banco/schema.sql` – tabelas e regras de segurança.
- `vendor/` – bibliotecas (supabase-js, jsPDF, SheetJS) copiadas para o site não depender de CDN.

Dados pessoais (CPF, CNPJ, endereços) não ficam no código: são salvos no banco, na tela Ajustes.

## Configuração (uma vez)

1. **Supabase**: criar projeto gratuito → SQL Editor → rodar `banco/schema.sql` e depois o `dados-iniciais.sql` (fornecido à parte, com os dados pessoais).
2. **Usuários**: Authentication → Users → Add user (e-mail + senha, marcar “Auto Confirm”) para André e Lenita. Em Authentication → Sign In / Providers, desligar “Allow new users to sign up”. Em Authentication → URL Configuration, colocar `https://horas.ynfra.pro` como Site URL.
3. **config.js**: colar Project URL e anon public key (Project Settings → API).
4. **GitHub Pages**: Settings → Pages → Deploy from branch `main` / root. Custom domain: `horas.ynfra.pro`, marcar “Enforce HTTPS”.
5. **DNS** (ynfra.pro): registro `CNAME` com nome `horas` apontando para `openhaa.github.io`.

## Instalar no iPhone

Abrir https://horas.ynfra.pro no Safari → Compartilhar → “Adicionar à Tela de Início”.
