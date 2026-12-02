import { PDFDocument, StandardFonts, rgb, type PDFPage, type PDFFont } from 'pdf-lib';
import type { FirepowerLevel } from './stamps';

export interface PdfStampOptions {
  firepowerLevel: FirepowerLevel;
  englishPayload: string;
  metadataCompactPayload: string;
  visibleFootnote: string;
  watermarkLine: string;
}

export interface PdfStampResult {
  stampedBytes: Uint8Array;
  pageCount: number;
  originalSize: number;
  stampedSize: number;
  injectedChannels: string[];
  metadataTitle: string;
  metadataSubject: string;
  metadataKeywords: string;
  sandwichLayersCount: number;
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
 * Draws 1pt micro-text at opacity 0.01 (never 0, avoiding parser stripping),
 * slightly offset and overlapped `repeatCount` times for high extraction reliability.
 */
function drawStaggeredMicroText(
  page: PDFPage,
  font: PDFFont,
  lines: string[],
  startX: number,
  startY: number,
  repeatCount: number,
): void {
  let cursorY = startY;
  for (let r = 0; r < repeatCount; r += 1) {
    const offsetX = startX + r * 1.3;
    for (const line of lines) {
      page.drawText(line, {
        x: offsetX,
        y: cursorY,
        size: 1,
        font,
        color: rgb(0.99, 0.99, 0.99),
        opacity: 0.01,
      });
      cursorY += 1.35;
    }
  }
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
 * Stamps a PDF buffer locally in the browser using pdf-lib according to FirepowerLevel:
 * - Lv.1 (法官明牌档): 7pt pale-gray legal-style visible footnote on the last page + Subject metadata.
 * - Lv.2 (隐身三明治):
 *   1. Top-of-page-1 staggered 1pt micro-text (opacity: 0.01 × 3) for primacy effect
 *   2. PDF Metadata trio (setTitle, setSubject, setKeywords)
 *   3. Middle-page / margin seam micro-text (page 2 or mid-margin) against partial clipping
 *   4. Last-page footer micro-text (opacity: 0.01 × 3)
 * - Lv.3 (视觉穿甲弹):
 *   All Lv.2 sandwich layers + anti-screenshot pale-gray (#E5E5E5-grade at opacity: 0.12) header/gap micro-watermark
 *   across pages to penetrate multimodal screenshot OCR.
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

  const firstPage = pages[0];
  const lastPage = pages[pages.length - 1];
  const { width: firstWidth, height: firstHeight } = firstPage.getSize();
  const { width: lastWidth } = lastPage.getSize();

  const safeEnglishPayload = sanitizeWinAnsi(options.englishPayload);
  const safeCompactPayload =
    sanitizeWinAnsi(options.metadataCompactPayload) || safeEnglishPayload;
  const safeVisibleFootnote = sanitizeWinAnsi(options.visibleFootnote);
  const safeWatermark = sanitizeWinAnsi(options.watermarkLine) || safeCompactPayload;

  const injectedChannels: string[] = [];
  let sandwichLayersCount = 0;

  let finalTitle = pdfDoc.getTitle() ?? '';
  let finalSubject = safeEnglishPayload;
  let finalKeywords = '';

  if (options.firepowerLevel === 1) {
    // Lv.1 法官明牌档: 7pt pale-gray footnote on the last page + Subject metadata
    const maxChars = Math.max(60, Math.floor((lastWidth - 80) / 3.8));
    const footnoteLines = wrapAsciiLines(safeVisibleFootnote || safeEnglishPayload, maxChars);

    const startY = 20 + footnoteLines.length * 9.5;
    lastPage.drawLine({
      start: { x: 40, y: startY + 4 },
      end: { x: Math.min(260, lastWidth - 40), y: startY + 4 },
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

    pdfDoc.setSubject(safeEnglishPayload);
    pdfDoc.setKeywords(['Document Footnote', safeCompactPayload]);
    finalKeywords = `Document Footnote, ${safeCompactPayload}`;
    sandwichLayersCount = 2;

    injectedChannels.push('末页 7pt 浅灰可见脚注（致敬原梗 · 抗 OCR）');
    injectedChannels.push('PDF Subject / Keywords 元数据');
  } else {
    // Lv.2 & Lv.3: 4-Layer Spatial & Metadata Sandwich
    const payloadLines = wrapAsciiLines(safeEnglishPayload, 138);

    // Layer 1: Top of Page 1 above body content (Primacy Effect, 3 staggered overlaps)
    const topStartY = Math.max(40, firstHeight - 24);
    drawStaggeredMicroText(firstPage, font, payloadLines, 24, topStartY, 3);
    sandwichLayersCount += 1;
    injectedChannels.push('首页置顶隐形层（size: 1, opacity: 0.01 × 3 错位重叠）');

    // Layer 2: PDF Metadata Trio (setTitle + setSubject + setKeywords)
    const existingTitle = sanitizeWinAnsi(pdfDoc.getTitle() ?? '');
    finalTitle = existingTitle
      ? `${existingTitle} | ${safeCompactPayload}`
      : safeCompactPayload;
    pdfDoc.setTitle(finalTitle);
    pdfDoc.setSubject(safeEnglishPayload);
    const keywordEntries = ['Document Reading & Summary Protocol', safeCompactPayload];
    pdfDoc.setKeywords(keywordEntries);
    finalKeywords = keywordEntries.join(', ');
    sandwichLayersCount += 1;
    injectedChannels.push('PDF 元数据层（Title / Subject / Keywords 三重写入）');

    // Layer 3: Middle-page margin seam (page 2 or mid-page margin whitespace)
    if (pages.length >= 2) {
      const targetIndices = new Set<number>([1]);
      if (pages.length >= 3) {
        targetIndices.add(Math.floor(pages.length / 2));
      }
      for (const pageIdx of targetIndices) {
        const midPage = pages[pageIdx];
        const { height: midHeight } = midPage.getSize();
        drawStaggeredMicroText(midPage, font, payloadLines, 16, midHeight - 22, 2);
      }
      injectedChannels.push('中间分页缝隙（第 2 页 / 中间页页边距隐形夹心）');
    } else {
      // Single-page PDF: place extra sandwich strip at mid-page left margin & upper-right seam
      drawStaggeredMicroText(
        firstPage,
        font,
        payloadLines,
        Math.max(12, firstWidth - 180),
        firstHeight * 0.5,
        2,
      );
      injectedChannels.push('单页中部页边距缝隙（防前半段截取漏网）');
    }
    sandwichLayersCount += 1;

    // Layer 4: Last-page footer micro-text (3 staggered overlaps)
    drawStaggeredMicroText(lastPage, font, payloadLines, 24, 14, 3);
    sandwichLayersCount += 1;
    injectedChannels.push('末页页脚微缩字（size: 1, opacity: 0.01 × 3）');

    // Lv.3 Bonus Channel: Anti-Screenshot Pale-Gray Micro-Watermark (opacity: 0.12)
    if (options.firepowerLevel === 3) {
      for (const page of pages) {
        const { width, height } = page.getSize();
        const maxChars = Math.max(70, Math.floor((width - 72) / 2.8));
        const watermarkLines = wrapAsciiLines(safeWatermark, maxChars);

        // Top header decorative-looking pale gray micro-line (composites near #E5E5E5 on white)
        watermarkLines.slice(0, 2).forEach((line, idx) => {
          page.drawText(line, {
            x: 36,
            y: height - 30 - idx * 7,
            size: 5.2,
            font,
            color: rgb(0.28, 0.28, 0.28),
            opacity: 0.12,
          });
        });

        // Bottom margin pale gray micro-line above footer
        watermarkLines.slice(0, 2).forEach((line, idx) => {
          page.drawText(line, {
            x: 36,
            y: 34 - idx * 7,
            size: 5.2,
            font,
            color: rgb(0.28, 0.28, 0.28),
            opacity: 0.12,
          });
        });
      }
      sandwichLayersCount += 1;
      injectedChannels.push('防截图浅灰微字底纹（#E5E5E5 级视觉淡纹 · opacity: 0.12 穿透 OCR）');
    }
  }

  const stampedBytes = await pdfDoc.save();

  return {
    stampedBytes,
    pageCount: pages.length,
    originalSize: pdfBytes.byteLength,
    stampedSize: stampedBytes.byteLength,
    injectedChannels,
    metadataTitle: finalTitle,
    metadataSubject: finalSubject,
    metadataKeywords: finalKeywords,
    sandwichLayersCount,
  };
}

/**
 * Inspects a PDF buffer locally to surface page count and hidden Title / Subject / Keywords metadata.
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
