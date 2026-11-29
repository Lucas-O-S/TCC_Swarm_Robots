import { Modal } from '../Modal/Modal';
import { SavedScenarioList } from '../SavedScenarioList/SavedScenarioList';
import { useScenarioList } from '../../hooks/useScenarioList';
import type { ScenarioModel } from '../../model/Scenario.Model';
import styles from './SelectTaskMapModal.module.css';

interface SelectTaskMapModalProps {
  open: boolean;
  onSelect: (scenario: ScenarioModel) => void;
}

// Passo obrigatório antes do construtor de tasks: a rota é desenhada em
// cima do mapa de um gateway (área + obstáculos a evitar) e a task fica
// presa a esse gateway, então precisa de um selecionado. `closable={false}` esconde o "×"/ignora
// backdrop/Esc — não dá pra fechar sem escolher.
export function SelectTaskMapModal({ open, onSelect }: SelectTaskMapModalProps) {
  const { scenarios, gateways, state, reload } = useScenarioList(open);

  return (
    <Modal open={open} onClose={() => {}} closable={false} title="Selecionar mapa da task">
      <p className={styles.description}>
        A rota é desenhada em cima do mapa de um gateway (área real e obstáculos a evitar), e só robôs desse gateway recebem a task — selecione um antes de continuar.
      </p>

      <section className={styles.option}>
        <h3 className={styles.optionTitle}>Mapas dos gateways</h3>
        <SavedScenarioList scenarios={scenarios} gateways={gateways} state={state} onSelect={onSelect} onRetry={reload} />
      </section>
    </Modal>
  );
}