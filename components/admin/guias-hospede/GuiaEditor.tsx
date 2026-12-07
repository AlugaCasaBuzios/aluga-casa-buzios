"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";

import type {
  Casa,
  GuiaDados,
  GrupoPerto,
  ItemPerto,
  ItemTema,
  Tema,
  TextoMultilingua,
} from "@/lib/hospedar/guiaSchema";

import { ICONES_DISPONIVEIS } from "@/lib/hospedar/iconesDisponiveis";
import { contarCamposAPreencher } from "@/lib/hospedar/contarCamposAPreencher";

const IDIOMAS = [
  { codigo: "pt" as const, rotulo: "PT" },
  { codigo: "es" as const, rotulo: "ES" },
  { codigo: "en" as const, rotulo: "EN" },
];

const inputClassName =
  "w-full rounded-xl border border-slate-300 px-3 py-2 text-slate-900 outline-none focus:border-blue-900 focus:ring-2 focus:ring-blue-200";

const labelClassName = "mb-1 block text-sm font-semibold text-slate-700";

const botaoSecundarioClassName =
  "inline-flex h-9 items-center justify-center rounded-lg border border-slate-300 px-3 text-sm font-semibold text-slate-700 transition hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-40";

function textoVazio(): TextoMultilingua {
  return { pt: "", es: "", en: "" };
}

function nomeOuTextoParaTexto(
  valor: string | TextoMultilingua | undefined
): TextoMultilingua {
  if (!valor) {
    return textoVazio();
  }

  return typeof valor === "string"
    ? { pt: valor, es: "", en: "" }
    : valor;
}

function vazioParaNulo(valor: string): string | null {
  const limpo = valor.trim();
  return limpo ? limpo : null;
}

function mover<T>(lista: T[], indice: number, direcao: -1 | 1): T[] {
  const destino = indice + direcao;

  if (destino < 0 || destino >= lista.length) {
    return lista;
  }

  const copia = [...lista];
  [copia[indice], copia[destino]] = [copia[destino], copia[indice]];
  return copia;
}

/*
 * Linha editável de um item "por perto": sempre trabalha com objetos
 * multilíngues (o schema aceita texto simples ou objeto; salvamos
 * sempre como objeto, que é igualmente válido).
 */
type ItemPertoEditavel = {
  nome: TextoMultilingua;
  distancia: string;
  busca: TextoMultilingua | null;
};

function itemPertoParaEditavel(item: ItemPerto): ItemPertoEditavel {
  const [nome, distancia, busca] = item;

  return {
    nome: nomeOuTextoParaTexto(nome),
    distancia,
    busca: busca ? nomeOuTextoParaTexto(busca) : null,
  };
}

function editavelParaItemPerto(item: ItemPertoEditavel): ItemPerto {
  if (item.busca) {
    return [item.nome, item.distancia, item.busca];
  }

  return [item.nome, item.distancia];
}

function CampoMultilingua({
  rotulo,
  valor,
  onChange,
}: {
  rotulo: string;
  valor: TextoMultilingua;
  onChange: (novoValor: TextoMultilingua) => void;
}) {
  const [idiomaAtivo, setIdiomaAtivo] =
    useState<(typeof IDIOMAS)[number]["codigo"]>("pt");

  return (
    <div>
      <div className="mb-1 flex items-center justify-between">
        <span className={labelClassName}>{rotulo}</span>

        <div className="flex gap-1">
          {IDIOMAS.map((idioma) => (
            <button
              key={idioma.codigo}
              type="button"
              onClick={() => setIdiomaAtivo(idioma.codigo)}
              className={`rounded px-2 py-0.5 text-xs font-bold ${
                idiomaAtivo === idioma.codigo
                  ? "bg-blue-950 text-white"
                  : "bg-slate-200 text-slate-600"
              }`}
            >
              {idioma.rotulo}
            </button>
          ))}
        </div>
      </div>

      <input
        value={valor[idiomaAtivo]}
        onChange={(event) =>
          onChange({ ...valor, [idiomaAtivo]: event.target.value })
        }
        className={inputClassName}
        placeholder={idiomaAtivo !== "pt" ? "Vazio = usa o texto em PT" : ""}
      />
    </div>
  );
}

