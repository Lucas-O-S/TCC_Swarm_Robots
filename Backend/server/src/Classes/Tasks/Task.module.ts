import { Module } from "@nestjs/common";
import { SequelizeModule } from "@nestjs/sequelize";
import { TaskModel } from "src/Model/Task.Model";
import { TaskWaypointModel } from "src/Model/TaskWaypoint.Model";
import { TaskController } from "./Task.Controller";
import { TaskService } from "./Task.Service";
import { TaskRepository } from "./Task.Repository";
import { ScenarioModule } from "../Scenario/Scenario.Module";

@Module({
    imports: [
        SequelizeModule.forFeature([TaskModel, TaskWaypointModel]),
        ScenarioModule,
    ],
    controllers: [TaskController],
    providers: [TaskService, TaskRepository],
    exports: [TaskService],
})
export class TaskModule {}
