import { SHEET_HEADER, SHEET_ROW, SHEET_ROWS, type Sheet } from './model';

export const ATLAS_COLS = 6;

export interface Atlas {
  canvas: HTMLCanvasElement;
  cols: number;
  rows: number;
}

const PAPER = '#ebe6db';
const INK = '#1a1a17';
const GRAPHITE = '#7a776e';
const RULE = 'rgba(26, 26, 23, 0.12)';
const STRING = '#7b4f2b';

const KEYWORDS =
  /\b(namespace|use|final|class|interface|trait|public|private|protected|function|return|implements|extends|new|array|string|void|object|type|query|fragment|extend|schema|input|enum|export|const|import|from|gql)\b/g;

function tokenize(line: string): Array<{ text: string; color: string; weight: number }> {
  const out: Array<{ text: string; color: string; weight: number }> = [];
  const pattern = /("[^"]*"|'[^']*'|<\/?[\w:.-]+|\/\/.*$|#.*$)/g;
  let last = 0;
  for (const match of line.matchAll(pattern)) {
    const index = match.index ?? 0;
    if (index > last) out.push(...words(line.slice(last, index)));
    const text = match[0];
    const comment = text.startsWith('//') || text.startsWith('#');
    out.push({
      text,
      color: comment ? GRAPHITE : text.startsWith('<') ? INK : STRING,
      weight: text.startsWith('<') ? 600 : 400,
    });
    last = index + text.length;
  }
  if (last < line.length) out.push(...words(line.slice(last)));
  return out;
}

function words(text: string): Array<{ text: string; color: string; weight: number }> {
  const out: Array<{ text: string; color: string; weight: number }> = [];
  let last = 0;
  for (const match of text.matchAll(KEYWORDS)) {
    const index = match.index ?? 0;
    if (index > last) out.push({ text: text.slice(last, index), color: INK, weight: 400 });
    out.push({ text: match[0], color: INK, weight: 650 });
    last = index + match[0].length;
  }
  if (last < text.length) out.push({ text: text.slice(last), color: INK, weight: 400 });
  return out;
}

/**
 * Draws every source file on its own cell. The cell keeps the sheet aspect ratio, and the code
 * rows follow the same header/row constants the shader and the 3D anchors use.
 */
export function drawAtlas(sheets: Sheet[], cellWidth: number): Atlas {
  const cols = ATLAS_COLS;
  const rows = Math.ceil(sheets.length / cols);
  const cellHeight = Math.round(cellWidth * 1.3);
  const canvas = document.createElement('canvas');
  canvas.width = cols * cellWidth;
  canvas.height = rows * cellHeight;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('2D canvas unavailable');

  const scale = cellWidth / 448;
  const rowHeight = SHEET_ROW * cellHeight;
  const fontSize = Math.max(7, Math.round(12.5 * scale));
  const mono = '"Geist Mono Variable", ui-monospace, monospace';
  const gutter = 34 * scale;
  const left = 18 * scale;

  sheets.forEach((sheet, i) => {
    const x0 = (i % cols) * cellWidth;
    const y0 = Math.floor(i / cols) * cellHeight;
    ctx.save();
    ctx.beginPath();
    ctx.rect(x0, y0, cellWidth, cellHeight);
    ctx.clip();

    ctx.fillStyle = PAPER;
    ctx.fillRect(x0, y0, cellWidth, cellHeight);

    const header = SHEET_HEADER * cellHeight;
    ctx.fillStyle = GRAPHITE;
    ctx.font = `500 ${Math.round(10 * scale)}px ${mono}`;
    ctx.textBaseline = 'alphabetic';
    ctx.fillText(sheet.folder.toUpperCase(), x0 + left, y0 + header * 0.42);
    ctx.fillStyle = INK;
    ctx.font = `650 ${Math.round(16 * scale)}px ${mono}`;
    ctx.fillText(sheet.name, x0 + left, y0 + header * 0.8);
    ctx.fillStyle = RULE;
    ctx.fillRect(x0 + left, y0 + header - 1, cellWidth - left * 2, Math.max(1, scale));

    const maxChars = Math.floor((cellWidth - left - gutter - 10 * scale) / (fontSize * 0.6));
    sheet.lines.slice(0, SHEET_ROWS).forEach((raw, row) => {
      const baseline = y0 + header + (row + 0.72) * rowHeight;
      ctx.fillStyle = GRAPHITE;
      ctx.font = `400 ${Math.round(fontSize * 0.86)}px ${mono}`;
      ctx.textAlign = 'right';
      ctx.fillText(String(row + 1), x0 + left + gutter - 10 * scale, baseline);
      ctx.textAlign = 'left';
      const line = raw.length > maxChars ? `${raw.slice(0, maxChars - 1)}…` : raw;
      let cursor = x0 + left + gutter;
      for (const token of tokenize(line)) {
        ctx.font = `${token.weight} ${fontSize}px ${mono}`;
        ctx.fillStyle = token.color;
        ctx.fillText(token.text, cursor, baseline);
        cursor += ctx.measureText(token.text).width;
      }
    });

    // Paper edge: a hairline frame keeps sheets distinct when they overlap in the ream.
    ctx.strokeStyle = 'rgba(26,26,23,0.18)';
    ctx.lineWidth = Math.max(1, 1.2 * scale);
    ctx.strokeRect(x0 + 0.5, y0 + 0.5, cellWidth - 1, cellHeight - 1);
    ctx.restore();
  });

  return { canvas, cols, rows };
}
