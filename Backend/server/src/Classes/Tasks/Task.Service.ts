import { BadRequestException, Injectable } from "@nestjs/common";
import { BaseService } from "src/Classes/Base/Base.Service";
import { AreaPoint, ScenarioService } from "src/Classes/Scenario/Scenario.Service";
import { TaskModel } from "src/Model/Task.Model";
import { TaskWaypointModel } from "src/Model/TaskWaypoint.Model";
import { TaskRepository } from "./Task.Repository";

/**
 * CRUD básico (getOne/getAll/remove) vem do BaseService. Criar e editar
 * conferem os waypoints contra a área do mapa do gateway da task (mm
 * absolutos, o mesmo referencial do robô) e gravam a ordem do trajeto.
 */
@Injectable()
export class TaskService extends BaseService<TaskModel> {

    constructor(
        private readonly taskRepository: TaskRepository,
        private readonly scenarios: ScenarioService,
    ) {
        super(taskRepository);
    }

    /** Task nova: o gateway precisa ter mapa (404) e todo ponto cair dentro da área (400). */
    async create(dto: Partial<TaskModel>): Promise<TaskModel> {
        await this.checkWaypoints(dto.gatewayId!, dto.waypoints ?? []);
        const created = await super.create(TaskService.withOrder(dto));
        return await this.getOne(created.uuid);
    }

    /** `waypoints`, se vier, substitui o trajeto inteiro e é conferido contra a área do gateway da task. */
    async update(uuid: string, dto: Partial<TaskModel>): Promise<TaskModel> {
        if (dto.waypoints !== undefined) {
            const task = await this.getOne(uuid);
            await this.checkWaypoints(task.gatewayId, dto.waypoints);
        }
        return await super.update(uuid, TaskService.withOrder(dto));
    }

    async getPendingTask() : Promise<TaskModel[] | null> {
        return await this.taskRepository.getPendingTask();
    }

    async getOneTaskWithWaypoints(taskId) : Promise<TaskModel | null>{
        return await this.taskRepository.getOneTaskWithWaypoints(taskId);
    }

    private async checkWaypoints(gatewayId: string, waypoints: AreaPoint[]): Promise<void> {
        const scenario = await this.scenarios.getByGateway(gatewayId);
        const problem = ScenarioService.pointOutside(scenario, waypoints);
        if (problem) throw new BadRequestException(problem);
    }

    // Ordem do trajeto = ordem da lista que veio no corpo.
    private static withOrder(dto: Partial<TaskModel>): Partial<TaskModel> {
        if (dto.waypoints === undefined) return dto;
        return {
            ...dto,
            waypoints: dto.waypoints.map(({ x, y }, orderIndex) => ({ orderIndex, x, y })) as TaskWaypointModel[],
        };
    }
}
