import type { RobotStatus } from '../enums/RobotStatus.enum';
import type { RobotModel } from './Robot.Model';
import type { RobotTelemetryModel } from './RobotTelemetry.Model';
import type { RgbColorModel } from './SimRobot.Model';
import type { Vec2Model } from './SimWorld.Model';

/** Rota avulsa mandada desta tela (LH2_WAYPOINTS): a API não devolve a rota que o robô está seguindo. */
export interface VisRouteModel {
  points: Vec2Model[];
  threshold: number;
}

/**
 * Robô no Visualizador: o registro da API (GET /robots, robot:new,
 * robot:status) + a última telemetria (robot:update) + o que só esta tela
 * sabe (último LED e última rota mandados daqui, rumo mantido quando a
 * telemetria chega sem leitura de direção). Ver `useVisualizer.ts`.
 */
export interface VisRobotModel {
  robot: RobotModel;
  telemetry: RobotTelemetryModel | null;
  /** Quando a telemetria chegou neste navegador (ms, Date.now): base do "há X s", sem depender do relógio do servidor. */
  receivedAt: number | null;
  /** Quando chegou a última telemetria COM posição (ms, Date.now): base do "sem leitura da LH2 há X s". */
  positionAt: number | null;
  /** Rumo em rad (0 = +Y, horário — convenção do firmware), o último conhecido. */
  theta: number;
  rgb: RgbColorModel | null;
  route: VisRouteModel | null;
}

/** Linha da lista de robôs do Visualizador (vira cartão no `VisRobotList`). */
export interface VisRobotRowModel {
  address: string;
  label: string;
  name: string;
  color: string;
  status: RobotStatus;
  /** Modo de orquestração (coluna `mode` da API). */
  modeLabel: string;
  /** Já chegou telemetria (robot:update ou GET status) desde que a tela abriu. */
  hasTelemetry: boolean;
  /** Tem rota conhecida: tarefa atribuída ou rota avulsa mandada desta tela. */
  onRoute: boolean;
  battery: number;
  pose: { x: number; y: number; thetaDeg: number } | null;
  /** Posição fora da área do mapa do gateway. */
  outside: boolean;
  /** Distância (mm) da posição até a beira da área; 0 dentro. */
  outsideMm: number;
  /** Segundos sem leitura da LH2 (a última telemetria chegou sem posição); null = com leitura. */
  staleS: number | null;
  waypointIdx: number | null;
  taskName: string | null;
}
