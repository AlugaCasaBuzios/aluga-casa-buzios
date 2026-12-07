import type { GuiaDados } from "@/lib/hospedar/guiaSchema";

/*
 * Esqueleto inicial para uma casa nova no editor: os temas mais comuns
 * já criados (na ordem que aparecem no guia), com os textos marcados
 * como `blank` para o editor sinalizar o que falta preencher. O admin
 * pode adicionar, remover e reordenar temas livremente depois.
 */
export function criarGuiaDadosPadrao(nomeCasa: string): GuiaDados {
  const vazio = { pt: "", es: "", en: "" };
  const aPreencher = { pt: "A preencher", es: "", en: "", blank: true as const };

  return {
    casa: {
      nome: { pt: nomeCasa, es: nomeCasa, en: nomeCasa },
      lema: { ...vazio },
      wifiRede: null,
      wifiSenha: null,
      checkin: "14:00",
      checkout: "11:00",
      inNota: { ...vazio },
      outNota: { ...vazio },
      whatsapp: null,
      equipe: "Aluga Casa Búzios",
      horarioAtendimento: {
        pt: "Respondemos em até 1 hora pelo chat do Airbnb ou WhatsApp",
        es: "Respondemos en hasta 1 hora por el chat de Airbnb o WhatsApp",
        en: "We reply within 1 hour via Airbnb chat or WhatsApp",
      },
      referencia: "Búzios, RJ",
      endereco: "",
    },
    temas: [
      {
        id: "chegada",
        tab: "estadia",
        i: "key",
        t: { pt: "Chegada", es: "Llegada", en: "Arrival" },
        b: [{ ...aPreencher }],
      },
      {
        id: "comochegar",
        tab: "estadia",
        i: "pin",
        t: { pt: "Como chegar", es: "Cómo llegar", en: "Getting here" },
        b: [{ addr: true }],
      },
      {
        id: "saida",
        tab: "estadia",
        i: "door",
        t: { pt: "Saída", es: "Salida", en: "Check-out" },
        b: [{ ...aPreencher }],
      },
      {
        id: "estacionamento",
        tab: "estadia",
        i: "car",
        t: { pt: "Estacionamento", es: "Estacionamiento", en: "Parking" },
        b: [{ ...aPreencher }],
      },
      {
        id: "regras",
        tab: "estadia",
        i: "list",
        t: { pt: "Regras da casa", es: "Reglas de la casa", en: "House rules" },
        b: [{ ...aPreencher }],
      },
      {
        id: "quartos",
        tab: "casa",
        i: "bed",
        t: { pt: "Quartos", es: "Habitaciones", en: "Bedrooms" },
        b: [{ ...aPreencher }],
      },
      {
        id: "equip",
        tab: "casa",
        i: "plug",
        t: { pt: "Equipamentos", es: "Equipamiento", en: "Appliances" },
        b: [{ ...aPreencher }],
      },
      {
        id: "lixo",
        tab: "casa",
        i: "trash",
        t: { pt: "Lixo", es: "Basura", en: "Trash" },
        b: [{ ...aPreencher }],
      },
    ],
    perto: [
      {
        cat: { pt: "Praias", es: "Playas", en: "Beaches" },
        i: "wave",
        items: [],
      },
    ],
  };
}
