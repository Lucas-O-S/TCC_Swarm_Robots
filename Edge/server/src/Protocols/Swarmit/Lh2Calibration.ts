import { copyFileSync, existsSync, lstatSync, mkdirSync, readFileSync, readlinkSync, renameSync, rmSync, symlinkSync, writeFileSync } from "fs";
import { basename, dirname, extname, join, relative, resolve } from "path";
import { LH2_MATRIX_LEN, LH2_MAX_STATIONS } from "src/Constants/Lh2.Constants";
import { Lh2Area, Lh2Layout } from "./Lh2Layout";

// schema_version que o PyDotBot 0.30.0 grava. Outro valor = outro formato
// (a 1.25.0 do firmware usa schema 3, com outro modelo de LH2).
const TOML_SCHEMA_VERSION = 1;

// Metadados que vão no [metadata] do TOML, como o PyDotBot grava. Lidos de
// volta no fromFile: é deles que sai a arena (5 × o lado) depois de reiniciar.
export interface Lh2CalibrationMeta {
    distanceMm: number;
    tag?: string;
    createdAt?: Date;
    // Retângulo de calibração (largura ≠ altura): o tamanho de verdade. No
    // quadrado ficam de fora e vale o distanceMm (o lado).
    widthMm?: number;
    heightMm?: number;
    // Só quando a calibração foi feita dentro de uma área real
    // (Lh2Layout.inArea): canto top-left do retângulo e a área, em mm no
    // referencial. Sem eles vale o layout do PyDotBot (5 × o tamanho). Chaves
    // a mais no [metadata] não atrapalham o PyDotBot: ele só lê data_hex.
    rectX?: number;
    rectY?: number;
    area?: Lh2Area;
    // Arquivo de onde esta saiu por correção de medida digitada errada.
    correctedFrom?: string;
}

// Calibração LH2 lida do arquivo do PyDotBot, já fatiada em uma matriz por
// estação - cada uma vai num SWARMIT_LH2_CALIBRATION (buildLh2Calibration).
// Os bytes já estão no formato do fio (9 × int32 LE, valor × 1000): aqui só
// se valida e fatia, sem conta nenhuma.
//
// A posição na lista é o índice da estação (canal - 1): o firmware guarda e
// usa a homografia por índice (homography_matrix[lh_index] no dotbot-libs).
// Calibrar só o canal N exige N slots, com os anteriores zerados - slot
// zerado = estação sem calibração, como no PyDotBot (LH2Homography começa
// zerada) e no net core (zera o buffer no índice 0).
export class Lh2Calibration {

    private constructor(
        public readonly matrices: Buffer[],
        public readonly source: string,
        // [metadata] do TOML; null no calibration.out legado (só bytes) ou
        // em TOML sem calibration_distance_mm.
        public readonly meta: Lh2CalibrationMeta | null = null,
    ) {}

    // Onde ficam o quadrado e a área (null sem [metadata]: calibration.out).
    get layout(): Lh2Layout | null {
        const meta = this.meta;
        if (!meta) return null;
        const width = meta.widthMm ?? meta.distanceMm;
        const height = meta.heightMm ?? meta.distanceMm;
        return meta.area && meta.rectX !== undefined && meta.rectY !== undefined
            ? Lh2Layout.of(width, height, meta.rectX, meta.rectY, meta.area)
            : Lh2Layout.legacy(width, height);
    }

    // Slots enviados (= lh2HomographyCount que o robô reporta), não estações calibradas.
    get count(): number {
        return this.matrices.length;
    }

    // Índices com matriz de verdade (canal = índice + 1).
    get stations(): number[] {
        return this.matrices.flatMap((matrix, index) => (Lh2Calibration.isEmpty(matrix) ? [] : [index]));
    }

    // 1 B de contagem + N × 36 B: o data_hex do TOML e o calibration.out.
    get payload(): Buffer {
        return Buffer.concat([Buffer.from([this.count]), ...this.matrices]);
    }

    // Calibração calculada pela própria borda (captura LH2), passando pela
    // mesma validação do arquivo.
    static fromMatrices(matrices: Buffer[], source: string): Lh2Calibration {
        return Lh2Calibration.fromPayload(Buffer.concat([Buffer.from([matrices.length]), ...matrices]), source);
    }

    // Uma estação só, no slot do índice dela; os anteriores vão zerados.
    static forStation(station: number, matrix: Buffer, source: string): Lh2Calibration {
        if (!Number.isInteger(station) || station < 0 || station >= LH2_MAX_STATIONS)
            throw new Error(`estação ${station} fora de 0..${LH2_MAX_STATIONS - 1}`);

        const empty = Array.from({ length: station }, () => Buffer.alloc(LH2_MATRIX_LEN));
        return Lh2Calibration.fromMatrices([...empty, matrix], source);
    }

