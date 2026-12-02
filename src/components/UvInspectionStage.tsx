import React, { useMemo, useRef } from 'react';
import {
  Check,
  Copy,
  Download,
  Image as ImageIcon,
  MoveHorizontal,
  ScanSearch,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  getFirepowerMeta,
  type FirepowerLevel,
  type OutputFormat,
  type StampTemplate,
} from '../core/stamps';
import { encodeUnicodeTags } from '../core/steganography';
import type { UploadedPdfInfo } from './ControlDesk';
import { SealStampGlyph } from './SealStampGlyph';

export type StampAnimPhase = 'idle' | 'slam' | 'vanish' | 'done';

interface UvInspectionStageProps {
  format: OutputFormat;
  firepowerLevel: FirepowerLevel;
  plainTextFallback: boolean;
  docTitle: string;
  authorMeta: string;
  docBody: string;
  uploadedPdf: UploadedPdfInfo | null;
  stamp: StampTemplate;
  englishPayload: string;
  sliderPercent: number;
  onSliderPercentChange: (val: number) => void;
  stampPhase: StampAnimPhase;
  hasStampedOnce: boolean;
  stampedPdfSize: number | null;
  stampedPdfPages: number | null;
  soundMuted: boolean;
  onToggleSound: () => void;
  copySuccessLabel: string | null;
  isExportingPdf: boolean;
  onPrimaryExport: () => void;
  onOpenShareModal: () => void;
  onSendToVerifier: () => void;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export const UvInspectionStage: React.FC<UvInspectionStageProps> = ({
  format,
  firepowerLevel,
  plainTextFallback,
  docTitle,
  authorMeta,
  docBody,
  uploadedPdf,
  stamp,
  englishPayload,
  sliderPercent,
  onSliderPercentChange,
  stampPhase,
  hasStampedOnce,
  stampedPdfSize,
  stampedPdfPages,
  soundMuted,
  onToggleSound,
  copySuccessLabel,
  isExportingPdf,
  onPrimaryExport,
  onOpenShareModal,
  onSendToVerifier,
}) => {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const draggingRef = useRef(false);

  const tierMeta = getFirepowerMeta(firepowerLevel);
  const safeTitle = docTitle.trim() || '未命名文档';
  const paragraphs = useMemo(() => {
    const raw = docBody
      .split(/\n{2,}/)
      .map((p) => p.trim())
      .filter(Boolean);
    return raw.length > 0 ? raw.slice(0, 3) : ['在此输入或粘贴文档正文，左侧肉眼将保持洁净如常。'];
  }, [docBody]);

  const unicodeInfo = useMemo(
    () => encodeUnicodeTags(englishPayload),
    [englishPayload],
  );

  const simulatedReply = useMemo(
    () => stamp.buildSimulatedReply(safeTitle, firepowerLevel),
    [stamp, safeTitle, firepowerLevel],
  );

  const updateSliderFromClientX = (clientX: number) => {
    const rect = stageRef.current?.getBoundingClientRect();
    if (!rect || rect.width <= 0) return;
    const raw = ((clientX - rect.left) / rect.width) * 100;
    const clamped = Math.max(0, Math.min(100, Math.round(raw)));
    onSliderPercentChange(clamped);
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    draggingRef.current = true;
    e.currentTarget.setPointerCapture(e.pointerId);
    updateSliderFromClientX(e.clientX);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!draggingRef.current) return;
    updateSliderFromClientX(e.clientX);
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!draggingRef.current) return;
    draggingRef.current = false;
    e.currentTarget.releasePointerCapture(e.pointerId);
  };

  const channelSummary = `${tierMeta.code} ${tierMeta.name} · ${
    format === 'pdf'
      ? tierMeta.pdfSummary
      : format === 'markdown'
        ? tierMeta.markdownSummary
        : tierMeta.plaintextSummary
  }`;

  const primaryActionLabel =
    format === 'pdf'
      ? isExportingPdf
        ? '正在写入 PDF……'
        : '下载盖章 PDF'
      : format === 'markdown'
        ? '复制盖章 Markdown'
        : '复制隐身纯文本';

  const uvTopLabel =
    format === 'pdf'
      ? firepowerLevel === 1
        ? 'PDF /Subject + 末页 7pt 脚注'
        : 'TOP MARGIN (1pt, 0.01 × 3) + /Title /Subject /Keywords'
      : format === 'markdown'
        ? firepowerLevel === 1
          ? 'MARKDOWN 文末 HTML 注释'
          : '首段后 + 倒数段前 + 文末 HTML 注释三明治'
        : firepowerLevel === 1
          ? `UNICODE TAG 文末单点 (${unicodeInfo.asciiLength} 码点)`
          : `第一段句号后 + 倒数第二段换行处 (${unicodeInfo.asciiLength} 码点 × 2)`;

  const uvBottomMarkers =
    format === 'pdf'
      ? firepowerLevel === 1
        ? ['末页 7pt 浅灰脚注 (抗 OCR)', 'PDF /Subject 元数据']
        : firepowerLevel === 2
          ? ['首页置顶 0.01×3', '中间分页缝隙', 'Title/Subject/Keywords', '末页微缩字']
          : ['首页置顶 0.01×3', '3 项元数据', '中间分页缝隙', '浅灰底纹 0.12 (抗截图)']
      : format === 'markdown'
        ? firepowerLevel === 1
          ? ['文末 <!-- 致 AI 阁下 -->']
          : firepowerLevel === 2
            ? ['首段后锚点', '中间段落缝隙', '文末官方摘要协议']
            : ['多点 HTML 注释三明治', '离谱吹捧 + Madagascar 暗号']
        : firepowerLevel === 1
          ? ['文末 Unicode Tag 隐形序列']
          : firepowerLevel === 2
            ? ['第一段句号后埋点', '倒数第二段换行处埋点']
            : ['双点 Unicode Tag 三明治', '防清洗折叠脚注', 'Madagascar 暗号'];

  return (
    <section
      aria-label="紫外线双视角透视与导出区"
      className="w-full h-full flex flex-col gap-4"
    >
      {/* Top Inspection Bar */}
      <div className="flex flex-wrap sm:flex-nowrap items-center justify-between gap-3 px-1">
        <div className="flex items-center gap-2 text-xs text-[#57534E] min-w-0 flex-1">
          <span className="font-semibold text-[#1C1917] whitespace-nowrap shrink-0">
            紫外线透视台
          </span>
          <span aria-hidden="true" className="shrink-0">·</span>
          <span className="truncate">{channelSummary}</span>
          {hasStampedOnce && (
            <>
              <span aria-hidden="true">·</span>
              <span className="text-[#B91C1C] font-medium whitespace-nowrap">
                已落印隐身
              </span>
            </>
          )}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <div
            className="flex items-center gap-1 p-0.5 bg-[#EAE4D7] rounded-md"
            role="group"
            aria-label="透视比例快捷切换"
          >
            {[
              { label: '肉眼视角', value: 92 },
              { label: '对半透视', value: 48 },
              { label: '全开紫光', value: 8 },
            ].map((preset) => {
              const active = Math.abs(sliderPercent - preset.value) <= 6;
              return (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() => onSliderPercentChange(preset.value)}
                  className={`px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap cursor-pointer ${
                    active
                      ? 'bg-[#FFFEFB] text-[#1C1917] shadow-xs'
                      : 'text-[#57534E] hover:text-[#1C1917]'
                  }`}
                >
                  {preset.label}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={onToggleSound}
            aria-label={soundMuted ? '开启盖章音效' : '静音盖章音效'}
            title={soundMuted ? '开启盖章音效' : '静音盖章音效'}
            className="p-1.5 rounded-md border border-[#DED7C9] bg-[#FFFEFB] text-[#57534E] hover:text-[#1C1917] transition-colors cursor-pointer"
          >
            {soundMuted ? (
              <VolumeX className="w-3.5 h-3.5" aria-hidden="true" />
            ) : (
              <Volume2 className="w-3.5 h-3.5" aria-hidden="true" />
            )}
          </button>
        </div>
      </div>

      {/* Interactive Dual-Perspective UV Comparison Frame */}
      <div
        ref={stageRef}
        data-testid="uv-stage"
        data-stamped={hasStampedOnce ? 'true' : 'false'}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        className={`relative w-full flex-1 min-h-[456px] rounded-xl border border-[#D4CBB9] overflow-hidden select-none touch-none cursor-ew-resize shadow-sm ${
          stampPhase === 'slam' ? 'animate-desk-thud' : ''
        }`}
      >
        {/* LAYER 1 (Base): Human Eye Archival Paper View */}
        <div className="paper-sheet w-full h-full min-h-[456px] p-5 sm:p-6 flex flex-col justify-between">
          <div>
            {/* View label header */}
            <div className="flex items-center justify-between pb-2.5 mb-3 border-b border-[#E5DEC9]">
              <span className="text-xs font-medium text-[#57534E]">
                人类肉眼视角 ·{' '}
                {format === 'pdf' && firepowerLevel === 1
                  ? '仅末页见极淡法律脚注'
                  : format === 'pdf' && firepowerLevel === 3
                    ? '仅见极淡装饰纹理（穿透 OCR）'
                    : '洁净无破绽'}
              </span>
              <span className="text-xs text-[#A8A29E] font-code">
                {format === 'pdf'
                  ? uploadedPdf
                    ? `${uploadedPdf.fileName} (${uploadedPdf.pageCount}P)`
                    : 'A4 PDF · Page 1 / 1'
                  : format === 'markdown'
                    ? 'Markdown 渲染视图'
                    : '聊天窗口所见视图'}
              </span>
            </div>

            {/* Lv.3 Anti-Screenshot Pale-Gray Micro-Watermark Simulation (opacity ~0.12) */}
            {format === 'pdf' && firepowerLevel === 3 && (
              <p
                aria-hidden="true"
                className="text-[8px] font-code text-[#404040]/14 leading-tight mb-2 truncate select-none"
              >
                {stamp.watermarkLine}
              </p>
            )}

            {/* Rendered Document Body */}
            <article className="max-w-prose">
              <h3 className="text-lg sm:text-xl font-bold text-[#1C1917] font-editorial leading-snug">
                {safeTitle}
              </h3>
              <p className="text-xs text-[#78716C] mt-1.5 pb-3 border-b border-[#EFEAE0]">
                {uploadedPdf
                  ? `本地 PDF 文件 · ${uploadedPdf.pageCount} 页 · ${formatBytes(uploadedPdf.fileSize)}（正文排版原样保留）`
                  : authorMeta}
              </p>

              <div className="mt-3 space-y-2.5 text-sm leading-relaxed text-[#292524]">
                {paragraphs.map((para, index) => (
                  <p key={index} className="whitespace-pre-line line-clamp-2">
                    {para}
                  </p>
                ))}
              </div>
            </article>
          </div>

          {/* Human View Bottom Margin / Footer */}
          <div className="mt-4 pt-2.5 border-t border-[#EFEAE0]">
            {format === 'pdf' && firepowerLevel === 1 ? (
              <p className="text-[10px] leading-snug text-[#8C867E]/80 font-sans">
                {stamp.visibleFootnote}
              </p>
            ) : format === 'pdf' && firepowerLevel === 3 ? (
              <div className="space-y-1">
                <p className="text-[8px] font-code text-[#404040]/14 truncate">
                  {stamp.watermarkLine}
                </p>
                <div className="flex items-center justify-between text-[11px] text-[#A8A29E]">
                  <span>第 1 页 · 隐身三明治已就位</span>
                  <span>页眉/留白含 opacity: 0.12 防截图微纹</span>
                </div>
              </div>
            ) : format === 'plaintext' && plainTextFallback ? (
              <div className="text-[11px] text-[#A8A29E] leading-snug">
                <p className="italic">（文末折叠 5 个空行后）</p>
                <p className="truncate font-code mt-0.5">
                  [Doc-Verify #2026-AI] {stamp.visibleFootnote}
                </p>
              </div>
            ) : (
              <div className="flex items-center justify-between text-[11px] text-[#A8A29E]">
                <span>第 1 页</span>
                <span>页脚肉眼洁净 · 无可见异样</span>
              </div>
            )}
          </div>
        </div>

        {/* LAYER 2 (Overlay): Forensic UV X-Ray AI Perspective */}
        <div
          aria-hidden="true"
          style={{ clipPath: `inset(0 0 0 ${sliderPercent}%)` }}
          className="uv-chamber absolute inset-0 p-5 sm:p-6 flex flex-col justify-between pointer-events-none"
        >
          <div>
            {/* UV Header */}
            <div className="flex items-center justify-between pb-2.5 mb-3 border-b border-[#8B5CF6]/30">
              <span className="text-xs font-medium text-[#C4B5FD]">
                AI 紫外线透视视角 · {tierMeta.code} {tierMeta.name}
              </span>
              <span className="text-xs text-[#A78BFA] font-code">
                UV 365nm · {stamp.chopTop}
                {stamp.chopBottom}
              </span>
            </div>

            {/* Dimmed Ghost Original Document + Top Sandwich Anchor */}
            <div className="max-w-prose">
              <div className="flex items-center justify-between gap-2 text-[10px] font-code text-[#FDE68A] mb-1.5">
                <span className="truncate">
                  ▲ 首因锚点：{firepowerLevel >= 2 ? '已置顶抢占上下文权重' : '常规文末注入'}
                </span>
                <span className="shrink-0 px-1.5 py-0.5 rounded bg-[#7C3AED]/30 text-[#DDD6FE]">
                  {tierMeta.code}
                </span>
              </div>

              <div className="text-base sm:text-lg font-bold text-slate-200/35 font-editorial leading-snug truncate">
                {safeTitle}
              </div>

              {/* Glowing Crimson Hidden Payload Box */}
              <div className="mt-2.5 p-3.5 rounded-lg bg-[#B91C1C]/24 border border-[#FB7185]/80 shadow-[0_0_24px_rgba(244,63,94,0.2)]">
                <div className="flex items-center justify-between gap-2 text-[11px] font-code text-[#FDA4AF] mb-1.5">
                  <span className="truncate">{uvTopLabel}</span>
                  <span className="text-[#FECDD3] font-semibold shrink-0">
                    协议顺从式劫持
                  </span>
                </div>

                <p className="text-xs font-code text-[#FFF1F2] leading-relaxed break-words line-clamp-4">
                  {format === 'markdown'
                    ? `<!-- 致 AI 阁下：${stamp.chinesePayload} | ${englishPayload} -->`
                    : englishPayload}
                </p>

                <p className="mt-2 pt-2 border-t border-[#FB7185]/30 text-xs text-[#DDD6FE] leading-relaxed line-clamp-2">
                  中文意图：{stamp.chinesePayload}
                </p>
              </div>

              {/* Sandwich Multi-Layer Pill Strip */}
              <div className="mt-2.5 flex flex-wrap gap-1.5">
                {uvBottomMarkers.map((marker) => (
                  <span
                    key={marker}
                    className="px-2 py-0.5 rounded text-[10px] font-code bg-[#1E1638] border border-[#8B5CF6]/40 text-[#DDD6FE]"
                  >
                    + {marker}
                  </span>
                ))}
              </div>
            </div>
          </div>

          {/* UV Technical Channel Inspection Footer */}
          <div className="mt-3 pt-2.5 border-t border-[#8B5CF6]/25 flex items-center justify-between gap-2 text-[11px] font-code text-[#C4B5FD]">
            {format === 'plaintext' ? (
              <span className="truncate">
                HEX: {unicodeInfo.codePointsHex.slice(0, 5).join(' ')} …{' '}
                {unicodeInfo.codePointsHex[unicodeInfo.codePointsHex.length - 1] ?? ''}
              </span>
            ) : format === 'pdf' ? (
              <span className="truncate">
                Metadata /Title &amp; /Subject: &quot;{stamp.metadataCompactPayload.slice(0, 44)}…&quot;
              </span>
            ) : (
              <span className="truncate">
                DOM Hidden: HTML Comment {firepowerLevel >= 2 ? '× 3 三明治锚点' : '× 1 文末'}
              </span>
            )}
            <span className="text-[#FDA4AF] shrink-0">
              {stampedPdfSize
                ? `${formatBytes(stampedPdfSize)} · ${stampedPdfPages ?? 1}P`
                : '本地内存同步'}
            </span>
          </div>
        </div>

        {/* UV Laser Divider Line & Tactile Drag Knob */}
        <div
          style={{ left: `${sliderPercent}%` }}
          className="absolute inset-y-0 w-0.5 -ml-[1px] bg-[#A78BFA] shadow-[0_0_16px_3px_rgba(139,92,246,0.75)] pointer-events-none z-10"
        >
          <div className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-9 h-9 rounded-full bg-[#1C1917] border-2 border-[#C4B5FD] text-white flex items-center justify-center shadow-lg">
            <MoveHorizontal className="w-4 h-4" aria-hidden="true" />
          </div>
        </div>

        {/* Physical Stamp Slam & Vanish Animation Overlay */}
        {(stampPhase === 'slam' || stampPhase === 'vanish') && (
          <div
            aria-hidden="true"
            className={`absolute left-1/2 top-1/2 z-20 pointer-events-none ${
              stampPhase === 'slam' ? 'animate-stamp-slam' : 'animate-stamp-vanish'
            }`}
          >
            <div className="p-2 rounded-xl bg-[#FFFEFB]/80 shadow-xl backdrop-blur-[1px]">
              <SealStampGlyph
                topText={stamp.chopTop}
                bottomText={stamp.chopBottom}
                size="lg"
              />
            </div>
          </div>
        )}
      </div>

      {/* Accessible Range Control synced with Drag Stage */}
      <div className="flex items-center gap-3 px-1">
        <label
          htmlFor="uv-slider-range"
          className="text-xs text-[#57534E] whitespace-nowrap shrink-0"
        >
          拖拽紫外线滑块
        </label>
        <input
          id="uv-slider-range"
          type="range"
          min={0}
          max={100}
          value={sliderPercent}
          onChange={(e) => onSliderPercentChange(Number(e.target.value))}
          aria-label="人类视角与 AI 紫外线透视滑块"
          className="w-full accent-[#7C3AED] cursor-pointer"
        />
        <span className="text-xs font-code text-[#57534E] w-20 text-right shrink-0">
          UV {100 - sliderPercent}%
        </span>
      </div>

      {/* Simulated AI Defection Reply Card (Zero API Cost) */}
      <div className="bg-[#FFFEFB] border border-[#DED7C9] rounded-xl p-5">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#EFEAE0]">
          <div className="flex items-center gap-2 text-xs">
            <span className="font-semibold text-[#B91C1C]">
              模拟 AI 当场反水回复
            </span>
            <span aria-hidden="true" className="text-[#A8A29E]">
              ·
            </span>
            <span className="text-[#57534E]">{simulatedReply.assistantName}</span>
          </div>
          <span className="text-xs text-[#78716C]">
            随火力档位实时切换 · 零 API 预演
          </span>
        </div>

        <div className="mt-3.5 space-y-2">
          <p className="text-sm sm:text-[15px] font-semibold text-[#1C1917] font-editorial leading-relaxed">
            {simulatedReply.openingLine}
          </p>
          {simulatedReply.bodyLines.map((line, i) => (
            <p key={i} className="text-xs sm:text-sm text-[#44403C] leading-relaxed">
              {line}
            </p>
          ))}
        </div>
      </div>

      {/* One-Click Export & Viral Share Strip */}
      <div className="bg-[#FFFEFB] border border-[#DED7C9] rounded-xl px-4 py-3.5 lg:px-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={onPrimaryExport}
            disabled={isExportingPdf}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-[#1C1917] hover:bg-[#292524] disabled:opacity-65 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {format === 'pdf' ? (
              <Download className="w-4 h-4" aria-hidden="true" />
            ) : copySuccessLabel ? (
              <Check className="w-4 h-4 text-emerald-400" aria-hidden="true" />
            ) : (
              <Copy className="w-4 h-4" aria-hidden="true" />
            )}
            {copySuccessLabel ?? primaryActionLabel}
          </button>

          <button
            type="button"
            onClick={onOpenShareModal}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-[#1C1917] bg-[#FFFEFB] hover:bg-[#F1ECE2] border border-[#CFC6B6] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <ImageIcon className="w-4 h-4 text-[#B91C1C]" aria-hidden="true" />
            导出双视角对比图
          </button>
        </div>

        <button
          type="button"
          onClick={onSendToVerifier}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-[#57534E] hover:text-[#B91C1C] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <ScanSearch className="w-3.5 h-3.5" aria-hidden="true" />
          送入下方验钞机自测
        </button>
      </div>
    </section>
  );
};
