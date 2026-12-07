/*
 * Ícones que public/hospedar/guia.html sabe desenhar (objeto `ICON` no
 * script do guia). Se um tema usar um ícone fora desta lista, o guia
 * simplesmente não desenha nada no lugar do ícone — por isso o editor
 * só oferece estes.
 */
export const ICONES_DISPONIVEIS = [
  "key",
  "door",
  "car",
  "list",
  "voice",
  "pool",
  "fire",
  "plug",
  "trash",
  "home",
  "bed",
  "info",
  "wave",
  "pin",
  "bag",
  "msg",
] as const;

export type IconeDisponivel = (typeof ICONES_DISPONIVEIS)[number];
