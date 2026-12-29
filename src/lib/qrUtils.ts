import QRCode from 'qrcode';
import type { Book } from '../types/library';

export const QR_PREFIX = 'FOLIO-BOOK:';

/**
 * Deterministic unique QR payload for every book based on its immutable Firestore ID.
 * Works for all existing and newly added books without requiring a database migration.
 */
export function getBookQrPayload(book: Pick<Book, 'id'>): string {
  return `${QR_PREFIX}${book.id}`;
}

/**
 * Generates a short human-readable accession checksum paired with the book ID
 * for quick visual cross-checking on printed shelf labels.
 */
export function getBookQrShortCode(book: Pick<Book, 'id'>): string {
  const input = getBookQrPayload(book);
  let hash = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const hex = (hash >>> 0).toString(16).toUpperCase().padStart(8, '0');
  return `FL-${hex.slice(0, 4)}-${hex.slice(4, 8)}`;
}

/**
 * Matches any scanned QR string (Folio payload, URL param, JSON, raw ID, or ISBN)
 * against the live catalog array.
 */
export function findBookFromQrPayload(rawInput: string, books: Book[]): Book | null {
  const raw = rawInput.trim();
  if (!raw || books.length === 0) return null;

  const upper = raw.toUpperCase();

  // 1. Exact Folio payload: FOLIO-BOOK:<id>
  if (upper.startsWith(QR_PREFIX)) {
    const id = raw.slice(QR_PREFIX.length).trim();
    const match = books.find((b) => b.id.toLowerCase() === id.toLowerCase());
    if (match) return match;
  }

  // 2. URL containing ?qr=<id> or ?book=<id>
  if (raw.includes('://') || raw.includes('?')) {
    try {
      const parsed = new URL(raw, window.location.origin);
      const paramId = parsed.searchParams.get('qr') || parsed.searchParams.get('book');
      if (paramId) {
        const match = books.find((b) => b.id.toLowerCase() === paramId.trim().toLowerCase());
        if (match) return match;
      }
    } catch {
      // Fall through to other matchers
    }
  }

  // 3. JSON payload {"id": "..."} or {"bookId": "..."}
  if (raw.startsWith('{') && raw.endsWith('}')) {
    try {
      const obj = JSON.parse(raw) as { id?: string; bookId?: string };
      const targetId = obj.bookId || obj.id;
      if (typeof targetId === 'string') {
        const match = books.find((b) => b.id.toLowerCase() === targetId.trim().toLowerCase());
        if (match) return match;
      }
    } catch {
      // Fall through
    }
  }

  // 4. Exact book ID match
  const byId = books.find((b) => b.id.toLowerCase() === raw.toLowerCase());
  if (byId) return byId;

  // 5. Match by short visual code (FL-XXXX-XXXX)
  if (/^FL-[A-F0-9]{4}-[A-F0-9]{4}$/i.test(raw)) {
    const byShort = books.find(
      (b) => getBookQrShortCode(b).toLowerCase() === raw.toLowerCase()
    );
    if (byShort) return byShort;
  }

  // 6. Fallback exact ISBN match (normalized without dashes/spaces)
  const normRaw = raw.replace(/[\s-]/g, '').toLowerCase();
  if (normRaw.length >= 4) {
    const byIsbn = books.find(
      (b) => b.isbn.replace(/[\s-]/g, '').toLowerCase() === normRaw
    );
    if (byIsbn) return byIsbn;
  }

  return null;
}

/**
 * Generates a high-contrast PNG data URL for a QR payload.
 * Uses pure white background and deep slate modules for reliable optical scanning.
 */
export async function generateQrDataUrl(payload: string, size = 320): Promise<string> {
  return QRCode.toDataURL(payload, {
    width: size,
    margin: 2,
    errorCorrectionLevel: 'M',
    color: {
      dark: '#0f172a',
      light: '#ffffff',
    },
  });
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function wrapCanvasText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number
): string[] {
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      current = word;
      if (lines.length === maxLines - 1) break;
    }
  }
  if (current && lines.length < maxLines) {
    let tail = current;
    while (ctx.measureText(tail).width > maxWidth && tail.length > 3) {
      tail = `${tail.slice(0, -2)}…`;
    }
    lines.push(tail);
  }
  return lines;
}