    // Mesmo texto do save_calibration do PyDotBot 0.30.0 (schema 1), para o
    // arquivo servir também ao `dotbot swarm lh2-calibration push`.
    toToml(meta: Lh2CalibrationMeta): string {
        const now = meta.createdAt ?? new Date();
        const slug = meta.tag ? Lh2Calibration.slug(meta.tag) : "";

        return (
            `schema_version = ${TOML_SCHEMA_VERSION}\n` +
            "\n" +
            "[metadata]\n" +
            `created_at = "${now.toISOString().slice(0, 19)}Z"\n` +
            `calibration_distance_mm = ${Math.trunc(meta.distanceMm)}\n` +
            `num_lh_stations = ${this.count}\n` +
            (slug ? `tag = "${slug}"\n` : "") +
            Lh2Calibration.layoutToml(meta) +
            "\n" +
            "[calibration]\n" +
            "# 1-byte homography count + N x 36-byte int32 LE matrices,\n" +
            "# hex-encoded. Same bytes as the legacy calibration.out.\n" +
            `data_hex = "${this.payload.toString("hex")}"\n`
        );
    }

    // Grava em dir/calibration[-tag]-<UTC>.toml (nome do PyDotBot) e devolve
    // o caminho. Não grava o calibration.out legado: a borda e o CLI 0.30.0
    // já leem o TOML.
    saveToml(dir: string, meta: Lh2CalibrationMeta): string {
        const now = meta.createdAt ?? new Date();
        const stamp = now.toISOString().slice(0, 19).replace(/:/g, "-") + "Z";
        const slug = meta.tag ? Lh2Calibration.slug(meta.tag) : "";
        const path = join(dir, slug ? `calibration-${slug}-${stamp}.toml` : `calibration-${stamp}.toml`);

        mkdirSync(dir, { recursive: true });
        writeFileSync(path, this.toToml({ ...meta, createdAt: now }), "utf8");
        return path;
    }

    // Aponta o arquivo em uso (alias, o LH2_CALIBRATION_FILE) para target, a
    // calibração recém-gravada com a data no nome. Symlink relativo, criado ao
    // lado e renomeado por cima: quem ler no meio da troca vê o antigo ou o
    // novo, nunca nenhum. Sem permissão de symlink (Windows sem modo
    // desenvolvedor) vira cópia: funciona igual, só o "file" do GET passa a
    // mostrar o alias. Devolve false sem mexer em nada quando o alias é um
    // arquivo de calibração de verdade (ver isHistory).
    static setActive(alias: string, target: string): boolean {
        if (Lh2Calibration.isHistory(alias)) return false;

        mkdirSync(dirname(alias), { recursive: true });
        
        const tmp = `${alias}.${process.pid}.tmp`;
        
        rmSync(tmp, { force: true });
        
        try {
            symlinkSync(relative(dirname(alias), target), tmp);
        } 
        
        catch {
            copyFileSync(target, tmp);
        }
        renameSync(tmp, alias);
        return true;
    }

    // Arquivo comum com nome de calibração (calibration-*.toml do solve e do
    // PyDotBot, calibration.out legado) é histórico: o LH2_CALIBRATION_FILE
    // fixo nele não é repontado, senão a calibração antiga se perderia. Symlink
    // ou arquivo com outro nome (active.toml, a cópia do Windows) é apelido.
    static isHistory(path: string): boolean {
        return existsSync(path) && !lstatSync(path).isSymbolicLink() && basename(path).startsWith("calibration");
    }

    // Arquivo de verdade por trás do apelido (um nível de symlink, o que o
    // setActive cria). Arquivo comum volta como veio.
    static resolveFile(path: string): string {
        return lstatSync(path).isSymbolicLink() ? resolve(dirname(path), readlinkSync(path)) : path;
    }

    // Linhas do retângulo e da área (vazio para quadrado no layout do
    // PyDotBot, para o arquivo continuar igual ao dele).
    private static layoutToml(meta: Lh2CalibrationMeta): string {
        const lines: string[] = [];
        if (meta.widthMm !== undefined && meta.heightMm !== undefined) {
            lines.push(`calibration_width_mm = ${Math.trunc(meta.widthMm)}`, `calibration_height_mm = ${Math.trunc(meta.heightMm)}`);
        }
        if (meta.area && meta.rectX !== undefined && meta.rectY !== undefined) {
            lines.push(
                `rect_x_mm = ${Math.trunc(meta.rectX)}`,
                `rect_y_mm = ${Math.trunc(meta.rectY)}`,
                `area_x_mm = ${Math.trunc(meta.area.x)}`,
                `area_y_mm = ${Math.trunc(meta.area.y)}`,
                `area_width_mm = ${Math.trunc(meta.area.width)}`,
                `area_height_mm = ${Math.trunc(meta.area.height)}`,
            );
        }
        if (meta.correctedFrom) lines.push(`corrected_from = "${meta.correctedFrom.replace(/["\\]/g, "")}"`);
        return lines.map((line) => line + "\n").join("");
    }

    // _slug_tag do PyDotBot: letras ASCII, dígitos, ponto, hífen e sublinhado;
    // tira hífens e pontos das pontas (um "../x" não vira caminho).
    static slug(tag: string): string {
        return tag.replace(/[^A-Za-z0-9._-]+/g, "-").replace(/^[-.]+|[-.]+$/g, "");
    }

