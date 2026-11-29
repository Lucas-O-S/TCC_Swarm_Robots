import { ApiProperty } from "@nestjs/swagger";
import { Type } from "class-transformer";
import { ArrayMaxSize, ArrayMinSize, IsArray, IsInt, IsNotEmpty, IsOptional, IsString, IsUUID, Min, ValidateNested } from "class-validator";
import { MAX_WAYPOINTS, WaypointDto } from "src/Classes/Robots/DTO/waypoints.dto";

export class TaskCreateDto {

    @ApiProperty({
        description: "Nome da tarefa",
        example: "Patrulhar área A",
    })
    @IsString({ message: "O nome deve ser uma string" })
    @IsNotEmpty({ message: "O nome não pode ser vazio" })
    name: string;

    @ApiProperty({
        description: "Prioridade da tarefa (quanto menor, mais prioritária). Default 0 se não informado.",
        example: 0,
        required: false,
    })
    @IsOptional()
    @IsInt({ message: "A prioridade deve ser um número inteiro" })
    @Min(0, { message: "A prioridade não pode ser negativa" })
    priority?: number;

    @ApiProperty({
        description: "Gateway (mapa) em que a task foi desenhada; só robô dele recebe a task",
        example: "3f1c2d4a-0000-0000-0000-000000000000",
    })
    @IsUUID(undefined, { message: "gatewayId deve ser um UUID válido" })
    gatewayId: string;

    @ApiProperty({
        description: "Trajeto, na ordem, em mm absolutos (mesmo referencial do robô); todo ponto dentro da área do mapa do gateway",
        type: [WaypointDto],
        maxItems: MAX_WAYPOINTS,
    })
    @IsArray({ message: "waypoints deve ser uma lista" })
    @ArrayMinSize(1, { message: "waypoints deve ter pelo menos um ponto" })
    @ArrayMaxSize(MAX_WAYPOINTS, { message: `waypoints aceita no máximo ${MAX_WAYPOINTS} pontos (limite do firmware)` })
    @ValidateNested({ each: true })
    @Type(() => WaypointDto)
    waypoints: WaypointDto[];
}