function SeletorIcone({
  valor,
  onChange,
}: {
  valor: string;
  onChange: (valor: string) => void;
}) {
  return (
    <select
      value={valor}
      onChange={(event) => onChange(event.target.value)}
      className={inputClassName}
    >
      {ICONES_DISPONIVEIS.map((icone) => (
        <option key={icone} value={icone}>
          {icone}
        </option>
      ))}
    </select>
  );
}

function criarItemTemaVazio(): ItemTema {
  return { pt: "", es: "", en: "", blank: true };
}

function criarTemaVazio(): Tema {
  return {
    id: `tema-${Date.now().toString(36)}`,
    tab: "casa",
    i: "info",
    t: textoVazio(),
    b: [criarItemTemaVazio()],
  };
}

function criarGrupoPertoVazio(): GrupoPerto {
  return {
    cat: textoVazio(),
    i: "pin",
    items: [],
  };
}

type GuiaEditorProps = {
  codigo: string;
  dadosIniciais: GuiaDados;
};

export default function GuiaEditor({
  codigo,
  dadosIniciais,
}: GuiaEditorProps) {
  const router = useRouter();

  const [dados, setDados] = useState<GuiaDados>(dadosIniciais);
  const [salvando, setSalvando] = useState(false);
  const [mensagem, setMensagem] = useState<
    { tipo: "erro" | "sucesso"; texto: string } | null
  >(null);

  const camposAPreencher = useMemo(
    () => contarCamposAPreencher(dados),
    [dados]
  );

  function atualizarCasa(parcial: Partial<Casa>) {
    setDados((atual) => ({ ...atual, casa: { ...atual.casa, ...parcial } }));
  }

  function atualizarTema(indice: number, tema: Tema) {
    setDados((atual) => ({
      ...atual,
      temas: atual.temas.map((item, i) => (i === indice ? tema : item)),
    }));
  }

  function moverTema(indice: number, direcao: -1 | 1) {
    setDados((atual) => ({ ...atual, temas: mover(atual.temas, indice, direcao) }));
  }

  function removerTema(indice: number) {
    if (!confirm("Remover este tema do guia?")) {
      return;
    }

    setDados((atual) => ({
      ...atual,
      temas: atual.temas.filter((_, i) => i !== indice),
    }));
  }

  function adicionarTema() {
    setDados((atual) => ({ ...atual, temas: [...atual.temas, criarTemaVazio()] }));
  }

  function atualizarGrupoPerto(indice: number, grupo: GrupoPerto) {
    setDados((atual) => ({
      ...atual,
      perto: atual.perto.map((item, i) => (i === indice ? grupo : item)),
    }));
  }

  function moverGrupoPerto(indice: number, direcao: -1 | 1) {
    setDados((atual) => ({ ...atual, perto: mover(atual.perto, indice, direcao) }));
  }

  function removerGrupoPerto(indice: number) {
    if (!confirm("Remover este grupo de lugares?")) {
      return;
    }

    setDados((atual) => ({
      ...atual,
      perto: atual.perto.filter((_, i) => i !== indice),
    }));
  }

  function adicionarGrupoPerto() {
    setDados((atual) => ({ ...atual, perto: [...atual.perto, criarGrupoPertoVazio()] }));
  }

  async function salvar() {
    setSalvando(true);
    setMensagem(null);

    try {
      const resposta = await fetch("/api/admin/guias-hospede/salvar", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ codigo, dados }),
      });

      const corpo = (await resposta.json()) as {
        success: boolean;
        message?: string;
      };

      if (!resposta.ok || !corpo.success) {
        throw new Error(corpo.message ?? "Não foi possível salvar o guia.");
      }

      setMensagem({ tipo: "sucesso", texto: "Guia salvo." });
      router.refresh();
    } catch (error) {
      setMensagem({
        tipo: "erro",
        texto:
          error instanceof Error
            ? error.message
            : "Não foi possível salvar o guia.",
      });
    } finally {
      setSalvando(false);
    }
  }

  function copiarLink() {
    const url = `https://alugacasabuzios.com.br/hospedar/${codigo}`;

    navigator.clipboard
      .writeText(url)
      .then(() =>
        setMensagem({ tipo: "sucesso", texto: "Link copiado." })
      )
      .catch(() =>
        setMensagem({ tipo: "erro", texto: "Não foi possível copiar o link." })
      );
  }

  async function baixarQrCode() {
    const QRCode = (await import("qrcode")).default;
    const url = `https://alugacasabuzios.com.br/hospedar/${codigo}`;

    const dataUrl = await QRCode.toDataURL(url, { width: 512, margin: 1 });

    const link = document.createElement("a");
    link.href = dataUrl;
    link.download = `qr-${codigo}.png`;
    link.click();
  }

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-slate-200 bg-slate-50 p-4">
        <button
          type="button"
          onClick={salvar}
          disabled={salvando}
          className="inline-flex h-11 items-center justify-center rounded-xl bg-green-700 px-6 font-bold text-white transition hover:bg-green-800 disabled:cursor-wait disabled:bg-slate-400"
        >
          {salvando ? "Salvando..." : "Salvar"}
        </button>

        <a
          href={`/hospedar/${codigo}`}
          target="_blank"
          rel="noopener noreferrer"
          className={botaoSecundarioClassName}
        >
          Ver guia
        </a>

        <button type="button" onClick={copiarLink} className={botaoSecundarioClassName}>
          Copiar link
        </button>

        <button type="button" onClick={baixarQrCode} className={botaoSecundarioClassName}>
          Baixar QR code
        </button>

        {camposAPreencher > 0 && (
          <span className="rounded-full bg-amber-100 px-3 py-1 text-xs font-bold text-amber-800">
            {camposAPreencher}{" "}
            {camposAPreencher === 1 ? "campo a preencher" : "campos a preencher"}
          </span>
        )}

        {mensagem && (
          <p
            role={mensagem.tipo === "erro" ? "alert" : "status"}
            className={`text-sm font-semibold ${
              mensagem.tipo === "erro" ? "text-red-700" : "text-green-800"
            }`}
          >
            {mensagem.texto}
          </p>
        )}
      </div>

      <section className="rounded-2xl border border-slate-200 bg-white p-5">
        <h2 className="mb-4 text-xl font-bold text-slate-900">Dados da casa</h2>

        <div className="grid gap-5 sm:grid-cols-2">
          <CampoMultilingua
            rotulo="Nome"
            valor={dados.casa.nome}
            onChange={(nome) => atualizarCasa({ nome })}
          />

          <CampoMultilingua
            rotulo="Frase de destaque"
            valor={dados.casa.lema}
            onChange={(lema) => atualizarCasa({ lema })}
          />

          <div>
            <label className={labelClassName}>Wi-Fi: rede</label>
            <input
              value={dados.casa.wifiRede ?? ""}
              onChange={(event) =>
                atualizarCasa({ wifiRede: vazioParaNulo(event.target.value) })
              }
              className={inputClassName}
            />
          </div>

          <div>
            <label className={labelClassName}>Wi-Fi: senha</label>
            <input
              value={dados.casa.wifiSenha ?? ""}
              onChange={(event) =>
                atualizarCasa({ wifiSenha: vazioParaNulo(event.target.value) })
              }
              className={inputClassName}
            />
          </div>

          <div>
            <label className={labelClassName}>Check-in</label>
            <input
              type="time"
              value={dados.casa.checkin}
              onChange={(event) => atualizarCasa({ checkin: event.target.value })}
              className={inputClassName}
            />
          </div>

          <div>
            <label className={labelClassName}>Check-out</label>
            <input
              type="time"
              value={dados.casa.checkout}
              onChange={(event) => atualizarCasa({ checkout: event.target.value })}
              className={inputClassName}
            />
          </div>

          <CampoMultilingua
            rotulo="Nota do check-in (ex.: entrada autônoma)"
            valor={dados.casa.inNota}
            onChange={(inNota) => atualizarCasa({ inNota })}
          />

          <CampoMultilingua
            rotulo="Nota do check-out (ex.: até as 11h)"
            valor={dados.casa.outNota}
            onChange={(outNota) => atualizarCasa({ outNota })}
          />

          <div>
            <label className={labelClassName}>WhatsApp</label>
            <input
              value={dados.casa.whatsapp ?? ""}
              onChange={(event) =>
                atualizarCasa({ whatsapp: vazioParaNulo(event.target.value) })
              }
              placeholder="+55 24 99999-9999"
              className={inputClassName}
            />
          </div>

          <div>
            <label className={labelClassName}>Equipe</label>
            <input
              value={dados.casa.equipe}
              onChange={(event) => atualizarCasa({ equipe: event.target.value })}
              className={inputClassName}
            />
          </div>

          <CampoMultilingua
            rotulo="Horário de atendimento"
            valor={dados.casa.horarioAtendimento}
            onChange={(horarioAtendimento) =>
              atualizarCasa({ horarioAtendimento })
            }
          />

          <div>
            <label className={labelClassName}>Referência (cidade/estado)</label>
            <input
              value={dados.casa.referencia}
              onChange={(event) => atualizarCasa({ referencia: event.target.value })}
              className={inputClassName}
            />
          </div>

          <div className="sm:col-span-2">
            <label className={labelClassName}>Endereço</label>
            <input
              value={dados.casa.endereco}
              onChange={(event) => atualizarCasa({ endereco: event.target.value })}
              className={inputClassName}
            />
          </div>
        </div>
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-5">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-xl font-bold text-slate-900">Temas</h2>

          <button type="button" onClick={adicionarTema} className={botaoSecundarioClassName}>
            + Adicionar tema
          </button>
        </div>

        <div className="space-y-4">
          {dados.temas.map((tema, indice) => (
            <TemaEditor
              key={tema.id + indice}
              tema={tema}
              onChange={(novoTema) => atualizarTema(indice, novoTema)}
              onMoverCima={() => moverTema(indice, -1)}
              onMoverBaixo={() => moverTema(indice, 1)}
              onRemover={() => removerTema(indice)}
              podeSubir={indice > 0}
              podeDescer={indice < dados.temas.length - 1}
            />
          ))}
        </div>
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-5">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-xl font-bold text-slate-900">Por perto</h2>

          <button
            type="button"
            onClick={adicionarGrupoPerto}
            className={botaoSecundarioClassName}
          >
            + Adicionar grupo
          </button>
        </div>

        <div className="space-y-4">
          {dados.perto.map((grupo, indice) => (
            <GrupoPertoEditor
              key={indice}
              grupo={grupo}
              onChange={(novoGrupo) => atualizarGrupoPerto(indice, novoGrupo)}
              onMoverCima={() => moverGrupoPerto(indice, -1)}
              onMoverBaixo={() => moverGrupoPerto(indice, 1)}
              onRemover={() => removerGrupoPerto(indice)}
              podeSubir={indice > 0}
              podeDescer={indice < dados.perto.length - 1}
            />
          ))}
        </div>
      </section>
    </div>
  );
}

