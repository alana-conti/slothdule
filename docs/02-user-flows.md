# 02 — User Flows: Slothdule

## 1. Fluxo: abrir o app e entender o dia

```text
Usuário abre o Slothdule
↓
Tela Hoje é exibida
↓
Usuário vê o resumo, a Rotina de hoje e o Plano do dia (fluxo 14): "Em foco agora", o plano em ordem e, no começo do dia, as sugestões do que é de hoje (as atrasadas entram aqui, marcadas só com "Ficou de antes"; por dentro a prioridade conta um nível acima para ordenar, sem alterar o que foi salvo e sem mostrar isso na etiqueta)
↓
Usuário compõe o plano: aceita ou recusa as sugestões e arrasta para ordenar
↓
Usuário inicia ou edita tarefa
```

### Critério de sucesso

O usuário deve entender em menos de 30 segundos:

- o que está atrasado;
- o que precisa ser feito hoje;
- se o dia está sobrecarregado;
- qual tarefa deve receber atenção primeiro.

### Lista de tarefas (linha compacta)

Cada tarefa é uma linha, não um card grande: círculo para concluir, título, prioridade, categoria, prazo e estimativa, botão ▶ para iniciar e seletor de status. Clicar no título (ou na seta) abre os detalhes na própria linha: passos, observações, Arquivar, Excluir e o link "Detalhes" para a tela da tarefa (início, lembretes, anexos e prioridade calculada) (ver design system, seções 14 e 15).

- **Em foco agora:** uma área fixa no alto do "Plano do dia", com **2 espaços** e um contador (`0/2`, `1/2`, `2/2`). Reúne o que está em andamento (de qualquer data, inclusive atrasadas); quem está em foco sai da lista abaixo. Espaços vazios aparecem como "Espaço livre", convidando a iniciar uma tarefa. O limite é um convite, não uma trava: dá para iniciar mais (`3/2` em diante), e a área muda de tom e sugere terminar ou pausar uma antes de abrir outra frente.
- **Iniciar, pausar e retomar:** o botão ▶ inicia (A fazer → Em andamento). Em uma tarefa em andamento ele vira ❚❚; ao clicar, abre um pop-up com um campo opcional "Motivo da pausa" (por exemplo, "esperando o retorno da Ana"). **Enter** pausa, com ou sem recado; Esc ou Cancelar mantém a tarefa em andamento. A tarefa vai para Aguardando e o recado aparece na linha ("Em pausa: …"). Em uma tarefa aguardando o botão volta a ▶ e retoma (Em andamento), apagando o recado. Trocar para "Aguardando" pelo seletor não pede recado.
- Mudar o status é um clique (círculo, ▶ ou seletor), sem botão "Aplicar" e sem recarregar: a tela e o scroll ficam como estão.
- A confirmação aparece como toast; concluir, iniciar, mudar status e arquivar oferecem **Desfazer**, que devolve o status anterior. As Folhinhas já ganhas por uma conclusão não são retiradas ao desfazer, e reconcluir a mesma tarefa não rende Folhinhas de novo.
- Editar acontece dentro da linha; excluir pede confirmação na linha.

## 2. Fluxo: criar tarefa manualmente

```text
Usuário clica no botão flutuante “Nova tarefa” (canto inferior direito) ou aperta a tecla N
↓
Preenche título
↓
Seleciona categoria
↓
Opcionalmente seleciona cliente e projeto/POC
↓
Define prioridade
↓
Escolhe "Quando": Hoje · Amanhã · Sem pressa (padrão) · Tem prazo… (ver fluxo 15)
↓
Define estimativa de tempo
↓
Adiciona checklist, links, áudio ou observações
↓
Salva tarefa
↓
Pop-up fecha, a pessoa continua na tela em que estava
↓
Toast do Slothdule confirma (com link “Abrir tarefa”)
↓
Tarefa aparece na tela Hoje, calendário e timeline
```

### Feedback de criação (toast)

O aviso segue a identidade do app: cartão creme com borda de folha, mascote como avatar, frase curta e afetiva (“Uma coisa a menos para guardar na cabeça.”), fio de tempo em verde-folha e animação suave (desligada com `prefers-reduced-motion`). Some sozinho em 5 s, pausa ao passar o mouse/foco e pode ser fechado. Erros de criação aparecem dentro do pop-up, sem apagar o que foi digitado. Componente: `src/components/sloth/toast.tsx`.

