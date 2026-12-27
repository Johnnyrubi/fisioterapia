# Leve Fisioterapia

Sistema de cadastros para clínica: pacientes, fisioterapeutas, serviços, contratos, documentos, finanças e acessos da equipe.

**Esta versão é uma demonstração, sem servidor.** Os dados são fictícios e somem ao recarregar. Não cadastre pacientes reais nela.

## Usar

Precisa do Node 22 ou mais novo.

    npm ci
    npm start                 # abre em http://localhost:3000
    npm test                  # regras de cadastro, busca, sessão, API e servidor
    npx playwright install chromium
    npm run test:navegador    # telas em um navegador de verdade
    npm run build             # gera dist/, a pasta que vai para o ar

Nome da clínica e tempo da sessão ficam em `public/config.js`. Campos dos cadastros, em `public/cadastros.js`. Regras de renovação e cobrança, em `public/financas.js`.

## Colocar no ar

Publique a pasta `dist/`. O arquivo `_headers` já funciona no Netlify e no Cloudflare Pages. O GitHub Pages ignora esse arquivo, então lá o site fica sem as proteções de cabeçalho.

As regras de negócio estão em [REGRAS.md](REGRAS.md).

Para usar com um servidor de verdade, troque `public/api.js` pela versão que chama o servidor e leia [SEGURANCA.md](SEGURANCA.md) antes.
