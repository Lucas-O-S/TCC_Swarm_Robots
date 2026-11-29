import { MM_PER_CELL } from '../Consts/MapConsts';
import type { ObstacleDto } from '../dto/obstacle.dto';
import type { ScenarioDto } from '../dto/scenario.dto';
import type { ScenarioUpdateRequest } from '../dto/scenario.update.dto';
import type { ObstacleModel } from '../model/Obstacle.Model';
import type { ScenarioCellRect, ScenarioModel } from '../model/Scenario.Model';

/**
 * O backend guarda tudo em **mm absolutos** (o referencial do robô); as telas
 * desenham em **células** (1 célula = `MM_PER_CELL` mm) contadas a partir do
 * canto da área (`areaX`, `areaY`). mm -> células é exato (pode dar fração:
 * encaixe de 100 mm = meia célula); células -> mm arredonda para o mm.
 */
const toCells = (mm: number) => mm / MM_PER_CELL;
const toMm = (cells: number) => Math.round(cells * MM_PER_CELL);

function calibrationOf(dto: ScenarioDto): ScenarioCellRect | null {
  const { calibrationX: x, calibrationY: y, calibrationWidth: width, calibrationHeight: height } = dto;
  if (x == null || y == null || width == null || height == null) return null;
  return { startPointX: toCells(x - dto.areaX), startPointY: toCells(y - dto.areaY), sizeX: toCells(width), sizeY: toCells(height) };
}

export const ScenarioMapper = {
  obstacleFromDto(dto: ObstacleDto, areaX: number, areaY: number): ObstacleModel {
    return {
      id: dto.uuid,
      name: dto.name,
      description: dto.description ?? '',
      sizeX: toCells(dto.sizeX),
      sizeY: toCells(dto.sizeY),
      startPointX: toCells(dto.startPointX - areaX),
      startPointY: toCells(dto.startPointY - areaY),
      scenarioId: dto.scenarioId,
    };
  },

  fromDto(dto: ScenarioDto): ScenarioModel {
    return {
      uuid: dto.uuid,
      gatewayId: dto.gatewayId,
      name: dto.name,
      description: dto.description ?? '',
      sizeX: toCells(dto.sizeX),
      sizeY: toCells(dto.sizeY),
      obstacles: (dto.obstacles ?? []).map((o) => ScenarioMapper.obstacleFromDto(o, dto.areaX, dto.areaY)),
      areaX: dto.areaX,
      areaY: dto.areaY,
      areaSource: dto.areaSource,
      calibration: calibrationOf(dto),
      needsReview: dto.needsReview,
    };
  },

  /**
   * Corpo de `PUT /scenarios/:uuid`. Sempre manda `obstacles` (lista completa,
   * em mm absolutos): é assim que um obstáculo removido na tela também some
   * no backend.
   */
  toUpdateDto(model: ScenarioModel): ScenarioUpdateRequest {
    return {
      name: model.name.trim(),
      description: model.description,
      obstacles: model.obstacles.map((o) => ({
        name: o.name.trim(),
        description: o.description,
        sizeX: toMm(o.sizeX),
        sizeY: toMm(o.sizeY),
        startPointX: model.areaX + toMm(o.startPointX),
        startPointY: model.areaY + toMm(o.startPointY),
      })),
    };
  },

  /** Ponto da rota (célula, desenhado no centro dela) em mm absolutos — o que vai como waypoint. */
  cellPointToMm(model: ScenarioModel, point: { x: number; y: number }): { x: number; y: number } {
    return { x: model.areaX + toMm(point.x + 0.5), y: model.areaY + toMm(point.y + 0.5) };
  },

  /** Tamanho da área em mm (o que a borda mandou). */
  areaSizeMm(model: ScenarioModel): { width: number; height: number } {
    return { width: toMm(model.sizeX), height: toMm(model.sizeY) };
  },
};
