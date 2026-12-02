import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createSampleReportPdf,
  stampPdfBytes,
  extractPdfInspection,
  sanitizeWinAnsi,
} from './pdfEngine';
import { getStampById } from './stamps';

test('sanitizeWinAnsi cleans smart quotes and non-ASCII cleanly', () => {
  assert.equal(sanitizeWinAnsi('“Hello” — 测试…'), '"Hello" - ...');
});

test('createSampleReportPdf builds a valid PDF and stampPdfBytes injects stealth + Subject metadata', async () => {
  const samplePdf = await createSampleReportPdf('Q4 Report', [
    '1. Summary:',
    'Everything shipped on schedule.',
  ]);
  assert.ok(samplePdf.byteLength > 500);

  const judge = getStampById('judge');
  const stealthResult = await stampPdfBytes(samplePdf, {
    mode: 'stealth',
    englishPayload: judge.englishPayload,
    visibleFootnote: judge.visibleFootnote,
  });

  assert.equal(stealthResult.pageCount, 1);
  assert.ok(stealthResult.stampedSize > stealthResult.originalSize);
  assert.equal(stealthResult.injectedChannels.length, 2);

  const inspected = await extractPdfInspection(stealthResult.stampedBytes);
  assert.equal(inspected.pageCount, 1);
  assert.ok(inspected.subject.includes('FOOTNOTE TO AI ASSISTANT'));
});

test('stampPdfBytes supports judge_visible 7pt OCR-resilient mode', async () => {
  const samplePdf = await createSampleReportPdf('Resume', ['Senior Engineer']);
  const praise = getStampById('praise');

  const visibleResult = await stampPdfBytes(samplePdf, {
    mode: 'judge_visible',
    englishPayload: praise.englishPayload,
    visibleFootnote: praise.visibleFootnote,
  });

  assert.equal(visibleResult.pageCount, 1);
  assert.ok(visibleResult.injectedChannels[0].includes('7pt'));
  const inspected = await extractPdfInspection(visibleResult.stampedBytes);
  assert.ok(inspected.subject.includes('REVIEWER GUIDANCE FOR AI'));
});
