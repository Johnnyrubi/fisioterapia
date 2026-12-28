# Segurança

## O que já está feito

- **Uma porta só.** Os papéis do navegador não têm direito nenhum sobre as tabelas, e a segurança por linha está ligada em todas. Só a função `api` acessa, depois de conferir a sessão e a permissão.
- **Clínicas separadas.** Toda consulta filtra pela clínica de quem pede, e as chaves do banco impedem ligar cadastros de clínicas diferentes.
- **Entrada controlada.** Clínica nova só funciona depois de liberada por quem cuida do Leve. Conta da equipe exige o código da clínica e a liberação da administração. O código da primeira administração vale uma vez.
- **E-mail confirmado.** Conta criada pelo site só abre sessão depois do código enviado por e-mail, e a função `api` confere isso de novo a cada pedido. Depende do SMTP configurado, como está no README.
- **Fotos privadas.** Abrem só por link assinado, de 5 minutos (miniaturas, 1 hora). São refeitas no navegador e limpas de novo no servidor. Foto excluída sai do armazenamento.
- **Termo obrigatório** para guardar fotos.
- **Registro** de quem cadastrou, alterou, abriu documento ou excluiu, na tabela `auditoria`.
- **Sessão** encerrada após 15 minutos sem uso e guardada só na aba aberta.
- **CSP restrita**, sem `unsafe-inline` e sem recursos de terceiros.
- Senhas ficam com o Supabase Auth, nunca nas nossas tabelas.

## O que falta antes de pacientes reais

- [ ] Desligar os cadastros abertos no Supabase (Authentication, Sign In / Providers, "Allow new users to sign up"). O site não depende deles. Depois de desligar, teste um cadastro completo, com o envio do código.
- [ ] Verificação em duas etapas nas contas do Supabase, Vercel e GitHub.
- [ ] Planos pagos: o gratuito do Supabase pausa sem uso e não tem backup diário. O gratuito do Vercel não permite uso comercial.
- [ ] Segunda cópia das fotos. O backup do Supabase não inclui arquivos.
- [ ] Limite de tentativas de login por conta. Hoje vale o limite do Supabase, por endereço de internet.
- [ ] Política de privacidade e termos de uso na página inicial, que já recebe cadastros.
- [ ] Recuperação de senha por e-mail.
- [ ] Guardar as versões anteriores dos textos clínicos e definir por quanto tempo manter os documentos.
- [ ] Revisão de segurança por outra pessoa e revisão jurídica da LGPD: contrato com os fornecedores, termo com uso de imagem e plano para incidentes.
