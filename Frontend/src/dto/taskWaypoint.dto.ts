import { z } from 'zod';

/** Espelha `TaskWaypointModel` do backend — um ponto já persistido, com ordem. */
export const taskWaypointDtoSchema = z.object({
  uuid: z.string().uuid().optional(),
  orderIndex: z.number(),
  x: z.number(),
  y: z.number(),
});

export type TaskWaypointDto = z.infer<typeof taskWaypointDtoSchema>;

/**
 * Máximo de pontos que o firmware guarda (DB_MAX_WAYPOINTS no DotBot-firmware
 * 1.23.0) — o backend recusa acima disso (`MAX_WAYPOINTS` em waypoints.dto.ts de lá).
 */
export const MAX_WAYPOINTS = 16;

/**
 * Um ponto do trajeto no corpo de `POST/PUT /tasks`: `x`/`y` inteiros em mm
 * absolutos (o mesmo referencial do robô), dentro da área do mapa do gateway.
 */
export const taskWaypointInputSchema = z.object({
  x: z.number().int().min(0, 'x deve ser no mínimo 0'),
  y: z.number().int().min(0, 'y deve ser no mínimo 0'),
});

export type TaskWaypointInput = z.infer<typeof taskWaypointInputSchema>;