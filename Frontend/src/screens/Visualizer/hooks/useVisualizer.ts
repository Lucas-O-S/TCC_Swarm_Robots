import { useCallback, useEffect, useRef, useState } from 'react';
import type { RobotControlMode } from '../../../enums/RobotControlMode.enum';
import { SocketEvents } from '../../../enums/SocketEvents.enum';
import type { ApiLink, ApiLinkState } from '../../../Integration/ApiLink';
import { API_NOT_CONNECTED } from '../../../Integration/DisconnectedApiLink';
import { controlModeLabel } from '../../../Integration/LocalOrchestrator';
import { SocketApiLink } from '../../../Integration/SocketApiLink';
import type { ScenarioModel } from '../../../model/Scenario.Model';
import type { RgbColorModel } from '../../../model/SimRobot.Model';
import type { Vec2Model } from '../../../model/SimWorld.Model';
import { ScenarioMapper } from '../../../mapper/Scenario.Mapper';
import { failure } from '../../../services/ServiceResult';
import type { ServiceResult } from '../../../services/ServiceResult';
import { VisFleet } from '../VisFleet';
import { VisNetStats } from '../VisNetStats';

// Ponte entre a API (pelo ApiLink) e o estado React da tela do
// Visualizador — o equivalente do useSimulation, sem motor: aqui nada é
// simulado. Os robôs são só os que a API conhece (GET /robots + robot:new),
// a pose e o resto da telemetria vêm do robot:update e o status
// (Active/Inactive/Lost) é o que o backend calcula (robot:status). Os
// comandos do drawer viram chamadas do ApiLink e devolvem a mensagem de erro
// da API (ou null), pra tela mostrar.
//
// Os números do cartão Rede (latência, perda de pacote, quedas) saem do
// VisNetStats, alimentado aqui: cada anúncio do socket, cada comando (tempo de
// ida e volta) e cada mudança de status. O GET de estado não entra: não é
// anúncio novo chegando.
//
// O mapa é o de um gateway (escolhido no modal, criado pela borda): a tela
// mostra só os robôs e as tarefas desse gateway, e o mapa troca sozinho
// quando a borda manda uma área nova (scenario:updated).
//
// O link é o SocketApiLink (REST + socket.io do backend). Trocar pela
// DisconnectedApiLink na linha marcada no efeito abaixo abre a tela sem API —
// a tela e o resto deste hook não mudam.

/** Telemetria de um robô que a lista ainda não tem (robot:new perdido?) → recarrega a lista depois disso. */
const UNKNOWN_ROBOT_RELOAD_MS = 1000;

const INITIAL_LINK: ApiLinkState = { status: 'connecting', message: 'Conectando à API…' };

