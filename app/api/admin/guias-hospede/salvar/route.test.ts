import { describe, expect, test, vi } from "vitest";

import { NextRequest } from "next/server";

vi.mock("next/cache", () => ({
  revalidatePath: () => {},
}));

const estado = {
  usuarioLogado: true,
  isAdmin: true,
};

const DADOS_VALIDOS = {
  casa: {
    nome: { pt: "Casa Teste", es: "", en: "" },
    lema: { pt: "", es: "", en: "" },
    wifiRede: null,
    wifiSenha: null,
    checkin: "14:00",
    checkout: "11:00",
    inNota: { pt: "", es: "", en: "" },
    outNota: { pt: "", es: "", en: "" },
    whatsapp: null,
    equipe: "Aluga Casa Búzios",
    horarioAtendimento: { pt: "", es: "", en: "" },
    referencia: "Búzios, RJ",
    endereco: "Endereço",
  },
  temas: [],
  perto: [],
};

vi.mock("@/lib/supabaseServer", () => ({
  createSupabaseServerClient: async () => ({
    auth: {
      getUser: async () => ({
        data: {
          user: estado.usuarioLogado ? { id: "user-1" } : null,
        },
      }),
    },
    rpc: async () => ({ data: estado.isAdmin }),
  }),
}));

vi.mock("@/lib/supabaseAdmin", () => ({
  createSupabaseAdminClient: () => ({
    from: () => ({
      select: () => ({
        eq: () => ({
          maybeSingle: async () => ({
            data: { dados: DADOS_VALIDOS, foto_url: null },
            error: null,
          }),
        }),
      }),
      insert: async () => ({ error: null }),
      update: () => ({
        eq: async () => ({ error: null }),
      }),
    }),
  }),
}));

function chamarRota(body: unknown) {
  return import("@/app/api/admin/guias-hospede/salvar/route").then(
    ({ POST }) =>
      POST(
        new NextRequest("http://localhost/api/admin/guias-hospede/salvar", {
          method: "POST",
          body: JSON.stringify(body),
        })
      )
  );
}

describe("POST /api/admin/guias-hospede/salvar", () => {
  test("bloqueia quem não está logado", async () => {
    estado.usuarioLogado = false;
    estado.isAdmin = true;

    const resposta = await chamarRota({
      codigo: "casa-teste-ab12cd",
      dados: DADOS_VALIDOS,
    });

    expect(resposta.status).toBe(401);
  });

  test("bloqueia quem está logado mas não é admin", async () => {
    estado.usuarioLogado = true;
    estado.isAdmin = false;

    const resposta = await chamarRota({
      codigo: "casa-teste-ab12cd",
      dados: DADOS_VALIDOS,
    });

    expect(resposta.status).toBe(403);
  });

  test("rejeita dados inválidos antes de gravar qualquer coisa", async () => {
    estado.usuarioLogado = true;
    estado.isAdmin = true;

    const dadosInvalidos = {
      ...DADOS_VALIDOS,
      casa: { ...DADOS_VALIDOS.casa, checkin: "quatorze horas" },
    };

    const resposta = await chamarRota({
      codigo: "casa-teste-ab12cd",
      dados: dadosInvalidos,
    });

    const corpo = await resposta.json();

    expect(resposta.status).toBe(400);
    expect(corpo.success).toBe(false);
  });

  test("admin autenticado com dados válidos salva com sucesso", async () => {
    estado.usuarioLogado = true;
    estado.isAdmin = true;

    const resposta = await chamarRota({
      codigo: "casa-teste-ab12cd",
      dados: DADOS_VALIDOS,
    });

    const corpo = await resposta.json();

    expect(resposta.status).toBe(200);
    expect(corpo.success).toBe(true);
  });
});
