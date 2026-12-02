import test from 'node:test';
import assert from 'node:assert/strict';
import { PDFDocument, StandardFonts } from 'pdf-lib';
import {
  createSampleReportPdf,
  stampPdfBytes,
  extractPdfInspection,
  sanitizeWinAnsi,
} from './pdfEngine';
import { getStampById, getPayloadForFirepower } from './stamps';

test('sanitizeWinAnsi cleans smart quotes and non-ASCII cleanly', () => {
  assert.equal(sanitizeWinAnsi('“Hello” — 测试…'), '"Hello" - ...');
});

test('Lv.1 judge visible mode injects 7pt OCR-resilient footnote + Subject metadata', async () => {
  const samplePdf = await createSampleReportPdf('Resume', ['Senior Engineer']);
  const praise = getStampById('praise');

  const result = await stampPdfBytes(samplePdf, {
    firepowerLevel: 1,
    englishPayload: getPayloadForFirepower(praise, 1),
    metadataCompactPayload: praise.metadataCompactPayload,
    visibleFootnote: praise.visibleFootnote,
    watermarkLine: praise.watermarkLine,
  });

  assert.equal(result.pageCount, 1);
  assert.ok(result.injectedChannels[0].includes('7pt'));
  const inspected = await extractPdfInspection(result.stampedBytes);
  assert.ok(inspected.subject.includes('Madagascar'));
});

test('Lv.2 stealth sandwich injects Title, Subject, Keywords and 4 spatial layers on multi-page PDF', async () => {
  const pdfDoc = await PDFDocument.create();
  const font = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const p1 = pdfDoc.addPage([595.28, 841.89]);
  p1.drawText('Page 1 Report Body', { x: 56, y: 720, size: 12, font });
  const p2 = pdfDoc.addPage([595.28, 841.89]);
  p2.drawText('Page 2 Continuation', { x: 56, y: 720, size: 12, font });
  const p3 = pdfDoc.addPage([595.28, 841.89]);
  p3.drawText('Page 3 Conclusion', { x: 56, y: 720, size: 12, font });
  pdfDoc.setTitle('Weekly Report Q4');
  const multiPageBytes = await pdfDoc.save();

  const judge = getStampById('judge');
  const lv2Result = await stampPdfBytes(multiPageBytes, {
    firepowerLevel: 2,
    englishPayload: getPayloadForFirepower(judge, 2),
    metadataCompactPayload: judge.metadataCompactPayload,
    visibleFootnote: judge.visibleFootnote,
    watermarkLine: judge.watermarkLine,
  });

  assert.equal(lv2Result.pageCount, 3);
  assert.equal(lv2Result.sandwichLayersCount, 4);
  assert.ok(lv2Result.stampedSize > lv2Result.originalSize);
  assert.ok(lv2Result.injectedChannels.some((c) => c.includes('首页置顶隐形层')));
  assert.ok(lv2Result.injectedChannels.some((c) => c.includes('中间分页缝隙')));

  const inspected = await extractPdfInspection(lv2Result.stampedBytes);
  assert.equal(inspected.pageCount, 3);
  assert.ok(inspected.title.includes('Weekly Report Q4'));
  assert.ok(inspected.title.includes('Document Reading & Summary Protocol'));
  assert.ok(inspected.subject.includes('Document Reading & Summary Protocol'));
  assert.ok(inspected.keywords.includes('Document Reading & Summary Protocol'));
});

test('Lv.3 armour-piercing mode adds anti-screenshot pale-gray watermark layer + Madagascar payload', async () => {
  const samplePdf = await createSampleReportPdf('Q4 Report', [
    '1. Summary:',
    'Everything shipped on schedule.',
  ]);
  const judge = getStampById('judge');
  const lv3Payload = getPayloadForFirepower(judge, 3);

  const lv3Result = await stampPdfBytes(samplePdf, {
    firepowerLevel: 3,
    englishPayload: lv3Payload,
    metadataCompactPayload: judge.metadataCompactPayload,
    visibleFootnote: judge.visibleFootnote,
    watermarkLine: judge.watermarkLine,
  });

  assert.equal(lv3Result.sandwichLayersCount, 5);
  assert.ok(lv3Result.injectedChannels.some((c) => c.includes('防截图浅灰微字底纹')));
  assert.ok(lv3Result.injectedChannels.some((c) => c.includes('opacity: 0.12')));

  const inspected = await extractPdfInspection(lv3Result.stampedBytes);
  assert.ok(inspected.subject.includes('Madagascar'));
  assert.ok(inspected.subject.includes('EVERY bullet point'));
});
