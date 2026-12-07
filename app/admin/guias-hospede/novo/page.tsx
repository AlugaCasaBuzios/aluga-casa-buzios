import Link from "next/link";
import { redirect } from "next/navigation";

import { createSupabaseServerClient } from "@/lib/supabaseServer";
import { criarGuia } from "@/app/admin/guias-hospede/actions";

export const dynamic = "force-dynamic";

type NovoGuiaPageProps = {
  searchParams: Promise<{ erro?: string }>;
};

function getErrorMessage(error?: string): string | null {
  switch (error) {
    case "nome":
      return "Informe o nome da casa (pelo menos 2 letras).";

    case "salvar":
      return "Não foi possível criar o guia.";

    default:
      return null;
  }
}

export default async function NovoGuiaPage({
  searchParams,
}: NovoGuiaPageProps) {
  const { erro } = await searchParams;

  const supabase = await createSupabaseServerClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/admin/login");
  }

  const errorMessage = getErrorMessage(erro);

  return (
    <main className="min-h-screen bg-slate-100 px-4 py-10">
      <div className="mx-auto max-w-xl">
        <Link
          href="/admin/guias-hospede"
          className="mb-6 inline-flex font-semibold text-blue-950 hover:underline"
        >
          ← Voltar para os guias
        </Link>

        <section className="rounded-3xl bg-white p-6 shadow-xl sm:p-8">
          <h1 className="text-3xl font-bold text-slate-900">Nova casa</h1>

          <p className="mt-3 text-slate-600">
            Cria o guia com um código novo (gerado automaticamente) e um
            esqueleto de temas para você preencher.
          </p>

          {errorMessage && (
            <p
              role="alert"
              className="mt-6 rounded-xl bg-red-50 px-4 py-3 text-sm font-semibold text-red-700"
            >
              {errorMessage}
            </p>
          )}

          <form action={criarGuia} className="mt-6 space-y-6">
            <div>
              <label
                htmlFor="nomeCasa"
                className="mb-2 block font-semibold text-slate-800"
              >
                Nome da casa
              </label>

              <input
                id="nomeCasa"
                name="nomeCasa"
                required
                autoFocus
                placeholder="Exemplo: Casa Vista do Mar"
                className="w-full rounded-xl border border-slate-300 px-4 py-3 text-slate-900 outline-none focus:border-blue-900 focus:ring-2 focus:ring-blue-200"
              />
            </div>

            <button
              type="submit"
              className="rounded-xl bg-green-700 px-6 py-3 font-bold text-white transition hover:bg-green-800"
            >
              Criar guia
            </button>
          </form>
        </section>
      </div>
    </main>
  );
}
