import { BadRequestException, NotFoundException } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import { TaskService } from "./Task.Service";
import { TaskRepository } from "./Task.Repository";
import { ScenarioService } from "src/Classes/Scenario/Scenario.Service";
import { TaskStatus } from "src/Enums/TaskStatus.Enum";

/**
 * Teste unitário do TaskService: repositório e ScenarioService são mocks. Os
 * casos conferem que os waypoints (mm absolutos) passam pela área do mapa do
 * gateway da task e são gravados na ordem.
 */
describe("TaskService (task do gateway)", () => {
    let service: TaskService;

    // Mapa do gw-1: área de 1,2 m com canto em (1000, 1000).
    const mapa = { uuid: "sc-1", gatewayId: "gw-1", areaX: 1000, areaY: 1000, sizeX: 1200, sizeY: 1200 };
    const salva = { uuid: "task-1", name: "Patrulha", gatewayId: "gw-1", waypoints: [] };

    const repository = { insert: jest.fn(), update: jest.fn(), get: jest.fn(), exists: jest.fn() };
    const scenarios = { getByGateway: jest.fn() };

    beforeEach(async () => {
        jest.clearAllMocks();
        repository.insert.mockResolvedValue({ uuid: "task-1" });
        repository.get.mockResolvedValue(salva);
        repository.exists.mockResolvedValue(true);
        scenarios.getByGateway.mockResolvedValue(mapa);

        const moduleRef = await Test.createTestingModule({
            providers: [
                TaskService,
                { provide: TaskRepository, useValue: repository },
                { provide: ScenarioService, useValue: scenarios },
            ],
        }).compile();

        service = moduleRef.get(TaskService);
    });

    it("task nova dentro da área: grava os pontos com a ordem da lista e devolve a task salva", async () => {
        const task = await service.create({ name: "Patrulha", gatewayId: "gw-1", waypoints: [{ x: 2000, y: 1200 }, { x: 1200, y: 2000 }] } as any);

        expect(scenarios.getByGateway).toHaveBeenCalledWith("gw-1");
        expect(repository.insert).toHaveBeenCalledWith({
            name: "Patrulha",
            gatewayId: "gw-1",
            waypoints: [{ orderIndex: 0, x: 2000, y: 1200 }, { orderIndex: 1, x: 1200, y: 2000 }],
        });
        expect(task).toBe(salva);
    });

    it("ponto fora da área → 400 dizendo qual, e nada é gravado", async () => {
        await expect(service.create({ name: "x", gatewayId: "gw-1", waypoints: [{ x: 1200, y: 1200 }, { x: 600, y: 600 }] } as any))
            .rejects.toThrow("Waypoint 2 (600, 600) fora da área do mapa (x 1000..2200, y 1000..2200 mm)");
        expect(repository.insert).not.toHaveBeenCalled();
    });

    it("gateway sem mapa → 404 do ScenarioService, nada é gravado", async () => {
        scenarios.getByGateway.mockRejectedValue(new NotFoundException("sem cenário"));

        await expect(service.create({ name: "x", gatewayId: "gw-x", waypoints: [{ x: 1200, y: 1200 }] } as any))
            .rejects.toBeInstanceOf(NotFoundException);
        expect(repository.insert).not.toHaveBeenCalled();
    });

    it("update com waypoints: confere contra o mapa do gateway da task e troca o trajeto inteiro", async () => {
        await service.update("task-1", { waypoints: [{ x: 1500, y: 1500 }] } as any);

        expect(scenarios.getByGateway).toHaveBeenCalledWith("gw-1");
        expect(repository.update).toHaveBeenCalledWith({ waypoints: [{ orderIndex: 0, x: 1500, y: 1500 }] }, "task-1");

        await expect(service.update("task-1", { waypoints: [{ x: 3000, y: 1500 }] } as any)).rejects.toBeInstanceOf(BadRequestException);
    });

    it("update sem waypoints (ex.: status do Orchestrator) não consulta o mapa", async () => {
        await service.update("task-1", { status: TaskStatus.InProgress });

        expect(scenarios.getByGateway).not.toHaveBeenCalled();
        expect(repository.update).toHaveBeenCalledWith({ status: TaskStatus.InProgress }, "task-1");
    });
});
