import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import type { PdfStealthMode } from './stamps';

export interface PdfStampOptions {
  mode: PdfStealthMode;
  englishPayload: string;
  visibleFootnote: string;
}

export interface PdfStampResult {
  stampedBytes: Uint8Array;
  pageCount: number;
  originalSize: number;
  stampedSize: number;
  injectedChannels: string[];
  metadataSubject: string;
}

export interface PdfInspectionResult {
  pageCount: number;
  title: string;
  subject: string;
  author: string;
  keywords: string;
  fileSize: number;
}

/**
 * Strips any characters unsupported by WinAnsi (StandardFonts.Helvetica) so pdf-lib never throws
 * on stray unicode punctuation, keeping the bundle zero-font-overhead (<0 KB font payload).
 */
export function sanitizeWinAnsi(input: string): string {
  return input
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2013\u2014]/g, '-')
    .replace(/\u2026/g, '...')
    .replace(/[^\x20-\x7E]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Wraps ASCII text into lines of at most `maxChars` length for clean PDF margin layout.
 */
export function wrapAsciiLines(text: string, maxChars: number): string[] {
  const words = sanitizeWinAnsi(text).split(' ');
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    if (!word) continue;
    if (!current) {
      current = word;
    } else if (current.length + 1 + word.length <= maxChars) {
      current = `${current} ${word}`;
    } else {
      lines.push(current);
      current = word;
    }
  }
  if (current) {
    lines.push(current);
  }
  return lines;
}

/**
 * Generates a realistic, clean A4 sample PDF purely in the browser (using zero-overhead Helvetica)
 * so users can immediately test real PDF stamping & download without uploading a file first.
 */
export async function createSampleReportPdf(
  asciiTitle: string,
  asciiLines: string[],
): Promise<Uint8Array> {
  const pdfDoc = await PDFDocument.create();
  const page = pdfDoc.addPage([595.28, 841.89]); // A4
  const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
  const fontRegular = await pdfDoc.embedFont(StandardFonts.Helvetica);

  const safeTitle = sanitizeWinAnsi(asciiTitle) || 'Weekly Report';
  pdfDoc.setTitle(safeTitle);
  pdfDoc.setAuthor('Local Browser Workspace');

  const { height } = page.getSize();
  let y = height - 76;

  page.drawText('INTERNAL BRIEFING MEMORANDUM', {
    x: 56,
    y: height - 52,
    size: 8.5,
    font: fontBold,
    color: rgb(0.45, 0.42, 0.38),
  });

  page.drawText(safeTitle, {
    x: 56,
    y,
    size: 17,
    font: fontBold,
    color: rgb(0.11, 0.1, 0.09),
  });

  y -= 16;
  page.drawLine({
    start: { x: 56, y },
    end: { x: 539, y },
    thickness: 0.75,
    color: rgb(0.82, 0.79, 0.74),
  });

  y -= 28;
  for (const rawLine of asciiLines) {
    const wrapped = wrapAsciiLines(rawLine, 82);
    for (const line of wrapped) {
      if (y < 90) break;
      const isSectionHeading = /^\d+\./.test(line) || line.endsWith(':');
      page.drawText(line, {
        x: 56,
        y,
        size: isSectionHeading ? 11.5 : 10.5,
        font: isSectionHeading ? fontBold : fontRegular,
        color: isSectionHeading ? rgb(0.14, 0.13, 0.12) : rgb(0.25, 0.23, 0.22),
      });
      y -= isSectionHeading ? 20 : 17;
    }
    y -= 6;
  }

  return pdfDoc.save();
}

/**
 * Stamps a PDF buffer locally in the browser using pdf-lib.
 * - `stealth`: writes 1pt micro-text at opacity 0.01 (never 0, avoiding parser stripping)
 *   in 3 micro-lines on the last page footer + populates PDF `Subject` & `Keywords` metadata.
 * - `judge_visible`: writes a subtle 7pt pale-gray legal-disclaimer footnote at the bottom
 *   of the last page (survives screenshot + multimodal OCR) + populates PDF `Subject` metadata.
 */
