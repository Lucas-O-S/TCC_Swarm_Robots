import { createBaseRepository } from './BaseRepository';
import { gatewayDtoSchema } from '../dto/gateway.dto';
import type { GatewayDto } from '../dto/gateway.dto';

const genericRepository = createBaseRepository<GatewayDto>('/gateways', gatewayDtoSchema);

/**
 * Rotas de `GatewayController` (`/gateways`): só leitura — o gateway nasce e
 * é atualizado pela borda. Devolve o `CalloutResult` cru, ainda em DTO.
 */
export const GatewayRepository = {
    findAll: genericRepository.findAll,
    findByUuid: genericRepository.findByUuid,
};
