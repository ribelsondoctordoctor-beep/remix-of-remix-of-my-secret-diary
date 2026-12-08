# My Secret Diary — auditoria funcional

Data: 8 de dezembro de 2026. A app e os dados reais não foram modificados.

## Privacidade entre diários e contas — nova revisão
**Regra:** os conteúdos de uma conta e de um diário não devem aparecer nem ser enviados noutros; perder acesso deve impedir novas leituras e envios. Nenhum registo real já publicado foi modificado nesta revisão.

| Local verificado agora | Resultado e alcance |
| --- | --- |
| Login, registo, confirmação, recuperação de senha, lista de diários, terminar sessão | Código lido. Isolamento A → B → A e confirmação/convites testados. Identidade online validada antes de mostrar cópias no login e antes de abrir um diário. Rejeição de conta eliminada simulada: sessão encerrada, formulário sem senha e sem conteúdo privado. Emails e eliminação administrativa real não testados. |
| Abrir, voltar, trocar diário, reabrir o mesmo diário; respostas atrasadas | Código lido e testes com dois diários. Corrigidos rascunhos, anexos e listagens remanescentes; abertura atrasada de A já não substitui B. Cada abertura tem uma identidade de navegação, também nos leitores e nas consultas de conteúdo. |
| Diário, Chat, Reflexos, Momentos, pesquisa, edição, leituras e vistos | Código de leitura, escrita, edição, eliminação e desenho lido. Todos os painéis usam o estado limpo do diário atual; envios preservam conta e destino originais. Páginas, chat e reflexos testados em simulação; Momentos e leituras revistos no código, sem alegação de teste real entre participantes. |
| Seleção de ficheiros, microfone, áudio, vídeo; leitores Word, Excel, PowerPoint, texto, PDF, foto e download | Código lido. Seleção atrasada rejeitada se a navegação mudar; gravações e leitores desligados ao sair. Áudio e bloqueio testados com media sintético. Leituras tardias protegidas pela identidade de navegação, incluindo voltar ao mesmo diário. |
| Definições, participantes, convite, remoção de convidado, armazenamento offline | Código lido. Corrigido o painel offline que mostrava ficheiros de outros diários da mesma conta. Testado: B só mostra B; limpar B mantém anexos de A. Tema, cor e PIN existentes não alterados. |
| Consultas e downloads em segundo plano, cópias, nomes, presença e atualização em tempo real | Código lido. Respostas antigas deixam de atualizar a navegação atual; tarefas de download identificam conta e abertura; cada canal mantém o seu próprio contexto. Atualização de participantes revalida o acesso. Não se alegam testes de presença reais. |
| Fila, TUS, temporizadores e regresso da internet | Código lido. Antes de enviar, valida conta e participação no diário de origem; revogação bloqueia envios sem os atribuir a outro diário. Metadados TUS mantêm o destino do ficheiro, não o diário aberto posteriormente. Troca de diário cancela transferências ativas; indicadores mostram apenas o destino atual. Testado isolamento da fila; TUS real não testado. |
| Revogação ou diário já eliminado por outra pessoa | Código lido e caso simulado. Fecham-se os leitores e o diário; removem-se apenas as cópias legíveis daquele diário e a entrada na lista. Envios não concluídos ficam em quarentena na conta original, sem envio automático nem perda deliberada. B continua intacto. |
| Eliminação do diário e limpeza interrompida | Código lido. SQL continua antes dos anexos; limpeza local usa chaves exatas do diário. Testes unitários: falha SQL mantém anexos; sucesso SQL precede storage; falha de storage preserva recuperação da conta original; outra conta não a retoma. Não se executou eliminação real. |
| Funções externas create_diary, join_diary, delete_diary_as_owner; políticas SQL/storage e eliminação administrativa da conta | Apenas chamadas do cliente lidas; implementações e políticas do serviço externo não acessíveis nem alteradas. Não é possível certificar a privacidade no servidor nem que apagar a conta elimina todos os dados e anexos. Não existe botão de apagar conta nesta cópia. |

**Verificação:** `tests/legacy-privacy.py` intercepta todos os pedidos externos e usa dois diários fictícios, com ecrã de 379 × 784. Treze testes unitários passaram; a revisão também repete os testes de navegador dos dois papéis e confirmação/convites. Capturas mostram B sem o rascunho de A e o formulário de login após rejeição de conta eliminada.

