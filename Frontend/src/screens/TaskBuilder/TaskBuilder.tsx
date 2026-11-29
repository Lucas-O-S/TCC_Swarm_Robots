import type { ChangeEvent } from "react";
import { useState } from "react";
import type { MapModel } from "../../model/Map.Model";
import { MapCanvas } from "../../components/MapCanvas/MapCanvas";
import { MapMenuLayout } from "../../components/MapMenuLayout/MapMenuLayout";
import { Menu } from "../../components/Menu/Menu";
import { Obstacle } from "../../components/Obstacle/Obstacle";
import { Waypoint } from "../../components/Waypoint/Waypoint";
import { RobotPath } from "../../components/RobotPath/RobotPath";
import { MapToolButton } from "../../components/MapToolButton/MapToolButton";
import { WaypointIcon, AreaIcon, RobotIcon, PlayIcon, PauseIcon, StopIcon } from "../../components/MapToolButton/icons";
import { Robot } from "../../components/Robot/RobotProp";
import { RobotStatus } from "../../enums/RobotStatus.enum";
import { WaypointDrawer } from "../../components/WaypointDrawer/WaypointDrawer";
import { AreaDrawer } from "../../components/AreaDrawer/AreaDrawer";
import { SelectTaskMapModal } from "../../components/SelectTaskMapModal/SelectTaskMapModal";
import { Button } from "../../components/Button/Button";
import { TaskService } from "../../services/Task.Service";
import type { ScenarioModel } from "../../model/Scenario.Model";
import { ScenarioService } from "../../services/Scenario.Service";
import { ScenarioMapper } from "../../mapper/Scenario.Mapper";
import { MAX_WAYPOINTS } from "../../dto/taskWaypoint.dto";
import {
  areaCorners,
  areaTraversal,
  createAreaFromRect,
  createWaypointFromRect,
  flattenRoute,
  moveAreaCorner,
} from "./hooks/useTaskEditor";
import type { AreaCorner, AreaTraversalSettings, TaskStopDraft, TaskWaypointDraft } from "./hooks/useTaskEditor";
import { useTaskRobot } from "./hooks/useTaskRobot";
import type { PathPoint, Wall } from "./hooks/useTaskRobot";
import { TaskRobot } from "./components/TaskRobot";
import styles from "./TaskBuilder.module.css";

const AREA_COLOR = "var(--color-yellow)";

/** Velocidade da prévia do percurso, em células por segundo. */
const PLAYBACK_SPEED = 5;

type Tool = "move" | "select" | "waypoint" | "area" | "robot";
type SaveState = { status: "idle" | "saving" | "error" | "success"; message?: string };

