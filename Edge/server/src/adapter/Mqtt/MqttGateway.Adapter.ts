import { Injectable, OnModuleInit, OnModuleDestroy } from "@nestjs/common";
import { connect, MqttClient } from "mqtt";
import { GatewayAdapter } from "../GatewayAdapter.interface";
import { PayloadType } from "src/Enums/PayloadType.enum";
import { MariProtocol } from "src/Protocols/Mari/Mari.Protocol";
import { MariHeader, MariFrame } from "src/Protocols/Mari/Mari.Payload";
import { NextProto } from "src/Enums/NextProto.enum";
import { EdgeEvent } from "src/Enums/EdgeEvent.enum";
import { Protocol } from "src/Protocols/Protocol";
import { mqttConfig } from "src/config/mqtt.config";
import { HOST_ADDRESS } from "src/Constants/Address.Constants";
import { FRAME_TYPE_DATA, FRAME_VERSION } from "src/Constants/Frame.Constants";
import { MARI_TYPE_DATA, MARI_VERSION } from "src/Constants/Mari.Constants";

// NETID = network_id em 4 hex MAIÚSCULOS (MariProtocol.networkIdHex).
const toEdgeTopic = (n: number) => `/mari/${MariProtocol.networkIdHex(n)}/to_edge`;   // comandos  (backend -> sim)
const toCloudTopic = (n: number) => `/mari/${MariProtocol.networkIdHex(n)}/to_cloud`; // telemetria (sim -> backend)
const arenaTopic = (n: number) => `/mari/${MariProtocol.networkIdHex(n)}/arena`;      // tamanho do mapa (sim -> borda, retido)

/** Tamanho do mapa do simulador, em mm (área a partir de (0, 0)). */
export interface SimulatorArena {
    width: number;
    height: number;
}

/**
 * Adapter MQTT: conecta a API ao RobotSwarmSimulator (gateway + frota simulada,
 * sem hardware) pela fronteira do marilib. É o `MariGatewayAdapter` com o
 * transporte trocado - em vez de HDLC sobre serial, publica/assina o mesmo
 * `[1B EdgeEvent] + Mari frame` em base64 sobre MQTT. O backend é o lado CLOUD:
 * publica comandos em to_edge, assina telemetria em to_cloud (o simulador faz
 * o inverso). Ver AGENTS.md, "Conexão com o RobotSwarmSimulator". Também
 * assina o tamanho do mapa que o simulador publica (retido em
 * /mari/{NETID}/arena): é a área do mapa do gateway no modo de simulação.
 */
@Injectable()
export class MqttGatewayAdapter implements GatewayAdapter, OnModuleInit, OnModuleDestroy {

    private client: MqttClient | null = null;

    private frameCallback: ((frame: Buffer) => void) | null = null;

    private readonly toEdge = toEdgeTopic(mqttConfig.networkId);

    private readonly toCloud = toCloudTopic(mqttConfig.networkId);

    private readonly arenaTopic = arenaTopic(mqttConfig.networkId);

    // Último tamanho de mapa que o simulador publicou (null = nenhum ainda).
    private arena: SimulatorArena | null = null;

    private readonly arenaListeners: (() => void)[] = [];

    onModuleInit(): void {
        this.client = connect(mqttConfig.url, { protocolVersion: mqttConfig.protocolVersion });

        this.client.on("connect", () => {
            console.log(`[MQTT] conectado em ${mqttConfig.url} - assinando ${this.toCloud} e ${this.arenaTopic}`);
            this.client!.subscribe(this.toCloud, { qos: 0 });
            // Retido: chega a última arena mesmo se o simulador subiu antes da borda.
            this.client!.subscribe(this.arenaTopic, { qos: 1 });
        });

        this.client.on("message", (topic, payload) => {
            if (topic === this.arenaTopic) return this.onArenaMessage(payload.toString());
            if (topic !== this.toCloud) return;
            this.onCloudMessage(payload.toString());
        });

        this.client.on("error", (e: Error) => console.error("[MQTT] erro:", e.message));
    }