function TemaEditor({
  tema,
  onChange,
  onMoverCima,
  onMoverBaixo,
  onRemover,
  podeSubir,
  podeDescer,
}: {
  tema: Tema;
  onChange: (tema: Tema) => void;
  onMoverCima: () => void;
  onMoverBaixo: () => void;
  onRemover: () => void;
  podeSubir: boolean;
  podeDescer: boolean;
}) {
  function atualizarItem(indice: number, item: ItemTema) {
    onChange({ ...tema, b: tema.b.map((atual, i) => (i === indice ? item : atual)) });
  }

  function moverItem(indice: number, direcao: -1 | 1) {
    onChange({ ...tema, b: mover(tema.b, indice, direcao) });
  }

  function removerItem(indice: number) {
    onChange({ ...tema, b: tema.b.filter((_, i) => i !== indice) });
  }

  function adicionarItem() {
    onChange({ ...tema, b: [...tema.b, criarItemTemaVazio()] });
  }

  return (
    <div className="rounded-xl border border-slate-200 p-4">
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <input
          value={tema.id}
          onChange={(event) => onChange({ ...tema, id: event.target.value })}
          placeholder="id (ex.: chegada)"
          className={`${inputClassName} w-40`}
        />

        <select
          value={tema.tab}
          onChange={(event) =>
            onChange({ ...tema, tab: event.target.value as Tema["tab"] })
          }
          className={`${inputClassName} w-32`}
        >
          <option value="estadia">Estadia</option>
          <option value="casa">A casa</option>
        </select>

        <div className="w-32">
          <SeletorIcone valor={tema.i} onChange={(i) => onChange({ ...tema, i })} />
        </div>

        <div className="ml-auto flex gap-1">
          <button
            type="button"
            onClick={onMoverCima}
            disabled={!podeSubir}
            className={botaoSecundarioClassName}
          >
            ↑
          </button>

          <button
            type="button"
            onClick={onMoverBaixo}
            disabled={!podeDescer}
            className={botaoSecundarioClassName}
          >
            ↓
          </button>

          <button
            type="button"
            onClick={onRemover}
            className="inline-flex h-9 items-center justify-center rounded-lg border border-red-300 px-3 text-sm font-semibold text-red-700 transition hover:bg-red-50"
          >
            Remover tema
          </button>
        </div>
      </div>

      <CampoMultilingua
        rotulo="Título do tema"
        valor={tema.t}
        onChange={(t) => onChange({ ...tema, t })}
      />

      <div className="mt-3 space-y-3">
        {tema.b.map((item, indice) => (
          <ItemTemaEditor
            key={indice}
            item={item}
            onChange={(novoItem) => atualizarItem(indice, novoItem)}
            onMoverCima={() => moverItem(indice, -1)}
            onMoverBaixo={() => moverItem(indice, 1)}
            onRemover={() => removerItem(indice)}
            podeSubir={indice > 0}
            podeDescer={indice < tema.b.length - 1}
          />
        ))}

        <button type="button" onClick={adicionarItem} className={botaoSecundarioClassName}>
          + Adicionar item
        </button>
      </div>
    </div>
  );
}

