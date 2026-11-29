import type { ReactNode } from 'react';
import { MapCanvas } from '../../../components/MapCanvas/MapCanvas';
import type { CellSelectRect } from '../../../components/MapCanvas/MapCanvas';
import type { BaseTool } from '../../../components/MapViewport/MapViewport';
import { AreaFrame } from '../../../components/AreaFrame/AreaFrame';
import { CalibrationSquare } from '../../../components/CalibrationSquare/CalibrationSquare';
import { Obstacle } from '../../../components/Obstacle/Obstacle';
import { AREA_FRAME_CELLS } from '../../../Consts/MapConsts';
import { CELL_MM } from '../../../Consts/SimulationConsts';
import type { MapElementsController } from '../../../hooks/useMapElements';
import { ScenarioMapper } from '../../../mapper/Scenario.Mapper';
import { VisRobotMapper } from '../../../mapper/VisRobot.Mapper';
import type { ElementBounds } from '../../../hooks/useSelectableElements';
import type { ScenarioModel } from '../../../model/Scenario.Model';
import type { SimMapRobotModel } from '../../../model/SimRobot.Model';
import type { Vec2Model } from '../../../model/SimWorld.Model';
import { SimRobotsLayer } from '../../Simulation/components/SimRobotsLayer';
import { makeScale } from '../../Simulation/hooks/useMapGeometry';
import type { RouteDraft } from '../../Simulation/hooks/useRouteDraft';
import { OffMapMarker } from './OffMapMarker';

interface VisualizerMapProps {
  /** Mapa do gateway, no formato do Construtor: células a partir do canto da área, Y pra baixo. */
  cenario: ScenarioModel;
  /** Robôs da API, em mm ABSOLUTOS do firmware (Y pra baixo, o mesmo do grid). */
  robots: SimMapRobotModel[];
  trails: ReadonlyMap<string, readonly Vec2Model[]>;
  focusAddress: string | null;
  routeDraft: RouteDraft | null;
  taskPreview: { from: Vec2Model | null; points: Vec2Model[] } | null;
  maxHeight?: number;
  elements: MapElementsController;
  className?: string;
  tool: string;
  onToolChange: (tool: BaseTool) => void;
  createTool?: string;
  /** Retângulo do clique em células A PARTIR DO CANTO DA ÁREA (a moldura já descontada). */
  onCreate: (rect: CellSelectRect) => void;
  renderCreatePreview: (rect: ElementBounds) => ReactNode;
  tools: ReactNode;
  panel: ReactNode;
  onMoveDraftPoint: (index: number, pos: Vec2Model) => void;
  onRemoveDraftPoint: (index: number) => void;
}

const noop = () => {};

// Mapa do Visualizador. Os blocos funcionam como na tela de gerar mapa
// (Construtor de Cenários e Tarefas): mapa em células a partir do canto da
// área, obstáculos por célula e célula quadrada (`squareCells`: o mapa fica
// na proporção do chão). Em volta da área vai uma moldura hachurada de
// AREA_FRAME_CELLS (AreaFrame): o mapa desenhado começa uma moldura antes do
// canto da área. Por cima vão o quadrado da calibração e a camada de robôs da
// Simulação (SimRobotsLayer: robôs, rastros, rotas e rascunho), com o que
// chega da API em mm absolutos convertido pra px pela escala com origem no
// canto do mapa desenhado (`makeScale(..., origin)`). Robô na moldura aparece
// na posição real com alerta; além dela, vira um selo na beira
// (OffMapMarker). Nada do mapa se edita aqui; só a rota avulsa (laranja) é
// montada e arrastada, sempre dentro da área.
export function VisualizerMap({
  cenario,
  robots,
  trails,
  focusAddress,
  routeDraft,
  taskPreview,
  maxHeight,
  elements,
  className,
  tool,
  onToolChange,
  createTool,
  onCreate,
  renderCreatePreview,
  tools,
  panel,
  onMoveDraftPoint,
  onRemoveDraftPoint,
}: VisualizerMapProps) {
  const frame = AREA_FRAME_CELLS;
  const frameMm = frame * CELL_MM;
  const cols = cenario.sizeX + 2 * frame;
  const rows = cenario.sizeY + 2 * frame;
  const area = { x: cenario.areaX, y: cenario.areaY, ...ScenarioMapper.areaSizeMm(cenario) };
  // Canto do mapa desenhado (uma moldura antes da área), em mm absolutos.
  const origin = { x: area.x - frameMm, y: area.y - frameMm };
  const onMap = (r: SimMapRobotModel) =>
    r.x >= origin.x && r.y >= origin.y && r.x <= area.x + area.width + frameMm && r.y <= area.y + area.height + frameMm;
  const shift = <T extends { startPointX: number; startPointY: number }>(rect: T): T => ({
    ...rect,
    startPointX: rect.startPointX + frame,
    startPointY: rect.startPointY + frame,
  });

  return (
    <MapCanvas
      cols={cols}
      rows={rows}
      fitWidth
      maxHeight={maxHeight}
      squareCells
      elements={elements}
      className={className}
      tool={tool}
      onToolChange={onToolChange}
      createTool={createTool}
      onCreateElement={(rect) => onCreate({ ...rect, startPointX: rect.startPointX - frame, startPointY: rect.startPointY - frame })}
      renderCreatePreview={renderCreatePreview}
      tools={tools}
      panel={panel}
    >
      {(cellWidth, cellHeight) => {
        const scale = makeScale(cellWidth, cellHeight, origin);
        return (
        <>
          <AreaFrame cols={cenario.sizeX} rows={cenario.sizeY} frame={frame} cellWidth={cellWidth} cellHeight={cellHeight} />

          {cenario.calibration && <CalibrationSquare rect={shift(cenario.calibration)} cellWidth={cellWidth} cellHeight={cellHeight} />}

          {/* Sem id: só desenho, igual ao Construtor mas sem seleção/arrasto. */}
          {cenario.obstacles.map(shift).map((o) => (
            <Obstacle
              key={o.id}
              label={o.name}
              x={o.startPointX * cellWidth}
              y={o.startPointY * cellHeight}
              width={o.sizeX * cellWidth}
              height={o.sizeY * cellHeight}
            />
          ))}

          <SimRobotsLayer
            scale={scale}
            robots={robots.filter(onMap)}
            trails={trails}
            editable={false}
            focusAddress={focusAddress}
            routeDraft={routeDraft}
            taskPreview={taskPreview}
            onMoveRobot={noop}
            onRemoveRobot={noop}
            onMoveDraftPoint={onMoveDraftPoint}
            onRemoveDraftPoint={onRemoveDraftPoint}
          />

          {robots
            .filter((r) => !onMap(r))
            .map((r) => (
              <OffMapMarker
                key={r.address}
                robot={r}
                scale={scale}
                mapWidth={cols * cellWidth}
                mapHeight={rows * cellHeight}
                distanceMm={VisRobotMapper.outsideDistance(r, area)}
              />
            ))}
        </>
        );
      }}
    </MapCanvas>
  );
}