**Limites importantes:** a remoção feita no servidor só pode ser conhecida quando o dispositivo volta a contactar o serviço. Não é possível apagar remotamente cópias já descarregadas de um aparelho sem internet, nem garantir a eliminação de downloads feitos fora da app. Uma falha de rede não é tratada como conta apagada. A app revalida ao abrir, regressar à página, recuperar ligação e periodicamente enquanto online; a proteção efetiva de cada pedido no servidor ainda depende das políticas externas não verificadas.

**Dados preservados:** conteúdos reais já enviados, regras externas, outras contas e outros diários não foram alterados. Envios revogados não concluídos ficam retidos, não migrados. Para certificar login, eliminação da conta, permissões e anexos reais é necessária uma sessão de teste autorizada e acesso às regras do serviço existente.

## Nova revisão após o remix — 8 de dezembro de 2026
- Reproduzido: o vídeo do leitor continuava a tocar após bloquear o diário; a janela e a URL local permaneciam ativas.
- Corrigido: bloquear ou sair da página interrompe os leitores, remove as fontes, liberta as URLs e fecha a janela de leitura. Desbloquear não retoma o vídeo automaticamente.
- Verificado no navegador para dono e convidado com ficheiro e contas fictícios; nove testes unitários e os testes de navegador de áudio, isolamento, fila offline e registo passaram, sem erros JavaScript.
- Project monitoring não apresentou ocorrências pendentes. Não foram alterados dados reais, o visual nem as regras do serviço externo.
- Login, anexos e permissões reais continuam por validar com uma sessão de teste autorizada; estes resultados não certificam o serviço real nem dispositivos móveis reais.

## Correções verificadas — 8 de dezembro de 2026
O diagnóstico abaixo descreve a versão anterior às correções. A app foi agora corrigida; os dados reais e as regras do serviço externo não foram alterados.

**Regra aplicada:** cada conta só deve consultar e enviar os seus próprios dados locais; o microfone deve desligar ao sair, bloquear ou terminar sessão; uma falha ao apagar o diário não deve apagar primeiro os anexos.

| Onde a regra se aplica | Verificação e correção |
| --- | --- |
| Login, lista de diários e saída da conta | Código revisto; troca A → B → A testada no mesmo navegador, sem partilha das cópias ou filas; dados de A conservados ao regressar. Conteúdo e formulários anteriores são limpos na troca de identidade. |
| Diário, Chat, Reflexos e Momentos | Leitura, escrita, edição, anexos e eliminações revistos; envios novos identificam a conta e as continuações são interrompidas quando a sessão/diário muda. Páginas, chat e reflexos testados em simulação; Momentos revisto no código. |
| Gravação no Diário e no Chat; leitor de áudio | Mesmo encerramento de faixas nos dois botões; saída, bloqueio, sessão e mudança de página revistos. Gravação/reprodução e encerramento ao sair testados no navegador com microfone sintético. URLs de reprodução são libertadas. |
| Definições, participantes, cores e armazenamento offline | Cópias e remoção de cópias separadas por conta; respostas antigas deixam de substituir outros painéis. Painéis testados com os dois papéis; o PIN continua local ao dispositivo, como antes. |
| Leitores Word, Excel, PowerPoint, texto, PDF, foto, vídeo e download | Código revisto; limpeza recursiva do Word testada, atributos perigosos e conteúdo ativo removidos; leituras tardias não publicam ficheiros noutra sessão. Excel/texto/slides mantêm escape de conteúdo; não se alegam testes com todos os formatos reais. |
| Fila offline, temporizador de 15 segundos, evento de regresso da internet e TUS | Código revisto; fila por conta, cancelamento de pedidos/transferências, rejeição de filas sem identidade e retoma apenas no mesmo destino. Fila offline e indisponibilidade HTTP 503 testadas. TUS real continua por validar no serviço externo. |
| Registo, confirmação, recuperação de senha e convites | Código revisto; registo rejeitado não deixa intenção pendente, confirmação deixa de desaparecer, convite falhado permanece e outra conta não o consome; testes isolados passaram. Emails reais e recuperação completa continuam por validar. |
| Eliminação do diário e retoma | Código revisto; RPC SQL antes dos anexos, identificação da conta, recusa de execução durante envio, progresso de limpeza preservado. Testes verificam que falha SQL não chama remoção de ficheiros e que sucesso SQL precede essa remoção. |
| Funções externas `create_diary`, `join_diary`, `delete_diary_as_owner`, políticas de acesso e armazenamento | Chamadas da app revistas; corpos SQL e políticas não acessíveis nesta sessão, portanto não verificados nem alterados. |

