// @vitest-environment happy-dom
import { StrKey } from "@stellar/stellar-sdk";
import { beforeEach, describe, expect, it } from "vitest";
import { deriveSecret, forgetEmail, readEmail, rememberEmail, validateCredentials } from "./credentials";

const KEY = "GAMFO5ECMCT5ABQSRAAALCPYWEWOZLO2PGUJGN6A7W6Z6ROXN6LNGMKW";

describe("la cuenta sale del correo y la contraseña", () => {
  it("el mismo correo y contraseña dan siempre la misma cuenta, en cualquier equipo", async () => {
    const a = await deriveSecret("ana@fundacion.org", "contraseña-larga");
    const b = await deriveSecret("ana@fundacion.org", "contraseña-larga");
    expect(a).toBe(b);
    expect(StrKey.isValidEd25519SecretSeed(a)).toBe(true);
  });

  it("no distingue mayúsculas ni espacios en el correo, pero sí en la contraseña", async () => {
    const base = await deriveSecret("ana@fundacion.org", "Contraseña-larga");
    expect(await deriveSecret("  ANA@Fundacion.org ", "Contraseña-larga")).toBe(base);
    expect(await deriveSecret("ana@fundacion.org", "contraseña-larga")).not.toBe(base);
  });

  it("otro correo u otra contraseña dan otra cuenta", async () => {
    const base = await deriveSecret("ana@fundacion.org", "contraseña-larga");
    expect(await deriveSecret("luis@fundacion.org", "contraseña-larga")).not.toBe(base);
    expect(await deriveSecret("ana@fundacion.org", "contraseña-larga2")).not.toBe(base);
  });
});

describe("revisar lo que escribió la persona", () => {
  it("acepta un correo y una contraseña razonables", () => {
    expect(validateCredentials("ana@fundacion.org", "12345678")).toBeNull();
  });

  it("pide un correo válido", () => {
    for (const bad of ["", "ana", "ana@", "ana@fundacion", "a b@c.co"]) expect(validateCredentials(bad, "12345678")).toContain("correo");
  });

  it("pide una contraseña de al menos 8 caracteres", () => {
    expect(validateCredentials("ana@fundacion.org", "1234567")).toContain("8 caracteres");
    expect(validateCredentials("ana@fundacion.org", "")).toContain("8 caracteres");
  });
});

describe("el correo con que entró esta cuenta", () => {
  beforeEach(() => localStorage.clear());

  it("se recuerda por cuenta y se puede olvidar", () => {
    expect(readEmail(KEY)).toBeNull();
    rememberEmail(KEY, "  Ana@Fundacion.org ");
    expect(readEmail(KEY)).toBe("ana@fundacion.org");
    forgetEmail(KEY);
    expect(readEmail(KEY)).toBeNull();
  });
});
