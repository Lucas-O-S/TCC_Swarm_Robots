# Frontend — TCC_Swarm_Robots

Contexto pra qualquer sessão do Claude (ou pessoa) que continue o front: o
que já foi feito, as decisões tomadas com o dono do projeto e o que está
pendente. Foco na tela de **Simulação** (`/simulacao`), que foi recriada e
ajustada em várias conversas. O contexto geral do projeto (backend,
protocolo, orquestrador) está no `AGENTS.md` do repositório principal.

## Como trabalhar com o dono do projeto

- **Ficar no escopo do pedido.** Se for fazer algo além, perguntar antes. Uma
  mudança que foi além do pedido (padronizar o visual dos drawers) foi
  revertida por ele.
- **Reutilizar, nunca copiar** (regra do dono, 2026-09-25). Fazer tudo de
  forma reutilizável sempre que der. Se algo que já existe for servir em outro
  lugar, adaptar o original pra ser reutilizado (extrair componente, hook ou
  helper; parametrizar por props) e fazer os dois lugares usarem a mesma peça
  — nunca duplicar código nem CSS. Adaptar código de outra tela pra reusar faz
  parte da tarefa e não precisa de pergunta.
- **Refatorações e limpezas sem relação com a tarefa: uma por vez**,
  perguntando antes de cada item.
- **Não fazer commit** sem ele pedir.
- Respostas em português, diretas.

## Stack e comandos

- React 19 + TypeScript ~6 + Vite 8, CSS Modules, react-router-dom 7.
- `tsconfig` com `erasableSyntaxOnly` (sem `enum`: usar objeto `as const`),
  `verbatimModuleSyntax` (`import type` pra tipos) e `noUnusedLocals`.
- `npm run dev` · checar tipos: `npx tsc -p tsconfig.app.json --noEmit` · lint: `npm run lint` (oxlint).
- `npm run build` falha por um erro **pré-existente** em
  `src/screens/map-test/MapTestScreen.tsx` (`obstacles` × `Obstacles`). Não é
  da Simulação.

## Padrão de pastas (camadas)

- `screens/<Tela>/` — a tela (`<Tela>.tsx` + CSS) na raiz; componentes só
  dela em `components/` e hooks em `hooks/` (padrão do `auth` e do
  `dashboard`). Na Simulação o motor (`Sim*.ts`, `SwarmitDevice`) e no
  Visualizador o `VisFleet.ts` continuam na raiz da tela.
- `components/<Nome>/<Nome>.tsx` + `<Nome>.module.css` — cada componente com o
  seu CSS. Estilo que se repete vira peça compartilhada em vez de ser copiado
  (ver "Reutilizar, nunca copiar"). Módulos antigos ainda repetem `.field`,
  `.hint` etc.; ao mexer num deles, trocar pela peça compartilhada.
- `enums/*.enum.ts` (espelho do backend), `model/*.Model.ts` (interfaces
  terminam em `Model`), `services/*.Service.ts` (objeto literal),
  `mapper/*.Mapper.ts`, `Consts/`, `Integration/`, `hooks/`.
- Drawers entram pelo `<MapCanvas panel={...}>` e acham o que está
  selecionado com `useMapSelection()`.
- **Páginas espelhadas (pedido do dono):** o layout é [Menu | Mapa |
  Drawer] — Simulação, Construtor e Tarefas (`MapMenuLayout`) e Mapa &
  Conexão (lista à esquerda, mapa encostado na direita). Também foram
  espelhados: os grupos do header da Simulação (`SimulationControls`), as
  ferramentas do mapa (canto inferior esquerdo, `MapViewport`) e a escala
  (direito, `MapCanvas`), e o título/botões do Mapa & Conexão. Até 780 px
  (uma coluna só) volta a ordem normal: mapa primeiro, alinhado à esquerda.
