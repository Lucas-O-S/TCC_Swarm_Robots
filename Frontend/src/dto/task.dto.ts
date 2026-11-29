import { z } from 'zod';
import { taskWaypointDtoSchema } from './taskWaypoint.dto';

/** Robô associado — só o resumo que a tela de Tarefas precisa pra exibir. */
const taskRobotSummarySchema = z.object({
  uuid: z.string().uuid(),
  address: z.string(),
  name: z.string(),
});

/**
 * Espelha a forma exposta de `TaskModel` (+ `TaskWaypointModel` aninhado).
 *
 * `waypoints` vem junto em `GET /tasks` e `GET /tasks/:uuid` (mm absolutos,
 * na ordem); fica opcional por tolerância. `robots` não vem (sem `include`)
 * e a UI trata como lista vazia.
 * `deletedAt`: tolerante (`nullish`) — o Sequelize (paranoid) manda `null`
 * enquanto a task existe. */
export const taskDtoSchema = z.object({
  uuid: z.string().uuid(),
  name: z.string(),
  priority: z.number(),
  status: z.number(),
  /** Gateway (mapa) em que a rota foi desenhada. */
  gatewayId: z.string().uuid(),
  waypoints: z.array(taskWaypointDtoSchema).optional(),
  robots: z.array(taskRobotSummarySchema).optional(),
  createdAt: z.string(),
  updatedAt: z.string(),
  deletedAt: z.string().nullish(),
});

export type TaskDto = z.infer<typeof taskDtoSchema>;