    // Pelo active.toml, a source é o arquivo apontado: é o nome que o GET
    // mostra, que vai no corrected_from e ao lado do qual fica o .corners.json.
    static fromFile(file: string): Lh2Calibration {

        const path = Lh2Calibration.resolveFile(file);

        const raw = readFileSync(path);

        if (extname(path) !== ".toml")
            return Lh2Calibration.fromPayload(raw, path);

        const text = raw.toString("utf8");
        return Lh2Calibration.fromPayload(Lh2Calibration.payloadFromToml(text, path), path, Lh2Calibration.metaFromToml(text));
    }

    // 1 B de contagem + N × 36 B (mesmo formato do calibration.out).
    static fromPayload(payload: Buffer, source: string = "payload", meta: Lh2CalibrationMeta | null = null): Lh2Calibration {

        if (payload.length < 1)
            throw new Error(`${source}: calibração vazia`);

        const count = payload[0];

        if (count < 1 || count > LH2_MAX_STATIONS)
            throw new Error(`${source}: ${count} estações (aceito de 1 a ${LH2_MAX_STATIONS})`);

        const expected = 1 + count * LH2_MATRIX_LEN;

        if (payload.length !== expected)
            throw new Error(`${source}: ${payload.length} B, esperava ${expected} B para ${count} estação(ões)`);

        const matrices: Buffer[] = [];

        for (let i = 0; i < count; i++) {

            const start = 1 + i * LH2_MATRIX_LEN;

            const matrix = payload.subarray(start, start + LH2_MATRIX_LEN);

            // Cópia: não fica preso ao buffer do arquivo.
            matrices.push(Buffer.from(matrix));
        }

        // Slot zerado é estação sem calibração (ver o topo). Tudo zerado não
        // calibra nada - e é o que o PyDotBot grava quando estoura o int32.
        if (matrices.every(Lh2Calibration.isEmpty))
            throw new Error(`${source}: todas as matrizes zeradas - recalibre`);

        return new Lh2Calibration(matrices, source, meta);
    }

    private static isEmpty(matrix: Buffer): boolean {
        return matrix.every((b) => b === 0);
    }

    // O PyDotBot gera o TOML sempre do mesmo jeito (f-string): schema_version
    // na 1ª linha e data_hex numa linha só. Regex basta, sem lib de TOML.
    static payloadFromToml(text: string, source: string = "toml"): Buffer {

        const schema = /^\s*schema_version\s*=\s*(\d+)/m.exec(text);

        if (!schema || Number(schema[1]) !== TOML_SCHEMA_VERSION)
            throw new Error(`${source}: schema_version ${schema?.[1] ?? "ausente"} (só leio ${TOML_SCHEMA_VERSION})`);

        const hex = /^\s*data_hex\s*=\s*"([0-9a-fA-F]*)"/m.exec(text);

        if (!hex)
            throw new Error(`${source}: sem [calibration].data_hex`);

        return Buffer.from(hex[1], "hex");
    }

    // [metadata] do TOML, com a mesma leitura por regex do data_hex. Sem
    // calibration_distance_mm não há arena para derivar: devolve null. Tag e
    // data são opcionais (o PyDotBot só grava tag quando ela foi dada).
    static metaFromToml(text: string): Lh2CalibrationMeta | null {

        const distance = /^\s*calibration_distance_mm\s*=\s*(\d+)/m.exec(text);

        if (!distance)
            return null;

        const meta: Lh2CalibrationMeta = { distanceMm: Number(distance[1]) };

        const tag = /^\s*tag\s*=\s*"([^"]*)"/m.exec(text);
        if (tag && tag[1]) meta.tag = tag[1];

        const created = /^\s*created_at\s*=\s*"([^"]*)"/m.exec(text);
        const createdAt = created ? new Date(created[1]) : null;
        if (createdAt && !Number.isNaN(createdAt.getTime())) meta.createdAt = createdAt;

        const int = (key: string): number | null => {
            const match = new RegExp(`^\\s*${key}\\s*=\\s*(-?\\d+)`, "m").exec(text);
            return match ? Number(match[1]) : null;
        };

        // Retângulo: só com as duas chaves.
        const [rectWidth, rectHeight] = ["calibration_width_mm", "calibration_height_mm"].map(int);
        if (rectWidth !== null && rectHeight !== null) {
            meta.widthMm = rectWidth;
            meta.heightMm = rectHeight;
        }

        // Layout na área: só vale com as seis chaves (meio layout é pior que nenhum).
        const [rectX, rectY, x, y, width, height] =
            ["rect_x_mm", "rect_y_mm", "area_x_mm", "area_y_mm", "area_width_mm", "area_height_mm"].map(int);
        if (rectX !== null && rectY !== null && x !== null && y !== null && width !== null && height !== null) {
            meta.rectX = rectX;
            meta.rectY = rectY;
            meta.area = { x, y, width, height };
        }

        const from = /^\s*corrected_from\s*=\s*"([^"]*)"/m.exec(text);
        if (from && from[1]) meta.correctedFrom = from[1];

        return meta;
    }
}
