import { scenarioUpdateRequestSchema } from '../dto/scenario.update.dto';
import { ScenarioMapper } from '../mapper/Scenario.Mapper';
import type { MapModel } from '../model/Map.Model';
import type { ScenarioModel } from '../model/Scenario.Model';
import { ScenarioRepository } from '../repository/ScenarioRepository';
import { failure, fromList, fromUnit, parseRequest } from './ServiceResult';
import type { ServiceResult } from './ServiceResult';

/**
 * Cenários (`/scenarios`): cada gateway tem o seu, criado e com a área
 * atualizada pela borda. Aqui só listar, ler e editar nome, descrição e
 * obstáculos. Todo método de escrita valida antes (`parseRequest`): inválido
 * = nenhuma chamada de rede.
 */
export const ScenarioService = {
  /**
   * Mapa fixo (sem persistência) usado pelo Visualizador e pela Simulação
   * para testar fluxos sem depender do banco. Sem gateway: área em (0, 0).
   */
  createMockMap(): MapModel {
    return {
      scenario: {
        uuid: null,
        gatewayId: null,
        sizeX: 12,
        sizeY: 10,
        name: 'Mapa de teste (mock)',
        description: 'Mapa fixo sem persistência — só pra testar a tela sem o banco.',
        obstacles: [
          { id: crypto.randomUUID(), name: 'Obstáculo 1', description: '', sizeX: 2, sizeY: 2, startPointX: 3, startPointY: 2, scenarioId: '' },
          { id: crypto.randomUUID(), name: 'Obstáculo 2', description: '', sizeX: 3, sizeY: 1, startPointX: 6, startPointY: 6, scenarioId: '' },
        ],
        areaX: 0,
        areaY: 0,
        areaSource: null,
        calibration: null,
        needsReview: false,
      },
      robots: [],
    };
  },

  /** Envolve um cenário carregado no formato de mapa usado pelas telas. */
  toMap(scenario: ScenarioModel): MapModel {
    return { scenario, robots: [] };
  },

  async list(): Promise<ServiceResult<ScenarioModel[]>> {
    return fromList(await ScenarioRepository.findAll(), ScenarioMapper.fromDto);
  },

  async getByUuid(uuid: string): Promise<ServiceResult<ScenarioModel>> {
    return fromUnit(await ScenarioRepository.findByUuid(uuid), ScenarioMapper.fromDto);
  },

  /** Salva nome, descrição e a lista inteira de obstáculos (mm absolutos). */
  async update(model: ScenarioModel): Promise<ServiceResult<ScenarioModel>> {
    if (!model.uuid) return failure('validation', 'O mapa de teste (mock) não é salvo.');
    const body = parseRequest(scenarioUpdateRequestSchema, ScenarioMapper.toUpdateDto(model));
    if (!body.ok) return body;
    return fromUnit(await ScenarioRepository.update(model.uuid, body.data), ScenarioMapper.fromDto);
  },
};
