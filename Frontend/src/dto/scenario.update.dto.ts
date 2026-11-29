import { z } from 'zod';
import { obstacleInputSchema } from './obstacle.dto';

/**
 * Espelha `ScenarioUpdateDto` do backend: o usuário só edita nome, descrição
 * e obstáculos (tamanho e área vêm da borda; não existe POST nem DELETE).
 * ATENÇÃO: se `obstacles` for enviado, o backend SUBSTITUI a lista inteira
 * (apaga as antigas e cria as novas) e recusa (400) obstáculo que não cabe
 * inteiro na área.
 */
export const scenarioUpdateRequestSchema = z.object({
  name: z.string().min(1, 'O nome não pode ser vazio').optional(),
  description: z.string().optional(),
  obstacles: z.array(obstacleInputSchema).optional(),
});

export type ScenarioUpdateRequest = z.infer<typeof scenarioUpdateRequestSchema>;
