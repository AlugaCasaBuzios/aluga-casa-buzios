import {
  NextRequest,
  NextResponse,
} from "next/server";

import {
  createSupabaseAdminClient,
} from "@/lib/supabaseAdmin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const NO_STORE_HEADERS = {
  "Cache-Control": "no-store",
};

function isCodigoValido(codigo: string): boolean {
  return /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(codigo);
}

function naoEncontrado() {
  return NextResponse.json(
    { error: "Guia não encontrado." },
    { status: 404, headers: NO_STORE_HEADERS }
  );
}

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ codigo: string }> }
) {
  const { codigo } = await params;

  if (!isCodigoValido(codigo)) {
    return naoEncontrado();
  }

  const supabase = createSupabaseAdminClient();

  const { data: guia, error } = await supabase
    .from("guias_hospede")
    .select("dados, foto_url, ativo")
    .eq("codigo", codigo)
    .maybeSingle();

  if (error || !guia || !guia.ativo) {
    return naoEncontrado();
  }

  const dados = guia.dados as {
    casa: unknown;
    temas: unknown;
    perto: unknown;
  };

  return NextResponse.json(
    {
      casa: dados.casa,
      temas: dados.temas,
      perto: dados.perto,
      foto_url: guia.foto_url,
    },
    { headers: NO_STORE_HEADERS }
  );
}
