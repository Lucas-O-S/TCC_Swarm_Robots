import type { ScenarioCellRect } from '../../model/Scenario.Model';
import styles from './CalibrationSquare.module.css';

interface CalibrationSquareProps {
  /** Quadrado da calibração LH2 do mapa (`ScenarioModel.calibration`), em células a partir do canto da área. */
  rect: ScenarioCellRect;
  cellWidth: number;
  cellHeight: number;
}

// Quadrado tracejado da calibração LH2 por cima do grid — referência pra
// medir no chão (Construtor) e pra conferir se o robô real bate com o mapa
// (Visualizador). Só desenho: não seleciona nem recebe clique.
export function CalibrationSquare({ rect, cellWidth, cellHeight }: CalibrationSquareProps) {
  return (
    <div
      className={styles.square}
      style={{
        left: rect.startPointX * cellWidth,
        top: rect.startPointY * cellHeight,
        width: rect.sizeX * cellWidth,
        height: rect.sizeY * cellHeight,
      }}
      title="Quadrado da calibração LH2"
    />
  );
}
