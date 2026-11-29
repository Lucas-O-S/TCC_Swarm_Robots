import { OmitType, PartialType } from "@nestjs/swagger";
import { TaskCreateDto } from "./task.create.dto";

/**
 * Campos do TaskCreateDto, todos opcionais (PUT parcial), menos o gatewayId:
 * os pontos são do referencial do gateway, então a task não troca de mapa.
 * `waypoints`, se vier, substitui o trajeto inteiro.
 */
export class TaskUpdateDto extends PartialType(OmitType(TaskCreateDto, ["gatewayId"] as const)) {}