- **Drawers (todas as telas):** abrem à direita, logo abaixo da barra de
  navegação, e empurram o conteúdo da tela pra esquerda (`padding-right` no
  `AppLayout`; em tela estreita, até 780 px, ficam por cima). O conteúdo de
  todos usa as peças de
  `components/Drawer/DrawerForm.tsx` (`DrawerBody`, `DrawerField`,
  `DrawerRow`, `DrawerHint`, `DrawerError`, `DrawerActions`,
  `DrawerSection`, `DrawerSubtitle`, `DrawerDivider`), com a aparência dos
  drawers da Simulação. O CSS de cada drawer fica só com o que é próprio dele.

## Tela de Simulação (`/simulacao`)

**Sem acesso desde 2026-11-28** (pedido do dono): sem item no menu e a rota
`/simulacao` redireciona pro Visualizador; o login cai no Visualizador. Os
arquivos continuam aqui, e várias peças (SimRobotsLayer, useMapGeometry,
useRouteDraft...) seguem usadas pelo Visualizador. O texto abaixo descreve a
tela como era.

Recriada no padrão das outras telas (MapMenuLayout + MapCanvas + Menu +
ferramentas no canto do mapa + Drawer + modal de escolha de cenário), com a
lógica do projeto **RobotSwarmSimulator** portada.

Onde fica cada peça:

- `screens/Simulation/` — `Simulation.tsx` (tela) e o motor na raiz
  (`SimWorld`, `SimRobot`, `SimPhysics`, `SimWaypoints`, `SimLoop`,
  `SimGateway`, `SimNetModel`, `SwarmitDevice`); `components/`
  (`SimulationMap`, `SimRobotMarker`, `SimOverlay`, `SimRobotsLayer`) e
  `hooks/` (`useSimulation` = ponte motor ↔ React, `useScenarioEditor`,
  `useMapGeometry`, `useSimSelection`, `useCommitField`, `useRouteDraft`,
  `useTrails`).
- `components/` — `SimulationControls` (header do topo), `SimRobotDrawer`
  (Simular), `SimRobotEditDrawer` (Editar), `SimObstacleDrawer`,
  `SimRobotList`/`SimRobotCard`, `SimTaskPanel`, `NetworkPanel`,
  `SwarmitPanel`, `GatewayLog`, `Joystick`, `Segmented`, `Badge`,
  `SelectSimulationScenarioModal`, `MenuColumns` (cartões do menu).
- Layout: os cartões do menu ficam no `MenuColumns` — quantas colunas de
  300 px couberem, cada coluna empilhando os seus cartões (a grade antiga
  alinhava por linha e deixava buraco embaixo do cartão mais baixo). O mapa
  usa `<MapMenuLayout stickyMap>`: acompanha a rolagem acima de 780 px (numa
  coluna só ele cobriria o menu). As outras telas não usam: o menu delas não
  rola.
- `Integration/` — `FleetLink` (contrato), `LocalFleetLink` (backend local,
  offline), `LocalOrchestrator` (porte do `Orchestrator.Service` do backend),
  `MqttFleetLink` (pronto, não ligado) e `Protocols/` (DotBot, Mari, Swarmit).
- `services/Simulation.Service.ts` (cenários de exemplo, cenário em branco,
  importar .json, **tarefas mock**), `mapper/Scenario.Mapper.ts`,
  `mapper/SimRobot.Mapper.ts`, `model/Scenario|SimRobot|SimWorld.Model.ts`,
  `Consts/SimulationConsts.ts`.

### Decisões

- **Offline.** Ainda não há API: o gateway simulado conversa com o
  `LocalFleetLink`, que faz o papel do backend. Ele marca o robô como Active
  (menos de 5 s sem telemetria), Inactive (5–60 s) ou Lost (mais de 60 s).
  Pra ligar na API, trocar pelo `MqttFleetLink` em `hooks/useSimulation.ts`; o
  contrato é o mesmo. O botão "Conectar à API" fica desabilitado.
- **Unidades e referencial:** UM referencial só, o do DotBot-firmware 1.23.0
  e da LH2, em todo o projeto (robô real, borda, backend, todas as telas do
  front e o RobotSwarmSimulator), sem conversão: mm, X pra direita, Y pra
  BAIXO, origem no canto superior-esquerdo da arena (o mesmo do grid do
  `<MapCanvas>`: mm vira px só pela escala, em `useMapGeometry.ts`). Rumo
  (`theta` em rad, `direction`/`theta_deg` em graus): 0 = olhando pra +Y,
  positivo = horário, -90° = pra direita. `headingOf`/`headingVector` em
  `SimRobot.ts` fazem a conta; roda esquerda mais rápida = horário (EKF e
  `control_loop.c` do firmware). AABB com x,y = canto superior-esquerdo.
  1 célula = 200 mm (`CELL_MM`, derivado de `BLOCK_SIDE_M`). A célula é
  sempre quadrada.
