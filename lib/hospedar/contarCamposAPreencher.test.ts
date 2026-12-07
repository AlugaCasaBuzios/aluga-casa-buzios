import { describe, expect, test } from "vitest";

import { contarCamposAPreencher } from "@/lib/hospedar/contarCamposAPreencher";
import type { GuiaDados } from "@/lib/hospedar/guiaSchema";

function baseDados(): GuiaDados {
  return {
    casa: {
      nome: { pt: "Casa Teste", es: "", en: "" },
      lema: { pt: "Lema", es: "", en: "" },
      wifiRede: "Rede",
      wifiSenha: "Senha",
      checkin: "14:00",
      checkout: "11:00",
      inNota: { pt: "", es: "", en: "" },
      outNota: { pt: "", es: "", en: "" },
      whatsapp: "+55 24 99999-9999",
      equipe: "Equipe",
      horarioAtendimento: { pt: "", es: "", en: "" },
      referencia: "Búzios, RJ",
      endereco: "Endereço",
    },
    temas: [],
    perto: [],
  };
}

describe("contarCamposAPreencher", () => {
  test("retorna 0 quando wifi, whatsapp e temas estão completos", () => {
    expect(contarCamposAPreencher(baseDados())).toBe(0);
  });

  test("conta wifiRede, wifiSenha e whatsapp vazios", () => {
    const dados = baseDados();
    dados.casa.wifiRede = null;
    dados.casa.wifiSenha = null;
    dados.casa.whatsapp = null;

    expect(contarCamposAPreencher(dados)).toBe(3);
  });

  test("conta itens de tema marcados como blank", () => {
    const dados = baseDados();
    dados.temas = [
      {
        id: "lixo",
        tab: "casa",
        i: "trash",
        t: { pt: "Lixo", es: "", en: "" },
        b: [
          { pt: "A preencher", es: "", en: "", blank: true },
          { pt: "Texto preenchido", es: "", en: "" },
        ],
      },
    ];

    expect(contarCamposAPreencher(dados)).toBe(1);
  });

  test("não conta item addr:true como blank", () => {
    const dados = baseDados();
    dados.temas = [
      {
        id: "comochegar",
        tab: "estadia",
        i: "pin",
        t: { pt: "Como chegar", es: "", en: "" },
        b: [{ addr: true }],
      },
    ];

    expect(contarCamposAPreencher(dados)).toBe(0);
  });
});
