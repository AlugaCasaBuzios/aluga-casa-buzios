"use client";

import { useState } from "react";
import type { ChangeEvent } from "react";

import { createSupabaseBrowserClient } from "@/lib/supabase";

const STORAGE_BUCKET = "guias-hospede-fotos";
const LARGURA_MAXIMA = 1600;
const QUALIDADE_JPEG = 0.85;

type AuthorizedUpload = {
  success: boolean;
  message?: string;
  path?: string;
  token?: string;
};

type FinalizeResponse = {
  success: boolean;
  message?: string;
  fotoUrl?: string;
};

async function redimensionarParaJpeg(file: File): Promise<Blob> {
  const bitmap = await createImageBitmap(file);

  try {
    const largura = Math.min(LARGURA_MAXIMA, bitmap.width);
    const altura = Math.max(
      1,
      Math.round(bitmap.height * (largura / bitmap.width))
    );

    const canvas = document.createElement("canvas");
    canvas.width = largura;
    canvas.height = altura;

    const contexto = canvas.getContext("2d", { alpha: false });

    if (!contexto) {
      throw new Error("O navegador não conseguiu preparar a foto.");
    }

    contexto.drawImage(bitmap, 0, 0, largura, altura);

    return await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (blob) => {
          if (blob) {
            resolve(blob);
            return;
          }

          reject(new Error("Não foi possível preparar a foto."));
        },
        "image/jpeg",
        QUALIDADE_JPEG
      );
    });
  } finally {
    bitmap.close();
  }
}

type GuiaFotoUploaderProps = {
  codigo: string;
  fotoUrlInicial: string | null;
};

export default function GuiaFotoUploader({
  codigo,
  fotoUrlInicial,
}: GuiaFotoUploaderProps) {
  const [fotoUrl, setFotoUrl] = useState(fotoUrlInicial);
  const [enviando, setEnviando] = useState(false);
  const [mensagem, setMensagem] = useState<
    { tipo: "erro" | "sucesso"; texto: string } | null
  >(null);

  async function enviarFoto(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";

    if (!file) {
      return;
    }

    if (!file.type.startsWith("image/")) {
      setMensagem({ tipo: "erro", texto: "Selecione uma imagem." });
      return;
    }

    setEnviando(true);
    setMensagem(null);

    try {
      const foto = await redimensionarParaJpeg(file);

      const autorizacaoResponse = await fetch(
        "/api/admin/guias-hospede/upload-url",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ codigo, size: foto.size }),
        }
      );

      const autorizacao =
        (await autorizacaoResponse.json()) as AuthorizedUpload;

      if (
        !autorizacaoResponse.ok ||
        !autorizacao.success ||
        !autorizacao.path ||
        !autorizacao.token
      ) {
        throw new Error(
          autorizacao.message ?? "Não foi possível autorizar o envio."
        );
      }

      const supabase = createSupabaseBrowserClient();

      const { error: uploadError } = await supabase.storage
        .from(STORAGE_BUCKET)
        .uploadToSignedUrl(autorizacao.path, autorizacao.token, foto, {
          contentType: "image/jpeg",
        });

      if (uploadError) {
        throw new Error("Não foi possível enviar a foto.");
      }

      const finalizeResponse = await fetch(
        "/api/admin/guias-hospede/finalize",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ codigo, path: autorizacao.path }),
        }
      );

      const finalize =
        (await finalizeResponse.json()) as FinalizeResponse;

      if (!finalizeResponse.ok || !finalize.success || !finalize.fotoUrl) {
        throw new Error(
          finalize.message ?? "Não foi possível concluir o envio."
        );
      }

      setFotoUrl(finalize.fotoUrl);
      setMensagem({ tipo: "sucesso", texto: "Foto atualizada." });
    } catch (error) {
      setMensagem({
        tipo: "erro",
        texto:
          error instanceof Error
            ? error.message
            : "Não foi possível enviar a foto.",
      });
    } finally {
      setEnviando(false);
    }
  }

  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
      <div className="h-28 w-28 shrink-0 overflow-hidden rounded-2xl bg-slate-200">
        {fotoUrl && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={fotoUrl} alt="" className="h-full w-full object-cover" />
        )}
      </div>

      <div className="flex-1">
        <label className="inline-flex min-h-11 cursor-pointer items-center justify-center rounded-xl bg-blue-950 px-5 font-bold text-white transition hover:bg-blue-900">
          {enviando ? "Enviando..." : "Trocar foto"}
          <input
            type="file"
            accept="image/*"
            onChange={enviarFoto}
            disabled={enviando}
            hidden
          />
        </label>

        <p className="mt-2 text-sm text-slate-500">
          A foto é redimensionada automaticamente (até 1600px de largura).
        </p>

        {mensagem && (
          <p
            role={mensagem.tipo === "erro" ? "alert" : "status"}
            className={`mt-2 text-sm font-semibold ${
              mensagem.tipo === "erro" ? "text-red-700" : "text-green-800"
            }`}
          >
            {mensagem.texto}
          </p>
        )}
      </div>
    </div>
  );
}
