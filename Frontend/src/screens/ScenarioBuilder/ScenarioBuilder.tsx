import { useState } from "react";
import type { ScenarioModel } from "../../model/Scenario.Model";
import type { ObstacleModel } from "../../model/Obstacle.Model";
import type { MapModel } from "../../model/Map.Model";
import { MapCanvas } from "../../components/MapCanvas/MapCanvas";
import { MapMenuLayout } from "../../components/MapMenuLayout/MapMenuLayout";
import { MapPlaceholder } from "../../components/MapPlaceholder/MapPlaceholder";
import { Menu } from "../../components/Menu/Menu";
import { Obstacle } from "../../components/Obstacle/Obstacle";
import { MapToolButton } from "../../components/MapToolButton/MapToolButton";
import { ObstacleIcon } from "../../components/MapToolButton/icons";
import { SelectMapModal } from "../../components/SelectMapModal/SelectMapModal";
import { ObstacleDrawer } from "../../components/ObstacleDrawer/ObstacleDrawer";
import { Button } from "../../components/Button/Button";
import { ScenarioMapper } from "../../mapper/Scenario.Mapper";
import { ScenarioService } from "../../services/Scenario.Service";
import { createObstacleFromRect, fitInArea } from "./hooks/useObstacleEditor";
import styles from "./ScenarioBuilder.module.css";

type Tool = "move" | "select" | "obstacle";
type SaveState = { status: "idle" | "saving" | "error" | "success"; message?: string };

const AREA_SOURCE_LABEL: Record<NonNullable<ScenarioModel["areaSource"]>, string> = {
    lh2: "calibração LH2",
    config: ".env da borda (ARENA_*)",
};

