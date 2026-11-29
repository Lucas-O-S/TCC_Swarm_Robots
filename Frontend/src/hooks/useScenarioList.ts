import { useCallback, useEffect, useState } from 'react';
import type { GatewayModel } from '../model/Gateway.Model';
import type { ScenarioModel } from '../model/Scenario.Model';
import { GatewayService } from '../services/Gateway.Service';
import { ScenarioService } from '../services/Scenario.Service';

export type ScenarioListState =
  | { status: 'idle' }
  | { status: 'loading' }
  | { status: 'ready' }
  | { status: 'error'; message: string };

// Carrega os mapas (GET /scenarios, um por gateway) e os gateways
// (GET /gateways, para nome e "conectado") toda vez que `enabled` vira true
// (ex.: o modal de escolher mapa abriu). Lista vazia = `ready` com
// `scenarios = []` — quem desenha decide o que mostrar. Falha nos gateways
// não impede a lista: o mapa aparece sem o nome do gateway.
export function useScenarioList(enabled: boolean) {
  const [scenarios, setScenarios] = useState<ScenarioModel[]>([]);
  const [gateways, setGateways] = useState<Record<string, GatewayModel>>({});
  const [state, setState] = useState<ScenarioListState>({ status: 'idle' });

  const load = useCallback(async (isCancelled: () => boolean = () => false) => {
    setState({ status: 'loading' });
    const [result, gatewayResult] = await Promise.all([ScenarioService.list(), GatewayService.list()]);
    if (isCancelled()) return;

    if (!result.ok) {
      setState({ status: 'error', message: result.message });
      return;
    }
    setScenarios(result.data);
    setGateways(gatewayResult.ok ? Object.fromEntries(gatewayResult.data.map((g) => [g.uuid, g])) : {});
    setState({ status: 'ready' });
  }, []);

  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    void load(() => cancelled);
    return () => {
      cancelled = true;
    };
  }, [enabled, load]);

  const reload = useCallback(() => void load(), [load]);

  return { scenarios, gateways, state, reload };
}
