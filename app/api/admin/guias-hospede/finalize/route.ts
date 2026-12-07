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

export const runtime = "nodejs";

const STORAGE_BUCKET = "guias-hospede-fotos";

type FinalizeRequest = {
  codigo?: unknown;
  path?: unknown;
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
          message: "Você não possui permissão para enviar fotos.",
        },
        { status: 403 }
      );
    }

    const body = (await request.json()) as FinalizeRequest;

    const codigo =
      typeof body.codigo === "string" ? body.codigo.trim() : "";

    const storagePath =
      typeof body.path === "string" ? body.path.trim() : "";

    if (!isCodigoValido(codigo)) {
      return NextResponse.json(
        { success: false, message: "Código de guia inválido." },
        { status: 400 }
      );
    }

    if (!storagePath.startsWith(`${codigo}/`)) {
      return NextResponse.json(
        { success: false, message: "O caminho da foto é inválido." },
        { status: 400 }
      );
    }

    const supabase = createSupabaseAdminClient();

    const fileName = storagePath.slice(codigo.length + 1);

    const { data: storedFiles, error: listError } = await supabase.storage
      .from(STORAGE_BUCKET)
      .list(codigo, { limit: 10, search: fileName });

    if (
      listError ||
      !(storedFiles ?? []).some(
        (storedFile: { name: string }) => storedFile.name === fileName
      )
    ) {
      return NextResponse.json(
        {
          success: false,
          message: "A foto enviada não foi localizada no armazenamento.",
        },
        { status: 400 }
      );
    }

    const {
      data: { publicUrl },
    } = supabase.storage.from(STORAGE_BUCKET).getPublicUrl(storagePath);

    const { data: guia, error: updateError } = await supabase
      .from("guias_hospede")
      .update({
        foto_url: publicUrl,
        atualizado_em: new Date().toISOString(),
        atualizado_por: user.id,
      })
      .eq("codigo", codigo)
      .select("codigo")
      .maybeSingle();

    if (updateError || !guia) {
      console.error("Erro ao gravar foto do guia:", updateError);

      return NextResponse.json(
        {
          success: false,
          message: "A foto foi enviada, mas não pôde ser vinculada ao guia.",
        },
        { status: 500 }
      );
    }

    revalidatePath(`/admin/guias-hospede/${codigo}`);

    return NextResponse.json({
      success: true,
      fotoUrl: publicUrl,
    });
  } catch (error) {
    console.error("Erro inesperado ao finalizar foto do guia:", error);

    return NextResponse.json(
      {
        success: false,
        message: "Ocorreu um erro inesperado ao gravar a foto.",
      },
      { status: 500 }
    );
  }
}