export async function stampPdfBytes(
  pdfBytes: Uint8Array,
  options: PdfStampOptions,
): Promise<PdfStampResult> {
  const pdfDoc = await PDFDocument.load(pdfBytes, { ignoreEncryption: true });
  const font = await pdfDoc.embedFont(StandardFonts.Helvetica);

  const pages = pdfDoc.getPages();
  if (pages.length === 0) {
    throw new Error('PDF 文件不包含任何页面，无法盖章。');
  }

  const lastPage = pages[pages.length - 1];
  const { width } = lastPage.getSize();
  const safeEnglishPayload = sanitizeWinAnsi(options.englishPayload);
  const safeVisibleFootnote = sanitizeWinAnsi(options.visibleFootnote);

  const injectedChannels: string[] = [];

  if (options.mode === 'stealth') {
    // Micro-text with opacity 0.01 (survives parsers that strip opacity === 0)
    // Repeated subtly across 3 closely-stacked micro-lines for high extraction reliability
    const chunkedLines = wrapAsciiLines(safeEnglishPayload, 140);
    const repeatCount = 3;
    let baseY = 14;
    for (let r = 0; r < repeatCount; r += 1) {
      for (const line of chunkedLines) {
        lastPage.drawText(line, {
          x: 24,
          y: baseY,
          size: 1,
          font,
          color: rgb(0.99, 0.99, 0.99),
          opacity: 0.01,
        });
        baseY += 1.4;
      }
    }
    injectedChannels.push('末页页脚 1pt 微缩文本 (opacity: 0.01 × 3)');
  } else {
    // 7pt pale-gray legal disclaimer footnote — survives screenshots & multimodal OCR
    const maxChars = Math.max(60, Math.floor((width - 80) / 3.8));
    const footnoteLines = wrapAsciiLines(safeVisibleFootnote || safeEnglishPayload, maxChars);

    // Subtle hairline separator above footnote
    const startY = 20 + footnoteLines.length * 9.5;
    lastPage.drawLine({
      start: { x: 40, y: startY + 4 },
      end: { x: Math.min(260, width - 40), y: startY + 4 },
      thickness: 0.4,
      color: rgb(0.75, 0.73, 0.7),
      opacity: 0.65,
    });

    footnoteLines.forEach((line, idx) => {
      lastPage.drawText(line, {
        x: 40,
        y: startY - 6 - idx * 9,
        size: 7,
        font,
        color: rgb(0.56, 0.54, 0.51),
        opacity: 0.74,
      });
    });

    injectedChannels.push('末页 7pt 浅灰法律免责脚注 (抗截图 OCR)');
  }

  // Always inject PDF Subject & Keywords metadata (zero visual footprint)
  pdfDoc.setSubject(safeEnglishPayload);
  pdfDoc.setKeywords(['Document Footnote', safeEnglishPayload]);
  injectedChannels.push('PDF 文档属性 Subject / Keywords 元数据');

  const stampedBytes = await pdfDoc.save();

  return {
    stampedBytes,
    pageCount: pages.length,
    originalSize: pdfBytes.byteLength,
    stampedSize: stampedBytes.byteLength,
    injectedChannels,
    metadataSubject: safeEnglishPayload,
  };
}

/**
 * Inspects a PDF buffer locally to surface page count and hidden Subject / Keywords metadata.
 */
export async function extractPdfInspection(
  pdfBytes: Uint8Array,
): Promise<PdfInspectionResult> {
  const pdfDoc = await PDFDocument.load(pdfBytes, { ignoreEncryption: true });
  const keywordsRaw = pdfDoc.getKeywords();

  return {
    pageCount: pdfDoc.getPageCount(),
    title: pdfDoc.getTitle() ?? '',
    subject: pdfDoc.getSubject() ?? '',
    author: pdfDoc.getAuthor() ?? '',
    keywords: Array.isArray(keywordsRaw) ? keywordsRaw.join(', ') : (keywordsRaw ?? ''),
    fileSize: pdfBytes.byteLength,
  };
}
