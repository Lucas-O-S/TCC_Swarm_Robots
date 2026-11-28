import { EventEmitter2 } from "@nestjs/event-emitter";
import { Test } from "@nestjs/testing";
import { SwarmService } from "./Swarm.Service";
import { EdgeClient } from "src/Classes/Edge/Edge.Client";
import { DOTBOT_ADVERTISEMENT, EdgeGatewayIdentity, EdgeRobotState } from "src/Classes/Edge/Edge.Types";
import { GatewayService } from "src/Classes/Gateways/Gateway.Service";
import { PositionService } from "src/Classes/Positions/Position.Service";
import { RobotService } from "src/Classes/Robots/Robot.Service";
import { GatewayMode } from "src/Enums/GatewayMode.enum";
import { RobotStatus } from "src/Enums/RobotStatus.enum";
import { RobotWebsockets } from "src/Websockets/Robot.Websockets";

/**
 * Teste unitário do SwarmService, só a parte de ligar o robô ao gateway
 * (Etapa 6): borda, robôs, gateways, posições e websocket são mocks; o estado
 * entra pelo callback que o service assina no EdgeClient.
 */
describe("SwarmService - robô ligado ao gateway", () => {
    let service: SwarmService;
    let onState: (state: EdgeRobotState, gateway: EdgeGatewayIdentity | null) => void;

    const labBorda: EdgeGatewayIdentity = { edgeId: "lab-borda", mode: GatewayMode.Mari, networkId: "1200" };
    const outraBorda: EdgeGatewayIdentity = { edgeId: "outra-borda", mode: GatewayMode.Mari, networkId: "1200" };

    const advertisement: EdgeRobotState = {
        address: "aa01",
        type: DOTBOT_ADVERTISEMENT,
        payloadType: 4,
        data: {},
        position: null,
        updatedAt: "2026-11-28T12:00:00.000Z",
        lh2: null,
    };

    const robots = { findOrCreateByAddress: jest.fn(), update: jest.fn() };
    const gateways = { resolve: jest.fn() };
    const edge = { onState: jest.fn(), onStatus: jest.fn() };
    const ws = { queueUpdate: jest.fn(), emitNew: jest.fn() };
    const events = { emit: jest.fn() };
    const positions = { createMany: jest.fn() };

    // verifyCreateRobot roda sem await dentro do handleState.
    const settle = () => new Promise((resolve) => setImmediate(resolve));

    beforeEach(async () => {
        jest.clearAllMocks();
        gateways.resolve.mockImplementation(async (identity: EdgeGatewayIdentity) => ({ uuid: identity.edgeId === "lab-borda" ? "gw-1" : "gw-2" }));
        robots.update.mockResolvedValue({});

        const moduleRef = await Test.createTestingModule({
            providers: [
                SwarmService,
                { provide: EdgeClient, useValue: edge },
                { provide: RobotWebsockets, useValue: ws },
                { provide: EventEmitter2, useValue: events },
                { provide: RobotService, useValue: robots },
                { provide: PositionService, useValue: positions },
                { provide: GatewayService, useValue: gateways },
            ],
        }).compile();

        service = moduleRef.get(SwarmService);
        service.onModuleInit();
        onState = edge.onState.mock.calls[0][0];
    });

    afterEach(() => service.onModuleDestroy());

    it("robô novo: criado já com o gateway da borda que o ouviu", async () => {
        robots.findOrCreateByAddress.mockResolvedValue([{ uuid: "r1", gatewayId: "gw-1" }, true]);

        onState(advertisement, labBorda);
        await settle();

        expect(gateways.resolve).toHaveBeenCalledWith(labBorda);
        expect(robots.findOrCreateByAddress).toHaveBeenCalledWith("AA01", { name: "DotBot-AA01", status: RobotStatus.Active, gatewayId: "gw-1" });
        expect(ws.emitNew).toHaveBeenCalled();
        expect(robots.update).not.toHaveBeenCalled();
    });

    it("mesmo gateway de novo: não volta ao banco", async () => {
        robots.findOrCreateByAddress.mockResolvedValue([{ uuid: "r1", gatewayId: "gw-1" }, true]);

        onState(advertisement, labBorda);
        await settle();
        onState(advertisement, labBorda);
        await settle();

        expect(robots.findOrCreateByAddress).toHaveBeenCalledTimes(1);
    });

    it("outra borda passa a ouvir o robô: o gatewayId muda (vale a última)", async () => {
        robots.findOrCreateByAddress
            .mockResolvedValueOnce([{ uuid: "r1", gatewayId: "gw-1" }, true])
            .mockResolvedValueOnce([{ uuid: "r1", gatewayId: "gw-1" }, false]);

        onState(advertisement, labBorda);
        await settle();
        onState(advertisement, outraBorda);
        await settle();

        expect(robots.update).toHaveBeenCalledWith("r1", { gatewayId: "gw-2" });
    });

    it("robô já cadastrado em outro boot com o mesmo gateway: não regrava", async () => {
        robots.findOrCreateByAddress.mockResolvedValue([{ uuid: "r1", gatewayId: "gw-1" }, false]);

        onState(advertisement, labBorda);
        await settle();

        expect(robots.update).not.toHaveBeenCalled();
    });

    it("estado sem gateway (EDGE_URL antes do GET /v1/gateway): cadastra sem gateway e não tira o que já tinha", async () => {
        robots.findOrCreateByAddress.mockResolvedValue([{ uuid: "r1", gatewayId: null }, true]);

        onState(advertisement, null);
        await settle();
        expect(gateways.resolve).not.toHaveBeenCalled();
        expect(robots.findOrCreateByAddress).toHaveBeenCalledWith("AA01", expect.objectContaining({ gatewayId: null }));

        // Depois a identidade chega: liga ao gateway.
        robots.findOrCreateByAddress.mockResolvedValue([{ uuid: "r1", gatewayId: null }, false]);
        onState(advertisement, labBorda);
        await settle();
        expect(robots.update).toHaveBeenCalledWith("r1", { gatewayId: "gw-1" });

        // Sem gateway de novo: nada muda.
        onState(advertisement, null);
        await settle();
        expect(robots.findOrCreateByAddress).toHaveBeenCalledTimes(2);
    });

    it("erro no banco: o próximo anúncio tenta de novo", async () => {
        robots.findOrCreateByAddress
            .mockRejectedValueOnce(new Error("banco fora"))
            .mockResolvedValueOnce([{ uuid: "r1", gatewayId: "gw-1" }, true]);

        onState(advertisement, labBorda);
        await settle();
        onState(advertisement, labBorda);
        await settle();

        expect(robots.findOrCreateByAddress).toHaveBeenCalledTimes(2);
        expect(ws.emitNew).toHaveBeenCalledTimes(1);
    });
});
