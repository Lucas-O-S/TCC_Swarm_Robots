import { BelongsTo, Column, DataType, Default, ForeignKey, HasMany, Table } from "sequelize-typescript";
import { BaseModel } from "./Base.Model";
import { ObstacleModel } from "./Obstacle.Model";
import { GatewayModel } from "./Gateway.Model";

/**
 * Cenário = o mapa de um gateway (área + obstáculos), conceito da nossa
 * aplicação - não existe no protocolo DotBot. Um por gateway, criado e
 * atualizado pela borda (arena:snapshot, ver GatewayService): a área vem dela;
 * o usuário edita nome, descrição e obstáculos. mm no referencial em que os
 * robôs reportam a posição (Y pra baixo, origem no canto superior-esquerdo).
 */
@Table({ tableName: "scenario", underscored: true, paranoid: true })
export class ScenarioModel extends BaseModel<ScenarioModel> {

    @Column({ type: DataType.STRING, allowNull: false })
    name: string;

    @Column({ type: DataType.TEXT, allowNull: true })
    description: string;

    /** Largura da área (mm). */
    @Column({ type: DataType.INTEGER, allowNull: false })
    sizeX: number;

    /** Altura da área (mm). */
    @Column({ type: DataType.INTEGER, allowNull: false })
    sizeY: number;

    @HasMany(() => ObstacleModel)
    obstacles: ObstacleModel[];

    @ForeignKey(() => GatewayModel)
    @Column({ type: DataType.UUID, allowNull: false })
    gatewayId: string;

    @BelongsTo(() => GatewayModel)
    gateway: GatewayModel;

    /** lh2 = calibração LH2 da borda; simulator = arena que o RobotSwarmSimulator publica (modo mqtt). */
    @Column({ type: DataType.STRING(10), allowNull: false })
    areaSource: "lh2" | "simulator";

    /** area = área real da calibração; pydotbot = 5 × o retângulo a partir de (0, 0); simulator = arena do simulador a partir de (0, 0). */
    @Column({ type: DataType.STRING(10), allowNull: false })
    areaLayout: "area" | "pydotbot" | "simulator";

    /** Canto superior-esquerdo da área no referencial (mm). */
    @Column({ type: DataType.INTEGER, allowNull: false })
    areaX: number;

    @Column({ type: DataType.INTEGER, allowNull: false })
    areaY: number;

    /** Retângulo das 4 marcas de calibração no chão (só lh2). */
    @Column({ type: DataType.INTEGER, allowNull: true })
    calibrationX: number | null;

    @Column({ type: DataType.INTEGER, allowNull: true })
    calibrationY: number | null;

    @Column({ type: DataType.INTEGER, allowNull: true })
    calibrationWidth: number | null;

    @Column({ type: DataType.INTEGER, allowNull: true })
    calibrationHeight: number | null;

    @Column({ type: DataType.ARRAY(DataType.INTEGER), allowNull: true })
    calibrationChannels: number[] | null;

    /** created_at da calibração (só lh2). */
    @Column({ type: DataType.STRING(32), allowNull: true })
    calibrationVersion: string | null;

    /** TOML de onde a calibração saiu, na máquina da borda (só lh2). */
    @Column({ type: DataType.STRING(1024), allowNull: true })
    calibrationFile: string | null;

    /**
     * A área mudou de tamanho ou de lugar depois que os obstáculos foram
     * desenhados (recalibrou noutra sala?): o front avisa até o usuário
     * salvar os obstáculos de novo. Só a borda liga; o PUT com `obstacles` desliga.
     */
    @Default(false)
    @Column({ type: DataType.BOOLEAN, allowNull: false })
    needsReview: boolean;
}