- **Dois enums de modo.**
  - `DotBotControlMode` (modo no fio do firmware): Manual = 0, Auto = 1.
  - `RobotControlMode` (modo de orquestração do backend): Auto = 0,
    Manual = 1, SemiAuto = 2.
- **Header:** os controles (cenário, Editar/Simular, Pausar/Reiniciar,
  Importar/Exportar, API) ficam num header acima do mapa e do menu, pelo
  campo opcional `header` do `MapMenuLayout`.
- **Modos no drawer do robô (Simular)** — cada modo mostra só as próprias opções:
  - **Manual:** joystick + rota avulsa (monta pontos no mapa com a ferramenta
    Waypoint e usa "Enviar rota"/"Reenviar atual", com raio de chegada).
  - **Semi-auto:** escolher uma tarefa pendente, com a rota dela em rosa no
    mapa antes de atribuir, e clicar Atribuir. Com tarefa em andamento:
    progresso, **Cancelar** (o robô para e a tarefa volta pra fila como
    pendente) e **Trocar** por outra pendente (segue a nova de onde está).
  - **Auto:** entra na fila; a cada 5 s o orquestrador dá a tarefa pendente
    de menor prioridade a um robô Auto livre.
  - Modo inicial: robô MANUAL no cenário começa em Manual; robô AUTO começa
    em **Semi-auto**. Auto é escolha do usuário, pra fila não trocar a rota
    do cenário por uma tarefa nos primeiros 5 s.
- **Tarefas: esta tela NÃO cria, edita nem apaga tarefa** (regra do dono;
  isso é da tela Tarefas/API). Ela só puxa e seleciona. Offline, as tarefas
  vêm de `SimulationService.createMockTasks(scenario)`, com rotas em frações
  da arena que não cruzam barreira. São puxadas de novo, todas pendentes, a
  cada início e Reiniciar. Com a API, vira `TaskService.list()`. O cartão
  "Tarefas" é só leitura: clicar numa tarefa mostra a rota dela no mapa.
- **Orquestrador local:** diferenças deliberadas em relação ao backend estão
  marcadas com `DIFERENÇA` no `LocalOrchestrator`:
  - conclusão só conta com o robô no último ponto da tarefa;
  - a atribuição confere se a tarefa está pendente;
  - ir pra Manual devolve a tarefa pra fila;
  - Cancelar/Trocar no Semi-auto;
  - o modo inicial vem do modo do fio.
- **Joystick** (`components/Joystick`):
  - de arrastar, como em jogo de celular; a direção do joystick é a direção
    no mapa e o robô gira sozinho até apontar pra ela;
  - manda CMD_MOVE_RAW a 20 Hz; ao soltar, manda parada algumas vezes, caso
    a rede perca uma;
  - o log agrupa o fluxo numa linha com ×N.
- **Rotas no mapa** usam o `RobotPath` (o mesmo do TaskBuilder) com
  `units="px"`, `from` (sai da posição do robô), `reachedCount` (pontos
  alcançados em cinza) e `markers`:
  - Simular: mesmo desenho da tela de Tarefas (linha com setas + `<Waypoint>`
    numerado), na cor de cada robô;
  - Editar: tracejada com círculos numerados;
  - rascunho da rota avulsa em laranja e preview de tarefa em rosa
    (`#d63384`), tracejados (o dono pediu pra manter o preview assim por enquanto).
- **Swarmit:** com a camada ligada, robô fora de Running fica parado, não
  manda telemetria e ignora comandos, igual ao hardware.
- Cenário `.json` no mesmo formato do RobotSwarmSimulator (importa e exporta
  entre os dois).

### Peças compartilhadas (limpeza de duplicados, feita item a item)