### Campos mínimos para salvar

- título;
- categoria;
- prioridade.

O prazo é opcional e o padrão é **Sem pressa** (ver fluxo "Sem pressa"). **Hoje** e **Amanhã** não são prazo: a tarefa começa no dia, sem data de entrega, e entra direto no fim do Plano daquele dia (fluxo 15).

### Campos recomendados

- data de início;
- estimativa de tempo;
- cliente;
- projeto;
- checklist.

## 3. Fluxo: captura rápida por texto

```text
Usuário clica em “Captura rápida”
↓
Digita: “Revisar proposta da POC da empresa X até sexta”
↓
Sistema interpreta por regras
↓
Sistema sugere título, categoria, prazo, prioridade e checklist
(sem palavra de data, fica em Sem pressa; “hoje” e “amanhã” põem no Plano do dia sem prazo; “sexta” vira prazo; “algum dia”, “sem pressa” ou “sem data” vencem as outras)
↓
Usuário revisa
↓
Usuário confirma
↓
Tarefa é criada
```

### Observação

Na primeira versão, a captura rápida deve funcionar por regras simples, sem depender de IA paga.

### Exemplo de saída sugerida

```text
Título: Revisar proposta da POC da empresa X
Categoria: Trabalho
Tipo: Trabalho para cliente
Cliente: Empresa X
Projeto: POC Empresa X
Prazo: próxima sexta-feira
Prioridade: Média
Checklist sugerido:
- Revisar escopo
- Conferir entregáveis
- Ajustar prazo
- Enviar versão final
```

## 4. Fluxo: adicionar checklist

```text
Usuário abre uma tarefa
↓
Clica em “Adicionar item”
↓
Escreve subtarefa
↓
Repete se necessário
↓
Marca subtarefas como concluídas ao longo da execução
↓
Quando todas forem concluídas, app pode sugerir concluir tarefa principal
```

### Regra

A tarefa principal não deve ser concluída automaticamente sem confirmação do usuário.

## 5. Fluxo: visualizar timeline

```text
Usuário acessa Timeline
↓
Escolhe agrupamento: categoria, cliente, projeto ou status
↓
Visualiza tarefas em barras entre data de início e prazo
↓
Identifica sobreposição de tarefas e prazos críticos
↓
Abre tarefa para editar prazo ou estimativa
```

### Critério de sucesso

A timeline deve permitir perceber:

- tarefas longas;
- tarefas sobrepostas;
- semanas carregadas;
- prazos próximos;
- projetos/clientes que concentram demanda.

## 6. Fluxo: visualizar carga diária

```text
Usuário acessa Hoje ou Semana
↓
Sistema soma tempo estimado das tarefas abertas por dia
↓
Sistema mostra carga diária
↓
Se carga estiver alta, exibe alerta gentil
↓
Usuário redistribui tarefas se necessário
```

### Exemplo

```text
Segunda: 7h estimadas
Terça: 3h estimadas
Quarta: 9h estimadas — dia pesado
Quinta: 4h estimadas
Sexta: 2h estimadas
```

## 7. Fluxo: criar lembrete

```text
Usuário abre uma tarefa
↓
Clica em “Adicionar lembrete”
↓
Escolhe data e horário
↓
Escolhe canal: app/push
↓
Salva
↓
App envia notificação discreta no horário definido
```

### Exemplo de notificação

> “Uma tarefa importante está chegando: revisar proposta da POC.”

## 8. Fluxo: gravar áudio vinculado a tarefa

```text
Usuário abre tarefa
↓
Clica em “Gravar áudio”
↓
Autoriza microfone
↓
Grava lembrete/contexto
↓
Salva áudio
↓
Áudio fica disponível dentro da tarefa
```

### Casos de uso

- registrar ideia após reunião;
- salvar instrução rápida;
- guardar contexto que seria demorado digitar;
- registrar lembrete pessoal.

## 9. Fluxo: tarefa atrasada

