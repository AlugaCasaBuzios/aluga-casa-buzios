import { describe, expect, test } from "vitest";

import {
  gerarCodigoGuia,
  gerarSufixoAleatorio,
  slugificarNomeCasa,
} from "@/lib/hospedar/gerarCodigoGuia";

describe("slugificarNomeCasa", () => {
  test("remove acentos, baixa caixa e troca espaços por hífen", () => {
    expect(slugificarNomeCasa("Casa Doce Mar")).toBe("casa-doce-mar");
    expect(slugificarNomeCasa("Aretê  Canal")).toBe("arete-canal");
  });

  test("remove hífens nas pontas", () => {
    expect(slugificarNomeCasa("  -Casa-  ")).toBe("casa");
  });
});

describe("gerarSufixoAleatorio", () => {
  test("gera 6 caracteres minúsculos/numéricos por padrão", () => {
    const sufixo = gerarSufixoAleatorio();

    expect(sufixo).toHaveLength(6);
    expect(sufixo).toMatch(/^[a-z0-9]+$/);
  });

  test("dois sufixos gerados em sequência não são iguais (extremamente improvável)", () => {
    const a = gerarSufixoAleatorio();
    const b = gerarSufixoAleatorio();

    expect(a).not.toBe(b);
  });
});

describe("gerarCodigoGuia", () => {
  test("combina o slug do nome com um sufixo de 6 caracteres", () => {
    const codigo = gerarCodigoGuia("Casa Doce Mar");

    expect(codigo).toMatch(/^casa-doce-mar-[a-z0-9]{6}$/);
  });

  test("usa 'casa' como slug padrão quando o nome não produz nenhum caractere válido", () => {
    const codigo = gerarCodigoGuia("@@@");

    expect(codigo).toMatch(/^casa-[a-z0-9]{6}$/);
  });
});
