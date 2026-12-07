import { z } from "zod";

/*
 * Formato do campo `dados` (jsonb) da tabela `guias_hospede`,
 * compatível com o JSON estático consumido hoje por
 * public/hospedar/guia.html (chaves casa/temas/perto).
 */

export const textoMultilinguaSchema = z.object({
  pt: z.string(),
  es: z.string().default(""),
  en: z.string().default(""),
});

export type TextoMultilingua = z.infer<typeof textoMultilinguaSchema>;

const nomeOuTextoSchema = z.union([
  z.string(),
  textoMultilinguaSchema,
]);

const itemTemaSchema = z.union([
  z.object({
    addr: z.literal(true),
  }),
  z.object({
    pt: z.string(),
    es: z.string().default(""),
    en: z.string().default(""),
    blank: z.boolean().optional(),
  }),
]);

export type ItemTema = z.infer<typeof itemTemaSchema>;

export const temaSchema = z.object({
  id: z
    .string()
    .trim()
    .min(1, "Informe um identificador para o tema.")
    .regex(
      /^[a-z0-9]+(?:-[a-z0-9]+)*$/,
      "Use apenas letras minúsculas, números e hífen."
    ),
  tab: z.enum(["estadia", "casa"]),
  i: z.string().trim().min(1, "Escolha um ícone para o tema."),
  t: textoMultilinguaSchema,
  b: z.array(itemTemaSchema).min(1, "Adicione pelo menos um item."),
});

export type Tema = z.infer<typeof temaSchema>;

const itemPertoSchema = z.union([
  z.tuple([nomeOuTextoSchema, z.string()]),
  z.tuple([nomeOuTextoSchema, z.string(), nomeOuTextoSchema]),
]);

export type ItemPerto = z.infer<typeof itemPertoSchema>;

export const grupoPertoSchema = z.object({
  cat: textoMultilinguaSchema,
  i: z.string().trim().min(1, "Escolha um ícone para o grupo."),
  items: z.array(itemPertoSchema),
});

export type GrupoPerto = z.infer<typeof grupoPertoSchema>;

export const casaSchema = z.object({
  nome: textoMultilinguaSchema,
  lema: textoMultilinguaSchema,
  wifiRede: z.string().trim().nullable().default(null),
  wifiSenha: z.string().trim().nullable().default(null),
  checkin: z
    .string()
    .trim()
    .regex(/^\d{2}:\d{2}$/, "Use o formato HH:MM."),
  checkout: z
    .string()
    .trim()
    .regex(/^\d{2}:\d{2}$/, "Use o formato HH:MM."),
  inNota: textoMultilinguaSchema,
  outNota: textoMultilinguaSchema,
  whatsapp: z.string().trim().nullable().default(null),
  equipe: z.string().trim().min(1, "Informe o nome da equipe."),
  horarioAtendimento: textoMultilinguaSchema,
  referencia: z.string().trim().min(1, "Informe a referência (cidade/estado)."),
  endereco: z.string().trim().min(1, "Informe o endereço."),
});

export type Casa = z.infer<typeof casaSchema>;

export const guiaDadosSchema = z.object({
  casa: casaSchema,
  temas: z.array(temaSchema),
  perto: z.array(grupoPertoSchema),
});

export type GuiaDados = z.infer<typeof guiaDadosSchema>;

export function validarGuiaDados(
  valor: unknown
):
  | { sucesso: true; dados: GuiaDados }
  | { sucesso: false; erro: string } {
  const resultado = guiaDadosSchema.safeParse(valor);

  if (!resultado.success) {
    const primeiroErro = resultado.error.issues[0];

    const caminho = primeiroErro.path.join(".") || "dados";

    return {
      sucesso: false,
      erro: `${caminho}: ${primeiroErro.message}`,
    };
  }

  return {
    sucesso: true,
    dados: resultado.data,
  };
}
