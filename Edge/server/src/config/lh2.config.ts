import 'dotenv/config';
import { homedir } from 'os';
import { join, resolve } from 'path';

/**
 * Calibração LH2 (só no modo mari). Formato do PyDotBot 0.30.0: TOML schema 1
 * (calibration-*.toml) ou o legado calibration.out.
 *
 * - calibrationDir: a pasta das calibrações. A borda lê e grava nela. Default
 *   = a mesma do PyDotBot, para o arquivo servir também ao CLI.
 * - calibrationFile: o nome do arquivo em uso, dentro da pasta. É o que a borda
 *   carrega no boot e o que o solve/correct repontam para a calibração nova
 *   (que fica gravada com a data no nome, como histórico). Caminho absoluto
 *   também vale (o Node não expande "~"). Vazio = a borda não carrega nem envia
 *   calibração nenhuma e só repassa o estado lh2 que o robô reportar.
 */
export const lh2Config = {
    calibrationDir: process.env.LH2_CALIBRATION_DIR || join(homedir(), '.dotbot', 'calibrations'),
    calibrationFile: process.env.LH2_CALIBRATION_FILE || null,
};

// Nome usado pelo solve/correct quando o LH2_CALIBRATION_FILE está vazio: a
// calibração nova ganha esse apelido, mas só é carregada no boot se o
// LH2_CALIBRATION_FILE apontar para ele.
export const LH2_ACTIVE_FILE_DEFAULT = 'active.toml';

// Caminho completo do arquivo em uso: o nome do LH2_CALIBRATION_FILE dentro da
// pasta (absoluto fica como está). Lido na hora, porque os testes trocam a pasta.
export function lh2ActivePath(): string {
    return resolve(lh2Config.calibrationDir, lh2Config.calibrationFile ?? LH2_ACTIVE_FILE_DEFAULT);
}
