/** CSV export/parse helpers (RFC 4180) with spreadsheet formula-injection protection. */
import { ENERGY_LABELS, type Activity } from './types';

export function csvCell(value: string | number): string {
  let s = String(value);
  // Neutralise values a spreadsheet would execute as a formula.
  if (typeof value === 'string' && /^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  if (/[",\r\n]/.test(s)) s = `"${s.replace(/"/g, '""')}"`;
  return s;
}

export const ACTIVITY_CSV_HEADER = ['Date', 'Activity', 'Minutes', 'Energy', 'Energy Label', 'Notes'];

export function activitiesToCSV(list: readonly Activity[]): string {
  const rows = [ACTIVITY_CSV_HEADER.join(',')];
  for (const a of list) {
    rows.push(
      [a.date, a.activity, a.minutes, a.energy, ENERGY_LABELS[a.energy], a.notes].map((v) => csvCell(v)).join(','),
    );
  }
  return rows.join('\r\n') + '\r\n';
}

/** Parse CSV text into rows of cells. Handles quotes, escaped quotes, CRLF and a BOM. */
export function parseCSV(text: string): string[][] {
  const src = text.replace(/^\uFEFF/, '');
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let inQuotes = false;
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (inQuotes) {
      if (ch === '"') {
        if (src[i + 1] === '"') {
          cell += '"';
          i++;
        } else inQuotes = false;
      } else cell += ch;
      continue;
    }
    if (ch === '"') inQuotes = true;
    else if (ch === ',') {
      row.push(cell);
      cell = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && src[i + 1] === '\n') i++;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
    } else cell += ch;
  }
  if (cell !== '' || row.length > 0) {
    row.push(cell);
    rows.push(row);
  }
  return rows.filter((r) => r.some((c) => c.trim() !== ''));
}

export function csvFileName(today: string, suffix = 'activities'): string {
  return `fitstreak-${suffix}-${today}.csv`;
}
