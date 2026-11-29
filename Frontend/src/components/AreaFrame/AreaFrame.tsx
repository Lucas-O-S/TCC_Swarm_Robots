import styles from './AreaFrame.module.css';

interface AreaFrameProps {
  /** Tamanho da área em células (pode ser fracionário). */
  cols: number;
  rows: number;
  /** Largura da moldura em células, em volta da área. */
  frame: number;
  cellWidth: number;
  cellHeight: number;
}

// Moldura hachurada em volta da área do mapa (Visualizador): o mapa desenhado
// vai `frame` células além da área em cada lado, e essa faixa fica marcada
// como "fora da área" — um robô que saiu aparece ali na posição real, com
// alerta. Uma linha marca a beira da área. Só desenho (sem clique).
export function AreaFrame({ cols, rows, frame, cellWidth, cellHeight }: AreaFrameProps) {
  const fw = frame * cellWidth;
  const fh = frame * cellHeight;
  const areaW = cols * cellWidth;
  const areaH = rows * cellHeight;
  const totalW = areaW + 2 * fw;

  return (
    <>
      <div className={styles.band} style={{ left: 0, top: 0, width: totalW, height: fh }} />
      <div className={styles.band} style={{ left: 0, top: fh + areaH, width: totalW, height: fh }} />
      <div className={styles.band} style={{ left: 0, top: fh, width: fw, height: areaH }} />
      <div className={styles.band} style={{ left: fw + areaW, top: fh, width: fw, height: areaH }} />
      <div className={styles.edge} style={{ left: fw, top: fh, width: areaW, height: areaH }} />
    </>
  );
}