- `clamp` exportada do `SimPhysics.ts`.
- `num` (lê campo numérico) em `components/Drawer/numInput.ts`.
- `SimRobotMapper.statusLabel()` pros rótulos Active/Inactive/Lost.
- `useCommitField` (campo que confirma no blur/Enter e volta o valor se der
  erro): nome da barreira e endereço do robô.
- `ROBOT_SIZE` exportado do `components/Robot/RobotProp.tsx` (TaskRobot e
  SimRobotMarker).
- `Segmented` também é usado pelo `AreaDrawer` (TaskBuilder), em laranja; os
  botões de canto do AreaDrawer continuam amarelos, são outro controle.
- `ObstacleDrawerBase` (`components/ObstacleDrawer/`): seleção, título e
  seleção múltipla do `ObstacleDrawer` (CenarioBuilder, em células) e do
  `SimObstacleDrawer` (Simulação, em mm). Os campos continuam com cada um.
- `RobotPath` ganhou `units`, `from`, `reachedCount` e `markers`. O padrão
  continua igual pro TaskBuilder e pro MapTestScreen.
- Usadas pela Simulação e pelo Visualizador (nada copiado entre as duas):
  - `components/`: `StatusLine`, `KeyValueList`, `ProgressBar`, `ColorInput`,
    `MapPlaceholder`, `HeaderBar` (+ tipo `Notice`), `ManualDrive`
    (+ `joystickDrive.ts`), `RobotModeField`, `RouteDraftSection`,
    `RobotTaskSection`, `LedControl`, `RobotCard`, `RobotList`, `TaskPanel` e
    `SelectReadyMapModal` (também no TaskBuilder);
  - `DrawerForm`: `DrawerHint mono` e `DrawerFieldHint`;
  - `Integration/LinkLog.ts` (log do GatewayLog: LocalFleetLink e VisFleet);
  - `screens/Simulation/`: `useTrails` (`pushTrailPoint`), `useRouteDraft`,
    `SimRobotsLayer` (robôs, rastros, rotas e rascunho no mapa),
    `useMapGeometry` (`screenTheta`, `clampPointToArena`, `cellPointToWorld`),
    `useSimSelection` (`useStickyFocus`);
  - `SimRobot.Mapper.statusSummary` e `TaskMapper.routePoints`.
- `RobotChip` (rótulo R1, R2… na cor do robô): `RobotCard` e cartão Rede do
  Visualizador. `SimRobotMapper.statusTone` (bolinha do status): drawer do
  robô e cartão Rede do Visualizador.
- `StatTile`/`StatTiles` (número de destaque) e `MiniLineChart` (gráfico de
  linha pequeno, uma série, com tooltip): hoje só no cartão Rede.

### Drawers unificados

Pedido do dono: todos os drawers com a mesma estrutura (`DrawerForm`) e a
aparência dos drawers da Simulação — SimRobotDrawer, SimRobotEditDrawer,
SimObstacleDrawer, ObstacleDrawer (Construtor), WaypointDrawer e AreaDrawer
(Tarefas). Antes disso, uma padronização no sentido contrário (simulador
imitando as outras telas) tinha sido revertida por ele.

### Pendências e achados

- API não conectada: o `MqttFleetLink` está pronto, mas não está ligado na UI.
- Joystick com a API real: vai depender do `direction` da telemetria perto de
  20 Hz; hoje `advertise_hz` = 2 no simulador.
- Backend real:
  - `onAdvertisement` pode concluir a tarefa na hora, se chegar uma
    telemetria antiga da rota anterior;
  - `assignTaskManually` não confere se a tarefa está pendente.
- Pré-existentes, não mexidos:
  - renomear a barreira fecha o drawer;
  - no celular a barra de navegação do app estoura a largura;
  - a roda do mouse em cima do mapa dá zoom e também rola a página (o
    `onWheel` do React é passivo, então o `preventDefault` do `MapViewport`
    não vale e aparece um erro no console). Com o mapa grudado na Simulação
    isso fica mais visível;
  - em mapa estreito (Teste Mapa, celular) a escala cobre parte das
    ferramentas.
