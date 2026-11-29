import { DEG_TO_RAD, RAD_TO_DEG } from '../Consts/SimulationConsts';
import { DotBotControlMode } from '../enums/DotBotControlMode.enum';
import { PositionSource } from '../enums/PositionSource.enum';
import { controlModeLabel } from '../Integration/LocalOrchestrator';
import type { RobotTelemetryModel } from '../model/RobotTelemetry.Model';
import type { SimMapRobotModel } from '../model/SimRobot.Model';
import type { Vec2Model } from '../model/SimWorld.Model';
import type { NetSnapshotModel, VisNetRowModel } from '../model/VisNetStats.Model';
import type { VisRobotModel, VisRobotRowModel } from '../model/VisRobot.Model';
import { RobotMapper } from './Robot.Mapper';
import { SimRobotMapper } from './SimRobot.Mapper';

/** Área do mapa no mundo, em mm ABSOLUTOS do firmware: canto superior-esquerdo + tamanho. */
interface ArenaRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

/**
 * Posição (mm) da última telemetria, ou null sem telemetria/localização. Só
 * LH2 vai pro mapa: GPS vem em graus e a arena é em mm.
 */
function position(t: RobotTelemetryModel | null): Vec2Model | null {
  const p = t?.position;
  if (!p || p.source !== PositionSource.LH2) return null;
  return { x: p.x, y: p.y };
}

/** direction do firmware (graus) → theta em rad, na mesma convenção (0 = +Y, horário — ver SimRobot.ts); null = sem leitura. */
function thetaFromDirection(direction: number | null): number | null {
  return direction === null ? null : direction * DEG_TO_RAD;
}

/** Rota que a tela conhece: a da tarefa (quando a API mandar os pontos) ou, sem tarefa, a última avulsa mandada daqui. */
function knownRoute(v: VisRobotModel, taskPoints: Vec2Model[] | null): Vec2Model[] {
  return v.robot.taskId ? (taskPoints ?? []) : (v.route?.points ?? []);
}

/** Chave interna do robô: o backend grava o address em hex maiúsculo; a chave ignora a caixa pra casar REST e socket. */
function key(address: string): string {
  return address.toLowerCase();
}

/** Distância (mm) do ponto até a beira da área; 0 = dentro (a beira conta como dentro). */
function outsideDistance(p: Vec2Model, arena: ArenaRect): number {
  const dx = Math.max(arena.x - p.x, 0, p.x - (arena.x + arena.width));
  const dy = Math.max(arena.y - p.y, 0, p.y - (arena.y + arena.height));
  return Math.round(Math.hypot(dx, dy));
}

/**
 * Segundos sem leitura da LH2: a última telemetria chegou sem posição (a
 * borda manda `position: null` quando a LH2 não leu). null = com leitura (ou
 * sem telemetria nenhuma ainda).
 */
function staleSeconds(v: VisRobotModel, now: number): number | null {
  if (!v.telemetry || position(v.telemetry)) return null;
  const since = v.positionAt ?? v.receivedAt;
  return since === null ? null : Math.max(0, Math.round((now - since) / 1000));
}

