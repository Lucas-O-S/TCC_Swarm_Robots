import type { GatewayDto } from '../dto/gateway.dto';
import type { GatewayModel } from '../model/Gateway.Model';

export const GatewayMapper = {
  fromDto(dto: GatewayDto): GatewayModel {
    return {
      uuid: dto.uuid,
      name: dto.name,
      edgeId: dto.edgeId,
      mode: dto.mode,
      networkId: dto.networkId,
      connected: dto.connected,
      lastSeen: dto.lastSeen ? new Date(dto.lastSeen) : null,
    };
  },
};