- O cenário só guarda modo inicial Manual/Auto (Semi-auto só durante a
  simulação).

## Tela do Visualizador (`/visualizador`)

Pedido do dono (2026-09-25): parecida com a Simulação, mas sem customização e
sem simular nada. Roda ligada na rede, só com cenário pronto e só com os robôs
que vierem da API, que dá pra acompanhar e comandar do mesmo jeito que na
Simulação. **Por enquanto é só a tela**: a conexão com a API ainda não existe
(pedido do dono: deixar as portas abertas, sem implementar a conexão).

Onde fica cada peça:

- `screens/Visualizer/` — `Visualizer.tsx` (tela), `hooks/useVisualizer.ts`
  (ponte API ↔ React), `VisFleet.ts` (a frota como a API mostra, fora do
  React: registro, telemetria, rastro, tarefas e log),
  `PoseTween.ts` (suaviza a pose no mapa: a cada pose nova o robô desliza da
  pose desenhada até ela durante o intervalo médio entre poses; amostra
  repetida não conta, pula direto só em salto > 1 m — nunca por tempo sem
  amostra, que com o rádio perdendo pacotes é normal — e amostra sem posição
  deixa o robô na última pose; o `useVisualizer` mantém o laço de rAF só
  enquanto algum robô desliza. A lista e o rastro usam a amostra crua) e
  `components/VisualizerMap.tsx` (mapa).
- `components/` — `VisualizerControls` (header), `VisRobotList` e
  `VisRobotDrawer`, montados com as peças compartilhadas listadas em "Peças
  compartilhadas" da Simulação (`RobotList`, `RobotCard`, `TaskPanel`,
  `ManualDrive`, `SelectReadyMapModal`, `SimRobotsLayer`, `GatewayLog` como log
  da API etc.).
- `Integration/ApiLink.ts` (contrato) + `Integration/DisconnectedApiLink.ts`
  (o link que não conecta), `enums/SocketEvents.enum.ts` (espelho do backend),
  `model/RobotTelemetry.Model.ts`, `model/VisRobot.Model.ts` e
  `mapper/VisRobot.Mapper.ts`.

### Decisões

- **Porta pra API:** tudo passa pelo `ApiLink` (o papel do FleetLink na
  Simulação). Hoje é o `DisconnectedApiLink`: avisa "sem conexão", não emite
  evento e todo comando volta com erro, então a tela abre só com o mapa, sem
  robôs. Pra ligar, é escrever a implementação real (REST pelo `Callout` +
  socket.io nos eventos `robot:updates` (lote de `robot:update`)/`robot:status`/`robot:new` do
  `RobotWebsockets`) e trocar a linha marcada em `hooks/useVisualizer.ts`. As rotas e
  os eventos estão no contrato, conferidos no backend. Vai precisar do
  `socket.io-client`, que ainda não está instalado.
- **Mapa (28/11):** o de um gateway, escolhido no `SelectMapModal` (um por
  gateway, criado pela borda). A tela mostra só os robôs e as tarefas desse
  gateway (filtro no `useVisualizer`; robô sem gateway não aparece) e troca o
  mapa sozinha no `scenario:updated` (área nova da borda, com linha no log).
  Aviso no header quando `needsReview`. O mapa mock saiu daqui (o
  `SelectReadyMapModal` foi para `_to_delete/`).
- **Blocos como na tela de gerar mapa**, com célula QUADRADA (decisão de
  28/11, igual no Construtor e no TaskBuilder: `squareCells` no
  `<MapCanvas>`), pra o quadrado de 1,2 m aparecer quadrado. Obstáculos por
  célula e o quadrado da calibração tracejado (`CalibrationSquare`).
  Telemetria e rotas ficam em mm ABSOLUTOS; a escala tem origem no canto do
  mapa desenhado (`makeScale(cw, ch, origin)`, `toPx`/`fromPx` descontam a
  origem), e o ponto de rota criado no mapa já sai absoluto
  (`cellPointToWorld(rect, origin)`). No celular o mapa passa da largura,
  igual ao Construtor e às Tarefas.