    onModuleDestroy(): void {
        this.client?.end();
    }

    // Igual ao MariGatewayAdapter, mas publica base64 em to_edge no lugar de HDLC na serial.
    send(destination: string, payloadType: PayloadType, body: Buffer): void {
        const packet = Buffer.concat([Buffer.from([payloadType]), body]); // DotBot Packet

        const header: MariHeader = {
            version: MARI_VERSION,
            type: MARI_TYPE_DATA,
            networkId: mqttConfig.networkId,
            destination,
            source: HOST_ADDRESS,
            nextProto: NextProto.DOTBOT_APP,
        };

        const frame = MariProtocol.buildMariFrame(header, packet);
        const wire = MariProtocol.wrapEdgeEvent(EdgeEvent.NODE_DATA, frame); // [EdgeEvent] + Mari

        if (!this.client) {
            console.error("[MQTT] cliente não conectado");
            return;
        }

        this.client.publish(this.toEdge, wire.toString("base64"), { qos: 0 });
    }

    onFrameReceived(callback: (frame: Buffer) => void): void {
        this.frameCallback = callback;
    }

    /**
     * Tamanho do mapa que o RobotSwarmSimulator publicou (null = ainda nada).
     * No modo de simulação é ele que faz o papel da calibração LH2: a área do
     * mapa do gateway sai daqui (ArenaService).
     */
    simulatorArena(): SimulatorArena | null {
        return this.arena;
    }

    /** Avisa quando o simulador publica um tamanho de mapa diferente. */
    onArenaChange(callback: () => void): void {
        this.arenaListeners.push(callback);
    }

    // JSON `{ width_mm, height_mm }` do simulador. Mensagem inválida é ignorada
    // (fica a última boa); a mesma arena de novo (reconexão) não avisa ninguém.
    private onArenaMessage(raw: string): void {
        let parsed: unknown;
        try {
            parsed = JSON.parse(raw);
        } catch {
            console.warn(`[MQTT] arena do simulador fora do formato (JSON inválido): ${raw}`);
            return;
        }
        const width = Number((parsed as any)?.width_mm);
        const height = Number((parsed as any)?.height_mm);
        if (!(Number.isFinite(width) && width > 0 && Number.isFinite(height) && height > 0)) {
            console.warn(`[MQTT] arena do simulador fora do formato (esperado { width_mm, height_mm } > 0): ${raw}`);
            return;
        }
        if (this.arena?.width === width && this.arena?.height === height) return;

        this.arena = { width, height };
        console.log(`[MQTT] arena do simulador: ${width} × ${height} mm`);
        for (const listener of this.arenaListeners) listener();
    }

    // to_cloud -> base64([EdgeEvent] + Mari frame). Só NODE_DATA de app DotBot vira
    // frame interno pro SwarmService (JOINED/LEFT/KEEP_ALIVE/GATEWAY_INFO ignorados por ora).
    private onCloudMessage(b64: string): void {
        const wire = Buffer.from(b64, "base64");
        if (wire.length < 1 || wire[0] !== EdgeEvent.NODE_DATA) return;

        const mari = MariProtocol.parseMariFrame(wire.subarray(1));
        if (mari.header.networkId !== mqttConfig.networkId) return; // rede alheia
        if (mari.header.nextProto !== NextProto.DOTBOT_APP) return; // swarmit fica de fora por ora

        this.frameCallback?.(this.toInternalFrame(mari));
    }

    // Mari frame -> frame interno de 18B (source@10 + payloadType@18) que o SwarmService
    // já lê. IDÊNTICO ao MariGatewayAdapter - Swarm/Robot/Orchestrator não mudam.
    private toInternalFrame(mari: MariFrame): Buffer {
        const header = Protocol.buildHeader(mari.header.destination, FRAME_VERSION, FRAME_TYPE_DATA, mari.header.source);
        return Buffer.concat([header, mari.payload]);
    }
}