// Editor de obstáculos do mapa de um gateway. O mapa (área real) nasce e é
// atualizado pela borda: aqui não se cria mapa, não se escolhe gateway nem
// se muda o tamanho — só nome, descrição e obstáculos. Os obstáculos
// encaixam a cada 100 mm e ficam inteiros dentro da área (ver fitInArea);
// o backend guarda em mm absolutos (ver ScenarioMapper).
export function ScenarioBuilder() {

    const [mapConfig, setMapConfig] = useState<MapModel | null>(null);
    const [isSelectMapOpen, setIsSelectMapOpen] = useState(true);
    const [saveState, setSaveState] = useState<SaveState>({ status: "idle" });
    const [tool, setTool] = useState<Tool>("move");
    const obstacleTool = tool === "obstacle";
    const canMoveObstacle = tool === "select" || tool === "obstacle";

    function updateScenario<K extends keyof ScenarioModel>(field: K, value: ScenarioModel[K]) {
        setMapConfig((prev) => (prev ? { ...prev, scenario: { ...prev.scenario, [field]: value } } : prev));
    }

    function handleObstaclesChange(obstacles: ObstacleModel[]) {
        updateScenario("obstacles", obstacles);
    }

    // Todo patch (arrasto, drawer) passa pelo encaixe de 100 mm e pelo limite da área.
    function updateObstacle(id: string, patch: Partial<ObstacleModel>) {
        if (!mapConfig) return;
        const { sizeX, sizeY, obstacles } = mapConfig.scenario;
        handleObstaclesChange(obstacles.map((o) => (o.id === id ? fitInArea({ ...o, ...patch }, sizeX, sizeY) : o)));
    }

    function removeObstacle(id: string) {
        if (!mapConfig) return;
        handleObstaclesChange(mapConfig.scenario.obstacles.filter((o) => o.id !== id));
    }

    function handleSelectScenario(scenario: ScenarioModel) {
        setMapConfig(ScenarioService.toMap(scenario));
        setSaveState({ status: "idle" });
        setIsSelectMapOpen(false);
    }

    async function handleSave() {
        if (!mapConfig) return;
        setSaveState({ status: "saving" });
        const result = await ScenarioService.update(mapConfig.scenario);

        if (!result.ok) {
            setSaveState({ status: "error", message: result.message });
            return;
        }
        // Troca pelo que o backend devolveu: obstáculos com os ids reais e o
        // aviso de revisar desligado.
        setMapConfig((prev) => (prev ? { ...prev, scenario: result.data } : prev));
        setSaveState({ status: "success", message: `Mapa "${result.data.name}" salvo.` });
    }

    const scenario = mapConfig?.scenario ?? null;
    const area = scenario ? ScenarioMapper.areaSizeMm(scenario) : null;

    return (
        <>
        <SelectMapModal
            open={isSelectMapOpen || mapConfig === null}
            closable={mapConfig !== null}
            onClose={() => setIsSelectMapOpen(false)}
            onSelect={handleSelectScenario}
        />
        <MapMenuLayout
            menu={
                <Menu title="Obstáculos do mapa">
                    {!scenario && <p className={styles.info}>Escolha o mapa de um gateway para começar.</p>}

                    {scenario && area && (
                        <>
                            {scenario.needsReview && (
                                <p role="status" className={styles.warning}>
                                    A área mudou depois que os obstáculos foram desenhados (recalibrou?). Confira
                                    os obstáculos e salve para tirar o aviso.
                                </p>
                            )}

                            <label className={styles.field}>
                                Nome
                                <input
                                    type="text"
                                    value={scenario.name}
                                    onChange={(e) => updateScenario("name", e.target.value)}
                                />
                            </label>

                            <label className={styles.field}>
                                Descrição
                                <textarea
                                    value={scenario.description}
                                    onChange={(e) => updateScenario("description", e.target.value)}
                                />
                            </label>

                            <dl className={styles.areaInfo}>
                                <dt>Área</dt>
                                <dd>{area.width} × {area.height} mm</dd>
                                <dt>Canto</dt>
                                <dd>({scenario.areaX}, {scenario.areaY}) mm</dd>
                                <dt>Origem</dt>
                                <dd>{scenario.areaSource ? AREA_SOURCE_LABEL[scenario.areaSource] : "—"}</dd>
                            </dl>
                            <p className={styles.info}>
                                A área vem da borda e não muda aqui.
                                {scenario.calibration && " O tracejado é o quadrado da calibração, para medir os obstáculos no chão."}
                            </p>

                            <Button variant="accent" onClick={handleSave} disabled={saveState.status === "saving"}>
                                {saveState.status === "saving" ? "Salvando..." : "Salvar"}
                            </Button>

                            <Button variant="outline" onClick={() => setIsSelectMapOpen(true)}>
                                Abrir outro mapa
                            </Button>

                            {saveState.message && (
                                <p role={saveState.status === "error" ? "alert" : "status"} className={saveState.status === "error" ? styles.errorMessage : styles.successMessage}>
                                    {saveState.message}
                                </p>
                            )}
                        </>
                    )}
                </Menu>
            }
        >
            {(maxMapHeight) => {
                if (!mapConfig || !scenario) return <MapPlaceholder height={maxMapHeight} />;

                return (
                    <MapCanvas
                        mapModel={mapConfig}
                        fitWidth
                        maxHeight={maxMapHeight}
                        className={obstacleTool ? styles.editableGrid : undefined}
                        tool={tool}
                        onToolChange={setTool}
                        createTool="obstacle"
                        onCreateElement={(rect) =>
                            handleObstaclesChange([
                                ...scenario.obstacles,
                                createObstacleFromRect(rect, scenario.obstacles, scenario.sizeX, scenario.sizeY),
                            ])
                        }
                        renderCreatePreview={(rect) => (
                            <Obstacle
                                x={rect.x}
                                y={rect.y}
                                width={rect.width}
                                height={rect.height}
                                className={styles.obstaclePreview}
                            />
                        )}
                        tools={
                            <MapToolButton
                                active={obstacleTool}
                                onClick={() => setTool(obstacleTool ? "move" : "obstacle")}
                                title="Desenhar obstáculo (arraste no mapa)"
                            >
                                <ObstacleIcon />
                            </MapToolButton>
                        }
                        panel={<ObstacleDrawer allObstacles={scenario.obstacles} onChange={updateObstacle} />}
                    >
                        {(cellWidth, cellHeight) => (
                            <>
                                {scenario.calibration && (
                                    <div
                                        className={styles.calibration}
                                        style={{
                                            left: scenario.calibration.startPointX * cellWidth,
                                            top: scenario.calibration.startPointY * cellHeight,
                                            width: scenario.calibration.sizeX * cellWidth,
                                            height: scenario.calibration.sizeY * cellHeight,
                                        }}
                                        title="Quadrado da calibração LH2"
                                    />
                                )}
                                {scenario.obstacles.map((obstacle) => (
                                    <Obstacle
                                        key={obstacle.id}
                                        id={obstacle.id}
                                        label={obstacle.name}
                                        title={obstacleTool ? `${obstacle.name} (Backspace remove)` : obstacle.name}
                                        x={obstacle.startPointX * cellWidth}
                                        y={obstacle.startPointY * cellHeight}
                                        width={obstacle.sizeX * cellWidth}
                                        height={obstacle.sizeY * cellHeight}
                                        movable
                                        onMove={(next) =>
                                            updateObstacle(obstacle.id, {
                                                startPointX: next.x / cellWidth,
                                                startPointY: next.y / cellHeight,
                                            })
                                        }
                                        removable
                                        onRemove={() => removeObstacle(obstacle.id)}
                                        className={canMoveObstacle ? styles.placedObstacle : undefined}
                                    />
                                ))}
                            </>
                        )}
                    </MapCanvas>
                );
            }}
        </MapMenuLayout>
        </>
    )

}