- **Fora da área (28/11):** o mapa desenhado vai `AREA_FRAME_CELLS` (1 bloco)
  além da área em cada lado, numa moldura hachurada (`AreaFrame`); o canto
  do mapa desenhado é o da área menos a moldura, e o `VisualizerMap` desconta
  a moldura antes de chamar `onCreate`. O `VisRobotMapper.toMap` não prende
  mais o robô na beira: fora da área ele sai com `alert: 'outside'`
  (contorno vermelho, na posição real); além da moldura, vira um selo
  vermelho na beira (`OffMapMarker`, seta + distância até a área; clicar
  seleciona o robô pra trazer no joystick). Sem leitura da LH2 (última
  telemetria com `position: null`) é outro estado: `alert: 'stale'`, última
  pose bem apagada e "sem LH2 há X s" na lista (`VisRobotModel.positionAt`).
  A lista tem o selo vermelho "fora da área" com a distância no tooltip. A
  rota avulsa continua presa dentro da área (`clampPointToArena`).
- **Referencial:** o mesmo do firmware (ver "Unidades e referencial" na
  Simulação): a telemetria vai crua pro mapa e a rota avulsa vai crua pro
  robô. O `direction` do robô real é medido entre duas leituras da LH2 (pra
  onde ele andou, não pra onde está virado). O canto do mapa é
  (`areaX`, `areaY`) em mm absolutos; a origem da LH2 fica fora dele (margem
  de 1000 mm da calibração).
- **Robôs:** só os da API (`GET /robots` + `robot:new`), com rótulos R1, R2…
  na ordem em que aparecem. Pose, rumo (`direction`; -1 = sem leitura),
  bateria (mV) e modo do fio vêm do advertisement; posição `0xFFFFFFFF` = sem
  localização (o robô só aparece na lista). O status é o que o backend calcula
  (`robot:status`). O endereço vai como a API devolve (hex minúsculo).
- **Drawer** = o do modo Simular sem o que é do mundo simulado
  (derrubar/religar, swarmit):
  - Modo (Manual/Semi-auto/Auto) → `PUT /robots/:address/control-mode`;
  - Manual: joystick arcade (CMD_MOVE_RAW a 20 Hz pela API: frente/ré
    anda, lados giram) + rota avulsa (`PUT /robots/:address/waypoints`);
  - Semi-auto: escolher tarefa pendente + Atribuir
    (`PUT /orchestrator/robots/:address/assign`). Cancelar/Trocar no meio não
    existem na API;
  - Auto: só acompanhar;
  - raio de chegada (`PUT /robots/:uuid`) e LED (`PUT /robots/:address/rgb-led`).
- **Rota desenhada:** a da tarefa (quando a API mandar os pontos) ou a última
  avulsa mandada desta tela; sem nenhuma, só o alvo atual do advertisement.

### Cartão Rede (latência, perda de pacote, perda de robôs)

Pedido do dono (2026-11-27): painel pra analisar latência, perda de pacote
e perda de robôs. Ele escolheu: cartão "Rede" no menu + seção "Rede" no
drawer do robô; taxa esperada num campo (padrão 2 Hz); latência da
telemetria e dos comandos, com gráfico.

- `screens/Visualizer/VisNetStats.ts` (fora do React, como o `VisFleet`): o
  `useVisualizer` registra cada anúncio do socket (`robot:updates`), cada
  comando (ida e volta) e cada `robot:status`; o GET de estado NÃO entra.
  `hooks/useNetStats.ts` guarda janela (1/5 min) e taxa esperada e tira a
  fotografia (`snapshot`) no relógio de 1 s da tela; cartão e drawer usam a
  mesma. Textos em `mapper/NetStats.Mapper.ts`, linha por robô em
  `VisRobotMapper.toNetRow`, tela em `components/NetStatsPanel`.
- **Latência** = chegada no navegador − `updatedAt` que a BORDA carimba ao
  receber o frame (o backend repassa esse horário). A perna do rádio não dá
  pra medir: o DOTBOT_ADVERTISEMENT não tem horário. Borda e navegador
  precisam estar na mesma máquina (relógio único); latência negativa acende
  um aviso.
