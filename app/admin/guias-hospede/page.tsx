import Link from "next/link";
import { redirect } from "next/navigation";

import { createSupabaseAdminClient } from "@/lib/supabaseAdmin";
import { createSupabaseServerClient } from "@/lib/supabaseServer";
import { contarCamposAPreencher } from "@/lib/hospedar/contarCamposAPreencher";
import { guiaDadosSchema } from "@/lib/hospedar/guiaSchema";

export const dynamic = "force-dynamic";

type GuiaListado = {
  codigo: string;
  nome: string;
  fotoUrl: string | null;
  ativo: boolean;
  atualizadoEm: string;
  camposAPreencher: number | null;
};

async function carregarGuias(): Promise<GuiaListado[]> {
  const supabase = createSupabaseAdminClient();

  const { data, error } = await supabase
    .from("guias_hospede")
    .select("codigo, dados, foto_url, ativo, atualizado_em")
    .order("atualizado_em", { ascending: false });

  if (error || !data) {
    return [];
  }

  return data.map((linha) => {
    const validacao = guiaDadosSchema.safeParse(linha.dados);

    return {
      codigo: linha.codigo,
      nome: validacao.success
        ? validacao.data.casa.nome.pt
        : linha.codigo,
      fotoUrl: linha.foto_url,
      ativo: linha.ativo,
      atualizadoEm: linha.atualizado_em,
      camposAPreencher: validacao.success
        ? contarCamposAPreencher(validacao.data)
        : null,
    };
  });
}

export default async function GuiasHospedePage() {
  const supabase = await createSupabaseServerClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/admin/login");
  }

  const guias = await carregarGuias();

  return (
    <main className="min-h-screen bg-slate-100 px-4 py-10">
      <div className="mx-auto max-w-5xl">
        <Link
          href="/admin"
          className="mb-6 inline-flex font-semibold text-blue-950 hover:underline"
        >
          ← Voltar para o painel
        </Link>

        <section className="rounded-3xl bg-white p-6 shadow-xl sm:p-8">
          <div className="mb-8 flex flex-col gap-4 border-b border-slate-200 pb-6 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <p className="text-sm font-semibold uppercase tracking-widest text-blue-900">
                Aluga Casa Búzios
              </p>

              <h1 className="mt-2 text-3xl font-bold text-slate-900">
                Guias do hóspede
              </h1>

              <p className="mt-3 text-slate-600">
                Edite o conteúdo que aparece no link enviado a cada reserva.
                As mudanças aparecem na hora, sem precisar de deploy.
              </p>
            </div>

            <Link
              href="/admin/guias-hospede/novo"
              className="inline-flex h-12 shrink-0 items-center justify-center rounded-xl bg-green-700 px-6 font-bold text-white transition hover:bg-green-800"
            >
              Nova casa
            </Link>
          </div>

          {guias.length === 0 ? (
            <p className="text-slate-600">Nenhum guia cadastrado ainda.</p>
          ) : (
            <ul className="grid gap-4 sm:grid-cols-2">
              {guias.map((guia) => (
                <li key={guia.codigo}>
                  <Link
                    href={`/admin/guias-hospede/${guia.codigo}`}
                    className="flex gap-4 rounded-2xl border border-slate-200 bg-slate-50 p-4 transition hover:border-blue-300 hover:bg-white"
                  >
                    <div className="h-20 w-20 shrink-0 overflow-hidden rounded-xl bg-slate-200">
                      {guia.fotoUrl && (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={guia.fotoUrl}
                          alt=""
                          className="h-full w-full object-cover"
                        />
                      )}
                    </div>

                    <div className="min-w-0 flex-1">
                      <p className="truncate font-bold text-slate-900">
                        {guia.nome}
                      </p>

                      <p className="truncate text-sm text-slate-500">
                        /hospedar/{guia.codigo}
                      </p>

                      <div className="mt-2 flex flex-wrap items-center gap-2">
                        {!guia.ativo && (
                          <span className="rounded-full bg-slate-300 px-3 py-1 text-xs font-bold text-slate-700">
                            Desativado
                          </span>
                        )}

                        {guia.camposAPreencher !== null &&
                          guia.camposAPreencher > 0 && (
                            <span className="rounded-full bg-amber-100 px-3 py-1 text-xs font-bold text-amber-800">
                              {guia.camposAPreencher}{" "}
                              {guia.camposAPreencher === 1
                                ? "campo a preencher"
                                : "campos a preencher"}
                            </span>
                          )}
                      </div>
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </main>
  );
}
