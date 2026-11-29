import { ApiProperty } from "@nestjs/swagger";
import { IsInt, IsNotEmpty, IsOptional, IsString, Min } from "class-validator";

/**
 * Obstáculo dentro do body de um Scenario. Não tem rota própria nem
 * `scenarioId` no body: o obstáculo sempre nasce/muda junto com o Scenario
 * dono, e o Repository preenche a FK. Tudo em mm absolutos (mesmo referencial
 * do robô); o ScenarioService recusa obstáculo fora da área do cenário.
 */
export class ObstacleDto {

    @ApiProperty({ description: "Nome do obstáculo", example: "Caixa 1" })
    @IsString({ message: "O nome do obstáculo deve ser uma string" })
    @IsNotEmpty({ message: "O nome do obstáculo não pode ser vazio" })
    name: string;

    @ApiProperty({ description: "Descrição do obstáculo", required: false })
    @IsOptional()
    @IsString({ message: "A descrição do obstáculo deve ser uma string" })
    description?: string;

    @ApiProperty({ description: "Largura do obstáculo (mm)", example: 200 })
    @IsInt({ message: "sizeX do obstáculo deve ser um número inteiro" })
    @Min(1, { message: "sizeX do obstáculo deve ser no mínimo 1" })
    sizeX: number;

    @ApiProperty({ description: "Altura do obstáculo (mm)", example: 200 })
    @IsInt({ message: "sizeY do obstáculo deve ser um número inteiro" })
    @Min(1, { message: "sizeY do obstáculo deve ser no mínimo 1" })
    sizeY: number;

    @ApiProperty({ description: "X do canto superior-esquerdo, em mm absolutos", example: 1500 })
    @IsInt({ message: "startPointX deve ser um número inteiro" })
    @Min(0, { message: "startPointX deve ser no mínimo 0" })
    startPointX: number;

    @ApiProperty({ description: "Y do canto superior-esquerdo, em mm absolutos", example: 1500 })
    @IsInt({ message: "startPointY deve ser um número inteiro" })
    @Min(0, { message: "startPointY deve ser no mínimo 0" })
    startPointY: number;
}
