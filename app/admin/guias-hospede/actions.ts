"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";

import { createSupabaseAdminClient } from "@/lib/supabaseAdmin";
import { createSupabaseServerClient } from "@/lib/supabaseServer";
import { gerarCodigoGuia } from "@/lib/hospedar/gerarCodigoGuia";
import { criarGuiaDadosPadrao } from "@/lib/hospedar/templateGuiaPadrao";

async function requireAdmin() {
  const supabase = await createSupabaseServerClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/admin/login");
  }

  const { data: profile, error } = await supabase
    .from("management_users")
    .select("role, active")
    .eq("user_id", user.id)
    .maybeSingle();

  if (error || !profile?.active || profile.role !== "admin") {
    redirect("/equipe/manutencao");
  }

  return { supabase, user };
}

function getTextValue(formData: FormData, fieldName: string): string {
  const value = formData.get(fieldName);
  return typeof value === "string" ? value.trim() : "";
}

export async function criarGuia(formData: FormData): Promise<void> {
  const { user } = await requireAdmin();

  const nomeCasa = getTextValue(formData, "nomeCasa");

  if (nomeCasa.length < 2) {
    redirect("/admin/guias-hospede/novo?erro=nome");
  }

  const supabase = createSupabaseAdminClient();

  let codigo = gerarCodigoGuia(nomeCasa);

  for (let tentativa = 0; tentativa < 5; tentativa += 1) {
    const { data: existente } = await supabase
      .from("guias_hospede")
      .select("codigo")
      .eq("codigo", codigo)
      .maybeSingle();

    if (!existente) {
      break;
    }

    codigo = gerarCodigoGuia(nomeCasa);
  }

  const { error } = await supabase.from("guias_hospede").insert({
    codigo,
    dados: criarGuiaDadosPadrao(nomeCasa),
    ativo: true,
    atualizado_por: user.id,
  });

  if (error) {
    console.error("Erro ao criar guia do hóspede:", error);
    redirect("/admin/guias-hospede/novo?erro=salvar");
  }

  revalidatePath("/admin/guias-hospede");
  redirect(`/admin/guias-hospede/${codigo}?criado=1`);
}

export async function restaurarVersao(formData: FormData): Promise<void> {
  const { user } = await requireAdmin();

  const codigo = getTextValue(formData, "codigo");
  const versaoId = getTextValue(formData, "versaoId");

  if (!codigo || !versaoId) {
    redirect(`/admin/guias-hospede/${codigo}?erro=versao`);
  }

  const supabase = createSupabaseAdminClient();

  const { data: versao, error: versaoError } = await supabase
    .from("guias_hospede_versoes")
    .select("dados, foto_url")
    .eq("id", versaoId)
    .eq("codigo", codigo)
    .maybeSingle();

  if (versaoError || !versao) {
    redirect(`/admin/guias-hospede/${codigo}?erro=versao`);
  }

  const { data: atual } = await supabase
    .from("guias_hospede")
    .select("dados, foto_url")
    .eq("codigo", codigo)
    .maybeSingle();

  if (atual) {
    await supabase.from("guias_hospede_versoes").insert({
      codigo,
      dados: atual.dados,
      foto_url: atual.foto_url,
      criado_por: user.id,
    });
  }

  const { error: updateError } = await supabase
    .from("guias_hospede")
    .update({
      dados: versao.dados,
      foto_url: versao.foto_url,
      atualizado_em: new Date().toISOString(),
      atualizado_por: user.id,
    })
    .eq("codigo", codigo);

  if (updateError) {
    console.error("Erro ao restaurar versão do guia:", updateError);
    redirect(`/admin/guias-hospede/${codigo}?erro=versao`);
  }

  revalidatePath(`/admin/guias-hospede/${codigo}`);
  redirect(`/admin/guias-hospede/${codigo}?restaurado=1`);
}

async function alterarAtivo(formData: FormData, ativo: boolean): Promise<void> {
  await requireAdmin();

  const codigo = getTextValue(formData, "codigo");

  if (!codigo) {
    redirect("/admin/guias-hospede");
  }

  const supabase = createSupabaseAdminClient();

  const { error } = await supabase
    .from("guias_hospede")
    .update({ ativo })
    .eq("codigo", codigo);

  if (error) {
    console.error("Erro ao atualizar status do guia:", error);
    redirect(`/admin/guias-hospede/${codigo}?erro=status`);
  }

  revalidatePath("/admin/guias-hospede");
  revalidatePath(`/admin/guias-hospede/${codigo}`);
  redirect(`/admin/guias-hospede/${codigo}?status=1`);
}

export async function desativarGuia(formData: FormData): Promise<void> {
  await alterarAtivo(formData, false);
}

export async function reativarGuia(formData: FormData): Promise<void> {
  await alterarAtivo(formData, true);
}
