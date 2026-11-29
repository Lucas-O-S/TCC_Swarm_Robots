import { BadRequestException, NotFoundException } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import { ScenarioAreaFields, ScenarioService } from "./Scenario.Service";
import { ScenarioRepository } from "./Scenario.Repository";

/**
 * Teste unitário do ScenarioService.applyEdgeArea: o cenário de cada gateway
 * nasce e tem a área atualizada pela borda; o resto é do usuário.
 */
describe("ScenarioService (cenário do gateway)", () => {
    let service: ScenarioService;

    const fields: ScenarioAreaFields = {
        sizeX: 1200, sizeY: 1200, areaSource: "lh2", areaLayout: "area", areaX: 1000, areaY: 1000,
        calibrationX: 1200, calibrationY: 1200, calibrationWidth: 800, calibrationHeight: 800,
        calibrationChannels: [13], calibrationVersion: "2026-11-28T12:00:00.000Z", calibrationFile: "/x/calibration.toml",
    };
    const existing = { uuid: "sc-1", gatewayId: "gw-1", name: "Sala do lab", description: "editado", obstacles: [{ name: "Caixa" }], ...fields };

    const repository = { getByGateway: jest.fn(), insert: jest.fn(), update: jest.fn(), get: jest.fn(), exists: jest.fn() };

    beforeEach(async () => {
        jest.clearAllMocks();
        repository.getByGateway.mockResolvedValue(null);
        repository.insert.mockResolvedValue({ uuid: "sc-new" });
        repository.get.mockImplementation(async (uuid) => ({ uuid }));
        repository.exists.mockResolvedValue(true);

        const moduleRef = await Test.createTestingModule({
            providers: [ScenarioService, { provide: ScenarioRepository, useValue: repository }],
        }).compile();

        service = moduleRef.get(ScenarioService);
    });

    it("primeira área do gateway: cria o cenário com o nome padrão", async () => {
        const scenario = await service.applyEdgeArea("gw-1", "Mapa lab-borda · mari · 1200", fields);

        expect(repository.insert).toHaveBeenCalledWith({
            name: "Mapa lab-borda · mari · 1200", description: "Mapa criado pela borda", gatewayId: "gw-1", ...fields,
        });
        expect(scenario).toEqual({ uuid: "sc-new" });
    });

    it("mesma área: nada muda", async () => {
        repository.getByGateway.mockResolvedValue(existing);

        expect(await service.applyEdgeArea("gw-1", "x", { ...fields, calibrationChannels: [13] })).toBeNull();
        expect(repository.update).not.toHaveBeenCalled();
        expect(repository.insert).not.toHaveBeenCalled();
    });

    it("área mudou de tamanho ou de lugar: atualiza só a área e liga o aviso de revisar obstáculos", async () => {
        repository.getByGateway.mockResolvedValue(existing);
        const next = { ...fields, sizeX: 1500, calibrationVersion: "2026-11-29T10:00:00.000Z" };

        await service.applyEdgeArea("gw-1", "x", next);

        expect(repository.update).toHaveBeenCalledWith({ ...next, needsReview: true }, "sc-1");
        const [dto] = repository.update.mock.calls[0];
        expect(dto).not.toHaveProperty("name");
        expect(dto).not.toHaveProperty("obstacles");

        await service.applyEdgeArea("gw-1", "x", { ...fields, areaX: 1200 });
        expect(repository.update).toHaveBeenLastCalledWith(expect.objectContaining({ areaX: 1200, needsReview: true }), "sc-1");
    });

    it("só a calibração mudou (mesma área, outra captura): atualiza sem aviso", async () => {
        repository.getByGateway.mockResolvedValue(existing);
        const next = { ...fields, calibrationX: 1250, calibrationVersion: "2026-11-29T10:00:00.000Z" };

        await service.applyEdgeArea("gw-1", "x", next);

        expect(repository.update).toHaveBeenCalledWith(next, "sc-1");
    });

    it("PUT com obstáculos desliga o aviso; sem obstáculos não mexe nele", async () => {
        repository.get.mockResolvedValue(existing);
        // mm absolutos: caixa de 200 mm a 600 mm do canto da área (1000, 1000).
        const obstacles = [{ name: "Caixa", sizeX: 200, sizeY: 200, startPointX: 1600, startPointY: 1600 }] as any;

        await service.update("sc-1", { obstacles });
        expect(repository.update).toHaveBeenLastCalledWith({ obstacles, needsReview: false }, "sc-1");

        await service.update("sc-1", { name: "Sala do lab" });
        expect(repository.update).toHaveBeenLastCalledWith({ name: "Sala do lab" }, "sc-1");
    });

    it("obstáculo que não cabe inteiro na área (mm absolutos) → 400 e nada é gravado", async () => {
        repository.get.mockResolvedValue(existing);
        const fora = (startPointX: number, startPointY: number) =>
            [{ name: "Caixa", sizeX: 200, sizeY: 200, startPointX, startPointY }] as any;

        // Relativo ao canto (600, 600) cai fora da área que começa em 1000.
        await expect(service.update("sc-1", { obstacles: fora(600, 600) })).rejects.toThrow(BadRequestException);
        // Passa da beira direita: 2100 + 200 > 2200.
        await expect(service.update("sc-1", { obstacles: fora(2100, 1500) })).rejects.toThrow(
            'Obstáculo "Caixa" em (2100, 1500), 200 × 200 mm, fora da área do mapa (x 1000..2200, y 1000..2200 mm)'
        );
        expect(repository.update).not.toHaveBeenCalled();

        // Encostado na beira cabe.
        await service.update("sc-1", { obstacles: fora(2000, 2000) });
        expect(repository.update).toHaveBeenCalled();
    });

    it("pointOutside: primeiro ponto fora da área, com o número dele", () => {
        expect(ScenarioService.pointOutside(existing as any, [{ x: 1000, y: 1000 }, { x: 2200, y: 2200 }])).toBeNull();
        expect(ScenarioService.pointOutside(existing as any, [{ x: 1500, y: 1500 }, { x: 999, y: 1500 }]))
            .toBe("Waypoint 2 (999, 1500) fora da área do mapa (x 1000..2200, y 1000..2200 mm)");
    });

    it("getByGateway: 404 enquanto a borda não mandou área", async () => {
        await expect(service.getByGateway("gw-1")).rejects.toThrow(NotFoundException);
        repository.getByGateway.mockResolvedValue(existing);
        await expect(service.getByGateway("gw-1")).resolves.toBe(existing);
    });
});
