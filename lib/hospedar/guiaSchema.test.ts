import { describe, expect, test } from "vitest";

import { validarGuiaDados } from "@/lib/hospedar/guiaSchema";

function dadosValidos() {
  return {
    casa: {
      nome: { pt: "Casa Teste", es: "", en: "" },
      lema: { pt: "Um lema qualquer.", es: "", en: "" },
      wifiRede: "RedeTeste",
      wifiSenha: "senha123",
      checkin: "14:00",
      checkout: "11:00",
      inNota: { pt: "recepção pessoal", es: "", en: "" },
      outNota: { pt: "até as 11h", es: "", en: "" },
      whatsapp: "+55 24 99999-9999",
      equipe: "Aluga Casa Búzios",
      horarioAtendimento: { pt: "Respondemos rápido", es: "", en: "" },
      referencia: "Búzios, RJ",
      endereco: "Rua Teste, 1 · Búzios, RJ",
    },
    temas: [
      {
        id: "chegada",
        tab: "estadia",
        i: "key",
        t: { pt: "Chegada", es: "", en: "" },
        b: [{ pt: "Check-in a partir das 14h.", es: "", en: "" }],
      },
    ],
    perto: [
      {
        cat: { pt: "Praias", es: "", en: "" },
        i: "wave",
        items: [["Praia de Tucuns", "1,4 km"]],
      },
    ],
  };
}

describe("validarGuiaDados", () => {
  test("aceita um guia completo e válido", () => {
    const resultado = validarGuiaDados(dadosValidos());

    expect(resultado.sucesso).toBe(true);
  });

  test("aceita wifiRede e wifiSenha nulos (casa sem Wi-Fi preenchido)", () => {
    const dados = dadosValidos();
    dados.casa.wifiRede = null as unknown as string;
    dados.casa.wifiSenha = null as unknown as string;

    const resultado = validarGuiaDados(dados);

    expect(resultado.sucesso).toBe(true);
  });

  test("aceita item de tema com addr:true (endereço) e item marcado como blank", () => {
    const dados = dadosValidos();
    dados.temas[0].b = [
      { addr: true } as never,
      { pt: "A preencher", es: "", en: "", blank: true } as never,
    ];

    const resultado = validarGuiaDados(dados);

    expect(resultado.sucesso).toBe(true);
  });

  test("aceita item de 'perto' com nome e consulta de mapa multilíngue", () => {
    const dados = dadosValidos();
    dados.perto[0].items.push([
      { pt: "Mercado", es: "Supermercado", en: "Grocery store" },
      "",
      { pt: "supermercado", es: "supermercado", en: "supermarket" },
    ] as never);

    const resultado = validarGuiaDados(dados);

    expect(resultado.sucesso).toBe(true);
  });

  test("rejeita checkin fora do formato HH:MM", () => {
    const dados = dadosValidos();
    dados.casa.checkin = "14h";

    const resultado = validarGuiaDados(dados);

    expect(resultado.sucesso).toBe(false);
  });

  test("rejeita tema sem nenhum item em b", () => {
    const dados = dadosValidos();
    dados.temas[0].b = [];

    const resultado = validarGuiaDados(dados);

    expect(resultado.sucesso).toBe(false);
  });

  test("rejeita id de tema com caracteres inválidos", () => {
    const dados = dadosValidos();
    dados.temas[0].id = "Chegada Principal";

    const resultado = validarGuiaDados(dados);

    expect(resultado.sucesso).toBe(false);
  });

  test("rejeita tab de tema fora de 'estadia'/'casa'", () => {
    const dados = dadosValidos();
    (dados.temas[0] as { tab: string }).tab = "outro";

    const resultado = validarGuiaDados(dados);

    expect(resultado.sucesso).toBe(false);
  });
});
