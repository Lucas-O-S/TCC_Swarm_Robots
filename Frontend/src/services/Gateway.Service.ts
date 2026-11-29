import { GatewayMapper } from '../mapper/Gateway.Mapper';
import type { GatewayModel } from '../model/Gateway.Model';
import { GatewayRepository } from '../repository/GatewayRepository';
import { fromList } from './ServiceResult';
import type { ServiceResult } from './ServiceResult';

/** Gateways (`/gateways`): só leitura. */
export const GatewayService = {
  async list(): Promise<ServiceResult<GatewayModel[]>> {
    return fromList(await GatewayRepository.findAll(), GatewayMapper.fromDto);
  },
};