function ItemTemaEditor({
  item,
  onChange,
  onMoverCima,
  onMoverBaixo,
  onRemover,
  podeSubir,
  podeDescer,
}: {
  item: ItemTema;
  onChange: (item: ItemTema) => void;
  onMoverCima: () => void;
  onMoverBaixo: () => void;
  onRemover: () => void;
  podeSubir: boolean;
  podeDescer: boolean;
}) {
  const ehEndereco = "addr" in item;

  return (
    <div className="rounded-lg bg-slate-50 p-3">
      <div className="mb-2 flex items-center gap-2">
        <label className="flex items-center gap-2 text-sm font-semibold text-slate-700">
          <input
            type="checkbox"
            checked={ehEndereco}
            onChange={(event) =>
              onChange(
                event.target.checked
                  ? { addr: true }
                  : criarItemTemaVazio()
              )
            }
          />
          Este item mostra o endereço da casa
        </label>

        <div className="ml-auto flex gap-1">
          <button
            type="button"
            onClick={onMoverCima}
            disabled={!podeSubir}
            className={botaoSecundarioClassName}
          >
            ↑
          </button>

          <button
            type="button"
            onClick={onMoverBaixo}
            disabled={!podeDescer}
            className={botaoSecundarioClassName}
          >
            ↓
          </button>

          <button
            type="button"
            onClick={onRemover}
            className="inline-flex h-9 items-center justify-center rounded-lg border border-red-300 px-3 text-sm font-semibold text-red-700 transition hover:bg-red-50"
          >
            Remover
          </button>
        </div>
      </div>

      {!ehEndereco && "pt" in item && (
        <>
          <CampoMultilingua
            rotulo="Texto"
            valor={{ pt: item.pt, es: item.es, en: item.en }}
            onChange={(texto) => onChange({ ...item, ...texto })}
          />

          <label className="mt-2 flex items-center gap-2 text-sm font-semibold text-amber-800">
            <input
              type="checkbox"
              checked={Boolean(item.blank)}
              onChange={(event) =>
                onChange({ ...item, blank: event.target.checked })
              }
            />
            Marcar como &quot;a preencher&quot; (aparece em amarelo no guia)
          </label>
        </>
      )}
    </div>
  );
}

