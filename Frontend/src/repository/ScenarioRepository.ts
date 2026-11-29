import { createBaseRepository } from './BaseRepository';
import { scenarioDtoSchema } from '../dto/scenario.dto';
import type { ScenarioDto } from '../dto/scenario.dto';
import type { ScenarioUpdateRequest } from '../dto/scenario.update.dto';

const genericRepository = createBaseRepository<ScenarioDto, never, ScenarioUpdateRequest>('/scenarios', scenarioDtoSchema);

/**
 * Rotas de `ScenarioController` (`/scenarios`): listar, ler e editar. Criar e
 * apagar não existem (405): cada gateway ganha o seu cenário da borda. Os
 * obstáculos NÃO têm rota própria: vão e voltam dentro do corpo do cenário
 * (`obstacles`). Devolve o `CalloutResult` cru, ainda em DTO (mm absolutos).
 */
export const ScenarioRepository = {
    findAll: genericRepository.findAll,
    findByUuid: genericRepository.findByUuid,
    update: genericRepository.update,
};