**Testes:** sete testes Vitest passaram; os testes de navegador dos dois papéis e o teste de confirmação/convites passaram, sem erros JavaScript nas execuções finais. Nenhuma conta, publicação ou ficheiro real foi modificado nos testes.

**Cópias antigas:** o armazenamento global da versão anterior e as operações sem identificação foram conservados, mas não são importados nem enviados automaticamente: não é possível atribuí-los com segurança a uma conta. Conteúdos já sincronizados voltam a carregar do serviço existente; uma recuperação de envios antigos não sincronizados exigirá identificação explícita do dono.

**Limites:** a eliminação real e a limpeza posterior dos anexos dependem das funções e permissões já existentes. Se o serviço rejeitar a limpeza após apagar o diário, a app mantém o pedido pendente e informa o utilizador, em vez de declarar sucesso. Login, emails, anexos e permissões reais continuam por verificar sem uma sessão autorizada.

Testes: `bunx vitest run src/test/legacy-safety.test.ts src/test/app-routing.test.tsx --maxWorkers=2`, `python3 tests/legacy-audit.py` e `python3 tests/legacy-registration.py`.

## Conclusão
A app abre e vários fluxos funcionam em testes isolados, mas **não está tudo OK**. Foram encontrados problemas de privacidade, isolamento entre contas e recuperação de operações. Não foi possível certificar o funcionamento completo com o serviço real porque não existe uma sessão autorizada de teste para o projeto externo.

## Método e resultados
- Navegador Chromium, app real em `http://localhost:8080` dentro do iframe original.
- Serviço real: `GET /auth/v1/health` devolveu HTTP 200. Isto confirma disponibilidade, não um login válido nem integridade dos dados.
- Formulários reais sem autenticação: validação de email inválido, abertura dos modos de dono/convidado e criação/desbloqueio do PIN.
- Painéis autenticados: respostas HTTP simuladas, contas fictícias de dono e convidado, sem acesso a diários reais. Não equivalem a testes de permissões do servidor.
- Diário: criação de página e apresentação na lista simulada.
- Reflexos: criação por convidado e apresentação na lista simulada; o painel do dono é apenas de leitura.
- Chat: envio de texto, apresentação na conversa e fila offline.
- Áudio: microfone sintético do navegador; criação de ficheiro WebM não vazio e reprodução real do ficheiro local, com avanço do tempo e sem erro do leitor, nos dois papéis.
- Definições: abertura, alteração de tema e cor, armazenamento local, alteração do PIN, rejeição de PIN incorreto, desbloqueio, lista de participantes, troca de diário e saída da conta.
- Não surgiram erros JavaScript nas duas execuções finais isoladas.
- Teste existente de navegação: 1 teste passou.

## Problemas encontrados

### Alta prioridade — cópias locais não isoladas por conta
Código: `loadHome`, `startDiary`, `cacheSave`, `renderOfflineSettings`, `obRefresh`, `enqueue`, `flush`.

A cópia `home` é global; as cópias `d:<diaryId>` guardam o papel do participante sem o identificar; os ficheiros, participantes e envios pendentes também são globais neste navegador. Ao terminar sessão, estas cópias continuam guardadas. Outra conta no mesmo navegador pode voltar a ver dados anteriores em situações offline, ou obter temporariamente o papel guardado da conta anterior. A fila não identifica o autor que a criou; foi confirmado que os itens pendentes não têm identidade de conta. Existe risco de enviar conteúdo com a sessão de outra pessoa. O alcance real depende das regras do servidor, que não foram inspecionadas.

O PIN é também único para o dispositivo, não por conta; não encripta os dados e não substitui a segurança no servidor.

### Alta prioridade — microfone continua a gravar ao sair
Código: `act.rec`, `leaveDiary`, `startDiary`, `lockApp`.

Reproduzido nos painéis de dono e convidado: iniciar gravação no Chat → Definições → Trocar de diário → `recorder.state` continua `recording`. A saída não termina as faixas do microfone. Também não há encerramento explícito ao bloquear ou terminar sessão. Uma gravação iniciada num diário pode acabar associada ao contexto seguinte. O encerramento do leitor de áudio e a libertação das URLs locais também precisam de revisão.