```text
Data de prazo passa sem conclusão
↓
Tarefa aparece em “Atrasadas” na tela Hoje
↓
Sistema aumenta score de prioridade
↓
Sistema sugere reagendar ou concluir
```

### Tom recomendado

Evitar culpa. Usar linguagem calma:

> “Essa tarefa passou do prazo. Quer reorganizar?”

## 10. Fluxo MVP: ganhar Folhinhas

```text
Usuário conclui uma tarefa
↓
App verifica prioridade, prazo e checklist
↓
App calcula Folhinhas ganhas
↓
App registra transação positiva
↓
Saldo é atualizado
↓
Mascote exibe mensagem gentil de progresso
```

### Exemplo

```text
Tarefa concluída: Revisar proposta da POC
Prioridade: alta
Ganho base: +5 Folhinhas
Bônus checklist completo: +2 Folhinhas
Total ganho: +7 Folhinhas
Saldo atual: 52 Folhinhas
```

### Regras de tom

- Não usar punições por atraso.
- Não remover Folhinhas automaticamente por tarefas vencidas.
- Não transformar o app em cobrança de produtividade.
- Usar frases curtas, positivas e afetivas.

Exemplo de mensagem:

> “Mais uma tarefa saiu da árvore. Você ganhou 7 Folhinhas.”

## 11. Fluxo MVP: resgatar recompensa

```text
Usuário acessa Folhinhas/Recompensas
↓
Visualiza saldo atual
↓
Visualiza recompensas disponíveis
↓
Escolhe recompensa
↓
App verifica se há saldo suficiente
↓
Usuário confirma resgate
↓
App registra resgate
↓
App registra transação negativa
↓
Recompensa fica com status solicitado
```

### Exemplo

```text
Saldo: 52 Folhinhas
Recompensa: Noite de filme — 25 Folhinhas
Saldo após resgate: 27 Folhinhas
Status: Solicitada
```

### Exemplo de recompensas iniciais

- Beijo.
- Café especial.
- Noite de filme.
- Jantar escolhido por ele.
- Presente surpresa.
- Final de semana especial.
- Viagem.


## 12. Fluxo: Modo foco (pomodoro)

```text
Usuário inicia uma tarefa (▶) e ela vai para "Em foco agora"
↓
Clica em "Focar" na linha da tarefa
↓
Começa um bloco de foco no último ritmo escolhido, ligado àquela tarefa
↓
O relógio fica à vista em qualquer tela (canto inferior direito no desktop, pílula no celular)
↓
Ao fim do foco: som suave, mensagem calma, e a pausa começa sozinha
↓
Ao fim da pausa: o próximo foco fica pronto, esperando a pessoa voltar
```

