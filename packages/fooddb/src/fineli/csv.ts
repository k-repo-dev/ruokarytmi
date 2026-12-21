/** Decodes a Fineli file: Windows-1252 (the WHATWG "latin1" label maps to it). */
export function decodeFineli(bytes: Uint8Array): string {
  return new TextDecoder("latin1").decode(bytes);
}

/**
 * Parses a Fineli CSV: CRLF line ends, `;` separators, no quoting, header row first.
 * Throws if a row's column count differs from the header's.
 */
export function parseFineliCsv(text: string): Record<string, string>[] {
  const lines = text.split("\r\n");
  if (lines.at(-1) === "") lines.pop();
  const [headerLine, ...rows] = lines;
  if (headerLine === undefined) throw new Error("empty CSV");
  const header = headerLine.split(";");
  return rows.map((line, i) => {
    const cells = line.split(";");
    if (cells.length !== header.length) {
      throw new Error(
        `row ${String(i + 2)}: ${String(cells.length)} columns, expected ${String(header.length)}`,
      );
    }
    return Object.fromEntries(header.map((h, j) => [h, cells[j] ?? ""]));
  });
}

/** Parses a decimal-comma number ("1698,30" → 1698.3); an empty value → null. */
export function parseFineliNumber(text: string): number | null {
  if (text === "") return null;
  const value = Number(text.replace(",", "."));
  if (!Number.isFinite(value)) throw new Error(`not a number: ${text}`);
  return value;
}

/** Reads the release number from descript.txt ("Versio. Version. Release. 20.0"). */
export function parseRelease(descript: string): string {
  const match = /Release\.\s*(\d+(?:\.\d+)*)/.exec(descript);
  if (!match?.[1]) throw new Error("release not found in descript.txt");
  return match[1];
}
