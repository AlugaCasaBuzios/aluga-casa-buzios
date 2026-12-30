import Link from "next/link";
import { redirect } from "next/navigation";

import AirbnbCsvImporter from "@/components/financial/AirbnbCsvImporter";
import { createSupabaseAdminClient } from "@/lib/supabaseAdmin";
import { createSupabaseServerClient } from "@/lib/supabaseServer";

import { confirmAirbnbImport, previewAirbnbImport } from "./actions";

export const dynamic = "force-dynamic";

export default async function ImportAirbnbPage() {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) redirect("/admin/login");

  const { data: profile, error: profileError } = await supabase
    .from("management_users")
    .select("role, active")
    .eq("user_id", user.id)
    .maybeSingle();

  if (profileError || !profile?.active || profile.role !== "admin") {
    redirect("/equipe/manutencao");
  }

  const { data: properties, error } = await createSupabaseAdminClient()
    .from("property_catalog")
    .select("id, title")
    .order("display_order", { ascending: true })
    .order("title", { ascending: true });

  if (error) console.error("Erro ao carregar imóveis para importação:", error);

  return (
    <main className="min-h-screen bg-slate-100 px-4 py-8 sm:px-6">
      <div className="mx-auto max-w-7xl space-y-6">
        <header className="rounded-3xl bg-blue-950 p-6 text-white shadow-lg sm:p-8">
          <h1 className="text-3xl font-bold">Importar CSV do Airbnb</h1>
          <p className="mt-2 max-w-3xl text-blue-100">
            No Airbnb, abra Ganhos, baixe o relatório em CSV e escolha o arquivo aqui. Nada é gravado antes da sua confirmação.
          </p>
          <Link href="/admin/relatorios" style={{ color: "#ffffff" }} className="mt-4 inline-block font-bold underline underline-offset-4">
            Voltar aos relatórios
          </Link>
        </header>

        <AirbnbCsvImporter
          properties={properties ?? []}
          previewAction={previewAirbnbImport}
          confirmAction={confirmAirbnbImport}
        />
      </div>
    </main>
  );
}
