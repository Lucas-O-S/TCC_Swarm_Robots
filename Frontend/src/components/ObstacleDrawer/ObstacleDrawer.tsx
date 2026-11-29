import { useEffect, useState } from 'react';
import { MM_PER_CELL } from '../../Consts/MapConsts';
import { OBSTACLE_SNAP_MM } from '../../Consts/SimulationConsts';
import type { ObstacleModel } from '../../model/Obstacle.Model';
import { ObstacleDrawerBase } from './ObstacleDrawerBase';
import { Button } from '../Button/Button';
import { DrawerBody, DrawerField, DrawerHint, DrawerRow } from '../Drawer/DrawerForm';

interface ObstacleDrawerProps {
  /** Todos os obstáculos do cenário — o drawer filtra sozinho quem está selecionado (ver useMapSelection). */
  allObstacles: ObstacleModel[];
  /** Só chamado com exatamente 1 selecionado (editar campos de vários de uma vez não faz sentido aqui) — o drawer já resolve o id, a tela só aplica o patch (e encaixa/limita na área). */
  onChange: (id: string, patch: Partial<ObstacleModel>) => void;
}

// Painel de edição da seleção de obstáculos no grid (ferramentas
// "Selecionar" e "Obstáculo" — clique simples seleciona um, Ctrl/Cmd+clique
// ou arrastar em área seleciona vários; ver useMapElements/useMapSelection,
// a mesma seleção que os próprios <Obstacle> usam). Fica montado mesmo sem
// nada selecionado pra manter a transição de slide do <Drawer>; o conteúdo
// some junto. Precisa ser passado via <MapCanvas panel={...}> — é onde
// useMapSelection() consegue enxergar o contexto de seleção do mapa.
export function ObstacleDrawer({ allObstacles, onChange }: ObstacleDrawerProps) {
  return (
    <ObstacleDrawerBase
      allObstacles={allObstacles}
      selectionId={(o) => o.id}
      nameOf={(o) => o.name}
      labels={{ one: 'Obstáculo', many: 'obstáculos', removeMany: 'Remover selecionados' }}
      renderSingle={(single, remove) => (
        <ObstacleFields obstacle={single} onChange={(patch) => onChange(single.id, patch)} onRemove={remove} />
      )}
    />
  );
}

function ObstacleFields({
  obstacle,
  onChange,
  onRemove,
}: {
  obstacle: ObstacleModel;
  onChange: (patch: Partial<ObstacleModel>) => void;
  onRemove: () => void;
}) {
  return (
    <DrawerBody>
      <DrawerField label="Nome">
        <input type="text" value={obstacle.name} onChange={(e) => onChange({ name: e.target.value })} />
      </DrawerField>

      <DrawerField label="Descrição">
        <textarea value={obstacle.description} onChange={(e) => onChange({ description: e.target.value })} />
      </DrawerField>

      <DrawerRow>
        <MmField label="Largura (mm)" cells={obstacle.sizeX} onCommit={(sizeX) => onChange({ sizeX })} />
        <MmField label="Altura (mm)" cells={obstacle.sizeY} onCommit={(sizeY) => onChange({ sizeY })} />
      </DrawerRow>
      <DrawerHint>Encaixa a cada {OBSTACLE_SNAP_MM} mm e não passa da beira da área.</DrawerHint>

      <Button variant="outline" onClick={onRemove}>
        Remover obstáculo
      </Button>
    </DrawerBody>
  );
}

// Campo em mm que só aplica ao sair do campo ou com Enter: a tela encaixa o
// valor a cada 100 mm, e aplicar a cada tecla atrapalharia a digitação
// ("1" virava 100 antes de chegar em "150").
function MmField({ label, cells, onCommit }: { label: string; cells: number; onCommit: (cells: number) => void }) {
  const mm = Math.round(cells * MM_PER_CELL);
  const [draft, setDraft] = useState(String(mm));
  const [commits, setCommits] = useState(0);

  // Volta para o valor aplicado (já encaixado) depois de cada commit, mesmo
  // quando o encaixe dá no valor que já estava.
  useEffect(() => setDraft(String(mm)), [mm, commits]);

  function commit() {
    const value = Number(draft);
    if (Number.isFinite(value) && value > 0) onCommit(value / MM_PER_CELL);
    setCommits((n) => n + 1);
  }

  return (
    <DrawerField label={label}>
      <input
        type="number"
        min={OBSTACLE_SNAP_MM}
        step={OBSTACLE_SNAP_MM}
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => e.key === 'Enter' && commit()}
      />
    </DrawerField>
  );
}
