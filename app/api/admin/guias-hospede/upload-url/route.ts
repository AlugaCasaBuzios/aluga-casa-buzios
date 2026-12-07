import {
  NextRequest,
  NextResponse,
} from "next/server";

import {
  createSupabaseAdminClient,
} from "@/lib/supabaseAdmin";

import {
  createSupabaseServerClient,
} from "@/lib/supabaseServer";

export const runtime = "nodejs";

const STORAGE_BUCKET = "guias-hospede-fotos";

const MAX_FILE_SIZE = 6 * 1024 * 1024;

const ALLOWED_TYPES = new Set(["image/jpeg"]);

type UploadRequest = {
  codigo?: unknown;
  size?: unknown;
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

    const body = (await request.json()) as UploadRequest;

    const codigo =
      typeof body.codigo === "string" ? body.codigo.trim() : "";

    const size = Number(body.size);

    if (!isCodigoValido(codigo)) {
      return NextResponse.json(
        { success: false, message: "Código de guia inválido." },
        { status: 400 }
      );
    }

    if (!Number.isFinite(size) || size <= 0 || size > MAX_FILE_SIZE) {
      return NextResponse.json(
        {
          success: false,
          message: "A foto deve ser um JPG de no máximo 6 MB.",
        },
        { status: 400 }
      );
    }

    const supabase = createSupabaseAdminClient();

    const { data: guia, error: guiaError } = await supabase
      .from("guias_hospede")
      .select("codigo")
      .eq("codigo", codigo)
      .maybeSingle();

    if (guiaError || !guia) {
      return NextResponse.json(
        { success: false, message: "O guia não foi encontrado." },
        { status: 404 }
      );
    }

    /*
     * Nome novo a cada envio (timestamp), para nunca sobrescrever o
     * mesmo arquivo: a CDN pública cacheia pelo caminho, então
     * reaproveitar o nome faria a foto antiga continuar aparecendo.
     */
    const storagePath = `${codigo}/${codigo}-${Date.now()}.jpg`;

    const { data: upload, error: uploadError } = await supabase.storage
      .from(STORAGE_BUCKET)
      .createSignedUploadUrl(storagePath);

    if (uploadError || !upload) {
      console.error("Erro ao autorizar foto do guia:", uploadError);

      return NextResponse.json(
        {
          success: false,
          message: "Não foi possível autorizar o envio da foto.",
        },
        { status: 500 }
      );
    }

    return NextResponse.json({
      success: true,
      path: storagePath,
      token: upload.token,
    });
  } catch (error) {
    console.error("Erro inesperado ao autorizar foto do guia:", error);

    return NextResponse.json(
      {
        success: false,
        message: "Ocorreu um erro inesperado ao preparar o envio.",
      },
      { status: 500 }
    );
  }
}
