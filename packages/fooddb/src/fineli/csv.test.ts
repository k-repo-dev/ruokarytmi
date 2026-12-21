import { describe, expect, test } from "vitest";
import { decodeFineli, parseFineliCsv, parseFineliNumber, parseRelease } from "./csv";

describe("decodeFineli", () => {
  test("decodes Windows-1252 bytes: Ä (0xC4), ö (0xF6), € (0x80)", () => {
    expect(decodeFineli(new Uint8Array([0x48, 0xc4, 0xf6, 0x80]))).toBe("HÄö€");
  });
});

describe("parseFineliCsv", () => {
  test("splits on CRLF and ; with the header as keys, keeping empty values", () => {
    expect(parseFineliCsv("FOODID;EUFDNAME;BESTLOC\r\n1;ENERC;1698,30\r\n343;SUGOH;\r\n")).toEqual([
      { FOODID: "1", EUFDNAME: "ENERC", BESTLOC: "1698,30" },
      { FOODID: "343", EUFDNAME: "SUGOH", BESTLOC: "" },
    ]);
  });

  test("throws on a row with the wrong column count", () => {
    expect(() => parseFineliCsv("A;B\r\n1;2;3\r\n")).toThrow("row 2: 3 columns, expected 2");
  });
});

describe("parseFineliNumber", () => {
  test.each([
    ["1698,30", 1698.3],
    ["0", 0],
    ["99,900", 99.9],
    ["", null],
  ])("%j → %s", (text, expected) => {
    expect(parseFineliNumber(text)).toBe(expected);
  });

  test("throws on text that is not a number", () => {
    expect(() => parseFineliNumber("abc")).toThrow("not a number: abc");
  });
});

describe("parseRelease", () => {
  test("reads the release from descript.txt", () => {
    expect(parseRelease("Fineli\r\n\r\nVersio. Version. Release. 20.0\r\n")).toBe("20.0");
  });
});
