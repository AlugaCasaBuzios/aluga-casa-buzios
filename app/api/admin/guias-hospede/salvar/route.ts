import {
  NextRequest,
  NextResponse,
} from "next/server";

import {
  revalidatePath,
} from "next/cache";

import {
  createSupabaseAdminClient,
} from "@/lib/supabaseAdmin";

import {
  createSupabaseServerClient,
} from "@/lib/supabaseServer";

import {
  validarGuiaDados,
} from "@/lib/hospedar/guiaSchema";

export const runtime = "nodejs";

type SalvarRequest = {
  codigo?: unknown;
  dados?: unknown;
};

function isCodigoValido(valor: string): boolean {
  return /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(valor);
}

export async function POST(request: NextRequest) {
  try {
    const authenticationClient = await createSupabaseServerClient();

    const {
      data: { user },
    } = await authenticationClient.auth.getUser();

    if (!user) {
      return NextResponse.json(
        { success: false, message: "Sessão administrativa não encontrada." },
        { status: 401 }
      );
    }

    const { data: isAdmin } = await authenticationClient.rpc(
      "is_management_admin"
    );

    if (isAdmin !== true) {
      return NextResponse.json(
        {
          success: false,
          message: "Você não possui permissão para editar guias.",
        },
        { status: 403 }
      );
    }

    const body = (await request.json()) as SalvarRequest;

    const codigo =
      typeof body.codigo === "string" ? body.codigo.trim() : "";

    if (!isCodigoValido(codigo)) {
      return NextResponse.json(
        { success: false, message: "Código de guia inválido." },
        { status: 400 }
      );
    }

    const validacao = validarGuiaDados(body.dados);

    if (!validacao.sucesso) {
      return NextResponse.json(
        { success: false, message: validacao.erro },
        { status: 400 }
      );
    }

    const supabase = createSupabaseAdminClient();

    const { data: atual, error: atualError } = await supabase
      .from("guias_hospede")
      .select("dados, foto_url")
      .eq("codigo", codigo)
      .maybeSingle();

    if (atualError || !atual) {
      return NextResponse.json(
        { success: false, message: "O guia não foi encontrado." },
        { status: 404 }
      );
    }

    const { error: versaoError } = await supabase
      .from("guias_hospede_versoes")
      .insert({
        codigo,
        dados: atual.dados,
        foto_url: atual.foto_url,
        criado_por: user.id,
      });

    if (versaoError) {
      console.error(
        "Erro ao guardar versão anterior do guia:",
        versaoError
      );

      return NextResponse.json(
        {
          success: false,
          message: "Não foi possível guardar a versão anterior para desfazer.",
        },
        { status: 500 }
      );
    }

    const { error: updateError } = await supabase
      .from("guias_hospede")
      .update({
        dados: validacao.dados,
        atualizado_em: new Date().toISOString(),
        atualizado_por: user.id,
      })
      .eq("codigo", codigo);

    if (updateError) {
      console.error("Erro ao salvar guia:", updateError);

      return NextResponse.json(
        { success: false, message: "Não foi possível salvar o guia." },
        { status: 500 }
      );
    }

    revalidatePath("/admin/guias-hospede");
    revalidatePath(`/admin/guias-hospede/${codigo}`);

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Erro inesperado ao salvar guia:", error);

    return NextResponse.json(
      {
        success: false,
        message: "Ocorreu um erro inesperado ao salvar o guia.",
      },
      { status: 500 }
    );
  }
}
