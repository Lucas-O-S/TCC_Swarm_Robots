import { Module } from "@nestjs/common";
import { SwarmController } from "./Swarm.Controller";
import { SwarmService } from "./Swarm.Service";
import { RobotWebsockets } from "src/Websockets/Robot.Websockets";
import { RobotModule } from "../Robots/Robot.module";
import { PositionModule } from "../Positions/Position.module";
import { EdgeModule } from "../Edge/Edge.Module";
import { GatewayModule } from "../Gateways/Gateway.Module";

@Module({
    imports: [EdgeModule, RobotModule, PositionModule, GatewayModule],
    controllers: [SwarmController],
    providers: [SwarmService, RobotWebsockets],
    exports: [SwarmService],
})
export class SwarmModule {}