function GrupoPertoEditor({
  grupo,
  onChange,
  onMoverCima,
  onMoverBaixo,
  onRemover,
  podeSubir,
  podeDescer,
}: {
  grupo: GrupoPerto;
  onChange: (grupo: GrupoPerto) => void;
  onMoverCima: () => void;
  onMoverBaixo: () => void;
  onRemover: () => void;
  podeSubir: boolean;
  podeDescer: boolean;
}) {
  const itensEditaveis = grupo.items.map(itemPertoParaEditavel);

  function atualizarItens(novosItens: ItemPertoEditavel[]) {
    onChange({ ...grupo, items: novosItens.map(editavelParaItemPerto) });
  }

  function atualizarItem(indice: number, item: ItemPertoEditavel) {
    atualizarItens(itensEditaveis.map((atual, i) => (i === indice ? item : atual)));
  }

  function moverItem(indice: number, direcao: -1 | 1) {
    atualizarItens(mover(itensEditaveis, indice, direcao));
  }

  function removerItem(indice: number) {
    atualizarItens(itensEditaveis.filter((_, i) => i !== indice));
  }

  function adicionarItem() {
    atualizarItens([
      ...itensEditaveis,
      { nome: textoVazio(), distancia: "", busca: null },
    ]);
  }

  return (
    <div className="rounded-xl border border-slate-200 p-4">
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <div className="w-32">
          <SeletorIcone valor={grupo.i} onChange={(i) => onChange({ ...grupo, i })} />
        </div>

        <div className="min-w-[220px] flex-1">
          <CampoMultilingua
            rotulo="Categoria (ex.: Praias)"
            valor={grupo.cat}
            onChange={(cat) => onChange({ ...grupo, cat })}
          />
        </div>

        <div className="flex gap-1">
          <button
            type="button"
            onClick={onMoverCima}
            disabled={!podeSubir}
            className={botaoSecundarioClassName}
          >
            ↑
          </button>

          <button
            type="button"
            onClick={onMoverBaixo}
            disabled={!podeDescer}
            className={botaoSecundarioClassName}
          >
            ↓
          </button>

          <button
            type="button"
            onClick={onRemover}
            className="inline-flex h-9 items-center justify-center rounded-lg border border-red-300 px-3 text-sm font-semibold text-red-700 transition hover:bg-red-50"
          >
            Remover grupo
          </button>
        </div>
      </div>

      <div className="space-y-3">
        {itensEditaveis.map((item, indice) => (
          <div key={indice} className="rounded-lg bg-slate-50 p-3">
            <div className="grid gap-3 sm:grid-cols-[2fr_1fr_auto]">
              <CampoMultilingua
                rotulo="Nome do lugar"
                valor={item.nome}
                onChange={(nome) => atualizarItem(indice, { ...item, nome })}
              />

              <div>
                <label className={labelClassName}>Distância</label>
                <input
                  value={item.distancia}
                  onChange={(event) =>
                    atualizarItem(indice, { ...item, distancia: event.target.value })
                  }
                  placeholder="Ex.: 1,4 km"
                  className={inputClassName}
                />
              </div>

              <div className="flex items-end gap-1">
                <button
                  type="button"
                  onClick={() => moverItem(indice, -1)}
                  disabled={indice === 0}
                  className={botaoSecundarioClassName}
                >
                  ↑
                </button>

                <button
                  type="button"
                  onClick={() => moverItem(indice, 1)}
                  disabled={indice === itensEditaveis.length - 1}
                  className={botaoSecundarioClassName}
                >
                  ↓
                </button>

                <button
                  type="button"
                  onClick={() => removerItem(indice)}
                  className="inline-flex h-9 items-center justify-center rounded-lg border border-red-300 px-3 text-sm font-semibold text-red-700 transition hover:bg-red-50"
                >
                  Remover
                </button>
              </div>
            </div>
          </div>
        ))}

        <button type="button" onClick={adicionarItem} className={botaoSecundarioClassName}>
          + Adicionar lugar
        </button>
      </div>
    </div>
  );
}
