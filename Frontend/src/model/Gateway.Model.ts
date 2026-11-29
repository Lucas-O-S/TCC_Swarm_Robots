/** Gateway como a UI usa (só leitura: quem cria e atualiza é a borda). */
export interface GatewayModel {
  uuid: string;
  /** "lab-borda · mari · 1200" */
  name: string;
  edgeId: string;
  /** `mari` = rádio real; `mqtt`/`simulator` = robôs simulados. */
  mode: 'mari' | 'mqtt' | 'simulator';
  networkId: string;
  /** Borda conectada no backend agora. */
  connected: boolean;
  lastSeen: Date | null;
}
