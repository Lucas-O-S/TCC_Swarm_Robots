import type { CellSelectRect } from "../../../components/MapCanvas/MapCanvas";
import { MM_PER_CELL } from "../../../Consts/MapConsts";
import { OBSTACLE_SNAP_MM } from "../../../Consts/SimulationConsts";
import type { ObstacleModel } from "../../../model/Obstacle.Model";

/** Passo do encaixe em células: 100 mm = meia célula (o mesmo da Simulação). */
export const SNAP_CELLS = OBSTACLE_SNAP_MM / MM_PER_CELL;

const snap = (cells: number) => Math.round(cells / SNAP_CELLS) * SNAP_CELLS;

type CellRect = Pick<ObstacleModel, "startPointX" | "startPointY" | "sizeX" | "sizeY">;

/**
 * Encaixa a cada 100 mm e mantém o obstáculo inteiro dentro da área (o
 * backend recusa o que passa da beira). `areaCols`/`areaRows` = tamanho da
 * área em células (pode ser fracionário: aí o obstáculo encosta na beira).
 */
export function fitInArea<T extends CellRect>(obstacle: T, areaCols: number, areaRows: number): T {
    const sizeX = Math.min(areaCols, Math.max(SNAP_CELLS, snap(obstacle.sizeX)));
    const sizeY = Math.min(areaRows, Math.max(SNAP_CELLS, snap(obstacle.sizeY)));
    return {
        ...obstacle,
        sizeX,
        sizeY,
        startPointX: Math.min(areaCols - sizeX, Math.max(0, snap(obstacle.startPointX))),
        startPointY: Math.min(areaRows - sizeY, Math.max(0, snap(obstacle.startPointY))),
    };
}

// Próximo "Obstáculo N" livre — olha o maior N já usado (não só a
// quantidade), pra não repetir número depois de apagar um obstáculo no meio.
function nextObstacleName(obstacles: ObstacleModel[]) {
    let max = 0;
    for (const o of obstacles) {
        const match = /^Obstáculo (\d+)$/.exec(o.name);
        if (match) max = Math.max(max, Number(match[1]));
    }
    return `Obstáculo ${max + 1}`;
}

// Único bit que continua específico do ScenarioBuilder: "desenhar um
// obstáculo novo" é criar uma entidade, não uma capacidade genérica de
// mapa (diferente de selecionar/mover/remover — ver src/hooks/useMapElements.tsx,
// que já cobre isso pra qualquer <Obstacle selectable movable removable>).
// O gesto de arrastar em célula vazia é tratado pelo próprio <MapCanvas>
// (prop `createTool`/`onCreateElement`) — esta função só traduz o
// retângulo final (em células) num `ObstacleModel` novo, já encaixado e
// dentro da área.
export function createObstacleFromRect(rect: CellSelectRect, obstacles: ObstacleModel[], areaCols: number, areaRows: number): ObstacleModel {
    return fitInArea(
        {
            id: crypto.randomUUID(),
            name: nextObstacleName(obstacles),
            description: "",
            // Clique sem arrasto chega com tamanho ~0: vira 1 célula, como antes.
            sizeX: rect.sizeX < SNAP_CELLS ? 1 : rect.sizeX,
            sizeY: rect.sizeY < SNAP_CELLS ? 1 : rect.sizeY,
            startPointX: rect.startPointX,
            startPointY: rect.startPointY,
            scenarioId: "",
        },
        areaCols,
        areaRows,
    );
}
