import { Injectable } from "@nestjs/common";
import { InjectModel } from "@nestjs/sequelize";
import { FindOptions } from "sequelize";
import { TaskModel } from "src/Model/Task.Model";
import { BaseRepository } from "src/Classes/Base/Base.Repository";
import { TaskStatus } from "src/Enums/TaskStatus.Enum";
import { TaskWaypointModel } from "src/Model/TaskWaypoint.Model";

/**
 * CRUD básico vem do BaseRepository; os waypoints vão junto (mesmo jeito dos
 * obstáculos no ScenarioRepository): gravados com a task, substituídos
 * inteiros no update e devolvidos na ordem do trajeto.
 */
@Injectable()
export class TaskRepository extends BaseRepository<TaskModel> {

    constructor(
        @InjectModel(TaskModel) model: typeof TaskModel,
        @InjectModel(TaskWaypointModel) private readonly waypointModel: typeof TaskWaypointModel,
    ) {
        super(model);
    }

    async insert(dto: Partial<TaskModel>): Promise<TaskModel> {
        return await this.model.sequelize!.transaction(async (transaction) =>
            await this.model.create(dto as any, { include: [TaskWaypointModel], transaction })
        );
    }

    async update(dto: Partial<TaskModel>, uuid: string): Promise<boolean> {
        const { waypoints, ...fields } = dto;

        return await this.model.sequelize!.transaction(async (transaction) => {
            const [affectedRows] = await this.model.update(fields as any, { where: { uuid }, transaction });

            if (waypoints !== undefined) {
                await this.waypointModel.destroy({ where: { taskId: uuid }, transaction });
                await this.waypointModel.bulkCreate(
                    waypoints.map((waypoint) => ({ ...waypoint, taskId: uuid })) as any,
                    { transaction },
                );
            }

            return affectedRows > 0;
        });
    }

    async get(uuid: string): Promise<TaskModel | null> {
        return await this.model.findByPk(uuid, { include: [TaskWaypointModel], order: [[TaskWaypointModel, "orderIndex", "ASC"]] });
    }

    async getAll(options?: FindOptions<TaskModel>): Promise<TaskModel[]> {
        return await super.getAll({ include: [TaskWaypointModel], order: [[TaskWaypointModel, "orderIndex", "ASC"]], ...options });
    }

    async getPendingTask() : Promise<TaskModel[] | null> {

        return await this.model.findAll({
            where: { status: TaskStatus.Pending },
            include: [TaskWaypointModel],
            order: [['priority', 'ASC']]
        
        });


    }


    async getOneTaskWithWaypoints(taskId) : Promise<TaskModel | null>{
        return await this.model.findByPk( taskId,
            {
                include: [TaskWaypointModel],
            }
        )
    }

}
