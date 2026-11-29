import { Modal } from '../Modal/Modal';
import { SavedScenarioList } from '../SavedScenarioList/SavedScenarioList';
import { useScenarioList } from '../../hooks/useScenarioList';
import type { ScenarioModel } from '../../model/Scenario.Model';
import styles from './SelectMapModal.module.css';

interface SelectMapModalProps {
  open: boolean;
  /** Fechar só faz sentido com um mapa já aberto; sem ele, o modal é obrigatório. */
  closable: boolean;
  onClose: () => void;
  onSelect: (scenario: ScenarioModel) => void;
}

// Passo obrigatório antes do construtor de cenários: escolher o mapa de um
// gateway. Não existe mapa em branco — cada gateway ganha o seu da borda, e
// aqui só se editam nome, descrição e obstáculos.
export function SelectMapModal({ open, closable, onClose, onSelect }: SelectMapModalProps) {
  const { scenarios, gateways, state, reload } = useScenarioList(open);

  return (
    <Modal open={open} onClose={onClose} closable={closable} title="Escolher mapa do gateway">
      <p className={styles.description}>
        Cada gateway tem um mapa, criado pela borda com a área real. Escolha qual editar os obstáculos.
      </p>

      <section className={styles.option}>
        <h3 className={styles.optionTitle}>Mapas dos gateways</h3>
        <SavedScenarioList scenarios={scenarios} gateways={gateways} state={state} onSelect={onSelect} onRetry={reload} />
      </section>
    </Modal>
  );
}
