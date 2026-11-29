import { DEG_TO_RAD, RAD_TO_DEG } from '../Consts/SimulationConsts';
import { DotBotControlMode } from '../enums/DotBotControlMode.enum';
import { PositionSource } from '../enums/PositionSource.enum';
import { controlModeLabel } from '../Integration/LocalOrchestrator';
import type { RobotTelemetryModel } from '../model/RobotTelemetry.Model';
import type { SimMapRobotModel } from '../model/SimRobot.Model';
import type { Vec2Model } from '../model/SimWorld.Model';
import type { NetSnapshotModel, VisNetRowModel } from '../model/VisNetStats.Model';
import type { VisRobotModel, VisRobotRowModel } from '../model/VisRobot.Model';
import { clamp } from '../screens/Simulation/Service/SimPhysics';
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

function isOutside(p: Vec2Model, arena: ArenaRect): boolean {
  return p.x < arena.x || p.y < arena.y || p.x > arena.x + arena.width || p.y > arena.y + arena.height;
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

  /**
   * Robô → mapa, ou null se nunca teve posição (não dá pra desenhar). Amostra
   * sem posição (LH2 sem leitura) não tira o robô do mapa: ele fica na última
   * pose suavizada. Fora da arena,
   * o marcador fica na borda (a lista avisa). O robô conta como seguindo rota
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
  ): SimMapRobotModel | null {
    const raw = position(v.telemetry);
    const pos = shown ?? (raw ? { ...raw, theta: v.theta } : null);
    if (!pos) return null;

    const waypoints = knownRoute(v, taskPoints);
    const onRoute = waypoints.length > 0;

    return {
      address: v.robot.address,
      label: SimRobotMapper.label(index),
      color: SimRobotMapper.color(index),
      x: clamp(pos.x, arena.x, arena.x + arena.width),
      y: clamp(pos.y, arena.y, arena.y + arena.height),
      theta: pos.theta,
      status: v.robot.status,
      rgb: v.rgb,
      mode: onRoute ? DotBotControlMode.Auto : DotBotControlMode.Manual,
      waypoints,
      waypointIdx: onRoute ? (v.telemetry?.waypointIdx ?? 0) : 0,
      loop: false,
    };
  },

  /** Robô → linha da lista. Bateria da telemetria quando tem; senão a última gravada pela API. */
  toRow(v: VisRobotModel, index: number, arena: ArenaRect | null, taskName: string | null): VisRobotRowModel {
    const t = v.telemetry;
    const pos = position(t);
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
      outside: pos !== null && arena !== null && isOutside(pos, arena),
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
