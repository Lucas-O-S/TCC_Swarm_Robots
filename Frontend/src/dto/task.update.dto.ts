import { z } from 'zod';
import { taskCreateRequestSchema } from './task.create.dto';

/** Mesmos campos do create, todos opcionais, menos o `gatewayId` (a task não
 * troca de mapa) — usado tanto pra editar a rota (só `waypoints`, que
 * substitui o trajeto inteiro) quanto por qualquer outro update parcial. */
export const taskUpdateRequestSchema = taskCreateRequestSchema.omit({ gatewayId: true }).partial();
export type TaskUpdateRequest = z.infer<typeof taskUpdateRequestSchema>;
