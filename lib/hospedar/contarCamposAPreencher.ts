import type { GuiaDados } from "@/lib/hospedar/guiaSchema";

/*
 * Conta quantos campos do guia ainda precisam de atenção: o Wi-Fi, o
 * WhatsApp e qualquer item de tema marcado como `blank` (o mesmo
 * marcador amarelo que public/hospedar/guia.html já exibe hoje).
 * Usado na lista do editor para mostrar "3 campos a preencher".
 */
export function contarCamposAPreencher(dados: GuiaDados): number {
  let total = 0;

  if (!dados.casa.wifiRede) {
    total += 1;
  }

  if (!dados.casa.wifiSenha) {
    total += 1;
  }

  if (!dados.casa.whatsapp) {
    total += 1;
  }

  for (const tema of dados.temas) {
    for (const item of tema.b) {
      if ("blank" in item && item.blank) {
        total += 1;
      }
    }
  }

  return total;
}
