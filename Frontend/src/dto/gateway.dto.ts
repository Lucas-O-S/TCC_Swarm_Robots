import { z } from 'zod';

/**
 * Espelha `GatewayModel` do backend (`GET /gateways`): uma borda (`edgeId`) +
 * o transporte dela (`mode`) + a rede Mari (`networkId`). Criado sozinho
 * quando a borda conecta; o front só lê.
 */
export const gatewayDtoSchema = z.object({
  uuid: z.string().uuid(),
  edgeId: z.string(),
  mode: z.enum(['mari', 'mqtt', 'simulator']),
  networkId: z.string(),
  name: z.string(),
  connected: z.boolean(),
  lastSeen: z.string().nullish(),
  createdAt: z.string(),
  updatedAt: z.string(),
  deletedAt: z.string().nullish(),
});

export type GatewayDto = z.infer<typeof gatewayDtoSchema>;
