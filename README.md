# Leve Fisioterapia

Sistema para clínica: pacientes, fisioterapeutas, serviços, matrículas, documentos, finanças e acessos da equipe.

| Parte | Onde fica | Pasta |
|---|---|---|
| Site | Vercel | `public/` |
| Regras e permissões | Supabase, função `api` | `servidor/` |
| Tabelas e pasta de fotos | Supabase, São Paulo | `supabase/migrations/` |

| Página | Endereço | Arquivo |
|---|---|---|
| Página inicial | `/` | `public/index.html` |
| Entrar, criar conta e o sistema | `/entrar` | `public/entrar.html` |
| Demonstração, com dados fictícios | `/demo` | o mesmo sistema, sem servidor |

O navegador fala com o login do Supabase e com a função `api`. Ele nunca lê as tabelas diretamente.

## Usar no computador

Precisa do Node 22 ou mais novo.

    npm ci
    npm run build:demo && npm start   # demonstração, sem servidor: http://localhost:3000
    npm test                          # regras, servidor em um Postgres local e cabeçalhos
    npx playwright install chromium
    npm run test:navegador            # telas, na demonstração e ligadas ao servidor
    npm run build                     # gera dist/, ligada ao Supabase

- Nome da clínica e tempo da sessão: `public/config.js`.
- Endereço do Supabase e chave pública: `public/conexao.js`.
- Campos dos cadastros: `public/cadastros.js`. Uma mudança aqui pede também uma coluna nova no banco e publicar a função de novo.
- Agenda: contas em `public/agenda.js`, tela em `public/agenda-tela.js`. Uma mudança no primeiro pede também publicar a função de novo.
- Relatórios: contas em `public/relatorios.js`, gráficos em `public/graficos.js`. Uma mudança no primeiro pede também publicar a função de novo.
- Regras de negócio: [REGRAS.md](REGRAS.md). Segurança: [SEGURANCA.md](SEGURANCA.md).

## Publicar

**Site:** o Vercel publica sozinho a cada envio para a `main`. As configurações estão em `vercel.json` e não há variáveis para preencher.

**Função:** não é publicada pelo Vercel. Depois de mudar `servidor/`, `public/cadastros.js`, `public/financas.js` ou `public/planos.js`, publique a função `api` no Supabase com `servidor/supabase.js` como entrada e a verificação de JWT desligada, porque a própria função confere a sessão.
