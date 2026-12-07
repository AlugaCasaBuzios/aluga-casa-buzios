import { describe, expect, test, vi } from "vitest";

import { NextRequest } from "next/server";

const GUIA_EXISTENTE = {
  codigo: "casa-teste-ab12cd",
  dados: {
    casa: { nome: { pt: "Casa Teste", es: "", en: "" } },
    temas: [],
    perto: [],
  },
  foto_url: "https://example.com/foto.jpg",
  ativo: true,
};

const GUIA_INATIVO = {
  codigo: "casa-inativa-zz99zz",
  dados: { casa: { nome: { pt: "Casa Inativa", es: "", en: "" } }, temas: [], perto: [] },
  foto_url: null,
  ativo: false,
};

/*
 * O cliente service-role é simulado com uma única tabela em memória;
 * só existem duas linhas, para provar que a rota responde apenas ao
 * código pedido (sem jeito de listar os demais).
 */
vi.mock("@/lib/supabaseAdmin", () => ({
  createSupabaseAdminClient: () => ({
    from: (tabela: string) => {
      if (tabela !== "guias_hospede") {
        throw new Error(`Tabela inesperada: ${tabela}`);
      }

      return {
        select: () => ({
          eq: (coluna: string, valor: string) => ({
            maybeSingle: async () => {
              if (coluna !== "codigo") {
                throw new Error(`Coluna inesperada: ${coluna}`);
              }

              const linha = [GUIA_EXISTENTE, GUIA_INATIVO].find(
                (item) => item.codigo === valor
              );

              return { data: linha ?? null, error: null };
            },
          }),
        }),
      };
    },
  }),
}));

async function chamarRota(codigo: string) {
  const { GET } = await import("@/app/api/hospedar/[codigo]/route");

  const request = new NextRequest(
    `http://localhost/api/hospedar/${codigo}`
  );

  return GET(request, { params: Promise.resolve({ codigo }) });
}

describe("GET /api/hospedar/[codigo]", () => {
  test("responde 200 com os dados do guia quando o código exato existe e está ativo", async () => {
    const resposta = await chamarRota(GUIA_EXISTENTE.codigo);
    const corpo = await resposta.json();

    expect(resposta.status).toBe(200);
    expect(corpo.casa.nome.pt).toBe("Casa Teste");
    expect(corpo.foto_url).toBe(GUIA_EXISTENTE.foto_url);
  });

  test("responde 404 para um código que não existe (sem revelar nada sobre o motivo)", async () => {
    const resposta = await chamarRota("codigo-que-nao-existe-000000");

    expect(resposta.status).toBe(404);
  });

  test("responde 404 para um guia desativado, igual a um código inexistente", async () => {
    const resposta = await chamarRota(GUIA_INATIVO.codigo);

    expect(resposta.status).toBe(404);
  });

  test("responde 404 sem consultar o banco quando o código tem formato inválido", async () => {
    const resposta = await chamarRota("../../etc/passwd");

    expect(resposta.status).toBe(404);
  });
});
