import type { TaskStatus } from '../enums/TaskStatus.enum';

export interface TaskWaypointModel {
  orderIndex: number;
  x: number;
  y: number;
}

/** Robô associado a uma task — só o resumo (ver `taskDtoSchema`). */
export interface TaskRobotSummaryModel {
  uuid: string;
  address: string;
  name: string;
}

/**
 * Task no formato usado pela UI — tradução direta do DTO. `robotCount`
 * "desejado" e `cyclic` (repetir ao concluir) não existem no backend: são
 * conceitos só de tela, tratados em `screens/tasks/hooks/useTasks.ts`.
 */
export interface TaskModel {
  uuid: string;
  name: string;
  priority: number;
  status: TaskStatus;
  /** Gateway (mapa) da task: os pontos são mm absolutos no referencial dele (`null` só nas tasks mock da Simulação). */
  gatewayId: string | null;
  waypoints: TaskWaypointModel[];
  robots: TaskRobotSummaryModel[];
  isDeleted: boolean;
}

/** Dados pra criar uma task (`POST /tasks`). `status` não entra: quem gere é o Orchestrator. */
export interface TaskInput {
  name: string;
  /** Quanto menor, mais prioritária. Default 0 no backend. */
  priority?: number;
  /** Gateway do mapa em que a rota foi desenhada. */
  gatewayId: string;
  /** Trajeto na ordem, em mm absolutos (dentro da área do mapa). */
  waypoints: { x: number; y: number }[];
}

/** Edição parcial (`PUT /tasks/:uuid`). A task não troca de gateway; `waypoints` substitui o trajeto. */
export type TaskUpdateInput = Partial<Omit<TaskInput, 'gatewayId'>>;