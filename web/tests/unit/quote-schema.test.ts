import { describe, expect, it } from "vitest";
import { isPhotoPathForDraft, parseContact, parseQuotePayload, validateField, MESSAGES } from "../../src/lib/shared/quote-schema";
import { DRAFT, validBody } from "./helpers";

describe("parseContact – rozpoznání telefonu a e-mailu", () => {
  it.each([
    ["603 123 456", "+420 603 123 456"],
    ["603123456", "+420 603 123 456"],
    ["+420 603 123 456", "+420 603 123 456"],
    ["00420603123456", "+420 603 123 456"],
    ["+421 905 123 456", "+421 905 123 456"],
    ["0905 123 456", "+421 905 123 456"],
    ["(603) 123-456", "+420 603 123 456"],
  ])("telefon %s", (raw, value) => {
    expect(parseContact(raw)).toEqual({ kind: "phone", value });
  });

  it("e-mail se normalizuje na malá písmena", () => {
    expect(parseContact("  Jana.Novakova@Example.CZ ")).toEqual({ kind: "email", value: "jana.novakova@example.cz" });
  });

  it.each(["", "abc", "12345", "+49 30 1234567", "jana@", "jana@example", "603 123 45", "1234567890123"])("neplatné: %s", (raw) => {
    expect(parseContact(raw)).toBeNull();
  });
});

describe("parseQuotePayload", () => {
  it("platná poptávka projde a doplní contact_kind", () => {
    const r = parseQuotePayload(validBody({ kontakt: "603 123 456" }));
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.data.contact).toEqual({ kind: "phone", value: "+420 603 123 456" });
      expect(r.data.adresa).toBe("Legionářská 12, Dvůr Králové nad Labem");
    }
  });

  it("typ je nepovinný (prázdný řetězec = neuvedeno)", () => {
    const r = parseQuotePayload(validBody({ typ: "" }));
    expect(r.ok).toBe(true);
  });

  it("chybějící povinná pole vrátí české hlášky shodné s formulářem", () => {
    const r = parseQuotePayload({ draftId: DRAFT, adresa: " ", jmeno: "", kontakt: "", souhlas: false });
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.errors.adresa).toBe("Napište prosím, kde to je – stačí obec.");
      expect(r.errors.jmeno).toBe("Jak Vás máme oslovit?");
      expect(r.errors.kontakt).toBe("Bez kontaktu Vám cenu nepošleme.");
      expect(r.errors.souhlas).toBe("Bez souhlasu Vám cenu poslat nemůžeme.");
    }
  });

  it("délkové limity a neplatný typ", () => {
    const r = parseQuotePayload(validBody({
      adresa: "a".repeat(201), jmeno: "b".repeat(121), patro: "c".repeat(121), poznamka: "d".repeat(3001), typ: "garaz", kontakt: "neco",
    }));
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(Object.keys(r.errors).sort()).toEqual(["adresa", "jmeno", "kontakt", "patro", "poznamka", "typ"]);
      expect(r.errors.kontakt).toBe(MESSAGES.kontaktInvalid);
    }
  });

  it("víc než 15 fotek je chyba u pole fotky", () => {
    const photos = Array.from({ length: 16 }, (_, i) => ({ pathname: `poptavky/${DRAFT}/x${i}`, size: 10 }));
    const r = parseQuotePayload(validBody({ photos }));
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors.fotky).toBe(MESSAGES.fotkyTooMany);
  });

  it("fotka nad 10 MB neprojde", () => {
    const r = parseQuotePayload(validBody({ photos: [{ pathname: "x", size: 10 * 1024 * 1024 + 1 }] }));
    expect(r.ok).toBe(false);
  });

  it("neplatné draftId", () => {
    const r = parseQuotePayload(validBody({ draftId: "nic" }));
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors.draftId).toBe(MESSAGES.draft);
  });
});

describe("validateField (klient)", () => {
  it("vrací hlášku nebo null", () => {
    expect(validateField("adresa", "")).toBe(MESSAGES.adresaRequired);
    expect(validateField("adresa", "Trutnov")).toBeNull();
    expect(validateField("souhlas", false)).toBe(MESSAGES.souhlas);
    expect(validateField("souhlas", true)).toBeNull();
    expect(validateField("patro", "")).toBeNull();
  });
});

describe("isPhotoPathForDraft", () => {
  it("přijme jen cestu pod poptavky/<draftId>/", () => {
    expect(isPhotoPathForDraft(`poptavky/${DRAFT}/abcdef12-3456.jpg`, DRAFT)).toBe(true);
    expect(isPhotoPathForDraft(`poptavky/${DRAFT}/../x/abcdef12.jpg`, DRAFT)).toBe(false);
    expect(isPhotoPathForDraft(`poptavky/00000000-0000-4000-8000-000000000000/abcdef12.jpg`, DRAFT)).toBe(false);
    expect(isPhotoPathForDraft(`poptavky/${DRAFT}/abcdef12.exe`, DRAFT)).toBe(false);
  });
});