// Construtor de tasks (rota de waypoints) — mesmo padrão do ScenarioBuilder:
// <MapCanvas> com uma ferramenta extra (aqui "waypoint" em vez de
// "obstáculo") que desenha um elemento novo em célula vazia, e o resto
// (mover/selecionar/arrastar/apagar) de graça via useMapElement (ver
// <Waypoint>). Diferente do ScenarioBuilder: a rota precisa saber o tamanho
// do grid e os obstáculos de um mapa já existente (pra desviar deles), então
// selecionar um mapa é obrigatório antes de liberar o mapa — ver
// SelectTaskMapModal: o cenário é escolhido entre os salvos (GET /scenarios).
export function TaskBuilder() {
  const [mapConfig, setMapConfig] = useState<MapModel | null>(null);
  const [name, setName] = useState("");
  const [priority, setPriority] = useState(0);
  // Rota = uma lista só de paradas, waypoint unitário OU bloco (sempre um
  // retângulo de 4 waypoints, um por canto, criado arrastando no mapa — ver
  // useTaskEditor/TaskAreaDraft). A ordem de criação é a ordem da rota, e a
  // linha liga todas as paradas em sequência (ver flattenRoute).
  const [stops, setStops] = useState<TaskStopDraft[]>([]);
  const [tool, setTool] = useState<Tool>("move");
  const [saveState, setSaveState] = useState<SaveState>({ status: "idle" });
  /** Aviso de posicionamento recusado (robô dentro de parede) — some no próximo posicionamento válido ou ▶. */
  const [robotNotice, setRobotNotice] = useState<string | null>(null);

  const waypointTool = tool === "waypoint";
  const areaTool = tool === "area";
  const robotTool = tool === "robot";
  const createTool = waypointTool || areaTool || robotTool;
  const canMoveWaypoint = tool === "select" || createTool;

  function handleSelectScenario(scenario: ScenarioModel) {
    setMapConfig(ScenarioService.toMap(scenario));
    setStops([]);
    removeRobot();
  }

  function handleChangeMap() {
    setMapConfig(null);
    setStops([]);
    removeRobot();
  }

  // Reposicionar à mão (ferramenta ou arrasto): dentro de parede o robô não
  // cabe — fica onde estava e o menu avisa.
  function moveRobotTo(position: PathPoint) {
    const placed = placeRobot(position);
    setRobotNotice(placed ? null : "O robô não cabe aí — tem parede. Escolha uma célula livre.");
    return placed;
  }

  function removeRobot() {
    placeRobot(null);
    setRobotNotice(null);
  }

  function handlePlay() {
    setRobotNotice(null);
    play();
  }

  function updateWaypoint(id: string, patch: Partial<Pick<TaskWaypointDraft, "x" | "y">>) {
    setStops((prev) => prev.map((s) => (s.kind === "waypoint" && s.id === id ? { ...s, ...patch } : s)));
  }

  function updateAreaCorner(areaId: string, corner: AreaCorner, x: number, y: number) {
    setStops((prev) => prev.map((s) => (s.kind === "area" && s.id === areaId ? moveAreaCorner(s, corner, x, y) : s)));
  }

  function updateAreaTraversal(areaId: string, patch: Partial<AreaTraversalSettings>) {
    setStops((prev) => prev.map((s) => (s.kind === "area" && s.id === areaId ? { ...s, ...patch } : s)));
  }

  function removeStop(id: string) {
    setStops((prev) => prev.filter((s) => s.id !== id));
  }

  const waypoints = stops.filter((s) => s.kind === "waypoint");
  const areas = stops.filter((s) => s.kind === "area");

  // A task fica presa ao gateway do mapa aberto; os pontos (centro de cada
  // célula da rota) vão em mm absolutos, o referencial do robô.
  async function handleSave() {
    if (!mapConfig) return;
    const { scenario } = mapConfig;

    if (!name.trim()) {
      setSaveState({ status: "error", message: "Dê um nome pra task antes de salvar." });
      return;
    }
    if (!scenario.gatewayId) {
      setSaveState({ status: "error", message: "Este mapa não é de um gateway: a task não pode ser salva." });
      return;
    }
    if (points.length === 0) {
      setSaveState({ status: "error", message: "Desenhe pelo menos um ponto da rota." });
      return;
    }
    if (points.length > MAX_WAYPOINTS) {
      setSaveState({
        status: "error",
        message: `A rota tem ${points.length} pontos; o robô aceita no máximo ${MAX_WAYPOINTS}. Tire pontos ou use menos passadas nos blocos.`,
      });
      return;
    }

    setSaveState({ status: "saving" });
    const result = await TaskService.create({
      name: name.trim(),
      priority,
      gatewayId: scenario.gatewayId,
      waypoints: points.map((p) => ScenarioMapper.cellPointToMm(scenario, p)),
    });

    setSaveState(
      result.ok
        ? { status: "success", message: `Task "${result.data.name}" salva com ${result.data.waypoints.length} ponto(s).` }
        : { status: "error", message: result.message },
    );
  }

  // `orderById` numera todo ponto da rota (waypoint, canto de bloco e ponto
  // de zigzag) na ordem de percurso — é o número exibido em cada marcador e
  // nos drawers.
  const { order: orderById, points } = flattenRoute(stops);
  const routePoints = points.map((p, index) => ({ orderIndex: index, x: p.x, y: p.y }));
  // Paredes = obstáculos do mapa escolhido, no formato da colisão do robô.
  const walls: Wall[] = (mapConfig?.scenario.obstacles ?? []).map((o) => ({
    id: o.id,
    name: o.name,
    x: o.startPointX,
    y: o.startPointY,
    width: o.sizeX,
    height: o.sizeY,
  }));
  // Robô da prévia — no máximo 1 nesta tela (posicionar de novo só move o
  // mesmo). Sem dependência nenhuma da rota: tem posição própria, não entra
  // na linha, na numeração nem nos blocos, e mexer nos pontos não o move. O
  // ▶ só manda ele ir até os pontos, na ordem, batendo nas paredes (ver
  // useTaskRobot).
  const { robot, playing, place: placeRobot, play, pause, stop } = useTaskRobot(points, walls, PLAYBACK_SPEED);
  const canPlay = robot !== null && points.length > 0;
  const blockedBy = robot?.mission?.blockedBy ?? null;

  return (
    <>
      <SelectTaskMapModal open={mapConfig === null} onSelect={handleSelectScenario} />

      <MapMenuLayout
        menu={
          <Menu title="Nova task">
            {!mapConfig && <p className={styles.routeSummary}>Selecione um mapa pra começar.</p>}

            {mapConfig && (
              <>
                <div className={styles.mapSummary}>
                  <span>
                    {mapConfig.scenario.name} ({ScenarioMapper.areaSizeMm(mapConfig.scenario).width}×{ScenarioMapper.areaSizeMm(mapConfig.scenario).height} mm)
                  </span>
                  <Button variant="outline" onClick={handleChangeMap}>
                    Trocar mapa
                  </Button>
                </div>

                <label className={styles.field}>
                  Nome
                  <input type="text" value={name} onChange={(e) => setName(e.target.value)} />
                </label>

                <label className={styles.field}>
                  Prioridade
                  <input
                    type="number"
                    min={0}
                    value={priority}
                    onChange={(e: ChangeEvent<HTMLInputElement>) => {
                      const value = Number(e.target.value);
                      if (!Number.isNaN(value)) setPriority(value);
                    }}
                  />
                </label>



                <div className={styles.mapSummary}>

                  {robot && (
                    <Button variant="outline" onClick={removeRobot}>
                      Remover
                    </Button>
                  )}
                </div>


                {robotNotice && <p className={styles.errorMessage}>{robotNotice}</p>}

                <Button variant="accent" onClick={handleSave} disabled={saveState.status === "saving"}>
                  {saveState.status === "saving" ? "Salvando..." : "Salvar"}
                </Button>

                {saveState.message && (
                  <p className={saveState.status === "error" ? styles.errorMessage : styles.successMessage}>
                    {saveState.message}
                  </p>
                )}
              </>
            )}
          </Menu>
        }
      >
        {(maxMapHeight) => {
          if (!mapConfig) {
            return <div className={styles.placeholder} style={{ height: maxMapHeight }} />;
          }

          const { scenario } = mapConfig;

          return (
            <MapCanvas
              mapModel={mapConfig}
              fitWidth
              maxHeight={maxMapHeight}
              squareCells
              className={createTool ? styles.editableGrid : undefined}
              tool={tool}
              onToolChange={setTool}
              createTool={createTool ? tool : undefined}
              onCreateElement={(rect) => {
                if (waypointTool) {
                  setStops((prev) => [...prev, createWaypointFromRect(rect, scenario.sizeX, scenario.sizeY)]);
                } else if (areaTool) {
                  const next = createAreaFromRect(rect, scenario.sizeX, scenario.sizeY, points.at(-1));
                  if (next) setStops((prev) => [...prev, next]);
                } else if (robotTool) {
                  // Célula sob o clique (floor, não round) travada no grid.
                  // Só 1 robô: posicionar de novo move o mesmo, e a
                  // ferramenta desliga sozinha depois de posicionar (numa
                  // parede não posiciona e continua ligada).
                  const placed = moveRobotTo({
                    x: Math.max(0, Math.min(scenario.sizeX - 1, Math.floor(rect.startPointX))),
                    y: Math.max(0, Math.min(scenario.sizeY - 1, Math.floor(rect.startPointY))),
                  });
                  if (placed) setTool("move");
                }
              }}
              renderCreatePreview={(rect) => {
                if (areaTool) {
                  return (
                    <div
                      className={`${styles.areaOutline} ${styles.waypointPreview}`}
                      style={{ left: rect.x, top: rect.y, width: rect.width, height: rect.height, borderColor: AREA_COLOR }}
                    />
                  );
                }
                if (robotTool) {
                  return (
                    <Robot
                      label="R"
                      status={RobotStatus.Active}
                      className={styles.waypointPreview}
                      style={{ position: "absolute", left: rect.x + rect.width / 2, top: rect.y + rect.height / 2 }}
                    />
                  );
                }
                return (
                  <Waypoint x={rect.x + rect.width / 2} y={rect.y + rect.height / 2} className={styles.waypointPreview} />
                );
              }}
              tools={
                <>
                  <MapToolButton
                    active={waypointTool}
                    onClick={() => setTool(waypointTool ? "move" : "waypoint")}
                    title="Adicionar waypoint (clique no mapa)"
                  >
                    <WaypointIcon />
                  </MapToolButton>
                  <MapToolButton
                    active={areaTool}
                    onClick={() => setTool(areaTool ? "move" : "area")}
                    title="Desenhar bloco (arraste no mapa pra formar um retângulo)"
                  >
                    <AreaIcon />
                  </MapToolButton>
                  <MapToolButton
                    active={robotTool}
                    onClick={() => setTool(robotTool ? "move" : "robot")}
                    title={robot ? "Reposicionar o robô (clique no mapa)" : "Posicionar robô (clique no mapa — 1 por task)"}
                  >
                    <RobotIcon />
                  </MapToolButton>
                  <MapToolButton
                    variant="click"
                    onClick={playing ? pause : handlePlay}
                    disabled={!canPlay}
                    title={
                      !canPlay
                        ? "Posicione um robô e crie a rota pra ver o percurso"
                        : playing
                          ? "Pausar o robô"
                          : "Mandar o robô ir até os pontos da rota"
                    }
                  >
                    {playing ? <PauseIcon /> : <PlayIcon />}
                  </MapToolButton>
                  <MapToolButton
                    variant="click"
                    onClick={stop}
                    disabled={!robot?.mission}
                    title="Parar e voltar o robô pra onde ele estava antes do ▶"
                  >
                    <StopIcon />
                  </MapToolButton>
                </>
              }
              panel={
                <>
                  <WaypointDrawer allWaypoints={waypoints} onChange={updateWaypoint} orderById={orderById} />
                  <AreaDrawer allAreas={areas} orderById={orderById} onChange={updateAreaTraversal} />
                </>
              }
            >
              {(cellWidth, cellHeight) => (
                <>
                  {scenario.obstacles.map((obstacle) => (
                    <Obstacle
                      key={obstacle.id}
                      label={obstacle.name}
                      title={obstacle.name}
                      x={obstacle.startPointX * cellWidth}
                      y={obstacle.startPointY * cellHeight}
                      width={obstacle.sizeX * cellWidth}
                      height={obstacle.sizeY * cellHeight}
                    />
                  ))}

                  {/*
                    Área de cada bloco ligando os centros dos 4 cantos — é
                    região (preenchimento + borda fina sólida), não linha: a
                    rota (abaixo) passa por cima pelos mesmos lados, e duas
                    linhas tracejadas sobrepostas ficavam ilegíveis.
                  */}
                  {areas.map((area) => (
                    <div
                      key={area.id}
                      className={styles.areaOutline}
                      style={{
                        left: (Math.min(area.x1, area.x2) + 0.5) * cellWidth,
                        top: (Math.min(area.y1, area.y2) + 0.5) * cellHeight,
                        width: Math.abs(area.x2 - area.x1) * cellWidth,
                        height: Math.abs(area.y2 - area.y1) * cellHeight,
                        borderColor: AREA_COLOR,
                      }}
                    />
                  ))}

                  <RobotPath points={routePoints} cellSize={cellWidth} cellHeight={cellHeight} variant="arrows" />

                  {/*
                    Pontos de dentro do zigzag — derivados do bloco (padrão +
                    passadas), então só exibem o número: sem id, não entram em
                    seleção/arrasto. Quem redimensiona o bloco são os cantos.
                  */}
                  {areas.flatMap((area) =>
                    areaTraversal(area)
                      .filter((point) => !point.corner)
                      .map((point) => (
                        <Waypoint
                          key={point.id}
                          order={orderById.get(point.id)}
                          color={AREA_COLOR}
                          x={(point.x + 0.5) * cellWidth}
                          y={(point.y + 0.5) * cellHeight}
                          className={styles.innerAreaPoint}
                        />
                      )),
                  )}

                  {areas.flatMap((area) =>
                    areaCorners(area).map((point) => (
                      <Waypoint
                        key={point.id}
                        id={point.id}
                        order={orderById.get(point.id)}
                        color={AREA_COLOR}
                        x={(point.x + 0.5) * cellWidth}
                        y={(point.y + 0.5) * cellHeight}
                        movable
                        onMove={(next) =>
                          updateAreaCorner(
                            area.id,
                            point.corner,
                            Math.max(0, Math.min(scenario.sizeX - 1, Math.round(next.x / cellWidth - 0.5))),
                            Math.max(0, Math.min(scenario.sizeY - 1, Math.round(next.y / cellHeight - 0.5))),
                          )
                        }
                        removable
                        onRemove={() => removeStop(area.id)}
                        className={canMoveWaypoint ? styles.placedWaypoint : undefined}
                      />
                    )),
                  )}

                  {waypoints.map((waypoint) => (
                    <Waypoint
                      key={waypoint.id}
                      id={waypoint.id}
                      order={orderById.get(waypoint.id)}
                      x={(waypoint.x + 0.5) * cellWidth}
                      y={(waypoint.y + 0.5) * cellHeight}
                      movable
                      onMove={(next) =>
                        updateWaypoint(waypoint.id, {
                          x: Math.max(0, Math.min(scenario.sizeX - 1, Math.round(next.x / cellWidth - 0.5))),
                          y: Math.max(0, Math.min(scenario.sizeY - 1, Math.round(next.y / cellHeight - 0.5))),
                        })
                      }
                      removable
                      onRemove={() => removeStop(waypoint.id)}
                      className={canMoveWaypoint ? styles.placedWaypoint : undefined}
                    />
                  ))}

                  {/*
                    O robô, sempre um só: a posição é dele (anda no ▶, ou é
                    arrastado/reposicionado à mão) e fica onde está quando a
                    rota muda. A seta é o rumo da última vez que ele andou —
                    sem seta enquanto nunca andou.
                  */}
                  {robot && (
                    <TaskRobot
                      x={(robot.position.x + 0.5) * cellWidth}
                      y={(robot.position.y + 0.5) * cellHeight}
                      direction={robot.heading ?? undefined}
                      blocked={blockedBy !== null}
                      onMove={(next) =>
                        moveRobotTo({
                          x: Math.max(0, Math.min(scenario.sizeX - 1, Math.round(next.x / cellWidth - 0.5))),
                          y: Math.max(0, Math.min(scenario.sizeY - 1, Math.round(next.y / cellHeight - 0.5))),
                        })
                      }
                      onRemove={removeRobot}
                      className={canMoveWaypoint ? styles.placedWaypoint : undefined}
                    />
                  )}
                </>
              )}
            </MapCanvas>
          );
        }}
      </MapMenuLayout>
    </>
  );
}