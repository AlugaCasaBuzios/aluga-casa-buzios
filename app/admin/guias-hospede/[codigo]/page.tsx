import Link from "next/link";
import { notFound, redirect } from "next/navigation";

import { createSupabaseAdminClient } from "@/lib/supabaseAdmin";
import { createSupabaseServerClient } from "@/lib/supabaseServer";
import { guiaDadosSchema } from "@/lib/hospedar/guiaSchema";
import GuiaEditor from "@/components/admin/guias-hospede/GuiaEditor";
import GuiaFotoUploader from "@/components/admin/guias-hospede/GuiaFotoUploader";
import {
  desativarGuia,
  reativarGuia,
  restaurarVersao,
} from "@/app/admin/guias-hospede/actions";

export const dynamic = "force-dynamic";

type GuiaPageProps = {
  params: Promise<{ codigo: string }>;
  searchParams: Promise<{
    criado?: string;
    restaurado?: string;
    status?: string;
    erro?: string;
  }>;
};

function getFeedback(
  searchParams: Awaited<GuiaPageProps["searchParams"]>
): string | null {
  if (searchParams.criado) return "Guia criado. Preencha os campos abaixo.";
  if (searchParams.restaurado) return "Versão restaurada.";
  if (searchParams.status) return "Status do guia atualizado.";
  if (searchParams.erro === "versao")
    return "Não foi possível restaurar essa versão.";
  if (searchParams.erro === "status")
    return "Não foi possível atualizar o status do guia.";
  return null;
}

export default async function GuiaPage({
  params,
  searchParams,
}: GuiaPageProps) {
  const { codigo } = await params;
  const resolvedSearchParams = await searchParams;

  const supabase = await createSupabaseServerClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/admin/login");
  }

  const adminSupabase = createSupabaseAdminClient();

  const { data: guia } = await adminSupabase
    .from("guias_hospede")
    .select("codigo, dados, foto_url, ativo, atualizado_em")
    .eq("codigo", codigo)
    .maybeSingle();

  if (!guia) {
    notFound();
  }

  const validacao = guiaDadosSchema.safeParse(guia.dados);

  if (!validacao.success) {
    throw new Error(
      `O guia ${codigo} tem dados em um formato inesperado no banco.`
    );
  }

  const { data: versoes } = await adminSupabase
    .from("guias_hospede_versoes")
    .select("id, criado_em")
    .eq("codigo", codigo)
    .order("criado_em", { ascending: false })
    .limit(20);

  const feedback = getFeedback(resolvedSearchParams);

  return (
    <main className="min-h-screen bg-slate-100 px-4 py-10">
      <div className="mx-auto max-w-4xl">
        <div className="mb-6 flex flex-wrap gap-4">
          <Link
            href="/admin/guias-hospede"
            className="inline-flex font-semibold text-blue-950 hover:underline"
          >
            ← Voltar para os guias
          </Link>

          <Link
            href="/admin"
            className="inline-flex font-semibold text-blue-950 hover:underline"
          >
            ← Voltar ao painel
          </Link>
        </div>

        <section className="rounded-3xl bg-white p-6 shadow-xl sm:p-8">
          <div className="mb-6 flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 pb-6">
            <div>
              <p className="text-sm font-semibold uppercase tracking-widest text-blue-900">
                /hospedar/{codigo}
              </p>

              <h1 className="mt-2 text-2xl font-bold text-slate-900">
                {validacao.data.casa.nome.pt}
              </h1>

              {!guia.ativo && (
                <span className="mt-2 inline-flex rounded-full bg-slate-300 px-3 py-1 text-xs font-bold text-slate-700">
                  Guia desativado (link responde "não encontrado")
                </span>
              )}
            </div>

            <form action={guia.ativo ? desativarGuia : reativarGuia}>
              <input type="hidden" name="codigo" value={codigo} />

              <button
                type="submit"
                className={`inline-flex h-10 items-center justify-center rounded-xl px-5 text-sm font-bold transition ${
                  guia.ativo
                    ? "border border-red-300 text-red-700 hover:bg-red-50"
                    : "bg-green-700 text-white hover:bg-green-800"
                }`}
              >
                {guia.ativo ? "Desativar guia" : "Reativar guia"}
              </button>
            </form>
          </div>

          {feedback && (
            <p className="mb-6 rounded-xl bg-blue-50 px-4 py-3 text-sm font-semibold text-blue-900">
              {feedback}
            </p>
          )}

          <div className="mb-8">
            <GuiaFotoUploader codigo={codigo} fotoUrlInicial={guia.foto_url} />
          </div>

          <GuiaEditor codigo={codigo} dadosIniciais={validacao.data} />

          {versoes && versoes.length > 0 && (
            <section className="mt-8 rounded-2xl border border-slate-200 bg-slate-50 p-5">
              <h2 className="mb-3 text-lg font-bold text-slate-900">
                Versões anteriores
              </h2>

              <ul className="space-y-2">
                {versoes.map((versao) => (
                  <li
                    key={versao.id}
                    className="flex items-center justify-between gap-3 rounded-xl bg-white px-4 py-2"
                  >
                    <span className="text-sm text-slate-700">
                      {new Date(versao.criado_em).toLocaleString("pt-BR")}
                    </span>

                    <form action={restaurarVersao}>
                      <input type="hidden" name="codigo" value={codigo} />
                      <input type="hidden" name="versaoId" value={versao.id} />

                      <button
                        type="submit"
                        className="inline-flex h-8 items-center justify-center rounded-lg border border-slate-300 px-3 text-xs font-bold text-slate-700 transition hover:bg-slate-100"
                      >
                        Restaurar esta versão
                      </button>
                    </form>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </section>
      </div>
    </main>
  );
}
