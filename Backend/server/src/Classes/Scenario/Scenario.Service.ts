import { BadRequestException, Injectable, NotFoundException } from "@nestjs/common";
import { BaseService } from "src/Classes/Base/Base.Service";
import { ScenarioModel } from "src/Model/Scenario.Model";
import { ScenarioRepository } from "./Scenario.Repository";

/** Campos da área, que vêm da borda (nome, descrição e obstáculos são do usuário). */
export type ScenarioAreaFields = Pick<ScenarioModel,
    "sizeX" | "sizeY" | "areaSource" | "areaLayout" | "areaX" | "areaY"
    | "calibrationX" | "calibrationY" | "calibrationWidth" | "calibrationHeight"
    | "calibrationChannels" | "calibrationVersion" | "calibrationFile">;

/** Ponto em mm absolutos (waypoint de task ou da rota avulsa). */
export interface AreaPoint {
    x: number;
    y: number;
}

/** Retângulo de obstáculo em mm absolutos (startPoint = canto superior-esquerdo). */
export interface AreaRect {
    name?: string;
    startPointX: number;
    startPointY: number;
    sizeX: number;
    sizeY: number;
}

/**
 * CRUD básico (getOne/getAll/update/remove) vem do BaseService; os obstáculos
 * vão junto porque o ScenarioRepository já trata isso. Criar não é do
 * usuário: o cenário de cada gateway nasce e tem a área atualizada pela borda
 * (applyEdgeArea, chamado pelo GatewayService).
 */
@Injectable()
export class ScenarioService extends BaseService<ScenarioModel> {

    constructor(private readonly scenarioRepository: ScenarioRepository) {
        super(scenarioRepository);
    }

    /** Cenário (mapa) do gateway; 404 se a borda ainda não mandou área. */
    async getByGateway(gatewayId: string): Promise<ScenarioModel> {
        const scenario = await this.scenarioRepository.getByGateway(gatewayId);
        if (!scenario) throw new NotFoundException(`Gateway ${gatewayId} ainda não tem cenário (a borda não mandou área)`);
        return scenario;
    }

    /** Cenário do gateway ou null, sem 404 (para quem só confere a área). */
    async findByGateway(gatewayId: string): Promise<ScenarioModel | null> {
        return await this.scenarioRepository.getByGateway(gatewayId);
    }

    /**
     * Obstáculos são mm absolutos e precisam caber inteiros na área (400 se
     * não). Salvar os obstáculos (PUT com `obstacles`) conta como revisão:
     * desliga o aviso de área mudada.
     */
    async update(uuid: string, dto: Partial<ScenarioModel>): Promise<ScenarioModel> {
        if (dto.obstacles === undefined) return await super.update(uuid, dto);

        const problem = ScenarioService.obstacleOutside(await this.getOne(uuid), dto.obstacles);
        if (problem) throw new BadRequestException(problem);

        return await super.update(uuid, { ...dto, needsReview: false });
    }

    /**
     * Primeiro ponto fora da área do cenário, já como mensagem (null = todos
     * dentro). mm absolutos, os mesmos do robô; a beira da área conta como
     * dentro.
     */
    static pointOutside(scenario: ScenarioModel, points: AreaPoint[], label = "Waypoint"): string | null {
        const { x0, y0, x1, y1 } = ScenarioService.bounds(scenario);
        const index = points.findIndex((p) => p.x < x0 || p.x > x1 || p.y < y0 || p.y > y1);
        if (index < 0) return null;

        const { x, y } = points[index];
        return `${label} ${index + 1} (${x}, ${y}) fora da área do mapa (${ScenarioService.describe(scenario)})`;
    }

    /** Primeiro obstáculo que não cabe inteiro na área, já como mensagem (null = todos cabem). */
    static obstacleOutside(scenario: ScenarioModel, obstacles: AreaRect[]): string | null {
        const { x0, y0, x1, y1 } = ScenarioService.bounds(scenario);
        const bad = obstacles.find((o) =>
            o.startPointX < x0 || o.startPointY < y0 || o.startPointX + o.sizeX > x1 || o.startPointY + o.sizeY > y1
        );
        if (!bad) return null;

        return `Obstáculo "${bad.name ?? "?"}" em (${bad.startPointX}, ${bad.startPointY}), ${bad.sizeX} × ${bad.sizeY} mm, ` +
            `fora da área do mapa (${ScenarioService.describe(scenario)})`;
    }

    private static bounds(scenario: ScenarioModel) {
        return {
            x0: scenario.areaX,
            y0: scenario.areaY,
            x1: scenario.areaX + scenario.sizeX,
            y1: scenario.areaY + scenario.sizeY,
        };
    }

    // "x 1000..2200, y 1000..2200 mm"
    private static describe(scenario: ScenarioModel): string {
        const { x0, y0, x1, y1 } = ScenarioService.bounds(scenario);
        return `x ${x0}..${x1}, y ${y0}..${y1} mm`;
    }

    /**
     * Área nova da borda para o cenário do gateway: cria na primeira vez (com
     * `defaultName`), senão atualiza só a área - o resto é do usuário. Se a
     * área mudou de tamanho ou de lugar, liga o `needsReview`: os obstáculos
     * foram desenhados para a área antiga. Mudança só da calibração (mesma
     * área, outra captura) não liga. Devolve o cenário quando mudou algo;
     * null se a área é a mesma (reconexão manda a mesma de novo).
     */
    async applyEdgeArea(gatewayId: string, defaultName: string, fields: ScenarioAreaFields): Promise<ScenarioModel | null> {
        const current = await this.scenarioRepository.getByGateway(gatewayId);

        if (!current) {
            const created = await this.scenarioRepository.insert({
                name: defaultName,
                description: "Mapa criado pela borda",
                gatewayId,
                ...fields,
            });
            return await this.scenarioRepository.get(created.uuid);
        }

        if (ScenarioService.sameArea(current, fields)) return null;

        const moved = current.sizeX !== fields.sizeX || current.sizeY !== fields.sizeY
            || current.areaX !== fields.areaX || current.areaY !== fields.areaY;

        await this.scenarioRepository.update(moved ? { ...fields, needsReview: true } : fields, current.uuid);
        return await this.scenarioRepository.get(current.uuid);
    }

    private static sameArea(current: ScenarioModel, next: ScenarioAreaFields): boolean {
        return (Object.keys(next) as (keyof ScenarioAreaFields)[]).every((key) =>
            key === "calibrationChannels"
                ? JSON.stringify(current.calibrationChannels ?? null) === JSON.stringify(next.calibrationChannels ?? null)
                : (current[key] ?? null) === (next[key] ?? null)
        );
    }
}