- **Onde fica:** no desktop, fixo no canto inferior direito, em verde-floresta para se destacar, em todas as telas. Sem sessão é um botão "Modo foco"; com sessão vira uma pílula com relógio, fase, tarefa e pausar/retomar. O painel inteiro abre para cima, sem sair da tela. No celular, uma pílula acima da barra de navegação enquanto há sessão; tocar nela abre a folha com o painel. Sem sessão, o Modo foco abre pelo menu **Mais**.
- **Atalho:** a tecla **F** abre e fecha o painel (como N abre a nova tarefa). Não vale dentro de campos de texto nem com um pop-up aberto. Esc fecha.
- **Ritmos:** Clássico (25/5, pausa longa de 15 a cada 4 focos), Profundo (50/10, pausa longa de 20 a cada 3) e Ritmo preguiça (15/5, para dias de pouca energia). O último ritmo escolhido vale para a próxima sessão.
- **Ferramenta, não recompensa:** o Modo foco não dá Folhinhas. Ele existe para ajudar a manter o ritmo, não para pontuar. Pausar, pular ou encerrar não tira nada.
- **Tarefa ligada:** "Focar" com uma sessão já aberta só troca a tarefa, sem reiniciar o relógio. Concluir a tarefa em foco a desliga, e o relógio segue como foco livre. Na linha da tarefa em foco, o botão vira o relógio.
- **Relógio confiável:** a sessão guarda a hora de término, não conta segundos; fica no aparelho (localStorage), sobrevive a trocar de tela e a recarregar, e as abas abertas acompanham umas às outras. Quem volta depois de um tempo fora encontra a fase certa.
- **Avisos:** com a aba à vista, som e toast. Com a aba em segundo plano e notificações permitidas, aviso do sistema. O título da aba mostra o relógio ("12:34 · Foco · Slothdule").
- **Som para trabalhar:** no painel, a seção **Som** tem duas abas. Um clique escolhe e já toca; o som é independente do relógio (dá para ouvir sem sessão) e segue tocando ao trocar de tela.
  - **Lofi ao vivo:** lives curadas do YouTube (Lofi Girl e Chillhop), em `src/features/focus/sound/catalog.ts`. O player usa `youtube-nocookie.com` e fica **sempre à vista enquanto toca, com 356×200**, como pedem as regras do YouTube (mínimo de 200×200, sem esconder o vídeo nem tocar só o áudio): no desktop, acima da pílula no canto; no celular, acima da barra. Ele não se esconde, só desliga. Os canais às vezes encerram uma live e abrem outra com novo ID: o player avisa ("Essa live não abre aqui agora") e basta trocar o `videoId` no catálogo.
  - **Ambiente:** quatro gravações reais (chuva, trovão longe, degelo e passarinhos), trechos de 75 s em loop vindos do Wikimedia Commons, em `public/sounds/foco/`, tocados num `<audio>`: seguem com a tela bloqueada e aparecem nos controles de mídia. Também um **piano suave** feito no app (notas soltas numa escala pentatônica, nunca repete) e **Minha mistura**, que junta as gravações e o piano com um volume por camada. Piano e mistura usam Web Audio e podem parar quando o celular bloqueia a tela. Enquanto toca, um chip com o nome do som e pausar/tocar fica ao lado do Modo foco. Os sons sintetizados da primeira versão saíram: soavam artificiais demais para trabalhar.
  - **Editar camadas:** o painel só toca a mistura; o link **Editar camadas** abre Configurações › Sons já na seção **Mistura do Modo foco**, com um controle por camada e os créditos das gravações. Os volumes ficam no aparelho e mudam na hora se a mistura estiver tocando.
  - **Preferências:** a aba escolhida e o volume ficam no aparelho. O que está tocando vale só para a aba do navegador: recarregar para o som, porque o navegador exige um clique para voltar a tocar.
- **Spotify:** fora por enquanto. Desde fevereiro de 2026 um app do Spotify em modo de desenvolvimento aceita só 5 usuários, e a cota maior é para empresas grandes. O caminho viável é o link da playlist no perfil (embed no desktop, "Abrir no Spotify" no celular).
- **Próximas fases:** histórico de foco (tempo real gasto ao lado da estimativa da tarefa), aviso por Web Push com a tela bloqueada e o link da playlist do Spotify no perfil.

## 13. Fluxo: Sem pressa (tarefas sem data)

```text
Usuário cria uma tarefa sem escolher data (Sem pressa é o padrão)
↓
A tarefa vai para "Sem pressa" (menu Seu dia; no celular, em Mais)
↓
Ela não aparece em Hoje, na Linha do tempo nem no Calendário, e nunca fica atrasada
↓
Quando chegar a hora, o usuário dá uma data pelo selo "Sem pressa" na linha
```

- **Nome:** "Sem pressa", não "backlog". É o lugar do que vai acontecer um dia, sem cobrança. Rota `/later`.
- **Dado:** `due_date` vazio. Sem data e sem data de início = Sem pressa (`someday` em `groupTasksForToday`). Com data de início e sem prazo, a tarefa entra em Hoje a partir desse dia e fica até ser concluída, sem nunca virar "Ficou de antes".
- **Ida e volta:** o selo de prazo da linha mostra "Sem pressa" (ou "Sem prazo", quando a tarefa tem início e já é de um dia). No editor de prazo, o botão **Sem pressa** tira a data de uma tarefa que já tinha.
- **Ordem:** da mais antiga para a mais nova.
- **Folhinhas:** sem prazo não há bônus de "antes do prazo"; o ganho por prioridade continua igual.
- **Adiantar:** tarefas de Sem pressa também podem chegar como a antecipação do dia no Plano do dia (fluxo 14).

## 14. Fluxo: Plano do dia (tela Hoje)

