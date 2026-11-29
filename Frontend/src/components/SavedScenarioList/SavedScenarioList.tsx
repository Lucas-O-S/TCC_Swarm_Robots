import type { ScenarioListState } from '../../hooks/useScenarioList';
import { ScenarioMapper } from '../../mapper/Scenario.Mapper';
import type { GatewayModel } from '../../model/Gateway.Model';
import type { ScenarioModel } from '../../model/Scenario.Model';
import { Badge } from '../Badge/Badge';
import { Button } from '../Button/Button';
import styles from './SavedScenarioList.module.css';

interface SavedScenarioListProps {
  scenarios: ScenarioModel[];
  /** Gateways por uuid — nome e "conectado" de cada mapa. */
  gateways: Record<string, GatewayModel>;
  state: ScenarioListState;
  onSelect: (scenario: ScenarioModel) => void;
  onRetry: () => void;
  /** Texto quando não há nenhum mapa. */
  emptyMessage?: string;
}

// Lista dos mapas dos gateways (um por gateway, criado pela borda) com os 3
// estados que a API pode devolver: carregando, erro (com "tentar de novo") e
// vazio — usada pelos dois modais de escolher mapa (construtor de cenários e
// construtor de tasks).
export function SavedScenarioList({
  scenarios,
  gateways,
  state,
  onSelect,
  onRetry,
  emptyMessage = 'Nenhum mapa ainda — o mapa nasce quando uma borda conecta e manda a área.',
}: SavedScenarioListProps) {
  if (state.status === 'idle' || state.status === 'loading') {
    return <p className={styles.message}>Carregando mapas...</p>;
  }

  if (state.status === 'error') {
    return (
      <div role="alert">
        <p className={styles.error}>{state.message}</p>
        <Button variant="outline" onClick={onRetry}>
          Tentar de novo
        </Button>
      </div>
    );
  }

  if (scenarios.length === 0) {
    return <p className={styles.message}>{emptyMessage}</p>;
  }

  return (
    <ul className={styles.list}>
      {scenarios.map((scenario) => {
        const gateway = scenario.gatewayId ? gateways[scenario.gatewayId] : undefined;
        const { width, height } = ScenarioMapper.areaSizeMm(scenario);
        return (
          <li key={scenario.uuid ?? scenario.name} className={styles.item}>
           
            <span className={styles.info}>
           
              <strong>{scenario.name}</strong>
           
              <span className={styles.meta}>
                {gateway?.name ?? 'gateway desconhecido'} · {width} × {height} mm · {scenario.obstacles.length} obstáculo(s)
              </span>
           
              <span className={styles.badges}>
                <Badge tone={gateway?.connected ? 'green' : 'muted'}>{gateway?.connected ? 'Conectado' : 'Desconectado'}</Badge>
                {scenario.needsReview && <Badge tone="yellow">Revisar obstáculos</Badge>}
              </span>
           
            </span>
           
            <Button variant="outline" onClick={() => onSelect(scenario)}>
              Selecionar
            </Button>
          </li>
        );
      })}
    </ul>
  );
}