// Traduz o robô do Visualizador (registro da API + telemetria) pros
// formatos de tela: o do mapa (o mesmo SimMapRobotModel da Simulação, pra
// reaproveitar o SimulationMap) e a linha da lista do menu. A telemetria fica
// em mm absolutos do firmware: quem desloca pro canto da área é a escala do
// mapa (`makeScale` com origem), nada a converter aqui.
export const VisRobotMapper = {
  key,
  position,
  thetaFromDirection,
  outsideDistance,

  /**
   * Robô → mapa, ou null se nunca teve posição (não dá pra desenhar). A
   * posição vai como veio, sem prender na beira: fora da área o marcador sai
   * com `alert: 'outside'` (o VisualizerMap desenha na moldura ou, além dela,
   * um marcador na beira). Amostra sem posição (LH2 sem leitura) não tira o
   * robô do mapa: ele fica na última pose suavizada, com `alert: 'stale'`
   * (vale mais que o "fora": a pose é velha). O robô conta como seguindo rota
   * (AUTO no mapa) quando a tela conhece uma — o robot:update não traz o
   * modo do fio nem o alvo atual.
   */
  toMap(
    v: VisRobotModel,
    index: number,
    arena: ArenaRect,
    taskPoints: Vec2Model[] | null,
    /** Pose suavizada (PoseTween) no lugar da última amostra crua. */
    shown: { x: number; y: number; theta: number } | null = null,
    now: number = Date.now(),
  ): SimMapRobotModel | null {
    const raw = position(v.telemetry);
    const pos = shown ?? (raw ? { ...raw, theta: v.theta } : null);
    if (!pos) return null;

    const waypoints = knownRoute(v, taskPoints);
    const onRoute = waypoints.length > 0;
    const staleS = staleSeconds(v, now);
    const outsideMm = outsideDistance(pos, arena);

    return {
      address: v.robot.address,
      label: SimRobotMapper.label(index),
      color: SimRobotMapper.color(index),
      x: pos.x,
      y: pos.y,
      theta: pos.theta,
      status: v.robot.status,
      rgb: v.rgb,
      mode: onRoute ? DotBotControlMode.Auto : DotBotControlMode.Manual,
      waypoints,
      waypointIdx: onRoute ? (v.telemetry?.waypointIdx ?? 0) : 0,
      loop: false,
      alert: staleS !== null ? 'stale' : outsideMm > 0 ? 'outside' : undefined,
      note:
        staleS !== null
          ? `sem leitura da LH2 há ${staleS} s (última pose)`
          : outsideMm > 0
            ? `fora da área, a ${outsideMm} mm da beira`
            : undefined,
    };
  },

  /**
   * Robô → linha da lista. Bateria da telemetria quando tem; senão a última
   * gravada pela API. Sem leitura da LH2, a pose é a última conhecida.
   */
  toRow(
    v: VisRobotModel,
    index: number,
    arena: ArenaRect | null,
    taskName: string | null,
    /** Pose desenhada (PoseTween): sem leitura da LH2, é a última conhecida. */
    shown: Vec2Model | null = null,
    now: number = Date.now(),
  ): VisRobotRowModel {
    const t = v.telemetry;
    const staleS = staleSeconds(v, now);
    const pos = position(t) ?? (staleS !== null && shown ? { x: shown.x, y: shown.y } : null);
    const outsideMm = pos !== null && arena !== null ? outsideDistance(pos, arena) : 0;
    return {
      address: v.robot.address,
      label: SimRobotMapper.label(index),
      name: v.robot.name,
      color: SimRobotMapper.color(index),
      status: v.robot.status,
      modeLabel: controlModeLabel(v.robot.mode),
      hasTelemetry: t !== null,
      onRoute: v.robot.taskId !== null || v.route !== null,
      battery: RobotMapper.batteryToPercent(t?.battery ?? v.robot.battery),
      pose: pos ? { x: pos.x, y: pos.y, thetaDeg: v.theta * RAD_TO_DEG } : null,
      outside: outsideMm > 0,
      outsideMm,
      staleS,
      waypointIdx: t?.waypointIdx ?? null,
      taskName,
    };
  },

  /**
   * Robô → linha do cartão Rede. O silêncio conta do último anúncio que
   * chegou nesta tela ou, sem nenhum, do `lastSync` da API.
   */
  toNetRow(v: VisRobotModel, index: number, snapshot: NetSnapshotModel, now: number): VisNetRowModel {
    const last = v.receivedAt ?? v.robot.lastSync.getTime();
    return {
      address: v.robot.address,
      label: SimRobotMapper.label(index),
      color: SimRobotMapper.color(index),
      status: v.robot.status,
      silenceS: Number.isFinite(last) ? Math.max(0, Math.round((now - last) / 1000)) : null,
      net: snapshot.robots.get(key(v.robot.address)) ?? null,
    };
  },
};
