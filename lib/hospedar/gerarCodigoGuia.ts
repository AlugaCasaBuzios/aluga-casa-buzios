import { randomBytes } from "crypto";

const ALFABETO = "abcdefghijklmnopqrstuvwxyz0123456789";

export function gerarSufixoAleatorio(tamanho = 6): string {
  const bytes = randomBytes(tamanho);
  let resultado = "";

  for (let indice = 0; indice < tamanho; indice += 1) {
    resultado += ALFABETO[bytes[indice] % ALFABETO.length];
  }

  return resultado;
}

export function slugificarNomeCasa(nome: string): string {
  return nome
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export function gerarCodigoGuia(nomeCasa: string): string {
  const slug = slugificarNomeCasa(nomeCasa) || "casa";

  return `${slug}-${gerarSufixoAleatorio()}`;
}