```text
Usuário abre a tela Hoje no começo do dia
↓
O Plano do dia (logo depois da Rotina de hoje) mostra as sugestões: tudo que tem prazo hoje ou ficou de antes, mais uma antecipação em dourado
↓
"Aceitar" põe no fim do plano; "Hoje não" deixa a tarefa com prazo em "Também para hoje" e devolve a sem prazo para Sem pressa
↓
Usuário arrasta as tarefas para ordenar o plano; a tela segue essa ordem o dia todo
```

- **Ordem da tela:** cabeçalho → resumo → Rotina de hoje → **Plano do dia** (Em foco agora, o plano em ordem, as sugestões e Concluídas hoje) → **Também para hoje** (só aparece se tiver algo) → Próximas tarefas.
- **Sugestões:** para não lotar a lista, só viram sugestão as atrasadas, as com prazo hoje e as que estavam no plano de um dia anterior. O resto que é de hoje (tarefa longa com início já passado e prazo mais à frente, ou sem prazo com início passado) vai direto para "Também para hoje". Sem decisão hoje, uma sugestão aparece só ali, não duplicada abaixo. O que estava no plano de um dia anterior e não foi feito volta como sugestão, com a etiqueta "Estava no plano". Com mais de uma sugestão, **Aceitar todas** põe todas no fim do plano. Dá para concluir ou iniciar uma sugestão direto na linha.
- **Antecipação do dia (verde com dourado):** sempre uma por dia, sem olhar a carga nem a estimativa (quase ninguém preenche a duração). Vem primeiro nas sugestões, com borda e etiqueta douradas ("🍃 Adiantar") e o motivo em uma frase ("Vence terça. Começar hoje deixa a semana mais leve." ou "Em Sem pressa há 3 semanas. Hoje pode ser o dia."). Escolha (`pickHeadStart` em `src/features/tasks/today.ts`): só tarefas "a fazer", fora de hoje, não criadas hoje, com prazo nos próximos 14 dias ou em Sem pressa. Entre elas, um sorteio com peso, para variar de um dia para o outro: prazo amanhã pesa 2, no fim da janela 1,5, Sem pressa 1. O sorteio depende só do dia e da tarefa, então vale o dia todo (recarregar não troca a sugestão). Aceita, entra no plano com a etiqueta "Adiantada" sem mudar as datas da tarefa. Recusada, descansa 3 dias. Depois de aceitar ou recusar uma, não vem outra no mesmo dia.
- **Também para hoje:** o que é de hoje e está fora do plano: as recusadas e as que não viram sugestão. Cada linha tem **Pôr no plano**. Nos detalhes de uma tarefa do plano, **Tirar do plano** a manda para cá. Sem prazo, recusar ou tirar do plano apaga o início e a devolve para Sem pressa (fluxo 15).
- **Ordenar:** arrastando o próprio card. No mouse, o arrasto começa depois de um pequeno movimento (clicar continua abrindo, editando e marcando); no toque, segurando um instante (deslizar continua rolando a página). Campos de texto e seletores não iniciam arrasto. Pelo teclado, cada tarefa do plano tem um botão "Mover com as setas ↑ ↓" que só aparece ao receber o foco (Tab): cada seta para cima ou para baixo já move a tarefa uma posição e salva, com o foco seguindo a tarefa e aviso em português para leitor de tela. Sem número nem alça visível na linha. Biblioteca: `@dnd-kit` (a primeira dependência além de Next e React; o arrastar nativo do navegador não funciona com toque no Android e não tem teclado).
- **O dia vira às 4h:** a madrugada ainda conta como o dia anterior, para o plano e para a tela Hoje (`getTodayDateKey`).
- **Dados:** `tasks.plan_date` (último dia em que a pessoa decidiu sobre a tarefa) e `tasks.plan_position` (ordem no plano; vazia = recusada naquele dia). Decisão de outro dia não vale hoje, então o plano de ontem não precisa de limpeza. API: `PUT /day-plan/{dia}/tasks/{id}` (`in_plan`: aceitar põe no fim; recusar tira) e `PUT /day-plan/{dia}` (estas tarefas, nesta ordem; não tira nenhuma, para quem está em andamento não sair do plano ao reordenar).
- **Fora por enquanto:** sugerir outra antecipação depois de responder a do dia; trazer só um pedaço (25 min) de uma tarefa grande.