### Alta prioridade — limpeza de documentos incompleta
Código: `safeOfficeHtml`.

Teste direto com HTML benigno de auditoria: um elemento não permitido que contém outro elemento com atributo `onerror` é desembrulhado sem limpar recursivamente os seus descendentes. O atributo continua no resultado. Isto confirma uma falha no filtro; não foi demonstrada uma exploração através de um DOCX real. Deve ser corrigido antes de confiar na leitura de documentos de terceiros.

### Alta prioridade — eliminação pode remover ficheiros antes de falhar
Código: `runDiaryDeletion`.

Os ficheiros são apagados antes da chamada `delete_diary_as_owner`. Se essa chamada falhar ou não existir, os registos podem continuar visíveis mas os anexos já foram removidos. Não é uma operação atómica nem reversível. O pedido de recuperação é global no dispositivo, sem identificação da conta. Não se executou nenhuma eliminação real.

### Prioridade média — confirmação e operações pendentes
Código: formulário `#f`, `afterLogin`.

A mensagem de email de confirmação é imediatamente limpa por `setMode('login')`. A intenção de criar ou entrar num diário é guardada antes de saber se o registo teve sucesso e retirada antes de a operação no servidor terminar. Uma falha pode perder a intenção ou aplicá-la à conta que entrar a seguir.

### Prioridade média — indicador de ligação e sincronização
Código: `updateBadge`, `needNet`, `flush`, `load`.

`navigator.onLine` indica ligação de rede, não disponibilidade do serviço. Com o serviço pausado, a app pode mostrar “Wi-Fi” e falhar ao guardar. O conteúdo novo em fila permanece no navegador, não na nuvem, até sincronizar. Não existe garantia de recuperação se o navegador limpar os dados, faltar espaço ou a sessão expirar. A fila geral tenta enviar mesmo sem um diário aberto e não verifica explicitamente a identidade da conta que a criou.

## Quando o serviço fica inativo, perdem-se as contas?
**A pausa por inatividade não é o mesmo que apagar o projeto.** Segundo a documentação oficial consultada nesta data:
- Projetos gratuitos com pouca atividade num período de 7 dias podem ser pausados.
- Durante a pausa, login e acesso online ficam indisponíveis; isto não significa que a conta foi apagada.
- É possível retomar um projeto pausado por até **1 ano após a pausa**, mantendo os dados e configurações anteriores. Não tratar a pausa como armazenamento garantido para sempre.
- O plano Pro evita a pausa automática por inatividade.
- A expiração de uma sessão não apaga contas ou diários: pode exigir novo login.
- Cópias locais não são backups completos. Limpar o navegador pode apagar PIN, ficheiros locais e envios ainda não sincronizados, mas não elimina por si só os dados já guardados na nuvem.
- Os backups da base de dados não incluem os ficheiros de áudio, fotos e documentos do armazenamento: é necessário salvaguardar ambos.

O serviço respondeu durante esta auditoria, mas o plano, backups, regras de acesso, existência das funções SQL e estado de cada conta não foram confirmados.

Fontes:
- https://supabase.com/docs/guides/platform/free-project-pausing
- https://supabase.com/docs/guides/platform/going-into-prod
- https://supabase.com/docs/guides/platform/backups

## O que continua por verificar com uma sessão autorizada
Login e registo completos, emails de confirmação e recuperação, persistência após novo login, envio/retoma e leitura de anexos na nuvem, Momentos completos, remoção de convidados, permissões efetivas, leituras, presença/chat entre duas contas reais e recuperação após uma indisponibilidade do serviço. Também falta testar gravação em dispositivos Android/iPhone reais; Chromium com microfone sintético não comprova compatibilidade móvel.

Nenhuma conta, diário ou ficheiro real foi criado, alterado ou apagado. Os problemas históricos abaixo do diagnóstico foram corrigidos nas revisões descritas no início deste relatório.

## Repetição dos testes isolados
`python3 tests/legacy-audit.py` usa Playwright e guarda capturas em `/tmp/browser/diary-audit/`. As chamadas ao projeto externo são interceptadas e respondidas com dados fictícios. Os avisos de falhas conhecidas são resultados da auditoria, não uma certificação de segurança. `bunx vitest run src/test/app-routing.test.tsx --maxWorkers=2` executa o teste de navegação.
