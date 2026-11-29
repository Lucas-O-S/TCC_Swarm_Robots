# TCC_Swarm_Robots

Repositório: [github.com/Lucas-O-S/TCC_Swarm_Robots](https://github.com/Lucas-O-S/TCC_Swarm_Robots)

## Purpose

TCC (trabalho de conclusão de curso) que replica a arquitetura do projeto
[DotBots](https://github.com/DotBots) ("Dazzling Swarm Robots" - Inria/Paris),
mas mantendo backend em **NestJS + PostgreSQL/Sequelize** em vez do backend
Python (FastAPI) que o DotBots usa.

A inspiração é a **organização DotBots como um todo** (github.com/DotBots),
não um repo só - cada repo do org cobre uma camada diferente do problema.
Os dois que mais importam pra este projeto, cada um com um papel diferente:

- **[PyDotBot](https://github.com/DotBots/PyDotBot)** é a referência pra
  parte que conecta com o front: o "control plane" que expõe REST +
  WebSocket pra controlar/rastrear a frota via um gateway de rádio - formato
  dos payloads (waypoints, rgb-led, move-raw), modelo de status
  (`DotBotStatus`) e o enum de modo (`ControlModeType` Manual/Auto). É daqui
  que vem a estrutura de rotas do `RobotController` e o `RobotsGateway`
  (WebSocket) planejado.
- **[swarmit](https://github.com/DotBots/swarmit)** é a inspiração pro lado
  de automação/orquestração do enxame. Diferente do PyDotBot (que só manda
  uma lista de waypoints avulsa, sem persistir nada), o swarmit trata o
  robô como algo que roda um "programa"/experimento gerenciado
  remotamente (`flash`/`start`/`stop`/`monitor`/`status`), com um servidor
  compartilhado que já usa **JWT** (`swarmit serve`) - o mesmo caminho que a
  gente já adotou aqui. É o paradigma mais próximo do que queremos pro lado
  automatizado: `Task` ganhar conteúdo real e o sistema conseguir
  atribuir/executar trabalho no enxame sem um operador clicando em cada
  robô.

Não estamos usando o código de nenhum desses repos, só a arquitetura e os
formatos de protocolo/decisões de design como especificação a seguir.

Este arquivo existe para que qualquer sessão do Claude (ou qualquer pessoa)
que continue este projeto - inclusive de outro computador - tenha o
contexto das decisões já tomadas, sem precisar re-derivar tudo de novo.
As "folder instructions" configuradas no Cowork têm só a instrução original
de uma linha; este arquivo é a fonte de verdade detalhada, versionada com o
resto do código.

## Objetivo: controle manual + automatizado

O dono do projeto quer que o sistema permita **os dois modos de controle
convivendo**, não um só:

- **Manual**: operador manda comando direto pra um robô específico (tipo
  joystick/waypoint avulso) - já mapeado no protocolo via
  `RobotControlMode.Manual`.
- **Automatizado**: o sistema atribui/executa `Task`s sozinho, sem um
  humano clicando em cada robô - `RobotControlMode.Auto`. Cada robô tem seu
  próprio modo (coluna `mode` em `robots`), então dá pra ter parte da frota
  em manual e parte em automático ao mesmo tempo.
- **SemiAuto** (`RobotControlMode.SemiAuto = 2`, adicionado depois): executa
  tasks de forma autônoma (segue waypoints) igual ao Auto, MAS fica fora da
  fila do orquestrador - a task é atribuída **manualmente** por um humano (rota
  `PUT /orchestrator/robots/:address/assign`). É o meio-termo entre Manual e
  Auto: não é dirigido no joystick, mas também não recebe task sozinho. O
  `getFreeRobots` só pega `Auto`, então o SemiAuto naturalmente não entra na
  atribuição automática.

Sobre funcionar **"de forma adaptativa"** (pergunta feita no chat) - a
resposta é "depende do nível", ainda nenhum foi implementado:

1. **Atribuição automática simples** (viável com o que já existe hoje,
   uma vez que `Task` ganhe conteúdo de missão - ver "Pendente"): o sistema
   escolhe automaticamente qual robô pega qual task pendente, com base em
   prioridade/status/bateria. É lógica de consulta ao Postgres, não precisa
   de nada em tempo real.
2. **Reativo/adaptativo de verdade** (**FEITO**, menos a recarga - ver
   "Adiado" abaixo): o sistema reage a mudanças de estado *enquanto elas
   acontecem* - solta a task de volta pra fila se o robô ficar `Lost` no
   meio, conclui a task quando o `waypoint_idx` chega no fim. Isso roda via
   eventos internos (EventEmitter2): o `SwarmService` emite, um
   `OrchestratorListener` escuta e chama o `OrchestratorService`. A recarga
   em bateria baixa foi adiada (decisão de design, ver "Adiado").
3. **Aprendizado/otimização** (ex.: machine learning pra decidir alocação) -
   fora de escopo por enquanto, não faz parte do plano atual.

## Stack

- **Backend** (API do front, `Backend/server`): NestJS 11, Sequelize (`@nestjs/sequelize` + `sequelize-typescript`), PostgreSQL (`pg`)
- **Borda** (`Edge/server`): NestJS 11 sem banco - serial/HDLC/Mari, MQTT do simulador, socket.io. Ver "Divisão API × borda"
- **Frontend**: pasta existe (`Frontend/`), ainda vazia - será decidido depois (o PyDotBot usa React + TypeScript + Vite, mapa via react-leaflet, joystick)
- **Repo**: [github.com/Lucas-O-S/TCC_Swarm_Robots](https://github.com/Lucas-O-S/TCC_Swarm_Robots), branch de trabalho atual `Merge/Back/ClasseRobot`

## Divisão API × borda (`Edge/`) - FEITO em 2026-10-10

Pedido do dono: separar em dois processos, cada um na sua pasta (como
`Frontend/` e `Backend/`), com a **borda independente** - "se a pessoa quiser só
a edge ela deve ser independente", pensando em outros sistemas acessando no
futuro. Branch `Merge/Back/EdgeSeparation`.

**O corte**: tudo que é do DISPOSITIVO está em `Edge/server`; tudo que é
NEGÓCIO do nosso sistema ficou em `Backend/server`.

- `Edge/server` (porta 3001): `Protocols/`, `adapter/` (Mari, Mqtt, Simulator),
  `GatewayModule` (`GATEWAY_MODE`), configs `MARI_*`/`MQTT_*`/
  `SIMULATOR_FAKE_ADVERTISEMENT`, enums de protocolo, teste do HDLC. Código
  novo: `Swarm` (estado vivo em memória, status por silêncio 5 s/60 s,
  descoberta, posição já extraída), `Commands` (ponto único de envio
  `CommandService.send`), socket.io e token opcional. Detalhes e contrato em
  `Edge/README.md`.
- `Backend/server` (porta 3000): Auth, Users, Robots (CRUD + rotas de comando),
  Tasks, Positions, Scenario, Orchestrator, socket.io pro front. Não fala mais
  binário: `src/Classes/Edge/Edge.Client.ts` é o único ponto que conversa com a
  borda (`EDGE_URL`, `EDGE_TOKEN`).

**Contrato API↔borda** (sem MQTT entre elas):
- Comandos: HTTP `POST /v1/robots/:address/commands/<comando>` com os mesmos
  campos dos DTOs (move-raw, rgb-led, control-mode, waypoints, xgo-action).
  Na borda o control-mode só aceita 0/1; SemiAuto→Auto e `robots.mode` seguem
  na API (`RobotService.setControlMode`).
- Telemetria: socket.io da borda, eventos `robot:states` (lote a cada ~20 ms,
  `STATES_FLUSH_MS`; o `EdgeClient` desmonta e entrega cada item aos listeners) /
  `robot:status` / `robot:joined`. status e joined esvaziam o lote antes de sair,
  pra manter a ordem. A API conecta como cliente e, a cada (re)conexão, puxa
  `GET /v1/robots` para não perder robô que anunciou com ela fora.
- O MQTT `/mari/{NETID}/to_edge|to_cloud` ficou só entre a borda e o
  RobotSwarmSimulator.
- Gateway e área (2026-11-28): a borda manda a identidade
  `{ edgeId, mode, networkId }` no handshake do `/edge` (ou `GET /v1/gateway`
  no modo EDGE_URL) e a área em `arena:snapshot` (ou `GET /v1/arena`). O
  `GatewayService` (`src/Classes/Gateways`) cria o gateway sozinho (tabela
  `gateways`, chave edgeId + mode + networkId), marca connected/lastSeen e
  cria/atualiza o CENÁRIO do gateway com a área (um cenário por gateway,
  `scenario.gateway_id` único; colunas `area_*`/`calibration_*`; size_x/size_y
  = largura/altura em mm; `area_source` = `lh2` (calibração, modo mari) ou
  `simulator` (tamanho de mapa que o RobotSwarmSimulator publica, modo mqtt —
  não existe mais ARENA_* no .env da borda)). Só a borda cria cenário (POST e DELETE /scenarios
  respondem 405);
  o usuário edita nome, descrição e obstáculos. O front lê `GET /gateways`,
  `GET /gateways/:uuid/scenario` e recebe `scenario:updated`. Se a área muda
  de tamanho ou de lugar (recalibrou noutra sala?), o cenário fica com
  `needs_review = true` (obstáculos desenhados para a área antiga) até um PUT
  com `obstacles`; mudança só da calibração não liga o aviso. Borda sem
  mode/networkId no handshake é recusada.
- Robô → gateway (2026-11-28): o `EdgeClient` entrega cada estado junto com a
  identidade da conexão que o mandou, e o `SwarmService` grava
  `robots.gateway_id` no primeiro anúncio e quando outra borda passa a ouvir o
  robô (vale o último gateway que ouviu, com log). Nunca vem da API (não está
  no DTO). Real ou simulado sai do `mode` do gateway; não há campo no robô.
  `swarmId` foi removido (ninguém lia).
- Task e obstáculo no referencial do gateway (2026-11-28): tudo em mm
  ABSOLUTOS, o mesmo número que o robô manda (área de 1,2 m com canto em
  1000,1000 → caixa a 600 mm do canto fica em 1600,1600). `tasks.gateway_id`
  NOT NULL; `POST /tasks` exige `gatewayId` + `waypoints` (1 a 16, na ordem) e
  o `PUT` com `waypoints` troca o trajeto inteiro (gatewayId não muda). Ponto
  fora da área do mapa do gateway → 400 (task e rota avulsa
  `PUT /robots/:address/waypoints`; robô sem gateway ou gateway sem área não é
  conferido). Obstáculo que não cabe inteiro na área → 400. O Orchestrator só
  entrega a task para robô do mesmo gateway e reconfere os pontos contra a
  área atual (pode ter recalibrado). As tasks de seed saíram do init.sql
  (não têm gateway).

**O que mudou na API**:
- `RobotService.dispatch` → `EdgeClient.sendCommand` (era codec +
  `gateway.send`). `sendCommand(address, command, payload)` não recebe mais
  `PayloadType`; o Orchestrator manda waypoints por ele igual antes.
- `SwarmService.handleFrame` → `handleState` (estado já decodificado vindo da
  borda) + `handleStatus` (status calculado pela borda). Sair de Active gera o
  evento interno `robot.lost` uma vez por período de silêncio - mesmo
  momento de antes (5 s). Cadastro automático, histórico de posição (throttle
  por distância), persistência de status/bateria e `robot:updates/status/new`
  pro front continuam aqui.
- Erros da borda viram HTTP na API: borda fora = `503`, corpo recusado = `400`,
  token errado/erro interno da borda = `502`.
- `normalizeAddress` local em `src/Helpers/Address.ts`.
- Saíram `serialport` e `mqtt` do `package.json`; entrou `socket.io-client`.
  Os scripts `swarm:up`/`swarm:status`/`start:hw` foram para `Edge/server`.

**Regras que valem a partir daqui**:
- Entre `Edge/` e `Backend/` **pode copiar** código (enums, DTOs, tipos de
  evento, `normalizeAddress`): nenhum dos dois importa o outro nem um pacote
  compartilhado. Dentro de cada projeto, continua valendo não copiar.
- Premissa: **um** sistema usando a borda por vez. Sem lease/arbitragem/escopos
  até o dono pedir; se precisar, entra em `CommandService.send`, sem mudar rota.
- As seções abaixo que falam de `src/Protocols/`, `src/adapter/`,
  `GatewayModule`, `GATEWAY_MODE`, `MARI_*`, `MQTT_*` e "backend abrindo a
  serial" descrevem código que **mudou de casa sem mudar** - hoje é
  `Edge/server/src/...` e "a borda".

**Subir tudo**: Postgres (`cd Backend && docker compose up -d`) → borda
(`cd Edge/server && npm run start:dev`) → API (`cd Backend/server && npm run
start:dev`). A API sobe mesmo com a borda fora e reconecta sozinha.

## Padrão de código de referência: `ApiGameHit`

O dono do projeto tem um repo próprio ([Lucas-O-S/ApiGameHit](https://github.com/Lucas-O-S/ApiGameHit),
NestJS + Sequelize) que representa como ele gosta de programar. Vale
consultar antes de criar qualquer módulo novo. Padrões observados lá:

- **Controller → Service → Repository → Model.** O Service nunca chama o
  Sequelize direto; sempre passa por uma classe `*.Repository.ts`
  (`@InjectModel`, métodos `insert/update/get/getAll/delete/exists`).
  **Já adotado aqui** (`Robot.Repository.ts`).
- **`ApiResponseInterface`** - toda resposta de Controller segue
  `{ status, message, data?, dataUnit?, error? }`, com try/catch em cada
  endpoint convertendo erro genérico em `status: 500`. **Ainda não
  adotado** neste projeto.
- **DTOs** com `class-validator` (mensagens de erro em português) +
  `@ApiProperty` do Swagger em cada campo. **Ainda não adotado**
  (`robot.create.dto.ts` continua stub vazio).
- **Guards em camadas**: `JwtAuthGuard` no controller inteiro + guards
  extras por rota (permissão de admin, dono do recurso), agregados em
  `index/indexAuthGuards.ts`. **Ainda não decidido** se este projeto vai
  ter autenticação de operador - não implementado.
- **Módulos agregados** em `App/index/IndexModule.ts` (`export const
  AllModules = [...]`), importado no `app.module.ts` com spread.
  **Ainda não adotado.**
- **Models**: no `ApiGameHit` ele usa PK inteiro auto-increment, tabela
  prefixada `tb_` e `timestamps: false` (sem soft-delete). **Neste
  projeto ficou diferente de propósito**: `robots`/`position`/`tasks`
  usam PK `UUID` + `paranoid` (soft-delete) + timestamps automáticos,
  porque a chave real de negócio aqui não é o PK e sim `address` (a
  identidade física do rádio) - isso foi decidido e confirmado
  explicitamente com o dono do projeto, não é uma divergência acidental.
- **Relações sempre explícitas** (`@ForeignKey`/`@BelongsTo`/`@HasMany`),
  nunca uma coluna de FK solta. **Já adotado** (`Robot.Model.ts` ↔
  `Task.Model.ts` ↔ `Position.Model.ts`).

Quando for construir Controller/Service/DTO de verdade (item 7 da lista de
"Pendente"), seguir o estilo do `ApiGameHit` (try/catch +
`ApiResponseInterface`, `class-validator`, `@ApiProperty`) a menos que o
dono do projeto peça o contrário.

**Atualização (decisões já tomadas sobre o que adotar do `ApiGameHit`):**

- **Base genérica (`BaseController`/`BaseService`/`BaseRepository` em
  `src/Classes/Base/`)**: o `ApiGameHit` NÃO tem isso - cada entidade repete
  `insert/update/get/getAll/delete/exists` na mão. Aqui decidimos generalizar
  isso numa base comum; `Robot.Repository.ts`/`Robot.Service.ts`/
  `Robot.Controller.ts` estendem essas classes e só sobrescrevem o que é
  específico (ver comentário no `BaseController` sobre por que `create`/
  `update` precisam ser redeclarados com o DTO concreto - genéricos somem em
  runtime e o `ValidationPipe` pula a validação se o metatype vira `Object`).
- **`ApiResponseInterface`**: **adotado**, mas não do jeito literal do
  `ApiGameHit` (try/catch copiado em cada método do Controller). Em vez
  disso, um `NestInterceptor` global (`ApiResponseInterceptor`) envelopa toda
  resposta de sucesso e um `ExceptionFilter` global
  (`ApiResponseExceptionFilter`) envelopa qualquer exception lançada -
  ambos em `src/Classes/Base/`, plugados em `main.ts`
  (`app.useGlobalInterceptors`/`useGlobalFilters`). Vantagem: nenhum
  Controller precisa de try/catch manual, e o `message` é genérico por
  status HTTP (`src/Classes/Base/ApiResponse.Messages.ts`), não uma frase
  por ação - o detalhe específico do erro (ex.: "Nome de usuário já está em
  uso") vai no campo `error`, extraído da exception real (`HttpException`
  real como 404/409/401, ou um `Error` genérico vira 500).
- **DTOs com `class-validator` (mensagens em pt-br) + `@ApiProperty`**:
  **adotado** (`RobotCreateDto`, `RobotUpdateDto` via `PartialType`,
  `UserCreateDto`, `LoginDto`).
- **Schemas manuais pro `@ApiBody`**: **adotado**
  (`Robot.Schema.ts`, `User.Schema.ts`, `Login.Schema.ts`).
- **Guards (`JwtAuthGuard`)**: **adotado**, com uma diferença importante do
  `ApiGameHit` - ver seção "Autenticação" abaixo.
- **`IndexModule`**: **adotado** (`src/index/IndexModule.ts`, `AllModules`
  importado com spread em `app.module.ts`).

## Autenticação

Sistema básico de usuário/senha (não é o `ApiGameHit` completo - sem roles/
admin por enquanto, só login):

- `src/Model/User.Model.ts` - `username` (único) + `passwordHash` (bcrypt).
  UUID/paranoid/timestamps como todo model daqui (ver "Divergência
  intencional" mais abaixo). Tem `defaultScope` excluindo `passwordHash` de
  toda query (evita vazar o hash no `GET /users` genérico do
  `BaseController`) - só `UserRepository.getByUsername` pede de volta via
  `.unscoped()`, porque é o único lugar que precisa (login).
- `src/Classes/Users/` - `UserRepository`/`UserService`/`UserModule`/
  `UserController` (`GET`/`PUT`/`DELETE` via `BaseController`). `create` é
  bloqueado de propósito (lança `ForbiddenException`) - criar usuário só via
  `POST /auth/register`, garante hash de senha + checagem de username
  duplicado. `update` usa `UserUpdateDto` (só `username` - sem
  `passwordHash`, trocar senha é um fluxo à parte, não implementado).
- `src/Auth/` - `AuthModule`, `AuthController` (`POST /auth/register`,
  `POST /auth/login`, `GET /auth/me` de teste), `AuthService` (bcrypt
  compare + assina JWT via `@nestjs/jwt`), `JwtStrategy`
  (`passport-jwt`), `JwtAuthGuard`.
- **`AUTH_ACTIVATED` (`.env`, lido em `src/config/auth.config.ts`)**: liga/
  desliga a autenticação **globalmente**, num ponto único. `JwtAuthGuard`
  checa `authConfig.activated` antes de checar o token - se `false`, libera
  geral sem validar nada (`request.user` fica `undefined`). Pedido explícito
  do dono do projeto pra poder desenvolver sem precisar logar o tempo todo;
  default hoje é `false` no `.env` local. Mudar pra `true` quando o front
  tiver login implementado.
- Hoje só `RobotController` usa `@UseGuards(JwtAuthGuard)` (nível de classe -
  cobre também as rotas herdadas do `BaseController`). Novos controllers
  devem aplicar o mesmo guard a menos que a rota precise ser pública.

## Correspondência com o DotBot (o que já foi decidido)

O PyDotBot separa claramente três camadas: **protocolo** (formato binário dos
pacotes trocados com o robô via rádio, `dotbot/protocol.py`), **transporte**
(serial/MQTT/simulador, `dotbot/adapter.py`) e **controller** (estado da
frota em memória + API, `dotbot/controller.py`). Estamos replicando essa
separação em módulos NestJS:

- `src/Protocol/` - constantes e (futuramente) o encode/decode dos payloads
  binários. Guarda só o que **realmente trafega no pacote de rádio**:
  - `Enums/RobotApplication.enum.ts` - `ApplicationType` (0=DotBot, 1=SailBot,
    2=Freebot, 3=XGO, 4=LH2_mini_mote)
  - `Enums/RobotControlMode.enum.ts` - `RobotControlMode` (0=Manual, 1=Auto,
    2=SemiAuto - ver "Objetivo" acima; o CHECK em `robots.mode` é 0..2).
    0/1 batem com o `ControlModeType` do firmware (MANUAL=0, AUTO=1) - já
    esteve invertido (0=Auto) e foi corrigido. SemiAuto é só do backend,
    nunca vai no pacote (o `control-mode` aceita 0/1/2, mas manda 2 como 1).
    O modo é regra do backend, fonte da verdade = `robots.mode` - ver
    "Troca de modo (control-mode)" abaixo.
  - `Enums/PositionSource.enum.ts` - de onde veio uma amostra de posição
    (LH2 vs GPS), decidido pelo tipo de payload recebido.
- `src/Model/` - persistência (Sequelize). Guarda só o que faz sentido durar
  no banco:
  - `Base.Model.ts` - colunas universais (`uuid`, `createdAt`, `updatedAt`,
    `deletedAt`/paranoid). **Não tem `name`** de propósito: nem toda tabela
    tem nome (ex.: `position`).
  - `Robot.Model.ts` - tabela `robots`. Tem `@BelongsTo(() => TaskModel)` e
    `@HasMany(() => PositionModel)`.
  - `Enums/RobotStatus.enum.ts` - `DotBotStatus` (0=Active, 1=Inactive,
    2=Lost). Diferente dos enums do Protocol, este **nunca é transmitido**
    pelo robô - é calculado pelo backend a partir de `lastSync`.
  - `Task.Model.ts` - tabela `tasks` (conceito nosso, não existe no DotBot).
  - `Position.Model.ts` - tabela `position`, `@BelongsTo(() => RobotModel)`.
  - `User.Model.ts` - tabela `users` (conceito nosso, auth - não existe no
    DotBot/protocolo).
  - `Scenario.Model.ts` - tabela `scenario` (área `sizeX`/`sizeY` +
    obstáculos), conceito nosso. `@HasMany(() => ObstacleModel)`.
  - `Obstacle.Model.ts` - tabela `obstacle`, `@BelongsTo(() => ScenarioModel)`
    via `scenarioId`. Ver "Scenario e Obstacle" abaixo.
- `src/Classes/Robots/` - camada de API do robô, seguindo o padrão
  Controller → Service → Repository (ver seção "Padrão de código de
  referência" acima). `Robot.Repository.ts`, `Robot.Service.ts` e
  `Robot.Controller.ts` **já construídos**, com as 5 rotas de comando do
  protocolo - ver seção "Camada de protocolo, transporte e comandos
  (CONSTRUÍDO)" abaixo.

### Regra geral: nem tudo vira coluna

O PyDotBot mantém quase todo o estado só em memória (`Controller.dotbots`,
um dict); a única coisa persistida em disco é o arquivo de calibração LH2 e,
opcionalmente, um CSV de log. Como decidimos usar Postgres pra valer (não é
cópia 1:1 do PyDotBot nisso), a régua usada para decidir "banco vs memória"
foi:

- **Alta frequência de mudança + sem valor de auditoria/relatório → só
  memória.** `direction` (heading) e a cor do LED RGB mudam a cada
  pacote/comando; não têm coluna em `robots`. `direction` fica gravado por
  amostra na tabela `position` (que já é throttled); a cor do LED só importa
  em tempo real e o próprio robô é quem "lembra" o valor de verdade - o
  backend é só um espelho.
- **Muda com frequência mas tem valor histórico → banco, com escrita
  throttled (não a cada pacote).** `status`, `battery`, `lastSync` e o
  histórico de `position`: gravar a cada pacote geraria centenas de
  writes/segundo num enxame grande. **Implementado** - o `SwarmService` é o
  único escritor, via um job periódico (1s) que só grava quando algo muda
  (status/bateria) e descarta amostras de posição muito próximas da última
  (throttle por distância). Ver "Persistência de estado" abaixo.
- **Baixa frequência (muda só por ação explícita) → banco, sem
  necessidade de throttling.** `address`, `name`, `application`,
  `calibrated`, `mode`, `waypointsThreshold`, `taskId`, `gatewayId`.

Quando o `SwarmService` (camada "quente", em memória) for implementado, ele
guarda um `Map<address, RobotState>` com tudo que muda rápido, serve o
WebSocket direto dali, e só grava no Postgres de forma amostrada/no evento
certo (mudança de status, chegada de robô novo, comando do operador).

**Bug corrigido (auditoria de código):** `Robot.Model.ts` tinha uma coluna
`direction` que violava essa regra e além disso nem existia na tabela
`robots` do `init.sql` (só `position.direction` existe) - toda query
quebraria assim que o banco estivesse de pé. Removida do model.

### Enums vs. tabelas de referência

`RobotApplication`/`RobotControlMode`/`RobotStatus` são `smallint` com
`CHECK` no banco, não FK para tabela de lookup. Motivo: são valores fixados
pelo protocolo/firmware - não dá pra "adicionar um novo valor" só inserindo
uma linha no banco, precisaria mudar o parser de protocolo de qualquer
jeito, então a flexibilidade de uma lookup table seria ilusória aqui (esse
foi o motivo de já termos removido a tabela `status` original). Se quiser
legibilidade em SQL cru pra relatórios do TCC, a ideia (ainda não aplicada)
é criar tabelas de referência somente-leitura (`robot_applications`,
`robot_control_modes`), sem FK obrigando nada, só pra `JOIN` opcional.

## Schema atual (`database/sql/init.sql`)

- `tasks` - conceito da nossa aplicação, não existe no DotBot.
- `robots` - espelha `DotBotModel` (`dotbot/models.py`). Tudo em
  `snake_case` (o `Robot.Model.ts` usa `@Table({ underscored: true })` pra
  bater com isso automaticamente). Chave real do protocolo é a coluna
  `address` (hex, `UNIQUE`), não o `uuid`.
- `position` - histórico de posição. Tem coluna `source` (0=LH2 em mm,
  1=GPS em graus decimais) porque o DotBot tem duas fontes de posição com
  unidades diferentes (LH2 pra DotBot/Freebot/XGO, GPS pra SailBot) e não dá
  pra misturar sem indicar a origem.

## Camada de protocolo, transporte e comandos (CONSTRUÍDO)

Esta seção descreve o que já existe de verdade no código (supera as descrições
antigas em "Correspondência com o DotBot", que eram planejamento). **Nota de
pasta**: a implementação ficou em `src/Protocols/` (plural) e os enums de
protocolo em `src/Enums/` (não `src/Protocol/Enums/` como o texto antigo dizia).
**Desde 2026-10-10 tudo desta seção (Protocols, adapter, Gateway) mora em
`Edge/server/src/`** - ver "Divisão API × borda". As rotas de comando da API
continuam em `Backend/server/src/Classes/Robots/`, mas repassam à borda.

Tudo foi conferido **byte a byte contra o PyDotBot original** (move, rgb,
control-mode, waypoints, xgo-action e dotbot-advertisement), e o round-trip do
frame (`buildFrame` → `parseFrame`) bate.

### `src/Protocols/Protocol.ts` - frame (monta e desmonta)

- Classe `Frame` = saco de dados: `header: Buffer`, `payloadType: PayloadType | null`, `body: Buffer`.
- `Protocol.buildHeader(destination, version=1, type=16)`: header de **18 bytes**
  little-endian - version(1B)=1, type(1B)=16 (`PacketType.DATA`), destination(8B)
  = o `address` via `BigInt("0x"+address)` com `writeBigUInt64LE`, source(8B)=0.
- `Protocol.buildFrame(frame: Frame)`: `header + [payloadType] + body` (concat).
- `Protocol.parseFrame(buffer)`: o inverso - fatia header (0-17), lê o
  payloadType (byte 18, validado via `validPayloadType` do enum → `null` se
  desconhecido) e o body (`subarray(19)`).

### `src/Protocols/Protocol.Codec.ts` - motor metadata (encode + decode)

- `PayloadField` = descrição de um campo (`field`, `length?`, `signed?`, sem valor).
- `PayloadItem extends PayloadField` = descrição **+ `value`** (usado no encode).
- `PayloadCodec`: encode no construtor (`new PayloadCodec(items).Payload`) e
  `static decode(buffer, fields)`. Ambos percorrem os campos andando o offset
  pelo `length`; o `switch` trata 1/2/4 bytes, com/sem sinal, little-endian.
  **É o mesmo motor pros dois sentidos** (co-dec), não dois separados.

### `src/Protocols/Wrappers/` - um arquivo por payload

- Contratos (`PayloadProtocol.ts`), **separados por direção** porque payload é
  de mão única: `PayloadProtocol<T>` (encode, quem **sai**) e `PayloadDecoder<T>`
  (decode, quem **entra**). `genericPayload` é um marcador vazio (inerte; pode
  sair sem perda).
- **Encoders (saída)**: `MovePayloadProtocol`, `RgbLedPayloadProtocol`,
  `ControlModePayloadProtocol`, `Lh2WaypointsPayloadProtocol`, `XgoActionPayloadProtocol`.
- **Decoders (entrada)**: `AdvertisementProtocol`, `GpsPositionProtocol`,
  `DotBotAdvertisementProtocol` (o principal), `SailBotDataProtocol`,
  `Lh2ProcessedLocationProtocol`, `DotBotSimulatorDataProtocol`.
- Cada wrapper tem: interface tipada (o formato) + lista de campos (`*Fields`,
  a "planta" dos bytes) + a classe. A **mesma lista** alimenta encode e decode.
- **Waypoints é de tamanho variável**: o wrapper **compõe** (motor pras partes
  fixas `threshold`+`count`, e `Buffer.concat` pra lista de pontos) em vez de
  inchar o motor com suporte a lista. Decisão consciente: compor é mais simples
  pra 1 payload; se aparecerem mais listas, generalizar o motor. Os payloads de
  **entrada** que o robô manda são todos de tamanho **fixo**, então o decode não
  precisa de lista.
- Deixados **de fora** de propósito (não são campos fixos simples):
  `LH2_CALIBRATION_HOMOGRAPHY` (bloco cru de 36 bytes), `RAW_DATA` (bytes
  variáveis), e os `*_WAYPOINTS` (saída, lista).

### `src/Protocols/PayloadSelector.ts` - factory

- `getPayloadCoder(payloadType)` escolhe o **encoder** pelo tipo (comando que
  sai); `getPayloadDecoder(payloadType)` escolhe o **decoder** (dado que entra).
  Os dois são `switch` + `default: null`. (Nota: o contrato do encoder foi
  renomeado de `PayloadProtocol<T>` para `PayloadCoder<T>`; o do decoder é
  `PayloadDecoder<T>`.)

### `src/adapter/` - transporte

- `GatewayAdapter.interface.ts`: contrato `send(destination, payloadType, body,
  version?, type?)` + `onFrameReceived(cb)`, e o **token de injeção**
  `GATEWAY_ADAPTER` (interface some em runtime, então injeta por token).
- `Simulator/SimulatorGateway.Adapter.ts`: `SimulatorGatewayAdapter`
  (`@Injectable`). `send` monta o `Frame` e **imprime o hex no console** (não vai
  pra USB). `onFrameReceived` simula um robô fake `0000000000000001`
  **emitindo um advertisement real a cada 3s** (header com `source`=robô +
  payloadType 0x06 + body), pra exercitar o recebimento sem hardware.
- O adapter é provido pelo **`GatewayModule`** (`src/Classes/Gateway/Gateway.Module.ts`):
  `{ provide: GATEWAY_ADAPTER, useClass: SimulatorGatewayAdapter }` + `exports`
  do token. `RobotModule` e `SwarmModule` **importam** esse módulo, então
  compartilham **a mesma instância** do adapter (envio e recebimento na mesma
  "linha"). Trocar Simulador→Serial/Mari é uma linha só, no GatewayModule.

### `src/Classes/Robots/` - rotas de comando (não são mais stubs)

- 5 rotas endereçadas por `address`: `PUT /robots/:address/{move-raw, rgb-led,
  control-mode, waypoints, xgo-action}`. Cada uma com DTO (class-validator pt-br
  + `@ApiProperty`) e Schema manual pro `@ApiBody`. Waypoints usa validação
  aninhada (`@ValidateNested` + `@Type`, funciona porque `main.ts` tem
  `ValidationPipe({ transform: true })`).
- Todas delegam pro `RobotService.sendCommand(address, payloadType, command,
  payload)`: confere o robô existe (404 senão), e o `dispatch` escolhe o codec
  no `PayloadSelector`, codifica e chama `gateway.send`. Um método só pros 5
  comandos.

### `src/Classes/Swarm/` - recebimento (FEITO, início do bloco E)

O ciclo agora **vai e volta** (comando sai, status entra). Peças:

- `SwarmService` (`@Injectable`, `implements OnModuleInit`): guarda
  `Map<address, {payloadType, data, updatedAt}>` em memória. No `onModuleInit`
  registra o handler via `gateway.onFrameReceived`. O `handleFrame`: guarda
  contra frame < 19 bytes → `Protocol.parseFrame` → `PayloadSelector.getPayloadDecoder`
  → `decodePayload` → grava por `address` (lido do `source` do header, offset 10)
  e loga. Expõe `getState(address)` e `getAll()`.
- `SwarmController`: `GET /robots/:address/status` devolve o último estado
  decodificado do robô (do Map). Mesmo prefixo `robots`, rota distinta das do
  RobotController - não colide.
- `SwarmModule`: `imports: [GatewayModule]`, `providers: [SwarmService]`,
  `controllers: [SwarmController]`, `exports: [SwarmService]`. Registrado no
  `IndexModule` (`AllModules`).
- Testado ponta a ponta: o simulador emite o advertisement, o SwarmService
  decodifica e o `GET /status` mostra `{direction, pos_x, battery, mode, ...}`.

**Atualização**: o "ainda de memória-só" foi resolvido - o SwarmService agora
persiste no Postgres, recalcula status por `lastSync`, grava histórico de
posição e emite eventos (internos + WebSocket). Ver "Persistência de estado" e
"Automação nível 2" abaixo.

### Auto-cadastro de robô (FEITO)

Antes, um advertisement de um `address` desconhecido era ignorado (o robô tinha
que ser criado antes via `POST /robots`/seed). Agora o robô **se cadastra sozinho**
ao anunciar - mirror do `NEW_DOTBOT` do PyDotBot:

- `SwarmService.verifyCreateRobot(address, payloadType)`, chamado no `handleFrame`:
  só age em `DOTBOT_ADVERTISEMENT` e usa um `Set knownRobots` em memória pra não
  bater no banco a cada frame.
- Cria via `RobotService.findOrCreateByAddress(address, defaults)` →
  `RobotRepository` usa `model.findOrCreate({ where: { address }, defaults })`, que
  devolve a tupla `[robot, created]`. O `UNIQUE` em `address` + o próprio
  `findOrCreate` blindam a corrida (dois frames juntos não duplicam a linha).
- Defaults do robô novo: `name = DotBot-<address>` (obrigatório - `name` é NOT NULL
  e não tem `@Default`) e `status = Active` (acabou de anunciar). O resto cai nos
  `@Default` do model: `mode = Manual` (nasce FORA da atribuição automática, que só
  pega `Auto` no `getFreeRobots`), `battery = 3.0`, etc. O `gatewayId` vai nos
  defaults (gateway da borda que mandou o anúncio).
- Quando `created === true`, emite `robot:new` no WebSocket com o `RobotModel`
  inteiro (ver seção WebSocket abaixo).
- Os guardas em `refreshAndPersist`/`persistPosition` (`if (!robot) continue/return`,
  "anunciou mas não está cadastrado") **continuam** como defesa, mas agora raramente
  disparam, porque o robô é criado já no primeiro anúncio.

**Pontas soltas conhecidas** (não bloqueiam): (a) o `knownRobots.add` está dentro do
`if (created)`, então robô já existente (ex.: depois de restart do backend) re-consulta
o banco a cada advertisement - não duplica (o `findOrCreate` protege), só é query a
mais; mover o `add` pra fora do `if` resolve. (b) `application` não é capturado (todo
robô nasce `DotBot`, default do model), porque o `DOTBOT_ADVERTISEMENT` não carrega
esse campo - pra tipar certo precisaria também tratar o `ADVERTISEMENT` (0x04).

### WebSocket (bloco G, tempo real) - FEITO

- `RobotWebsockets` (`src/Websockets/Robot.Websockets.ts`, `@WebSocketGateway({ cors })`)
  com `@WebSocketServer() server` e `queueUpdate(event)`, que junta os estados
  e emite `server.emit("robot:updates", { updates })` a cada ~33 ms
  (`UPDATES_FLUSH_MS`), com todos os itens em ordem (o rastro usa todos).
- O `SwarmService` injeta ele e chama `queueUpdate` no `handleState` - todo
  estado que chega da borda vai pro front, sem polling e sem descartar amostra;
  só o envio é agrupado (com 100 robôs a 10 Hz seriam 1000 emits/s por cliente).
- **Contrato dos eventos** em `src/Websockets/Socket.Events.ts`
  (`RobotUpdateEvent`/`RobotUpdatesEvent`/`RobotStatusEvent`/`RobotNewEvent`). O item do `robot:updates` NÃO
  manda o payload cru: `toUpdateEvent` converte pra `{ address, position, battery,
  waypointIdx, updatedAt }` - `position` é a que a borda já extraiu (null = sem
  leitura, sentinela já descartado), `battery` em **Volts** (igual `robots.battery`).
  Decidido com o dono: **sem envelope `ApiResponse`** nos eventos (push não tem
  requisição nem erro; só faria sentido no ack se um dia o front mandar comando
  pelo socket) e **sem `RobotModel`** nos itens do `robot:updates` (exigiria query por pacote;
  posição/direção nem são colunas). O payload cru segue em `GET /robots/:address/status`.
- `emitNew(robot)` → `server.emit("robot:new", { robot })`: robô recém-descoberto
  (auto-cadastro, ver seção acima). Manda o `RobotModel` inteiro - não só
  address+status - em canal separado do `robot:status`, pro front desenhar o
  marcador novo sem refetch. Chamado pelo `SwarmService` quando `findOrCreate` cria
  a linha.
- Deps: `@nestjs/websockets` + `@nestjs/platform-socket.io`. Registrado nos
  `providers` do `SwarmModule`. Testado com um cliente socket.io simples.

### Automação nível 1 (blocos A + F) - FEITO

**A - Task ganhou conteúdo de missão:**
- `TaskStatus` enum (`src/Model/Enums/`, Pending/InProgress/Completed/Cancelled).
- `TaskModel.status` (`@Default(Pending)`) + `@HasMany(() => TaskWaypointModel) waypoints`.
- `TaskWaypointModel` (tabela `task_waypoints`: `taskId`, `orderIndex`, `x`, `y`).
- `init.sql`: coluna `status` em `tasks`, tabela `task_waypoints`, e um seed da task
  "Patrulha de teste" (uuid `...0002`) com 3 waypoints pra testar a automação.

**F - `OrchestratorService`** (`src/Classes/Orchestrator/`):
- `assignPending()`: pega tasks Pending com waypoints (`taskService.getPendingTask`
  com `include: [TaskWaypointModel]`, order por priority) + robôs livres em Auto
  (`robotService.getFreeRobots`, `taskId=null` e `mode=Auto`), emparelha 1:1; pra
  cada par manda os waypoints (reusa `sendCommand`) e **só então** marca a task
  InProgress + grava `taskId` no robô (persiste só o campo mudado).
- Guardas: as regras de "pode atribuir?" ficam em dois métodos usados pelo
  automático e pelo manual - `robotRejection(robot)` (Manual, já tem task, sem
  calibração LH2/posição via `SwarmService.taskBlockReason`) e
  `taskRejection(task)` (sem waypoints, mais de `MAX_WAYPOINTS`, já em andamento).
  Devolvem a exception (400/409) ou `null`: o manual lança, o automático só filtra/
  pula. Envio protegido (retorna bool) - só atribui se o envio funcionou (o
  próximo ciclo tenta de novo se falhar).
- Gatilho: `onModuleInit` + `setInterval(assignPending, 5000)` com `.catch` (é job
  de fundo, sem o ExceptionFilter do HTTP - por isso o catch é obrigatório).
- **Liga/desliga** (`autoEnabled` no `OrchestratorService`): estado inicial por
  `ORCHESTRATOR_AUTO` (`src/config/orchestrator.config.ts`, default `true`) e em
  runtime por `GET`/`PUT /orchestrator/auto` (`{ enabled }`, vale até reiniciar).
  Desligado, o tick retorna antes de consultar o banco. Desligar só para de
  entregar tasks novas: robô Auto que já executa uma termina normalmente. O
  toggle **só** controla esse loop - a atribuição manual (SemiAuto) e as regras
  reativas do `OrchestratorListener` não checam o `autoEnabled`, então o SemiAuto
  funciona igual com o Auto desligado. O assign manual recusa (409) task já
  `InProgress`, pra não dividir a mesma task com um robô Auto.
- `OrchestratorModule` importa `RobotModule` + `TaskModule`; registrado no `IndexModule`.
- **1 task ↔ N robôs já cabe no schema** (`robots.task_id` é muitos-pra-um); hoje o
  Orchestrator faz 1:1. Pra N robôs por task depois: adicionar `requiredRobots` na
  Task + mudar o loop - o banco não muda.

### Automação nível 2 - reativo (bloco F + E15) - FEITO (menos recarga)

O ciclo reativo funciona por **eventos internos** (EventEmitter2), desacoplando
quem detecta de quem age:

- `Enums/Events.Enum.ts` - `EventsCommands` (`robot.advertisement`,
  `robot.lost`), nomes dos eventos do barramento interno (backend-pra-backend).
- `SwarmService` **emite**: `robot.advertisement` a cada frame decodificado, e
  `robot.lost` uma vez quando um robô fica silencioso além do `LOST_LIMIT` (5s).
- `OrchestratorListener` (provider `@Injectable` na pasta do Orchestrator, **não
  um Controller** - `@OnEvent` não funciona em Controller) **escuta** os eventos
  e chama o `OrchestratorService`. Registrado nos `providers` do
  `OrchestratorModule`.
- Regras no `OrchestratorService`:
  - `handleRobotLost` → se o robô tinha task, solta ela pra fila (`Pending`) e
    marca o robô `Lost` (`handleLostRobot`).
  - `onAdvertisement` → se `waypoint_idx >= nº de waypoints`, conclui a task
    (`Completed`) e libera o robô. Se a bateria (mV/1000 → Volts) está abaixo do
    `LOW_BATTERY_VOLTS`, hoje só solta a task (placeholder - recarga adiada).
    Antes do banco há um filtro: um robô por vez (`checkingAdvertisement`) e,
    se `waypoint_idx` e a faixa de bateria não mudaram, só reconfere depois de
    `ADVERTISEMENT_RECHECK_MS` (2 s) - sem isso cada pacote virava SELECT.

**Atribuição manual (SemiAuto)**: `OrchestratorController` expõe
`PUT /orchestrator/robots/:address/assign` (body `{ taskId }`). Faz o mesmo que
o loop automático, mas disparado por humano: valida (robô existe, não é Manual,
está livre), pega a task com waypoints, manda o comando e grava `taskId` +
`InProgress`. Reusa o `sendCommandToRobot` do próprio service.

**Troca de modo (control-mode)**: no firmware que está no robô (DotBot-firmware
1.22.0, `apps-sandbox/dotbot/main.c`) o modo **não é configurável**: o pacote
`CONTROL_MODE` só para os motores (o valor é ignorado), o robô entra em Auto
sozinho ao receber `LH2_WAYPOINTS` (e volta pra Manual ao terminar ou com lista
vazia), e no advertisement os campos `mode`, `waypoint_idx`, pwm e encoders vão
**zerados** (placeholder). Por isso o modo 0/1/2 é só regra do backend (quem
pode comandar o robô) e a fonte da verdade é `robots.mode` - NUNCA gravar o
`mode` do advertisement (zeraria a frota). `PUT /robots/:address/control-mode`
(`RobotService.setControlMode`): manda o `CONTROL_MODE` (SemiAuto vai como 1)
como "pare", grava `robots.mode` e emite `robot.mode.changed`; o
`OrchestratorListener` solta a task em andamento de volta pra fila (o robô parou,
os waypoints foram abortados). Consequência do firmware 1.22.0: como o
`waypoint_idx` vem sempre 0, a regra de conclusão do `onAdvertisement` nunca
dispara. As releases novas preenchem `mode`/`waypoint_idx` (prefixo do
advertisement igual ao nosso decoder), mas o formato do `LH2_WAYPOINTS` mudou a
partir da **1.24.0** (não da 1.25.0 como estava anotado antes) - conferir o encoder
antes de atualizar o robô. Detalhes e matriz de versões em "Lighthouse (LH2)" abaixo.
**Atualização 2026-10-15**: a sandbox que deve estar no robô é a **1.23.0**
(ver memória do OTA), e nela `mode`, `waypoint_idx`, pwm e encoders já vêm
preenchidos - a regra de conclusão volta a valer. A regra de NUNCA gravar o
`mode` do advertisement continua (a fonte da verdade segue `robots.mode`).

**Bugs corrigidos junto** (auditoria): `handleRobotLost` chamava a si mesmo
(recursão infinita) - era pra chamar `handleLostRobot`; o `OrchestratorListener`
chamava métodos que não existiam no service e não estava registrado no módulo
(os `@OnEvent` não disparavam).

### Persistência de estado (bloco E, itens 13/14) - FEITO

O `SwarmService` é o **único escritor** do estado quente no Postgres, num job
periódico (1s, mesmo timer do `checkLost`), espelhando o
`_dotbots_status_refresh` do PyDotBot:

- **Status por `lastSync`**: recalcula `Active/Inactive/Lost` a partir do tempo
  de silêncio, com os limiares exatos do PyDotBot - `INACTIVE_DELAY = 5s`,
  `LOST_DELAY = 60s` (< 5s = Active, 5–60s = Inactive, > 60s = Lost). O status
  **nunca vem do robô**, é calculado.
- **Throttle de graça**: grava `status`/`battery`/`calibrated`/`lastSync` só
  quando o status, a bateria ou a calibração mudam desde a última gravação
  (guardado num `Map` em memória por address; `lh2` null não conta como mudança). Vários pacotes viram no máximo 1 write/robô/ciclo, e nada se o robô
  está parado. `battery` é gravada em **Volts** (o fio manda mV → divide por
  1000, igual PyDotBot). A bateria só regrava quando varia `BATTERY_DELTA_V`
  (0,05 V), senão a oscilação de mV gravava todo robô todo ciclo. O uuid do
  robô fica em cache por address (`robotUuidOf`), o ciclo não roda sobreposto
  (`persisting`) e um robô com erro não interrompe os outros.
- **Histórico de posição** (tabela `position`, via `PositionService`): grava a
  posição decodificada com throttle por **distância** - descarta se moveu menos
  que `LH2_DISTANCE_MM = 20` (LH2, mm) ou `GPS_DISTANCE_M = 5` (GPS, metros por
  haversine). Trata `DOTBOT_ADVERTISEMENT` (LH2, com guarda do sentinela
  `0xFFFFFFFF` = "sem localização") e `GPS_POSITION`. Como no PyDotBot, LH2 só
  é gravada com o robô calibrado: se a borda manda `lh2` e ele não é `valid` (ou
  `deviceCount` é 0), a amostra é descartada antes do throttle; `lh2` null
  (simulador/MQTT) grava como antes. GPS não passa por esse gate.
  As amostras aprovadas vão pra uma fila (`pendingPositions`) e são gravadas
  num INSERT em lote (`createMany` → `bulkCreate`) a cada ciclo de 1 s. O
  `lastPosition` é marcado antes de qualquer await, pra amostras simultâneas
  não furarem o throttle.
- **WebSocket**: `emitStatus` empurra `robot:status` pro front quando o status
  muda (isso acontece SEM pacote novo - por timeout - então o front só fica
  sabendo por aqui; é o equivalente ao `RELOAD` do PyDotBot). Os nomes de evento
  do socket ficam no enum `SocketEvents` (`robot:updates`, `robot:status`, `robot:new`),
  separado do `EventsCommands` interno de propósito.

`SwarmModule` importa `RobotModule` + `PositionModule` (pra injetar
`RobotService`/`PositionService`); sem ciclo, porque nenhum deles importa o
`SwarmModule`.

### Scenario e Obstacle (`src/Classes/Scenario/`) - FEITO

CRUD em `/scenarios` no padrão Base* (Controller → Service → Repository, DTO com
class-validator pt-br, `ScenarioSchema` pro `@ApiBody`, `JwtAuthGuard`). Obstacle
**não tem rota nem módulo próprios**: sempre existe dentro de um Scenario.

- Os obstáculos vão no body do Scenario (`obstacles: ObstacleDto[]`, opcional). O
  `ObstacleDto` não tem `scenarioId`: o Repository preenche a FK, e o whitelist
  recusa o campo se ele vier no body.
- `ScenarioRepository` sobrescreve o CRUD do `BaseRepository`: `get`/`getAll`
  sempre com `include: [ObstacleModel]`; `insert` cria tudo junto (`include`) numa
  transação; no `update`, se `obstacles` vier, **substitui a lista inteira** (soft
  delete das antigas + `bulkCreate`); se não vier, os obstáculos ficam como estão.
  `delete` apaga (soft) os obstáculos junto, porque o paranoid não cascateia.
- `BaseController<T, D = Partial<T>>`: o 2º genérico (tipo do body) existe por
  causa do Scenario. Sem ele, `ObstacleDto[]` não é compatível com o
  `ObstacleModel[]` do `Partial<ScenarioModel>` e a sobrescrita de
  `create`/`update` não compila. Os outros controllers usam o default.

### Armadilha resolvida: `useDefineForClassFields`

Com `target: ES2023`, o TS liga `useDefineForClassFields` por padrão, o que faz os
campos declarados nos models (`name`, `status`, `waypoints`, ...) virarem campos de
classe reais que **encobrem** os getters/setters do Sequelize → atributos e
associações vinham `undefined` (foi o bug do `task.waypoints` no Orchestrator).
**Corrigido** com `"useDefineForClassFields": false` no `tsconfig.json`. Se um dia
os atributos voltarem a vir `undefined` ou aparecer o warning "declaring public
class fields", é essa flag.

## Pendente (próximos passos)

Itens já concluídos, resumidos (histórico completo nas seções acima):
`Position.Model.ts`/`Task.Model.ts` + associações; CRUD genérico
(`Base*`) de Robot/Task/Position/User com DTOs/Schema/Guard; auth básica
usuário/senha com toggle `AUTH_ACTIVATED`; `IndexModule`;
`ApiResponseInterface` via interceptor/filter globais.

`TaskModel.priority` tem `@Default(0)` (model + `init.sql`) e é opcional no
`TaskCreateDto`/`TaskSchema` - só `name` é obrigatório pra criar uma task.

Tabela de referência opcional (`robot_applications`, `robot_control_modes`,
só pra legibilidade de SQL/relatório) segue de baixa prioridade, sem data.

**Objetivo combinado: nível 2 de automação** (ver "Objetivo: controle
manual + automatizado" acima) - o plano abaixo está ordenado por
dependência real, cada bloco precisa do anterior:

**Status dos blocos abaixo (ver seções "CONSTRUÍDO", "recebimento" e
"Automação nível 1" acima):**
- **Bloco A (Task com conteúdo): FEITO** - `status` + `task_waypoints` + seed.
- **Bloco C (Protocolo): FEITO** - frame + motor encode/decode + payloads + selectors.
- **Bloco D (Transporte): FEITO em código** - interface (8), `SimulatorGatewayAdapter`
  (10) e `MariGatewayAdapter` (9) prontos, com `onFrameReceived` ligado no SwarmService.
  `GatewayModule` alterna por `GATEWAY_MODE`. Falta só validar com o gateway FÍSICO - ver
  seção "Rede Mari".
- **Bloco E (SwarmService): FEITO** - `Map` + `handleFrame` (11/12), job de status por
  `lastSync` (13), escrita throttled no Postgres (14) e emissão de eventos (15). Ver
  "Persistência de estado". Gate de calibração LH2 pra gravar posição: FEITO na
  API (depende da borda mandar o `lh2`).
- **Bloco F (Orchestrator): nível 1 e nível 2 FEITOS** (menos recarga) - atribuição
  automática task↔robô Auto + regras reativas (robô `Lost` solta a task, `waypoint_idx`
  no fim conclui) via `OrchestratorListener`. A regra de **bateria baixa** hoje é
  placeholder (só solta a task); a **recarga** foi adiada (ver "Adiado"). Ver
  "Automação nível 2".
- **Bloco G (WebSocket): FEITO** - `RobotWebsockets` empurra `robot:updates` (lote
  a cada ~33 ms) e `robot:status` (quando o status muda por timeout) ao front.
- **Bloco H (Rotas): FEITO** - 5 comandos + `GET /status` + atribuição **manual**
  (`PUT /orchestrator/robots/:address/assign`, usada pelo SemiAuto). A atribuição
  automática segue no Orchestrator.
- **Próximos pedaços lógicos**: (a) escrever o **`MqttGatewayAdapter`** pra conectar no
  **RobotSwarmSimulator** (guia completo em "Conexão com o RobotSwarmSimulator" abaixo —
  é o caminho pra rodar API + frota simulada sem hardware); (b) testar o transporte
  **Mari** com o gateway FÍSICO (código pronto, ver Passo 4.3); (c) **frontend** (ver
  SIMULADOR_PLANO.md); (d) recarga (adiada, ver "Adiado"); (e) suporte a lighthouse
  (calibração via SwarmIT `0xA1` na borda, gates de posição/atribuição na API -
  plano revisado e dividido borda × API em "Lighthouse (LH2)" abaixo).

### Lighthouse (LH2) - o que precisa ser feito - PENDENTE (plano revisado em 2026-10-15)

Premissa do dono: **a base station existe** (SteamVR Base Station 2.0; uma basta
para arena 2D). O plano antigo desta seção (levantado contra o PyDotBot 0.32.0)
mandava a homografia pelo payload `0x0E` da aplicação. **Isso não vale para o
firmware que está no robô.** Lido no fonte do par que usamos - DotBot-firmware
**1.23.0** (`apps-sandbox/dotbot/main.c` + dotbot-libs do submódulo), swarmit
**0.9.0** (`device/network_core/Source/main.c`, `testbed/controller.py`,
`testbed/protocol.py`) e PyDotBot **0.30.0** (`dotbot/calibration/lighthouse2.py`):

**Como a LH2 funciona nesse firmware**
- Quem calcula a posição é o **lado seguro** (bootloader do swarmit). A aplicação
  sandbox só chama `swarmit_localization_get_position()`. Ela **não trata o `0x0E`**
  `LH2_CALIBRATION_HOMOGRAPHY` - mandar por `DOTBOT_APP` não faz nada.
- A calibração vai pelo protocolo **SwarmIT** (`nextProto 0x10`), payload
  **`SWARMIT_LH2_CALIBRATION = 0xA1`**, uma mensagem por estação:
  `homography_count` (u32 LE) + `homography_index` (u32 LE) + 9 × **int32 LE**
  (valor × 1000, row-major) = 44 B depois do byte de tipo. Não é float32 (float32
  só a partir do firmware 1.24.0).
- Só é aceita com o robô em **Bootloader** (READY). Em Running o net core ignora.
- O índice 0 zera o buffer; quando chega o **último índice** o net core grava a
  página de config em flash e **reinicia o robô** (volta para Bootloader). A
  calibração persiste entre power-ons - é um envio por robô, não por boot.
- O swarmit manda cada matriz 5× (`COMMAND_MAX_ATTEMPTS`) com 0,3 s entre elas,
  porque o enlace não é confiável. Máximo 16 estações.
- **Confirmação**: o bloco DEVICE_INFO do SwarmIT (`0x8F`), que a borda já
  decodifica - `lh2HomographyCount` + `lh2Flags` (bit0 = `VALID`, bit1 =
  `FROM_FLASH`).
- **Arquivo de calibração**: gerado pelo `dotbot` 0.30.0 (ferramenta de
  calibração, robô em 4 pontos de um quadrado, 500 mm por padrão). TOML
  `schema_version = 1` em `~/.dotbot/calibrations/calibration-*.toml`, campo
  `[calibration].data_hex` = 1 B de contagem + N × 36 B; e o legado
  `~/.dotbot/calibration.out` com os mesmos bytes. Já está no formato do fio:
  é só fatiar, sem matemática nem OpenCV em TS.
- Atalho sem código nosso (útil pra validar o hardware antes): `dotbot swarm -n
  <porta> -b 1000000 lh2-calibration <arquivo>` com a borda DESLIGADA (mesma
  serial), ou `dotbot device flash-swarmit-sandbox ... -l <arquivo>` no
  provisionamento por cabo.

**O que o robô manda no `DOTBOT_ADVERTISEMENT` (1.23.0)**
- `calibrated` vem **fixo 0xFF** (comentário no fonte: o lado seguro ainda não
  expõe o estado por estação). Não serve pra decidir nada - a fonte da verdade
  é o DEVICE_INFO do SwarmIT, que **só existe no modo `mari`**.
- Sem fix ainda: `pos_x/pos_y` = **(0, 0)** (não `0xFFFFFFFF`); `direction`
  inválida = **-1000** (`DB_DIRECTION_INVALID`), não -1. O firmware descarta
  posição > 100000 mm e saltos > 500 mm entre fixes.
- `mode`, `waypoint_idx`, `waypoint_x/y`, pwm e encoders **vêm preenchidos** na
  1.23.0 (na 1.22.0 eram placeholders zerados). `waypoint_idx` chega a `count`
  quando o lote termina, então a regra de conclusão do Orchestrator
  (`waypoint_idx >= nº de pontos`) passa a funcionar.
- `LH2_WAYPOINTS` no formato antigo (`threshold` u16, `count` u8, N × (x u32,
  y u32)) - é o que nosso encoder já fala. Máximo **16 pontos**
  (`DB_MAX_WAYPOINTS`): o excedente é cortado em silêncio, e uma task com mais
  de 16 pontos nunca conclui.
- O fotodiodo do DotBot v3 fica 53,5 mm à frente do eixo (a posição é do
  fotodiodo); `direction` só é confiável depois que o robô anda.

**Versão de firmware**: ficar na **1.23.0** (par do PyDotBot 0.30.0 / swarmit
0.9.0, ver memória do toolchain). Conferir no `dotbot swarm ... status` que o
robô está mesmo com a sandbox 1.23.0 - se estiver na 1.22.0, regravar por OTA
antes (a 1.22.0 manda `waypoint_idx` zerado). Subir pra 1.24/1.25 muda o
`LH2_WAYPOINTS`, a homografia (float32) e, na 1.25, invalida calibrações e exige
swarmit 0.11.0 gravado por cabo - fica para depois, de propósito.

#### Borda (`Edge/server/src`) - o que fazer

1. `Enums/SwarmitPayloadType.enum.ts`: `SWARMIT_LH2_CALIBRATION = 0xA1`.
2. `Protocols/Swarmit/Swarmit.Protocol.ts`: `buildLh2Calibration(count, index,
   matrix36)` + spec comparando byte a byte com o `PayloadCalibrationData` do
   swarmit 0.9.0. Helper `isLh2Calibrated(info, expectedCount)` = contagem
   igual E bit `VALID`.
3. Leitor de calibração (arquivo novo em `config/`, ex. `lh2.config.ts`): env
   `LH2_CALIBRATION_FILE` (TOML schema 1 ou `.out`). Valida `1 + N×36`,
   `1 ≤ N ≤ 16` e a contagem; sem env = LH2 desligada (comportamento de hoje).
   Documentar no `.env.example`.
4. `adapter/Mari/SwarmitFleet.ts`: ação **`calibrate`** no `plan()`. Robô em
   Bootloader, com device-info, calibração carregada e `!isLh2Calibrated` →
   entra em `actions.calibrate` e **não** recebe START nesse ciclo. Orçamento
   de tentativas e intervalo próprios (como `startAttempts`/`lastStartAt`).
   Como o robô reinicia depois da última matriz, o `infoGen` muda, o device-info
   é pedido de novo e, já calibrado, o fluxo normal dá o START. Spec com
   timestamps na mão, igual à política de start.
5. `adapter/Mari/MariGateway.Adapter.ts`: o timer roda se `autoStart` **ou**
   calibração carregada; envia as N matrizes com `sendSwarmit` (endereçado, um
   robô por vez, nunca broadcast) e loga. Um método para **forçar** o reenvio
   (zera o "já confirmado" do nó) quando a arena for recalibrada.
6. Rota `POST /v1/lh2/calibration/push` (opcional `{ address }`) chamando esse
   método, e `GET /v1/lh2/calibration` com o que está carregado + estado por
   robô. Fora do modo `mari` responde que não se aplica.
7. `Classes/Swarm/Swarm.Service.ts` - `positionOf`: (0,0) = sem fix (`null`);
   `direction` -1000 ou -1 = `null`; manter o `0xFFFFFFFF` por compatibilidade.
8. `Robot.State.ts`: campo **`lh2: { valid, deviceCount } | null`** no
   `robot:state` e no `GET /v1/robots` - **exatamente esses nomes**, que são os
   do `Lh2Data` da API (`deviceCount` = `lh2HomographyCount` do DEVICE_INFO;
   `valid` = bit `VALID` do `lh2Flags`). Nome diferente chega `undefined` na API
   sem erro de compilação. `null` = transporte sem SwarmIT
   (simulador/MQTT) - **não pode quebrar a frota simulada**. Precisa de um jeito
   opcional do adapter informar isso (ex. método opcional no
   `GatewayAdapter.interface`), sem o `SwarmService` conhecer o Mari.
9. `Classes/Commands/DTO/waypoints.dto.ts`: `ArrayMaxSize(16)` (+ schema do
   Swagger).
10. Atualizar `Edge/README.md` com o contrato novo (`lh2` no estado, rotas).

#### Backend (`Backend/server/src`) - FEITO (2026-10-15)

Regra que vale em todos os itens: **`lh2 === null` = "não sei"** (transporte sem
SwarmIT: simulador/MQTT, ou borda que ainda não manda o campo - o `handleState`
faz `edgeState.lh2 ?? null`). Nesse caso tudo segue como antes; só `lh2`
presente e inválido bloqueia algo.

1. `Classes/Edge/Edge.Types.ts`: `EdgeRobotState.lh2: Lh2Data | null`, com
   `Lh2Data = { valid, deviceCount }`.
2. `Classes/Swarm/Swarm.Service.ts`: o `RobotState` guarda `lh2` e `position`;
   o `persistRobot` grava `robots.calibrated` **só quando muda**, no mesmo
   throttle de status/bateria (`persisted`). **Divergência do plano**: grava
   **1/0** (calibrado e válido / não), não a contagem de estações. `lh2` null não
   mexe na coluna. Não usa o `calibrated` do advertisement (0xFF fixo).
3. Gate de posição no `persistPosition`: LH2 com `lh2` presente e não `valid`
   (ou `deviceCount` 0) é descartada antes do throttle; GPS e `lh2` null gravam
   como antes.
4. Gate de atribuição: `SwarmService.taskBlockReason(address)` devolve o motivo
   (sem estado da borda / calibração inválida / sem posição) ou `null`; o
   `OrchestratorService.robotRejection` usa ele no automático (filtra os livres)
   e no manual (409 com o motivo). **Divergência do plano**: a decisão lê a
   **memória**, não o banco - no simulador o `lh2` é null e a coluna fica 0, um
   filtro `calibrated > 0` no `getFreeRobots` bloquearia a frota inteira. O
   `OrchestratorModule` importa o `SwarmModule` (sem ciclo).
5. Máximo de 16 waypoints: `MAX_WAYPOINTS` + `@ArrayMaxSize` no
   `waypoints.dto.ts` (e `maxItems` no Swagger); no Orchestrator via
   `taskRejection` (automático pula, manual 400). Ainda não há rota que crie
   waypoints de task (só o seed) - quando existir, validar lá também.
6. `calibrated` já chegava ao front: `robot:new` e `GET /robots` mandam o
   `RobotModel` inteiro.

Com a borda atual (sem `lh2`), a única mudança visível é que robô sem posição
não recebe mais task. O resto liga quando a borda fizer os itens 7-9 + o campo
`lh2` (item 8), e resolve as tasks presas em `InProgress`.

**Fora deste pacote (conhecido)**: ao receber task nova o robô pode mandar um ou
dois advertisements com o `waypoint_idx` da task anterior antes do primeiro
passo de controle; se a task nova tiver o mesmo número de pontos ou menos, o
Orchestrator pode concluí-la na hora. Raro; tratar depois (ex. ignorar
`waypoint_idx` até ver `mode` Auto com `waypoint_idx` < total).

**Validação no hardware (ordem)**: (1) calibrar com a ferramenta do `dotbot`
0.30.0 e conferir o arquivo; (2) borda com `LH2_CALIBRATION_FILE` + robô em
Bootloader → ver o envio, o reboot e o device-info com `1 basestation (valid,
from flash)`; (3) START → advertisement com posição ≠ (0,0); (4) task de 1-2
pontos em Auto → robô anda e a task conclui por `waypoint_idx`.

#### Referência: matriz de versões e formatos das releases novas (1.24+)

Mantido do levantamento de 2026-10-04 (PyDotBot `main` 0.32.0) - só vale se o
firmware for atualizado.

**Matriz de versões** (as três saem juntas; misturar quebra):

| Firmware | `dotbot-libs` | PyDotBot | O que muda pra nós |
| --- | --- | --- | --- |
| 1.22.0 / 1.23.0 (1.23.0 no robô) | ≤ 0.3.0 | ≤ 0.30.0 | formato antigo - é o que nosso encoder/decoder falam; `waypoint_idx`/`mode` zerados só na 1.22.0 |
| **1.24.0** (2026-09-28) | 0.4.0 (pré-tag) | 0.31.0 | **formato novo do `LH2_WAYPOINTS`** (lotes com pose, `batch_id`, limite de velocidade, relatório de conclusão - PR DotBot-libs#35); advertisement estendido; homografia em float32 (#31); EKF odometria+LH2 |
| **1.25.0** (2026-10-01) | 0.5.0 | 0.32.0 | modelo pinhole da LH2 - **quebra calibrações antigas** (recalibrar); calibração schema 3; exige **swarmit 0.11.0** gravado antes (apps vão OTA depois) |

Formatos novos (PyDotBot `protocol.py`, 0.32.0):
- `LH2_WAYPOINTS`: `threshold`(2) `count`(1) `waypoints`(N×8: x,y int32) `batch_id`(1)
  `heading_tol_deg`(1) `pass_mm`(2) `headings`(N×2, com sinal).
- `DOTBOT_ADVERTISEMENT`: o prefixo atual + `waypoints_status`(1) `waypoints_reason`(1)
  `batch_id`(1) `max_speed_10mm`(1) `axle_x`(2) `axle_y`(2). Nosso decoder lê só o
  prefixo, então não quebra; o encoder de waypoints quebra.
- `LH2_CALIBRATION_HOMOGRAPHY` (0x0E): `index`(1) + 9 `float32` row-major (36 B) = 37 B.

### Adiado: comportamento de recarga (bateria baixa) - DECISÃO DE DESIGN PENDENTE

O dono do projeto decidiu **deixar a recarga pra depois** (precisa pensar no
modelo antes de implementar). Hoje o `OrchestratorService.onAdvertisement`, no
branch de bateria baixa (`batteryVolts <= LOW_BATTERY_VOLTS`, valor cru vem em
**mV**, divide por 1000 pra Volts), só faz `resetTask` - **solta a task de volta
pra fila e não faz nada com o robô**. Isso é um placeholder, não a recarga de
verdade.

Um protótipo de recarga chegou a ser escrito e **revertido** (estado `Charging`
no `RobotStatus`, estação como config `orchestrator.config.ts`, `startCharging`/
`finishCharging`, filtro do `getFreeRobots` excluindo `Charging`) - foi tudo
desfeito de propósito. Se for retomar, **não** copiar aquele protótipo cru:
ele tratava recarga como "um robô, uma estação infinita", que é justamente o
que está errado.

Questões de design a resolver ANTES de implementar (levantadas pelo dono):
- **Estações são recurso finito.** Se há N estações e mais de N robôs precisando,
  vira fila de espera *pela estação* - um mini-escalonador só pra recarga, não
  só um "vai pro ponto (x,y)".
- **Evitar corrida por estação.** Dois robôs mandados pra mesma estação ao mesmo
  tempo. Precisa "reservar"/ocupar a estação.
- **Saber quem já está carregando** pra não remandar, e quando liberar (histerese
  de bateria: entra no Charging abaixo de X V, só sai acima de Y V > X, pra não
  ficar oscilando).
- **Recarga é `Task` ou é estado do robô?** Se virar `Task` de verdade (waypoint =
  estação), entra no mesmo pipeline que já existe - mas precisa de prioridade alta
  e de reserva da estação. Se for só estado (`Charging`), é mais simples mas a
  gestão da estação fica por fora do pipeline de tasks.

Enquanto não for decidido, o branch de bateria baixa fica como está (só
`resetTask`). O `RobotControlMode.SemiAuto` e a atribuição manual
(`PUT /orchestrator/robots/:address/assign`) **não** dependem da recarga e já
estão prontos.

**A. Schema/model** (rápido, sem dependência de nada)
1. `TaskModel` ganha `status` (pendente/em_andamento/concluída/cancelada) -
   sem isso não dá pra saber quais tasks estão livres pra atribuir.
2. `TaskModel` ganha conteúdo de missão real: tabela `task_waypoints`
   (`task_id`, `order`, `x`, `y`) - sem isso não tem o que mandar pro robô.

**B. Dependências novas no `package.json`**
3. `serialport` - USB com o gateway de rádio (bloco D).
4. `@nestjs/websockets` + `socket.io` (ou `ws`) - bloco G.
5. `@nestjs/event-emitter` - desacopla `SwarmService` do `Orchestrator`
   (opcional, mas evita acoplamento direto entre as duas classes).

**C. Módulo `Protocol`** (mirror de `dotbot/protocol.py`)
6. Encode/decode dos payloads binários (`PayloadCommandMoveRaw`,
   `PayloadCommandRgbLed`, `PayloadDotBotAdvertisement`,
   `PayloadLH2Waypoints`, etc.) usando `Buffer`.
7. Frame wrapper (header + payload, endereçado por `address`).

**D. Módulo de transporte (`GatewayAdapter`)**
8. Interface comum (`send(address, payload)`, `onFrameReceived(callback)`).
9. `SerialGatewayAdapter` (hardware real via USB).
10. `SimulatorGatewayAdapter` (fake, pra testar sem hardware).

> **Controle manual já funciona só com C + D prontos** - não depende de
> `Task`/`SwarmService`/`Orchestrator` (blocos E/F) de jeito nenhum. Ou
> seja: dá pra testar `move-raw`/`rgb-led`/`waypoints` direto num robô
> específico (endereçado por `address`) assim que o Protocolo e o
> Transporte existirem, sem esperar a automação de tasks ficar pronta.
>
> **Ordem de teste recomendada**: construir C+D, testar o controle manual
> de ponta a ponta usando o `SimulatorGatewayAdapter` (sem precisar do
> robô físico o tempo todo) e só depois subir pra E/F/G (automação).

**E. `SwarmService`** (estado quente, mirror de `Controller.dotbots`)
11. `Map<address, RobotLiveState>` em memória.
12. Processa frame recebido: atualiza posição/bateria/`waypoint_idx`.
13. Job periódico (1s) recalculando status Active/Inactive/Lost a partir
    de `lastSync` (igual `_dotbots_status_refresh` do PyDotBot).
14. Throttling de escrita no Postgres (não grava a cada pacote bruto).
15. Emite eventos quando algo relevante muda (status mudou, bateria cruzou
    limite, `waypoint_idx` chegou no fim).

**F. `Orchestrator`** (peça nova, não existe no PyDotBot - é o "cérebro"
adaptativo pro nível 2, inspirado na ideia de orquestração do `swarmit`)
16. Escuta os eventos do `SwarmService`.
17. Atribuição automática por prioridade (nível 1), disparada por evento
    (task criada / robô ficou livre / robô novo entrou na rede).
18. Regras de nível 2: robô `Lost` com task → libera a task; bateria baixa
    → interrompe/retorna e libera a task; `waypoint_idx` no fim → marca
    task concluída e libera o robô.

**G. `RobotsGateway`** (WebSocket, mirror de `DotBotNotificationCommand`)
19. Emite pro front `NEW_DOTBOT`/`UPDATE`/`RELOAD` + eventos próprios
    (`TASK_REASSIGNED`/`TASK_COMPLETED`).
20. Recebe comando do front em tempo real (joystick manual via socket, não
    só REST).

**H. Rotas REST específicas do protocolo** (precisam de C+D pra funcionar
de verdade, não só retornar erro)
21. `GET /robots/:address`, `PUT /robots/:address/move-raw`, `/rgb-led`,
    `/waypoints`, `/control-mode` (mapeando `dotbot/server.py` - `address`,
    não `uuid`, porque são endereçadas fisicamente).
22. `PUT /robots/:address/task/:taskId` - atribuição manual de task, que
    também aciona o `Orchestrator` (bloco F).

## Rede Mari (transporte real - EM ESCOPO)

> Desde 2026-10-10 quem abre a serial é a **borda** (`Edge/server`, `GATEWAY_MODE=mari`
> no `.env` dela), não a API - ver "Divisão API × borda".

Decidido pelo dono do projeto: o sistema **tem** que funcionar com o robô e o
gateway **reais** - a Mari está no escopo, não é "trabalho futuro". Pesquisa
feita na fonte (pacotes `marilib` e repo `DotBots/mari`):

- **A parte de rádio (TSCH sobre BLE 2Mbps, channel-hopping) mora no FIRMWARE do
  gateway (nRF5340), NÃO no backend.** O host (nosso NestJS) só troca pacotes
  **enquadrados** com o gateway via **USB serial** (`/dev/ttyACM0`, 1000000 baud).
  Do nosso lado é enquadramento de bytes + serial, não rede de rádio - cabe em TS.
- **Pilha no fio (de dentro pra fora):** (1) nosso DotBot Packet (payloadType +
  body) = `next_proto DOTBOT_APP 0x11`; (2) **Mari Frame** - header próprio
  (`version=3`, `type`, `network_id(2)`, `destination(8)`, `source(8)`,
  `next_proto(1)`) + payload; (3) prefixo **EdgeEvent** (1 byte:
  `NODE_DATA`/`NODE_JOINED`/`NODE_LEFT`); (4) **HDLC** enquadrando tudo pro UART.
- **Pra falar com o gateway real**, um `MariGatewayAdapter` (implementando a
  interface `GatewayAdapter` - nada acima muda) precisa de: `serialport` (npm),
  codec **HDLC** (portar `serial_hdlc.py`), build/parse do **Mari Frame header**,
  e tratar os **EdgeEvent**. Nosso DotBot Packet entra como payload do Mari Frame.
  Dá pra **validar byte a byte contra o `marilib`** (gera no Python, compara),
  como já fizemos com o protocolo do DotBot.

**Decisão tomada: caminho A (TS puro).** O dono está reimplementando **na mão**
(exercício de aprendizado do TCC), validando cada peça **byte a byte contra o
`marilib`** (Python instalado no ambiente: `python3` importa `marilib`; gere o
frame de referência e compare com a saída do TS).

**Estrutura real dos arquivos** (nomes escolhidos pelo dono, diferentes de um
rascunho anterior):

```
src/Protocols/Mari/
  Hdlc/
    Fcs16Table.ts     - tabela CRC-16 (256 valores; constante do padrão, copiada exata)
    HdlcHelper.ts     - static frameCheckUpdate (FCS), escapeByte, unescapeStep
    HdlcCodec.ts      - hdlcEncode / hdlcDecode (frame completo de uma vez)
    HdlcHandler.ts    - máquina de estados byte-a-byte (Idle/Receiving/Ready) p/ a serial
    Hdlc.ts           - barrel (reexporta os 3)
  Mari.Protocol.ts    - classe MariProtocol: build/parseMariHeader (21B),
                        build/parseMariFrame, wrapEdgeEvent
  Mari.Payload.ts     - interfaces MariHeader / MariFrame
src/Enums/
  Hdlc.Enum.ts        - FLAG=0x7e, ESCAPE=0x7d, *_ESCAPED, FCS_INIT=0xffff, FCS_OK=0xf0b8
  HdlcState.Enum.ts   - Idle / Receiving / Ready
  NextProto.enum.ts   - DOTBOT_APP=0x11 (o nosso), MARI_INTERNAL=0x01, UNKNOWN=0xff
  EdgeEvent.enum.ts   - NODE_JOINED=1, NODE_LEFT=2, NODE_DATA=3, NODE_KEEP_ALIVE=4, GATEWAY_INFO=5
src/adapter/Mari/MariGateway.Adapter.ts  - o adapter (FEITO - implementado conforme o guia abaixo)
src/config/mari.config.ts                - { port, baudrate, networkId } via env
                                           MARI_PORT / MARI_BAUDRATE / MARI_NETWORK_ID
```

**Status por etapa:**
- **HDLC: FEITO e validado** - 8/8 doctests do marilib + round-trips + streaming
  em pedaços irregulares. (Bugs pegos no caminho: precedência no FCS `(fcs^byte)&0xff`,
  faltava a FLAG de fechamento no encode, `frame.length-1` no decode.)
- **Mari protocol: FEITO e validado** - header (7/7 vs marilib, 2 endereços) +
  frame + EdgeEvent + round-trip do `parseMariFrame`. (`destination` e `source` são
  8 bytes → string hex + `BigUInt64LE`; `networkId` é 2 bytes → `number`.)
- **`MariGatewayAdapter`: FEITO** - implementado (bate byte a byte com o guia abaixo).
- **GatewayModule toggle + `npm i serialport`: FEITO** - `serialport@^12` no package.json e instalado; `GatewayModule` alterna o adapter por `GATEWAY_MODE`. Falta só testar com o gateway FÍSICO (Passo 4.3).

Os enums/vars de ambiente já estão no `.env` e `.env.example`: `GATEWAY_MODE`
(simulator|mari), `MARI_PORT`, `MARI_BAUDRATE=1000000`, `MARI_NETWORK_ID=0x0001`.

### Passo 3 - MariGatewayAdapter (guia pra retomar em qualquer máquina)

Vai em `src/adapter/Mari/MariGateway.Adapter.ts`. Implementa `GatewayAdapter`
(`send` + `onFrameReceived`) e `OnModuleInit` (abre a serial no boot). Junta o
`HdlcCodec` + `HdlcHandler` + `MariProtocol` + `serialport`.

```ts
@Injectable()
export class MariGatewayAdapter implements GatewayAdapter, OnModuleInit {
    private port: any = null;
    private readonly codec = new HdlcCodec();
    private frameCallback: ((frame: Buffer) => void) | null = null;
    private readonly hdlc = new HdlcHandler((p) => this.onEdgePayload(p));

    onModuleInit(): void { this.connect(); }

    private connect(): void {
        try {
            const { SerialPort } = require("serialport"); // lazy: nativo, só p/ modo mari
            this.port = new SerialPort({ path: mariConfig.port, baudRate: mariConfig.baudrate });
            this.port.on("data", (chunk: Buffer) => this.hdlc.push(chunk));
            this.port.on("error", (e: Error) => console.error("[MARI] serial:", e.message));
            this.port.on("open", () => console.log(`[MARI] conectado em ${mariConfig.port}`));
        } catch (error) {
            console.error("[MARI] não abriu a serial (serialport instalado? porta certa?)", error);
        }
    }

    send(destination: string, payloadType: PayloadType, body: Buffer): void {
        const packet = Buffer.concat([Buffer.from([payloadType]), body]); // DotBot Packet
        const header: MariHeader = {
            version: 3, type: 16, networkId: mariConfig.networkId,
            destination, source: "0000000000000000", nextProto: NextProto.DOTBOT_APP,
        };
        const frame = MariProtocol.buildMariFrame(header, packet);
        const hdlc = this.codec.hdlcEncode(MariProtocol.wrapEdgeEvent(EdgeEvent.NODE_DATA, frame));
        if (!this.port) { console.error("[MARI] serial não conectada"); return; }
        this.port.write(hdlc);
    }

    onFrameReceived(callback: (frame: Buffer) => void): void { this.frameCallback = callback; }

    private onEdgePayload(payload: Buffer): void {
        if (payload.length < 1 || payload[0] !== EdgeEvent.NODE_DATA) return;
        const mari = MariProtocol.parseMariFrame(payload.subarray(1));
        if (mari.header.nextProto !== NextProto.DOTBOT_APP) return;
        this.frameCallback?.(this.toInternalFrame(mari));
    }

    // Traduz o Mari frame pro formato interno de 18B (source@10 + payloadType@18)
    // que o SwarmService já lê - por isso Swarm/Robot/Orchestrator não mudam.
    private toInternalFrame(mari: MariFrame): Buffer {
        const header = Buffer.alloc(18);
        header.writeUInt8(1, 0);   // version
        header.writeUInt8(16, 1);  // type = DATA
        header.writeBigUInt64LE(BigInt("0x" + mari.header.destination), 2);
        header.writeBigUInt64LE(BigInt("0x" + mari.header.source), 10);
        return Buffer.concat([header, mari.payload]); // header + (payloadType + body)
    }
}
```

Imports: `Injectable`/`OnModuleInit` (@nestjs/common), `GatewayAdapter`, `PayloadType`,
`HdlcCodec`/`HdlcHandler` (de `Protocols/Mari/Hdlc`), `MariProtocol` +
`MariHeader`/`MariFrame`, `NextProto`/`EdgeEvent`, `mariConfig`.

Validar o `send` (cadeia inteira até o HDLC) contra o marilib, como no HDLC/protocolo.

### Passo 4 - ligar (o que falta pro hardware)

1. **`GatewayModule` escolhe por env** (FEITO - implementado exatamente assim):
   ```ts
   const GatewayAdapterClass =
       process.env.GATEWAY_MODE === "mari" ? MariGatewayAdapter : SimulatorGatewayAdapter;
   // providers: [{ provide: GATEWAY_ADAPTER, useClass: GatewayAdapterClass }]
   ```
2. **`npm i serialport`** no ambiente com o hardware (nativo; já está no `package.json`).
3. No `.env`: `GATEWAY_MODE=mari`, `MARI_PORT` (Windows: `COM3`), conferir `MARI_NETWORK_ID`
   com o firmware. Testar com o gateway físico.

> **Achado importante**: o `SerialAdapter` "cru" do PyDotBot (nosso frame de 18B do
> `Protocol.ts`) está **deprecado** - o gateway real hoje só fala Mari. Nosso frame
> de 18B agora é um formato **interno** (usado pelo simulador e pra alimentar o
> SwarmService); o que vai no fio real é o Mari frame.
>
> **Melhorias opcionais** (não feitas): tratar `GATEWAY_INFO` pra aprender o
> network_id dinamicamente, e usar `NODE_JOINED`/`NODE_LEFT` pra presença de nós.

## Conexão com o RobotSwarmSimulator (transporte MQTT — EM ESCOPO)

> Desde 2026-10-10 quem conecta no broker é a **borda** (`Edge/server`, `GATEWAY_MODE=mqtt`
> no `.env` dela); a API só fala com a borda - ver "Divisão API × borda".

Além do gateway FÍSICO (serial/HDLC, seção "Rede Mari"), existe um repo
separado — **RobotSwarmSimulator** (TypeScript/Vite) — que **impersona gateway
+ frota** sem hardware nenhum, pra desenvolver e testar o backend contra uma
frota simulada. Ele fala o **mesmo** protocolo (Mari frame v3 de 21 B +
payloads DotBot já validados aqui), mas **NÃO fala serial** — só **MQTT** (via
um broker Mosquitto). Então, pra a API conversar com o simulador, falta um
**terceiro** adapter: o `MqttGatewayAdapter`, irmão do `MariGatewayAdapter`.

**Estado atual (pendente):** hoje o `GATEWAY_MODE` só tem `simulator` (adapter
fake, que só loga hex/emite robô falso interno — **não** conecta em broker
nenhum) e `mari` (serial/HDLC, hardware físico). **Não existe adapter MQTT**;
`mqtt` nem está no `package.json`. Logo, backend e RobotSwarmSimulator **não se
conectam** enquanto este adapter não for escrito. É o item que o `PLANO.md` do
simulador lista como risco/pendência do lado backend.

### Como o simulador espera a conversa (fronteira MQTT)

Dois tópicos, namespaced pelo NETID (network_id em **4 hex MAIÚSCULOS**):

```text
/mari/{NETID}/to_edge     # comandos  descendo  — CLOUD → gateway
/mari/{NETID}/to_cloud    # telemetria subindo  — gateway → CLOUD
```

- Payload MQTT = **`base64( [1 B EdgeEvent] + Mari frame )`**, QoS 0, MQTT v5.
  É o **mesmo** stream de bytes do serial, só que relayado por MQTT em vez de
  enquadrado em HDLC.
- O backend entra como o lado **CLOUD** (o oposto do edge): **publica** comandos
  em `to_edge` e **assina** telemetria em `to_cloud`. O simulador faz o inverso
  (assina `to_edge`, publica `to_cloud`).

### Por que um adapter novo e não reusar o Mari

O `MariGatewayAdapter` já monta/desmonta o `[EdgeEvent] + Mari frame` certo — só
que enquadra em **HDLC sobre serial**. O `MqttGatewayAdapter` é o **mesmo**
adapter com **4 trocas** (todo o resto — `buildMariFrame`/`wrapEdgeEvent`/
`toInternalFrame` — é idêntico):

1. `serialport` → `mqtt` (mqtt.js).
2. `HdlcCodec.hdlcEncode(wire)` → `wire.toString("base64")`.
3. `this.port.write(hdlc)` → `this.client.publish(toEdge, b64, { qos: 0 })`.
4. `this.port.on("data", chunk => hdlc.push(chunk))` (máquina HDLC byte-a-byte) →
   `client.on("message", (t, p) => this.onCloudMessage(p))` decodificando base64
   de uma vez (mensagem MQTT já chega inteira, não precisa de máquina de estados).

### Passo 5 — MqttGatewayAdapter (guia pra retomar em qualquer máquina)

Vai em `src/adapter/Mqtt/MqttGateway.Adapter.ts`. Implementa `GatewayAdapter`
(`send` + `onFrameReceived`) + `OnModuleInit` (conecta no broker no boot) +
`OnModuleDestroy` (fecha).

```ts
import { Injectable, OnModuleInit, OnModuleDestroy } from "@nestjs/common";
import { connect, MqttClient } from "mqtt";
import { GatewayAdapter } from "../GatewayAdapter.interface";
import { PayloadType } from "src/Enums/PayloadType.enum";
import { MariProtocol } from "src/Protocols/Mari/Mari.Protocol";
import { MariHeader, MariFrame } from "src/Protocols/Mari/Mari.Payload";
import { NextProto } from "src/Enums/NextProto.enum";
import { EdgeEvent } from "src/Enums/EdgeEvent.enum";
import { Protocol } from "src/Protocols/Protocol";
import { mqttConfig } from "src/config/mqtt.config";

// NETID = network_id em 4 hex MAIÚSCULOS (igual marilib/simulador).
const netid = (n: number) => n.toString(16).padStart(4, "0").toUpperCase();
const toEdgeTopic  = (n: number) => `/mari/${netid(n)}/to_edge`;   // comandos (backend → sim)
const toCloudTopic = (n: number) => `/mari/${netid(n)}/to_cloud`;  // telemetria (sim → backend)

@Injectable()
export class MqttGatewayAdapter implements GatewayAdapter, OnModuleInit, OnModuleDestroy {
    private client: MqttClient | null = null;
    private frameCallback: ((frame: Buffer) => void) | null = null;
    private readonly toEdge  = toEdgeTopic(mqttConfig.networkId);
    private readonly toCloud = toCloudTopic(mqttConfig.networkId);

    onModuleInit(): void {
        this.client = connect(mqttConfig.url, { protocolVersion: mqttConfig.protocolVersion });
        this.client.on("connect", () => {
            console.log(`[MQTT] conectado em ${mqttConfig.url} — assinando ${this.toCloud}`);
            this.client!.subscribe(this.toCloud, { qos: 0 });
        });
        this.client.on("message", (topic, payload) => {
            if (topic !== this.toCloud) return;
            this.onCloudMessage(payload.toString());
        });
        this.client.on("error", (e) => console.error("[MQTT] erro:", e.message));
    }

    onModuleDestroy(): void { this.client?.end(); }

    // Igual ao MariGatewayAdapter, mas publica base64 em to_edge em vez de HDLC na serial.
    send(destination: string, payloadType: PayloadType, body: Buffer): void {
        const packet = Buffer.concat([Buffer.from([payloadType]), body]); // DotBot Packet
        const header: MariHeader = {
            version: 3, type: 16, networkId: mqttConfig.networkId,
            destination, source: "0000000000000000", nextProto: NextProto.DOTBOT_APP,
        };
        const frame = MariProtocol.buildMariFrame(header, packet);
        const wire  = MariProtocol.wrapEdgeEvent(EdgeEvent.NODE_DATA, frame); // [EdgeEvent]+Mari
        if (!this.client) { console.error("[MQTT] cliente não conectado"); return; }
        this.client.publish(this.toEdge, wire.toString("base64"), { qos: 0 });
    }

    onFrameReceived(callback: (frame: Buffer) => void): void { this.frameCallback = callback; }

    // to_cloud → base64([EdgeEvent]+Mari frame). Só NODE_DATA de app DotBot vira
    // frame interno pro SwarmService (JOINED/LEFT/KEEP_ALIVE/GATEWAY_INFO ignorados por ora).
    private onCloudMessage(b64: string): void {
        const wire = Buffer.from(b64, "base64");
        if (wire.length < 1 || wire[0] !== EdgeEvent.NODE_DATA) return;
        const mari = MariProtocol.parseMariFrame(wire.subarray(1));
        if (mari.header.networkId !== mqttConfig.networkId) return; // rede alheia
        if (mari.header.nextProto !== NextProto.DOTBOT_APP) return; // swarmit fica de fora por ora
        this.frameCallback?.(this.toInternalFrame(mari));
    }

    // Mari frame → frame interno de 18B (source@10 + payloadType@18) que o SwarmService
    // já lê. IDÊNTICO ao MariGatewayAdapter — Swarm/Robot/Orchestrator não mudam.
    private toInternalFrame(mari: MariFrame): Buffer {
        const header = Protocol.buildHeader(mari.header.destination, 1, 16, mari.header.source);
        return Buffer.concat([header, mari.payload]);
    }
}
```

### Config — `src/config/mqtt.config.ts`

```ts
import 'dotenv/config';
// Broker do RobotSwarmSimulator. networkId compartilha o MARI_NETWORK_ID (mesmo
// NETID nos dois transportes) e TEM que bater com o `network.id` do cenário
// carregado no simulador (exemplo.json usa "1200" → MARI_NETWORK_ID=0x1200).
export const mqttConfig = {
    url: process.env.MQTT_URL ?? "mqtt://localhost:1883",
    networkId: Number(process.env.MARI_NETWORK_ID ?? 0x1200),
    protocolVersion: (process.env.MQTT_PROTOCOL_VERSION === "4" ? 4 : 5) as 4 | 5,
};
```

### GatewayModule — 3º modo

O `GatewayModule` passa a alternar por 3 valores de `GATEWAY_MODE`:

```ts
const GatewayAdapterClass =
    process.env.GATEWAY_MODE === "mari" ? MariGatewayAdapter :
    process.env.GATEWAY_MODE === "mqtt" ? MqttGatewayAdapter :
    SimulatorGatewayAdapter; // default: fake
// providers: [{ provide: GATEWAY_ADAPTER, useClass: GatewayAdapterClass }]
```

`RobotModule`/`SwarmModule` continuam importando o `GatewayModule` — nada além
do módulo muda (mesma instância compartilhada, mesmo `onFrameReceived`).

### Dependência + broker

- **`npm i mqtt`** no `Backend/server` (a mesma lib do simulador; funciona em
  node via `mqtt://` e no browser via `ws://`).
- **Broker**: o jeito mais simples é **reusar o Mosquitto do RobotSwarmSimulator**
  (`docker compose up -d` lá no repo do simulador — expõe `1883` TCP pro backend
  e `9001` WS pro simulador no browser). Alternativa: copiar o serviço
  `mosquitto` (eclipse-mosquitto:2 + `mosquitto.conf` com os dois listeners)
  pro `docker-compose.yml` do Backend, ao lado do Postgres.

### network_id TEM que bater (pega comum)

O `exemplo.json` do simulador usa `network.id = "1200"`. Se o backend ficar no
default `MARI_NETWORK_ID=0x0001`:
- o **tópico** não casa (`/mari/0001/...` do backend vs `/mari/1200/...` do sim);
- e mesmo que casasse, o simulador **dropa** o comando (`network_id ... não é o
  nosso`).

Então no `.env` do backend: `GATEWAY_MODE=mqtt` + `MARI_NETWORK_ID=0x1200`
(ou trocar o `network.id` do cenário pra `0001` — mas é mais fácil ajustar o
backend).

### Ordem de subida (ponta a ponta)

```bash
# 1) Postgres do backend (schema)
cd Backend && docker compose up -d

# 2) Broker MQTT (no repo do simulador)
cd RobotSwarmSimulator && docker compose up -d      # Mosquitto: 1883 (TCP) + 9001 (WS)

# 3) Gateway simulado (frota fake publicando telemetria / obedecendo comandos)
npm install                                          # 1ª vez
MQTT_URL=mqtt://localhost:1883 npm run gateway       # usa scenarios/exemplo.json (NETID 1200)

# 4) Borda no modo MQTT
cd Edge/server
# .env: GATEWAY_MODE=mqtt, MARI_NETWORK_ID=0x1200, MQTT_URL=mqtt://localhost:1883
npm install && npm run start:dev

# 5) API (fala só com a borda: EDGE_URL=http://localhost:3001)
cd Backend/server
npm install && npm run start:dev
```

Validação: o log da borda deve mostrar `[MQTT] conectado ... assinando
/mari/1200/to_cloud` e o da API `[EDGE] conectado na borda`; em segundos a borda
decodifica os advertisements da frota e o auto-cadastro da API cria os robôs. Conferir em `GET /robots/:address/status`
(ex.: `BDF2B04BC00D2725`, do `exemplo.json`) e mandar um comando de volta com
`PUT /robots/:address/move-raw` — o log do gateway simulado deve mostrar o
`⇩ move-raw` chegando.

> **Dois jeitos de conectar o simulador na API:**
> 1. **Gateway headless** — `npm run gateway` (`gateway-run.ts` → `MqttLink`),
>    sem tela, conecta em `mqtt://localhost:1883`. Bom pra deixar rodando.
> 2. **UI do navegador** — `npm run dev` → modo Simular tem um botão **"Conectar
>    à API"** (default `ws://localhost:9001`). Ligado, o `useWorld` passa a
>    dirigir o World por um `SimGateway` (autoTick:false, `step()` chamado pelo
>    próprio loop de rAF — fonte de tempo única, sem duplo tick) plugado num
>    `MqttLink` sobre WebSocket. Aí a frota **que você vê e edita na tela** é a
>    mesma que o backend enxerga e comanda. Desligado, roda 100% local (como
>    antes). É por isso que o Mosquitto expõe 1883 (TCP, gateway/backend) **e**
>    9001 (WebSocket, browser).
>
> Nos dois casos a borda precisa estar em `GATEWAY_MODE=mqtt` e com o
> `MARI_NETWORK_ID` batendo com o `network.id` do cenário (0x1200 no exemplo).

> **Swarmit (orquestração) fica de fora por ora**: o `onCloudMessage` filtra
> `next_proto === DOTBOT_APP`, então frames swarmit (`SWARMIT_TESTBED`) são
> ignorados. Se um dia for integrar o lado swarmit, é aqui que entra (+ decode
> dos payloads `0x80..0xA2`).

## Don't

- Não colocar enums de protocolo (`RobotApplication`, `RobotControlMode`,
  `PositionSource`) dentro de arquivos de `Model/` - eles vão ser usados
  pelo módulo de Protocolo também, que não deve depender de Sequelize.
- Não gravar no Postgres em cima de cada pacote recebido do robô
  (`direction`, heading, LED) - isso é estado de memória, não de banco.
- Não recriar a tabela `status` como lookup pra `robots.status` - é
  recalculada o tempo todo a partir de `lastSync`, não escolhida.
- Não confundir `uuid` (chave interna do Postgres) com `address` (chave
  física do protocolo) - frames de rádio são endereçados por `address`.
- Não gravar nem comparar `address` sem passar por `normalizeAddress`
  (`src/Helpers/Address.ts` na API; `Protocol.normalizeAddress`/`Protocol.readAddress`
  na borda, ao ler dos bytes). A forma canônica é hex em
  **MAIÚSCULAS** (igual swarmit/CLI). O `toString(16)` devolve minúsculas e o
  Postgres compara com caixa: antes disso, robô cadastrado em maiúsculas não
  casava com o que chegava da rede, o auto-cadastro criava uma duplicata em
  minúsculas e o status ia pra ela. O banco tem `CHECK robots_address_upper`;
  bancos antigos precisam rodar `database/sql/migrate_address_uppercase.sql`
  (funde as duplicatas e converte).
- Não adicionar coluna de FK sem o par `@ForeignKey`/`@BelongsTo` (ou
  `@HasMany` do outro lado) - é o padrão usado no `ApiGameHit`, seguir aqui
  também.
- Não copiar o estilo de `Model` do `ApiGameHit` (PK inteiro, `tb_`, sem
  timestamps) sem perguntar antes - já foi decidido manter UUID/paranoid
  aqui, é uma divergência intencional, não um esquecimento.
