const FORMULA_PREFIXES = ['=', '+', '-', '@', '\t', '\r'];

/**
 * Mencegah CSV Formula Injection saat mengekspor data ke Excel/Spreadsheet.
 */
export function sanitizeCsvCell(value: string | number | null | undefined): string {
  if (value === null || value === undefined) {
    return '""';
  }

  const raw = String(value);
  const needsPrefix = FORMULA_PREFIXES.some((prefix) => raw.startsWith(prefix));
  const safeValue = needsPrefix ? `'${raw}` : raw;
  const escaped = safeValue.replace(/"/g, '""');

  return `"${escaped}"`;
}