## 15. Proposta: prazo e intenção (ainda não implementada)

> Status: criação, Intenção não cumprida e Tela Hoje implementados (dez/2026); "Depois" ainda não.

### O problema

O campo prazo guarda duas coisas diferentes: o **prazo de verdade** ("tem que estar pronto até sexta", perder a data tem consequência, é raro) e a **intenção** ("quero fazer hoje", "quero fazer um dia", é quase tudo). Como a nova tarefa abre com prazo hoje, toda captura vira compromisso com data; o que não é feito vira "Ficou de antes" e volta como sugestão no Plano do dia todo dia. A tela Hoje lota com tarefas que nunca tiveram prazo real, e tarefas sem data ficam escondidas em Sem pressa.

### O modelo

Separar duas perguntas:

- **Quando quero fazer?** (intenção) Hoje, amanhã ou sem pressa. Não cobra, não atrasa. Para "algum dia" ou "mais para frente", basta Sem pressa.
- **Até quando tem que estar pronto?** (prazo) Opcional e explícito. Só ele pode ficar atrasado.

### Criar tarefa

```text
Usuário cria uma tarefa
↓
Escolhe "Quando?": Hoje · Amanhã · Sem pressa (padrão) · Tem prazo…
↓
Hoje: entra direto no Plano do dia de hoje, sem prazo
Amanhã: entra no Plano do dia de amanhã, sem prazo (hoje fica em "Próximas tarefas")
Sem pressa: vai para Sem pressa, sem data
Tem prazo…: abre a data; segue as regras de prazo de hoje (sugestão no dia, "Ficou de antes" se passar)
```

- **Padrão:** Sem pressa. Quem precisa de data pede uma; nada ganha prazo sem querer.
- **Captura rápida:** "hoje" e "amanhã" no texto viram intenção; "sexta" vira prazo.

### Intenção não cumprida

- Uma tarefa marcada para Hoje (ou Amanhã) que não foi feita no dia volta no dia seguinte como sugestão, com a etiqueta "Estava no plano" (como já acontece no fluxo 14), até a pessoa decidir.
- Recusada ("Hoje não" ou "Tirar do plano"), volta para Sem pressa sem etiqueta de atraso, sem culpa: sem prazo, recusar apaga o início (`PUT /day-plan/{dia}/tasks/{id}` com `in_plan=false`).
- Nunca vira "Ficou de antes": isso fica só para prazo de verdade.

### Tela Hoje

- Hoje mostra o **plano**, não o inventário: Em foco agora, o plano em ordem e poucas sugestões (prazos de hoje, prazos vencidos, o que estava no plano de ontem e a antecipação do dia).
- Sem pressa continua fora de Hoje; chega por "Hoje" na criação ou pela antecipação do dia.

### Depois (fora desta etapa)

- **Revisão do acumulado:** em vez de listar tudo que ficou de antes, uma linha "N coisas ficaram de antes. Quer dar uma olhada?" abre uma revisão de uma tarefa por vez com Hoje · Nova data · Sem pressa · Arquivar. Também serve para Sem pressa parado há muito tempo ("ainda faz sentido?").
- **Objetivos de longo prazo:** cadastrar objetivos grandes e convidar a pessoa a avançar neles aos poucos. Encaixa neste modelo: o objetivo é uma intenção sem cobrança, e cada passo pequeno chega ao Plano do dia como intenção de hoje (por exemplo, pela antecipação do dia), não como prazo.

### Em aberto

- **Tarefas antigas:** não dá para saber quais prazos atuais são reais e quais foram o padrão do formulário. Até a revisão existir, elas continuam com o comportamento atual.
- **"Próximas tarefas" na tela Hoje:** manter ou deixar só no Calendário e na Linha do tempo.
- **Dados:** sem coluna nova. Hoje (ou Amanhã) = `start_date` no dia, `due_date` vazio e a tarefa no plano daquele dia (`plan_date`/`plan_position`), gravados ao criar. Início sem prazo já era "trazida para um dia" (fluxo 13): nunca vira "Ficou de antes".
