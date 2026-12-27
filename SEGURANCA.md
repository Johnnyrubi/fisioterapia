# Segurança

## O que o site já faz

- Conta criada pela própria pessoa não vê nada até a administração liberar em Acessos.
- Sessão encerrada após 15 minutos sem uso, com aviso um minuto antes.
- Todo texto digitado é escapado antes de aparecer na tela.
- CSP restrita, sem `unsafe-inline`: só roda o código do próprio site.
- Nenhum recurso de terceiros e nenhuma dependência em produção.

## O que só o servidor pode garantir

As regras em `public/api.js` são uma simulação: quem abre o navegador consegue contorná-las. O servidor precisa repetir cada uma. `testes/api.test.js` mostra o comportamento esperado.

- [ ] Conferir sessão e permissão em **toda** rota, e recusar contas com `aprovado: false`.
- [ ] `POST /cadastro/confirmar` devolver `{ pendente: true }`, sem abrir sessão.
- [ ] `POST /usuarios/:id/liberar`, só para a administração.
- [ ] Ignorar `admin` e `aprovado` enviados no cadastro público.
- [ ] Senhas com Argon2id ou scrypt.
- [ ] Sessão em cookie `HttpOnly; Secure; SameSite=Lax` e proteção contra CSRF.
- [ ] Expirar a sessão por inatividade também no servidor.
- [ ] Limitar tentativas de login e de código, por conta e por IP.
- [ ] No cadastro público, não revelar se um e-mail ou telefone já existe.
- [ ] Usar sempre o preço guardado no servidor, nunca um valor de cobrança enviado pelo navegador.
- [ ] Finanças só para a administração, e registro de quem deu baixa ou desfez cada recebimento.
- [ ] Gerar as cobranças da renovação automática em uma tarefa diária, sem repetir o mesmo vencimento.
- [ ] Guardar as fotos em armazenamento privado e cifrado, com endereços assinados e de curta duração.
- [ ] Refazer cada foto também no servidor: conferir o conteúdo, limitar tamanho e retirar os metadados.
- [ ] Guardar as versões anteriores dos textos e definir com a clínica por quanto tempo manter os documentos.
- [ ] Consultas ao banco sempre com parâmetros.
- [ ] Registrar quem viu, alterou ou excluiu cada paciente.
- [ ] Cópias de segurança cifradas e com restauração testada.

Dados de saúde são dados pessoais sensíveis na LGPD. Antes de usar com pacientes reais, faça uma avaliação de segurança do servidor.