- **Perda de pacote** é estimada: o anúncio não tem número de sequência.
  Buraco entre dois anúncios seguidos do mesmo robô (horário da borda) /
  intervalo esperado, arredondado, − 1. Buraco ≥ 5 s (`INACTIVE_AFTER_S`) é
  queda, não perda. Socket caído quebra a sequência (não conta como perda).
  Taxa esperada errada estraga a conta: com a medida > 1,25× a esperada
  aparece um aviso (simulador: `advertise_hz` do cenário, 10 Hz no exemplo).
  O gráfico de perda é média móvel de 10 s (a 2 Hz, pedaço a pedaço vira
  serrote). "Variação" = quanto o intervalo foge da grade da taxa esperada.
- **Perda de robôs**: quedas = saídas de Active vistas ao vivo no
  `robot:status` (o status do GET só é ponto de partida); lista dos robôs
  fora agora com o tempo sem anúncio.
- **Comandos**: ida e volta da chamada REST (tela → API → borda → resposta),
  medida no `command()` do `useVisualizer`; o robô não confirma.
- Cor da linha do gráfico: `#c96a00` (o `--color-orange` dá 1,95:1 contra o
  fundo do cartão; marca de dado precisa de 3:1).

### Pendências

- Backend (achado ao montar a tela): a rota `control-mode` existe, mas não foi
  implementada. Ela só manda o byte pro robô, cru (Auto=0 vira MANUAL no
  firmware; Semi-auto=2 não existe no fio), e não grava `robots.mode`; o
  `RobotUpdateDto` também não aceita `mode`. Resultado: todo robô continua
  Manual pro orquestrador.
- ~~Backend: `GET /tasks` não inclui os waypoints~~ — resolvido em 28/11: o
  `TaskRepository` do backend faz include e devolve na ordem.

## Mapa do gateway: Construtor de cenários e de tasks (2026-11-28)

O mapa (área real) nasce e é atualizado pela borda: um cenário por gateway,
em mm ABSOLUTOS no back (o mesmo número que o robô manda). O usuário não cria
mapa, não escolhe gateway e não muda o tamanho.

- `ScenarioModel` continua em células, mas contadas a partir do canto da
  área (`areaX`/`areaY` em mm absolutos); a conversão é só do
  `ScenarioMapper` (mm → célula exato, pode dar fração). Também traz
  `gatewayId`, `areaSource` (lh2/simulator), `calibration` (quadrado da
  calibração, em células) e `needsReview`. O mock (`createMockMap`, MapTest)
  tem área em (0, 0) e `gatewayId: null`.
- `SelectMapModal`/`SelectTaskMapModal` + `SavedScenarioList`: lista um mapa
  por gateway (`useScenarioList` junta `GET /scenarios` e `GET /gateways`:
  nome, conectado, "Revisar obstáculos"). Sem "Criar em branco".
- ScenarioBuilder = editor de obstáculos: nome, descrição e obstáculos; área
  só leitura (mm, canto, origem) + quadrado da calibração tracejado; aviso de
  revisar quando `needsReview`. Obstáculo encaixa a cada 100 mm
  (`OBSTACLE_SNAP_MM`, meia célula) e fica inteiro dentro da área
  (`fitInArea`); o drawer edita largura/altura em mm (aplica ao sair do
  campo). Sem excluir (o back responde 405 no DELETE).
- TaskBuilder salva `gatewayId` do mapa aberto + `waypoints` (centro de cada
  célula da rota em mm absolutos, `ScenarioMapper.cellPointToMm`), de 1 a
  `MAX_WAYPOINTS` (16). Ponto fora da área = 400 do back.
- `ScenarioService` só tem list/getByUuid/update (+ mock); `Gateway*`
  (dto/model/mapper/repository/service) é só leitura.
- As três telas do mapa do gateway (Construtor, TaskBuilder, Visualizador)
  usam célula quadrada (`squareCells`).

## Ambiente (Cowork)

- `git status` pela VM do Cowork deixa `.git/index.lock` preso — usar
  `git --no-optional-locks status`.
- A permissão de apagar arquivos no Cowork não vale de um dia pro outro;
  pedir de novo quando precisar.
