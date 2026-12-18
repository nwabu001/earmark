import { describe, expect, it } from "vitest";
import { formatAmount, parseAmount, periodLabel, shortAddress, toInputAmount, tryParseAmount } from "./format";

describe("parseAmount", () => {
  it("parses whole and decimal amounts into 7-decimal units", () => {
    expect(parseAmount("25")).toBe(250_000_000n);
    expect(parseAmount("25.5")).toBe(255_000_000n);
    expect(parseAmount("1,250.0000001")).toBe(12_500_000_001n);
    expect(parseAmount(".5")).toBe(5_000_000n);
  });
  it("rejects bad input", () => {
    expect(() => parseAmount("abc")).toThrow();
    expect(() => parseAmount("-1")).toThrow();
    expect(() => parseAmount("1.12345678")).toThrow();
    expect(tryParseAmount("")).toBeNull();
  });
});

describe("formatAmount", () => {
  it("shows two decimals by default and more when needed", () => {
    expect(formatAmount(250_000_000n)).toBe("25.00");
    expect(formatAmount(12_500_000_001n)).toBe("1,250.0000001");
    expect(formatAmount(0n)).toBe("0.00");
    expect(formatAmount(-15_000_000n)).toBe("-1.50");
  });
  it("round-trips through the input format", () => {
    const v = parseAmount("1234.56");
    expect(toInputAmount(v)).toBe("1234.56");
    expect(parseAmount(toInputAmount(v))).toBe(v);
  });
});

describe("helpers", () => {
  it("shortens addresses", () => {
    expect(shortAddress("GABCDEFGHIJKLMNOPQRSTUVWXYZ")).toBe("GABC…WXYZ");
  });
  it("labels periods", () => {
    expect(periodLabel(30 * 86400)).toBe("Monthly");
    expect(periodLabel(10 * 86400)).toBe("Every 10 days");
  });
});
