import { z } from 'zod';
import { obstacleDtoSchema } from './obstacle.dto';

/**
 * Espelha `ScenarioModel` do backend (`GET /scenarios`, `GET /scenarios/:uuid`).
 * Cada gateway tem um cenário, criado e com a área atualizada pela borda.
 * Tudo em **milímetros absolutos** (o mesmo referencial do robô): a área vai
 * de (`areaX`, `areaY`) até (`areaX + sizeX`, `areaY + sizeY`), e os
 * obstáculos ficam dentro dela. `calibration*` = quadrado da calibração LH2
 * (null quando a área veio do RobotSwarmSimulator). `obstacles` já vem junto (o
 * `ScenarioRepository` do backend faz `include`), mas fica opcional por
 * tolerância. `description` é `allowNull`, por isso `nullish`.
 */
export const scenarioDtoSchema = z.object({
  uuid: z.string().uuid(),
  name: z.string(),
  description: z.string().nullish(),
  sizeX: z.number(),
  sizeY: z.number(),
  gatewayId: z.string().uuid(),
  areaSource: z.enum(['lh2', 'simulator']),
  areaLayout: z.enum(['area', 'pydotbot', 'simulator']),
  areaX: z.number(),
  areaY: z.number(),
  calibrationX: z.number().nullish(),
  calibrationY: z.number().nullish(),
  calibrationWidth: z.number().nullish(),
  calibrationHeight: z.number().nullish(),
  calibrationChannels: z.array(z.number()).nullish(),
  calibrationVersion: z.string().nullish(),
  calibrationFile: z.string().nullish(),
  /** A área mudou de tamanho ou de lugar depois que os obstáculos foram desenhados. */
  needsReview: z.boolean(),
  obstacles: z.array(obstacleDtoSchema).optional(),
  createdAt: z.string(),
  updatedAt: z.string(),
  deletedAt: z.string().nullish(),
});

export type ScenarioDto = z.infer<typeof scenarioDtoSchema>;

/** Evento `scenario:updated` do socket: a borda mandou uma área nova para o mapa do gateway. */
export const scenarioUpdatedEventDtoSchema = z.object({ scenario: scenarioDtoSchema });
