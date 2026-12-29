# Regras de negócio

O que já foi decidido sobre o sistema. Leia antes de mexer em matrículas, cobranças ou permissões.
"Decidido" veio do dono do produto. "Adotado" é uma escolha provisória, feita para o sistema funcionar, e pode mudar.

## Cadastros e como se ligam

    Paciente ──< Matrícula >─ Serviço
                    │
                    └──< Cobrança

- **Serviço:** o que a clínica vende e o preço atual.
- **Matrícula:** o que um paciente fechou, por quanto e desde quando. No código e no banco ainda se chama `contratos`.
- **Cobrança:** cada valor a receber, com vencimento e pagamento.
- O paciente não tem "tipo". A mesma pessoa pode ter consulta avulsa e plano. (decidido)

## Serviços

- Três modalidades: Consulta, Sessão e Plano. (decidido)
- Sessão é individual. (decidido)
- Plano reúne várias sessões em dias diferentes, 2 ou 4 vezes na semana. (decidido)
- Plano pode ser pago por mês, trimestre ou ano. (decidido) Basta oferecer uma dessas formas. (adotado)
- Serviço inativo não aparece em matrículas novas. As antigas continuam. (adotado)

## Matrículas

- A matrícula guarda uma **cópia** do nome, do valor, da frequência e da renovação do serviço. Mudar o serviço não altera quem já fechou. (adotado)
- O valor combinado pode ser diferente do preço do serviço, para descontos. (adotado)
- O número de dias escolhidos é igual à frequência do plano. (adotado)
- Matrículas não são apagadas, só canceladas. Paciente ou serviço com matrícula também não pode ser apagado. (adotado)

| Situação | Quando |
|---|---|
| Avulsa | Consulta ou sessão, sem renovação |
| Ativa | Plano dentro do período, ou com renovação automática |
| Vence em breve | Plano manual a 10 dias ou menos do fim |
| Vencida | Plano manual que chegou ao fim |
| Cancelada | Cancelada por alguém da clínica |

### Renovação

- **Automática:** a cobrança do próximo período é criada 10 dias antes do vencimento, com o mesmo valor. (adotado)
- **Manual:** alguém da clínica renova e pode mudar o valor. Dentro do prazo, o período novo emenda no anterior. Vencido, recomeça no dia da renovação, sem cobrar o tempo parado. (adotado)

### Cancelamento

- O que já venceu continua devido. O que ainda ia vencer é retirado. (adotado)
- O sistema não calcula devolução. (adotado)

## Cobranças

- A primeira vence no início da matrícula. As seguintes, a cada 1, 3 ou 12 meses, no mesmo dia. Dia 31 vira o último dia nos meses curtos e volta ao 31 depois. (adotado)
- Paga, A vencer ou Atrasada. No dia do vencimento ainda não está atrasada. (adotado)
- O recebimento é registrado à mão, com data e meio de pagamento, e pode ser desfeito. Não há pagamento parcial. (adotado)
- "Recebido no mês" conta pela data em que o dinheiro entrou, não pelo vencimento. (adotado)
- Valores são guardados em centavos, como número inteiro.

### Relatórios e gráficos

- Totais, gráfico, ranking e tabela mostram as mesmas cobranças: as do período, com os filtros escolhidos. O gráfico mês a mês mostra sempre 12 meses. (adotado)
- No gráfico, cada cobrança conta uma vez: a paga, no mês em que o dinheiro entrou; a aberta, no mês em que vence. (adotado)
- Vela: vai do recebido no mês anterior até o recebido no mês. O pavio sobe até o que entraria se tudo do mês fosse pago. (adotado)
- O relatório guarda as escolhas, não os resultados. Os períodos em meses andam junto com o mês em que a pessoa está. (adotado)
- Relatórios são da clínica toda, só para a administração, até 50. Salvar com o mesmo nome substitui. (adotado)

## Documentos

- Cada documento pertence a um paciente e é de fotos ou de texto. (decidido)
- Fotos só podem ser guardadas se o paciente tiver o termo de consentimento assinado. (adotado)
- Cada documento de foto aceita até 6 fotos. Elas são refeitas em JPEG, sem localização nem dados do aparelho. (adotado)
- Fica registrado quem guardou e quando. O texto pode ser corrigido, e a data da última alteração aparece. As fotos não são trocadas. (adotado)
- Paciente com documentos não pode ser apagado. (adotado)

## Agenda

- Cada sessão tem dia, começo e fim no mesmo dia, e pode ter serviço, fisioterapeuta e alunos. No banco se chama `sessoes`. (adotado)
- Uma sessão da agenda aceita de nenhum a 30 alunos. O serviço "Sessão" continua individual na cobrança. (adotado)
- Arrastar anda de 15 em 15 minutos, e a sessão nova dura 1 hora. Na ficha, vale qualquer minuto. (adotado)
- O mesmo aluno em duas sessões no mesmo horário é permitido, mas o sistema avisa. (adotado)
- O clone leva os alunos junto e começa quando a original termina. (adotado)
- A agenda não cria cobrança nem matrícula, e as sessões de um plano não são marcadas sozinhas. (adotado)
- Paciente ou serviço com sessão na agenda não pode ser apagado. (adotado)

## Entrada de clínicas

- Qualquer clínica pode se cadastrar pelo site, mas só entra depois de liberada. (adotado)
- Para liberar: Supabase, Table Editor, tabela `clinicas`, marcar `liberada`. (adotado)
- Quem cadastra a clínica vira a administração dela. O resto da equipe entra com o código da clínica. (adotado)
- São aceitos até 30 cadastros de clínica por dia sem liberação, contra cadastros falsos. (adotado)

## Permissões

| | Equipe | Administração |
|---|---|---|
| Pacientes, fisioterapeutas, serviços, matrículas, documentos | Sim | Sim |
| Finanças e Acessos | Não | Sim |

- Conta criada pela própria pessoa exige o código da clínica e só entra depois de liberada pela administração. (adotado)
- O banco já separa os dados por clínica. Uma nunca vê os da outra. (adotado)
- A sessão termina após 15 minutos sem uso. (adotado)

## Ainda sem resposta

1. Quem falta a uma sessão do plano pode repor? Com quanta antecedência pode desmarcar?
2. Existem aulas em grupo, com limite de vagas?
3. A clínica atende por convênio? Nesse caso, quem paga não é o paciente.
4. Quem cancela um plano trimestral ou anual no meio recebe algo de volta?

## Onde está no código

- `public/cadastros.js`: campos e validação.
- `public/agenda.js`: horários, períodos, clone e conflitos da agenda.
- `public/relatorios.js`: períodos, gráficos e relatórios de finanças.
- `public/financas.js`: renovação, vencimentos e totais.
- `servidor/rotas.js`: permissões e regras de gravação no servidor.
- `public/api.js`: a mesma coisa, simulada, para a demonstração.
- `public/fotos.js`: preparo das fotos.
- `testes/`: conferem as regras principais.
