import { useMapElement } from '../../../hooks/useMapElements';
import type { SimMapRobotModel } from '../../../model/SimRobot.Model';
import { toPx } from '../../Simulation/hooks/useMapGeometry';
import type { MapScale } from '../../Simulation/hooks/useMapGeometry';
import { robotSelId } from '../../Simulation/hooks/useSimSelection';
import styles from './OffMapMarker.module.css';

interface OffMapMarkerProps {
  /** Robô além da moldura (posição em mm absolutos, fora do mapa desenhado). */
  robot: SimMapRobotModel;
  scale: MapScale;
  /** Tamanho do mapa desenhado, em px. */
  mapWidth: number;
  mapHeight: number;
  /** Distância (mm) do robô até a beira da área. */
  distanceMm: number;
}

// Metade do marcador, em px: o centro fica a essa distância da beira pra ele caber inteiro.
const HALF_W = 44;
const HALF_H = 12;

function formatDistance(mm: number): string {
  return mm >= 1000 ? `${(mm / 1000).toFixed(1).replace('.', ',')} m` : `${mm} mm`;
}

// Robô que saiu além da moldura do mapa: em vez do robô (que estaria fora da
// tela), um selo vermelho na beira, no ponto mais perto dele, com a seta
// apontando pra onde ele está e a distância até a área. Clicar seleciona o
// robô (mesmo id do marcador normal), então o drawer abre e dá pra trazer
// ele de volta no joystick.
export function OffMapMarker({ robot, scale, mapWidth, mapHeight, distanceMm }: OffMapMarkerProps) {
  const p = toPx(scale, { x: robot.x, y: robot.y });
  const cx = Math.min(Math.max(p.x, HALF_W), Math.max(HALF_W, mapWidth - HALF_W));
  const cy = Math.min(Math.max(p.y, HALF_H), Math.max(HALF_H, mapHeight - HALF_H));
  const angle = (Math.atan2(p.y - cy, p.x - cx) * 180) / Math.PI;

  const { selected } = useMapElement({
    id: robotSelId(robot.address),
    x: cx - HALF_W,
    y: cy - HALF_H,
    width: 2 * HALF_W,
    height: 2 * HALF_H,
    hitPriority: -1,
  });

  return (
    <div
      className={`${styles.marker} ${selected ? styles.selected : ''}`}
      style={{ left: cx, top: cy, borderColor: robot.color }}
      title={`${robot.label} · ${robot.address} · fora do mapa, a ${formatDistance(distanceMm)} da área${robot.note ? ` · ${robot.note}` : ''}`}
    >
      <span className={styles.arrow} style={{ transform: `rotate(${angle}deg)` }} aria-hidden>
        ➜
      </span>
      {robot.label} · {formatDistance(distanceMm)}
    </div>
  );
}
