import { z } from 'zod';
import { taskDtoSchema } from './task.dto';
import { MAX_WAYPOINTS, taskWaypointInputSchema } from './taskWaypoint.dto';

/**
 * Espelha `TaskCreateDto` do backend: `name`, `gatewayId` (o mapa em que a
 * rota foi desenhada; só robô desse gateway recebe a task) e `waypoints`
 * (1 a 16, na ordem, mm absolutos) obrigatórios; `priority` inteiro >= 0
 * opcional. NÃO aceita `status`: o ValidationPipe do backend usa
 * `forbidNonWhitelisted`, então qualquer campo extra devolveria 400. `status`
 * é gerido pelo Orchestrator.
 */
export const taskCreateRequestSchema = z.object({
  name: z.string().min(1, 'O nome não pode ser vazio'),
  priority: z.number().int().min(0, 'priority deve ser no mínimo 0').optional(),
  gatewayId: z.string().uuid('gatewayId deve ser um UUID válido'),
  waypoints: z
    .array(taskWaypointInputSchema)
    .min(1, 'A rota precisa de pelo menos um ponto')
    .max(MAX_WAYPOINTS, `A rota tem mais de ${MAX_WAYPOINTS} pontos (limite do robô)`),
});

export type TaskCreateRequest = z.infer<typeof taskCreateRequestSchema>;

/** `POST /tasks` devolve a task recém-criada, no mesmo formato de `GET /tasks/:uuid`. */
export const taskCreateResponseSchema = taskDtoSchema;
export type TaskCreateResponse = z.infer<typeof taskCreateResponseSchema>;