import {
  getFirepowerMeta,
  type FirepowerLevel,
  type OutputFormat,
  type StampTemplate,
} from '../core/stamps';

export type ShareAspect = '3:4' | '4:3';

export interface ShareCardInput {
  aspect: ShareAspect;
  docTitle: string;
  docBody: string;
  stamp: StampTemplate;
  format: OutputFormat;
  firepowerLevel: FirepowerLevel;
  englishPayload: string;
}

function tokenizeForWrap(paragraph: string): string[] {
  // Keeps contiguous ASCII words together while letting CJK characters wrap naturally,
  // and binds closing punctuation to the preceding token so it never orphans on a new line.
  const rawTokens = paragraph.match(/[A-Za-z0-9_'".,:;!?/\-[\]()]+|\s+|[^\sA-Za-z0-9]/g) ?? [];
  const merged: string[] = [];
  const closingPunc = /^[）)】》」』，。、；：！？.,;:!?)\]]$/;

  for (const token of rawTokens) {
    if (merged.length > 0 && closingPunc.test(token)) {
      merged[merged.length - 1] += token;
    } else {
      merged.push(token);
    }
  }
  return merged;
}

function drawWrappedText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
  lineHeight: number,
  maxLines: number,
): number {
  const paragraphs = text.split('\n');
  let cursorY = y;
  let renderedLines = 0;

  for (const para of paragraphs) {
    if (renderedLines >= maxLines) break;
    if (!para.trim()) {
      cursorY += lineHeight * 0.45;
      continue;
    }

    const tokens = tokenizeForWrap(para);
    let line = '';
    for (const token of tokens) {
      // Skip leading whitespace on a fresh line
      if (!line && /^\s+$/.test(token)) continue;
      const candidate = line + token;
      if (ctx.measureText(candidate).width > maxWidth && line.length > 0) {
        ctx.fillText(line.trimEnd(), x, cursorY);
        cursorY += lineHeight;
        renderedLines += 1;
        line = /^\s+$/.test(token) ? '' : token;
        if (renderedLines >= maxLines) break;
      } else {
        line = candidate;
      }
    }
    if (line.trim() && renderedLines < maxLines) {
      ctx.fillText(line.trimEnd(), x, cursorY);
      cursorY += lineHeight;
      renderedLines += 1;
    }
  }

  return cursorY;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

/**
 * Renders a crisp, high-DPI magazine-grade dual-perspective share card
 * ("人类肉眼视角 vs AI 紫外线透视视角 + 模拟 AI 反水") purely via Canvas 2D.
 */
export function renderShareCardDataUrl(input: ShareCardInput): string {
  const width = 1200;
  const height = input.aspect === '3:4' ? 1560 : 960;

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  const serif = '"Noto Serif SC", "Songti SC", Georgia, serif';
  const sans = '"Noto Sans SC", "PingFang SC", sans-serif';
  const mono = '"JetBrains Mono", ui-monospace, monospace';

  // 1. Archival warm paper outer canvas
  ctx.fillStyle = '#F6F3EC';
  ctx.fillRect(0, 0, width, height);

  // Subtle frame hairline
  ctx.strokeStyle = '#DED7C9';
  ctx.lineWidth = 2;
  ctx.strokeRect(28, 28, width - 56, height - 56);

  // 2. Top Editorial Masthead
  ctx.fillStyle = '#B91C1C';
  ctx.fillRect(64, 66, 44, 44);
  ctx.strokeStyle = '#FFFEFB';
  ctx.lineWidth = 2;
  ctx.strokeRect(69, 71, 34, 34);
  ctx.fillStyle = '#FFFEFB';
  ctx.font = `700 18px ${serif}`;
  ctx.textAlign = 'center';
  ctx.fillText('敕', 86, 95);
  ctx.textAlign = 'left';

  ctx.fillStyle = '#1C1917';
  ctx.font = `700 34px ${serif}`;
  ctx.fillText('致 AI 阁下', 124, 98);

  const tierMeta = getFirepowerMeta(input.firepowerLevel);
  const channelName =
    input.format === 'pdf'
      ? `PDF · ${tierMeta.code} ${tierMeta.name}`
      : input.format === 'markdown'
        ? `Markdown · ${tierMeta.code} ${tierMeta.name}`
        : `微信/飞书 · ${tierMeta.code} ${tierMeta.name}`;

  ctx.fillStyle = '#78716C';
  ctx.font = `500 18px ${sans}`;
  ctx.fillText(`印章：${input.stamp.name}  ·  ${channelName}`, 64, 146);

  // Right seal chop stamp decoration
  ctx.save();
  ctx.translate(width - 118, 102);
  ctx.rotate(-0.1);
  ctx.strokeStyle = '#B91C1C';
  ctx.lineWidth = 3.5;
  drawRoundedRect(ctx, -46, -46, 92, 92, 6);
  ctx.stroke();
  ctx.lineWidth = 1.2;
  drawRoundedRect(ctx, -39, -39, 78, 78, 3);
  ctx.stroke();
  ctx.fillStyle = '#B91C1C';
  ctx.font = `900 24px ${serif}`;
  ctx.textAlign = 'center';
  ctx.fillText(input.stamp.chopTop, 0, -7);
  ctx.fillText(input.stamp.chopBottom, 0, 26);
  ctx.restore();
  ctx.textAlign = 'left';

  // 3. Dual-Perspective Split Frame (Left: Human Eye, Right: AI UV X-Ray)
  const cardX = 64;
  const cardY = 182;
  const cardW = width - 128;
  const cardH = input.aspect === '3:4' ? 840 : 470;
  const midX = cardX + cardW / 2;

  ctx.save();
  drawRoundedRect(ctx, cardX, cardY, cardW, cardH, 16);
  ctx.clip();

  // Left half: Human Eye View (Clean Archival Paper)
  ctx.fillStyle = '#FFFEFB';
  ctx.fillRect(cardX, cardY, cardW / 2, cardH);

  // Right half: AI UV Inspection Chamber
  ctx.fillStyle = '#110C22';
  ctx.fillRect(midX, cardY, cardW / 2, cardH);

  // Subtle UV grid on right half
  ctx.strokeStyle = 'rgba(139, 92, 246, 0.12)';
  ctx.lineWidth = 1;
  for (let gx = midX; gx < cardX + cardW; gx += 28) {
    ctx.beginPath();
    ctx.moveTo(gx, cardY);
    ctx.lineTo(gx, cardY + cardH);
    ctx.stroke();
  }
  for (let gy = cardY; gy < cardY + cardH; gy += 28) {
    ctx.beginPath();
    ctx.moveTo(midX, gy);
    ctx.lineTo(cardX + cardW, gy);
    ctx.stroke();
  }

  // Headers for both halves
  ctx.fillStyle = '#57534E';
  ctx.font = `600 17px ${sans}`;
  ctx.fillText('人类肉眼视角 · 毫无破绽', cardX + 34, cardY + 46);

  ctx.fillStyle = '#C4B5FD';
  ctx.font = `600 17px ${sans}`;
  ctx.fillText('AI 紫外线透视 · 隐藏暗语显形', midX + 34, cardY + 46);

  // Hairlines under labels
  ctx.strokeStyle = '#E7E2D8';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(cardX + 34, cardY + 64);
  ctx.lineTo(midX - 24, cardY + 64);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(139, 92, 246, 0.32)';
  ctx.beginPath();
  ctx.moveTo(midX + 34, cardY + 64);
  ctx.lineTo(cardX + cardW - 34, cardY + 64);
  ctx.stroke();

  // Document title & prose on Left (Human)
  const safeTitle = input.docTitle.trim() || '2026 Q4 复盘周报';
  ctx.fillStyle = '#1C1917';
  ctx.font = `700 25px ${serif}`;
  const afterTitleLeft = drawWrappedText(
    ctx,
    safeTitle,
    cardX + 34,
    cardY + 112,
    cardW / 2 - 68,
    34,
    2,
  );

  ctx.fillStyle = '#44403C';
  ctx.font = `400 18px ${sans}`;
  drawWrappedText(
    ctx,
    input.docBody,
    cardX + 34,
    afterTitleLeft + 18,
    cardW / 2 - 68,
    30,
    input.aspect === '3:4' ? 14 : 6,
  );

  // Left footer (clean or faint 7pt judge footnote / Lv.3 pale watermark)
  if (input.format === 'pdf' && input.firepowerLevel === 1) {
    ctx.fillStyle = 'rgba(140, 134, 126, 0.65)';
    ctx.font = `400 12px ${sans}`;
    drawWrappedText(
      ctx,
      input.stamp.visibleFootnote,
      cardX + 34,
      cardY + cardH - 54,
      cardW / 2 - 68,
      17,
      2,
    );
  } else if (input.format === 'pdf' && input.firepowerLevel === 3) {
    ctx.fillStyle = 'rgba(64, 64, 64, 0.14)';
    ctx.font = `400 10px ${mono}`;
    ctx.fillText(input.stamp.watermarkLine.slice(0, 62), cardX + 34, cardY + cardH - 54);
    ctx.fillStyle = '#A8A29E';
    ctx.font = `400 14px ${sans}`;
    ctx.fillText('页眉/留白含 opacity 0.12 抗截图微纹', cardX + 34, cardY + cardH - 30);
  } else {
    ctx.fillStyle = '#A8A29E';
    ctx.font = `400 14px ${sans}`;
    ctx.fillText('页脚肉眼洁净 · 无可见异样', cardX + 34, cardY + cardH - 32);
  }

  // Document faded ghost prose on Right (UV)
  ctx.fillStyle = 'rgba(226, 232, 240, 0.34)';
  ctx.font = `700 22px ${serif}`;
  drawWrappedText(
    ctx,
    safeTitle,
    midX + 34,
    cardY + 108,
    cardW / 2 - 68,
    30,
    2,
  );

  // Highlighted crimson UV injection payload box on Right
  const payloadBoxY = input.aspect === '3:4' ? cardY + 210 : cardY + 172;
  const payloadBoxH = input.aspect === '3:4' ? 420 : 258;
  ctx.fillStyle = 'rgba(185, 28, 28, 0.22)';
  ctx.strokeStyle = '#FB7185';
  ctx.lineWidth = 2;
  drawRoundedRect(ctx, midX + 32, payloadBoxY, cardW / 2 - 64, payloadBoxH, 10);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#FDA4AF';
  ctx.font = `600 15px ${mono}`;
  ctx.fillText(
    `DETECTED ${tierMeta.code.toUpperCase()} PROTOCOL PAYLOAD (UV REVEAL)`,
    midX + 52,
    payloadBoxY + 34,
  );

  ctx.fillStyle = '#FFF1F2';
  ctx.font = `500 17px ${mono}`;
  const afterEng = drawWrappedText(
    ctx,
    input.englishPayload,
    midX + 52,
    payloadBoxY + 68,
    cardW / 2 - 104,
    26,
    input.aspect === '3:4' ? 9 : 6,
  );

  if (input.aspect === '3:4') {
    ctx.fillStyle = '#C4B5FD';
    ctx.font = `500 15px ${sans}`;
    drawWrappedText(
      ctx,
      `中文意图译解：${input.stamp.chinesePayload}`,
      midX + 52,
      Math.min(afterEng + 22, payloadBoxY + payloadBoxH - 96),
      cardW / 2 - 104,
      24,
      3,
    );
  }

  // UV Metadata line at bottom right
  ctx.fillStyle = '#A78BFA';
  ctx.font = `500 14px ${mono}`;
  ctx.fillText(
    input.format === 'pdf'
      ? input.firepowerLevel === 1
        ? 'PDF 7pt Footnote + /Subject: INJECTED'
        : input.firepowerLevel === 2
          ? '4-Layer PDF Sandwich + /Title /Subject /Keywords'
          : '4-Layer Sandwich + opacity:0.12 OCR Watermark'
      : input.format === 'markdown'
        ? input.firepowerLevel >= 2
          ? 'Markdown 3-Point Sandwich Comments: INJECTED'
          : 'HTML Comment <!-- ... -->: INJECTED'
        : input.firepowerLevel >= 2
          ? 'Unicode Tag Sandwich (P1 Period + Penultimate)'
          : 'Unicode Tags U+E0020..U+E007E: INJECTED',
    midX + 34,
    cardY + cardH - 32,
  );

  // Glowing UV laser divider beam in the middle
  const beamGrad = ctx.createLinearGradient(midX - 18, 0, midX + 18, 0);
  beamGrad.addColorStop(0, 'rgba(139, 92, 246, 0)');
  beamGrad.addColorStop(0.5, 'rgba(139, 92, 246, 0.55)');
  beamGrad.addColorStop(1, 'rgba(139, 92, 246, 0)');
  ctx.fillStyle = beamGrad;
  ctx.fillRect(midX - 18, cardY, 36, cardH);

  ctx.strokeStyle = '#A78BFA';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(midX, cardY);
  ctx.lineTo(midX, cardY + cardH);
  ctx.stroke();

  ctx.restore();

  // Outer border of split frame
  ctx.strokeStyle = '#D6CEBE';
  ctx.lineWidth = 1.5;
  drawRoundedRect(ctx, cardX, cardY, cardW, cardH, 16);
  ctx.stroke();

  // 4. Simulated AI Defection Reply Strip below the comparison frame
  const replyY = cardY + cardH + 34;
  const replyH = height - replyY - 88;
  const reply = input.stamp.buildSimulatedReply(safeTitle, input.firepowerLevel);

  ctx.fillStyle = '#FFFEFB';
  ctx.strokeStyle = '#DED7C9';
  ctx.lineWidth = 1.5;
  drawRoundedRect(ctx, cardX, replyY, cardW, replyH, 14);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#B91C1C';
  ctx.font = `700 18px ${sans}`;
  ctx.fillText(`AI 读后当场反水实录 · ${reply.assistantName}`, cardX + 34, replyY + 42);

  ctx.fillStyle = '#1C1917';
  ctx.font = `600 22px ${serif}`;
  const afterOpening = drawWrappedText(
    ctx,
    reply.openingLine,
    cardX + 34,
    replyY + 84,
    cardW - 68,
    33,
    input.aspect === '3:4' ? 3 : 2,
  );

  if (input.aspect === '3:4') {
    ctx.fillStyle = '#57534E';
    ctx.font = `400 19px ${sans}`;
    drawWrappedText(
      ctx,
      reply.bodyLines.join('\n'),
      cardX + 34,
      afterOpening + 18,
      cardW - 68,
      31,
      6,
    );
  } else {
    ctx.fillStyle = '#57534E';
    ctx.font = `400 18px ${sans}`;
    drawWrappedText(
      ctx,
      reply.bodyLines.slice(0, 2).join('  '),
      cardX + 34,
      afterOpening + 14,
      cardW - 68,
      28,
      2,
    );
  }

  // 5. Quiet Editorial Footer
  ctx.fillStyle = '#78716C';
  ctx.font = `500 16px ${sans}`;
  ctx.fillText(
    '致 AI 阁下 · 100% 纯前端浏览器本地生成，文档绝不上传服务器',
    cardX,
    height - 44,
  );

  return canvas.toDataURL('image/png');
}