export function useVisualizer() {
  /** Mapa do gateway aberto (células a partir do canto da área): só o mapa — os robôs vêm da API. */
  const [cenario, setCenario] = useState<ScenarioModel | null>(null);
  /** Gateway do mapa aberto, lido pelo handler do socket (que não vê o estado React). */
  const gatewayRef = useRef<string | null>(null);
  const [link, setLink] = useState<ApiLinkState>(INITIAL_LINK);
  const [now, setNow] = useState(() => Date.now());
  const [, setFrame] = useState(0);

  const frameRef = useRef(0);
  const fleetRef = useRef<VisFleet | null>(null);
  const linkRef = useRef<ApiLink | null>(null);
  const reloadRef = useRef<() => Promise<void>>(() => Promise.resolve());

  // Vários eventos por quadro de tela (N robôs × taxa de advertisement) viram
  // um render só. Enquanto algum robô desliza entre duas amostras (PoseTween),
  // cada quadro pede o seguinte; parou, o laço para sozinho.
  const scheduleRender = useCallback(() => {
    if (frameRef.current) return;
    frameRef.current = requestAnimationFrame(function frame() {
      frameRef.current = 0;
      setFrame((f) => f + 1);
      if (fleetRef.current?.advance(Date.now())) frameRef.current = requestAnimationFrame(frame);
    });
  }, []);

  const [fleet] = useState(() => new VisFleet(scheduleRender));
  const [net] = useState(() => new VisNetStats());

  useEffect(() => {
    fleetRef.current = fleet;
  }, [fleet]);

  useEffect(() => {
    // ↓ Pra abrir a tela sem API (só o mapa), trocar por `new DisconnectedApiLink()`.
    const api: ApiLink = new SocketApiLink();
    linkRef.current = api;
    fleet.reset();
    net.clear();
    let reloadTimer: ReturnType<typeof setTimeout> | null = null;

    // Lista de robôs e tarefas + o último estado quente de cada robô (pra
    // desenhar quem está parado e não vai mandar robot:update tão cedo).
    async function reload() {
      const [robots, tasks] = await Promise.all([api.listRobots(), api.listTasks()]);
      if (linkRef.current !== api) return;
      if (robots.ok) {
        fleet.replaceRobots(robots.data);
        for (const r of robots.data) {
          net.seedStatus(r.address, r.status);
          void api.getTelemetry(r.address).then((res) => {
            if (linkRef.current !== api || !res.ok || !res.data) return;
            fleet.applyTelemetry(r.address, res.data, Math.min(Date.now(), res.data.updatedAt.getTime()));
          });
        }
      } else {
        fleet.log(`✕ GET /robots: ${robots.message}`);
      }
      if (tasks.ok) fleet.setTasks(tasks.data);
      else fleet.log(`✕ GET /tasks: ${tasks.message}`);
    }
    reloadRef.current = reload;

    api.onState((state) => {
      setLink(state);
      fleet.log(state.message);
      net.breakSequences(); // o que passou com o socket fora não é perda do rádio
      if (state.status === 'connected') void reload();
    });

    api.onEvent((event) => {
      // DEBUG: conferir se os eventos do socket estão chegando (remover depois).
      console.log(`[Visualizador] ${event.kind}`, event);
      switch (event.kind) {
        case SocketEvents.RobotUpdate:
          net.telemetry(event.address, event.telemetry.updatedAt.getTime(), Date.now());
          if (!fleet.applyTelemetry(event.address, event.telemetry, Date.now()) && !reloadTimer) {
            reloadTimer = setTimeout(() => {
              reloadTimer = null;
              void reload();
            }, UNKNOWN_ROBOT_RELOAD_MS);
          }
          break;
        case SocketEvents.RobotStatus:
          fleet.applyStatus(event.address, event.status);
          net.status(event.address, event.status, Date.now());
          break;
        case SocketEvents.RobotNew:
          fleet.addRobot(event.robot);
          net.seedStatus(event.robot.address, event.robot.status);
          break;
        case SocketEvents.ScenarioUpdated: {
          const scenario = event.scenario;
          if (!scenario.gatewayId || scenario.gatewayId !== gatewayRef.current) break;
          const { width, height } = ScenarioMapper.areaSizeMm(scenario);
          setCenario(scenario);
          fleet.log(
            `◆ mapa atualizado pela borda: ${width} × ${height} mm em (${scenario.areaX}, ${scenario.areaY})` +
              (scenario.needsReview ? ' — obstáculos a revisar' : ''),
          );
          break;
        }
      }
    });

    void api.start();

    return () => {
      if (reloadTimer) clearTimeout(reloadTimer);
      linkRef.current = null;
      reloadRef.current = () => Promise.resolve();
      api.stop();
    };
  }, [fleet, net]);

  // Relógio da tela (pro "telemetria há X s" do drawer).
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  useEffect(() => () => cancelAnimationFrame(frameRef.current), []);

  // ---- cenário -------------------------------------------------------------------

  /** Abre o mapa de um gateway (modal): daí em diante a tela só mostra os robôs e as tarefas dele. */
  const openScenario = useCallback((scenario: ScenarioModel) => {
    gatewayRef.current = scenario.gatewayId;
    setCenario(scenario);
  }, []);

  // ---- comandos (drawer) — cada um devolve o erro da API ou null ---------------------

  const command = useCallback(
    async (label: string, address: string, run: (api: ApiLink) => Promise<ServiceResult<unknown>>): Promise<string | null> => {
      const api = linkRef.current;
      const startedAt = performance.now();
      const res: ServiceResult<unknown> = api ? await run(api) : failure('network', API_NOT_CONNECTED);
      if (api) net.command(address, performance.now() - startedAt, res.ok, Date.now()); // ida e volta, pro cartão Rede
      if (res.ok) {
        fleet.log(`⇩ ${label} → ${address}`);
        return null;
      }
      fleet.log(`✕ ${label} → ${address}: ${res.message}`);
      return res.message;
    },
    [fleet, net],
  );

  const moveRaw = useCallback(
    (address: string, left: number, right: number) =>
      command(`CMD_MOVE_RAW L=${left} R=${right}`, address, (api) => api.moveRaw(address, left, right)),
    [command],
  );

  const setRgb = useCallback(
    async (address: string, color: RgbColorModel) => {
      const error = await command(`CMD_RGB_LED (${color.r}, ${color.g}, ${color.b})`, address, (api) => api.rgbLed(address, color));
      if (!error) fleet.patch(address, (v) => ({ ...v, rgb: color.r || color.g || color.b ? color : null }));
      return error;
    },
    [command, fleet],
  );

  /** Modo de orquestração: depois do comando, recarrega a lista — o modo que vale é o que a API devolver. */
  const setMode = useCallback(
    async (address: string, mode: RobotControlMode) => {
      const error = await command(`CONTROL_MODE ${controlModeLabel(mode)}`, address, (api) => api.controlMode(address, mode));
      if (!error) void reloadRef.current();
      return error;
    },
    [command],
  );

  const sendWaypoints = useCallback(
    async (address: string, points: Vec2Model[], threshold: number) => {
      const error = await command(`LH2_WAYPOINTS ×${points.length} (thr ${threshold} mm)`, address, (api) =>
        api.waypoints(address, threshold, points),
      );
      if (!error) fleet.patch(address, (v) => ({ ...v, route: { points, threshold } }));
      return error;
    },
    [command, fleet],
  );

  const assignTask = useCallback(
    async (address: string, taskId: string) => {
      const name = fleet.tasks.find((t) => t.uuid === taskId)?.name ?? taskId;
      const error = await command(`atribuir tarefa "${name}"`, address, (api) => api.assignTask(address, taskId));
      if (!error) void reloadRef.current();
      return error;
    },
    [command, fleet],
  );

  const setThreshold = useCallback(
    async (address: string, mm: number) => {
      const uuid = fleet.get(address)?.robot.uuid;
      if (!uuid) return 'Robô não está mais na lista da API.';
      const error = await command(`waypointsThreshold ${mm} mm`, address, (api) => api.setWaypointsThreshold(uuid, mm));
      if (!error) fleet.patch(address, (v) => ({ ...v, robot: { ...v.robot, waypointsThreshold: mm } }));
      return error;
    },
    [command, fleet],
  );

  // Só o que é do gateway do mapa aberto (robô sem gateway não aparece).
  const gatewayId = cenario?.gatewayId ?? null;
  const robots = gatewayId ? fleet.robots.filter((v) => v.robot.gatewayId === gatewayId) : [];
  const tasks = gatewayId ? fleet.tasks.filter((t) => t.gatewayId === gatewayId) : [];

  return {
    cenario,
    openScenario,
    link,
    now,
    robots,
    shownPose: (address: string) => fleet.shownPose(address),
    tasks,
    trails: fleet.trails,
    logEntries: fleet.entries,
    net,
    moveRaw,
    setRgb,
    setMode,
    sendWaypoints,
    assignTask,
    setThreshold,
  };
}