/**
 * Generates and downloads a print-ready PNG sticker label for a single book.
 */
export async function downloadBookQrLabelPng(book: Book): Promise<void> {
  const payload = getBookQrPayload(book);
  const shortCode = getBookQrShortCode(book);
  const qrDataUrl = await generateQrDataUrl(payload, 520);

  const canvas = document.createElement('canvas');
  canvas.width = 760;
  canvas.height = 980;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas rendering unavailable in this browser.');

  // White sticker base
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Subtle outer frame
  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = 4;
  drawRoundedRect(ctx, 24, 24, canvas.width - 48, canvas.height - 48, 36);
  ctx.stroke();

  // Top header band
  const grad = ctx.createLinearGradient(24, 24, canvas.width - 24, 150);
  grad.addColorStop(0, '#4f46e5');
  grad.addColorStop(1, '#0284c7');
  ctx.fillStyle = grad;
  drawRoundedRect(ctx, 24, 24, canvas.width - 48, 120, 34);
  ctx.fill();
  ctx.fillRect(24, 100, canvas.width - 48, 44);

  ctx.fillStyle = '#ffffff';
  ctx.font = '700 34px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('Folio University Library', canvas.width / 2, 82);

  ctx.fillStyle = 'rgba(255,255,255,0.88)';
  ctx.font = '500 20px "JetBrains Mono", ui-monospace, monospace';
  ctx.fillText(`BOOK QR LABEL · ${shortCode}`, canvas.width / 2, 118);

  // QR Image
  const img = new Image();
  await new Promise<void>((resolve, reject) => {
    img.onload = () => resolve();
    img.onerror = () => reject(new Error('Failed to load QR image data.'));
    img.src = qrDataUrl;
  });

  const qrSize = 480;
  const qrX = (canvas.width - qrSize) / 2;
  const qrY = 180;
  ctx.strokeStyle = '#e2e8f0';
  ctx.lineWidth = 2;
  drawRoundedRect(ctx, qrX - 18, qrY - 18, qrSize + 36, qrSize + 36, 24);
  ctx.stroke();
  ctx.drawImage(img, qrX, qrY, qrSize, qrSize);

  // Unique Payload text
  ctx.fillStyle = '#0f172a';
  ctx.font = '600 22px "JetBrains Mono", ui-monospace, monospace';
  ctx.textAlign = 'center';
  const payloadLabel = payload.length > 36 ? `${payload.slice(0, 34)}…` : payload;
  ctx.fillText(payloadLabel, canvas.width / 2, 718);

  // Divider
  ctx.strokeStyle = '#e2e8f0';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(68, 748);
  ctx.lineTo(canvas.width - 68, 748);
  ctx.stroke();

  // Title
  ctx.fillStyle = '#0f172a';
  ctx.font = '700 32px Georgia, serif';
  const titleLines = wrapCanvasText(ctx, book.title, canvas.width - 120, 2);
  let y = 796;
  for (const line of titleLines) {
    ctx.fillText(line, canvas.width / 2, y);
    y += 40;
  }

  // Author
  ctx.fillStyle = '#475569';
  ctx.font = '500 22px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText(book.author, canvas.width / 2, y + 6);

  // Shelf & ISBN
  ctx.fillStyle = '#334155';
  ctx.font = '600 20px "JetBrains Mono", ui-monospace, monospace';
  ctx.fillText(`Shelf ${book.shelfLocation}  ·  ISBN ${book.isbn}`, canvas.width / 2, canvas.height - 62);

  // Trigger download
  const safeName = book.title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 40);
  const link = document.createElement('a');
  link.download = `folio-qr-${safeName || book.id}.png`;
  link.href = canvas.toDataURL('image/png');
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}
