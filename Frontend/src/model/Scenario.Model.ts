import type { ObstacleModel } from "./Obstacle.Model";

/** Retângulo em células, a partir do canto da área. */
export interface ScenarioCellRect {
    startPointX: number;
    startPointY: number;
    sizeX: number;
    sizeY: number;
}

/**
 * Mapa de um gateway (área + obstáculos) como a UI usa. Tamanhos e posições
 * em **células** do grid contadas a partir do canto da área; o backend guarda
 * mm absolutos e a conversão é do `ScenarioMapper`. A célula pode ser
 * fracionária: o obstáculo encaixa a cada meia célula (100 mm), e a área nem
 * sempre é múltiplo de 200 mm (a última coluna/linha fica parcial).
 *
 * O cenário nasce e tem a área atualizada pela borda: o usuário só edita
 * nome, descrição e obstáculos.
 */
export interface ScenarioModel {
    /** `null` só no mapa mock (sem persistência). */
    uuid: string | null;
    /** Gateway dono do mapa (`null` só no mock). */
    gatewayId: string | null;
    name : string;
    description : string;
    sizeY : number;
    sizeX : number;
    obstacles : ObstacleModel[];
    /** Canto superior-esquerdo da área em mm absolutos (referencial do robô). */
    areaX: number;
    areaY: number;
    /** De onde veio a área: calibração LH2 (robôs reais) ou o tamanho de mapa do RobotSwarmSimulator (`null` no mock). */
    areaSource: "lh2" | "simulator" | null;
    /** Quadrado da calibração LH2 (`null` quando a área veio do simulador). */
    calibration: ScenarioCellRect | null;
    /** A área mudou de tamanho ou de lugar depois que os obstáculos foram desenhados. */
    needsReview: boolean;
}
