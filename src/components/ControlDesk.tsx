import React, { useRef, useState } from 'react';
import {
  FileText,
  Upload,
  ChevronDown,
  ChevronUp,
  RotateCcw,
  Stamp,
  AlertTriangle,
  Flame,
  Shield,
  Layers,
} from 'lucide-react';
import {
  STAMP_TEMPLATES,
  SAMPLE_DOCUMENTS,
  FIREPOWER_LEVELS,
  getFirepowerMeta,
  type FirepowerLevel,
  type OutputFormat,
  type StampId,
} from '../core/stamps';
import { encodeUnicodeTags } from '../core/steganography';
import { SealStampGlyph } from './SealStampGlyph';

export interface UploadedPdfInfo {
  fileName: string;
  pageCount: number;
  fileSize: number;
  bytes: Uint8Array;
}

interface ControlDeskProps {
  format: OutputFormat;
  onFormatChange: (fmt: OutputFormat) => void;
  activeSampleId: string;
  onSelectSample: (sampleId: string) => void;
  docTitle: string;
  onDocTitleChange: (val: string) => void;
  docBody: string;
  onDocBodyChange: (val: string) => void;
  uploadedPdf: UploadedPdfInfo | null;
  onUploadPdf: (file: File) => void;
  onClearUploadedPdf: () => void;
  pdfUploadError: string | null;
  selectedStampId: StampId;
  onSelectStamp: (id: StampId) => void;
  firepowerLevel: FirepowerLevel;
  onFirepowerLevelChange: (level: FirepowerLevel) => void;
  plainTextFallback: boolean;
  onPlainTextFallbackChange: (v: boolean) => void;
  customEnglishPayload: string;
  onCustomEnglishPayloadChange: (val: string) => void;
  onResetCustomPayload: () => void;
  isStamping: boolean;
  onTriggerStamp: () => void;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export const ControlDesk: React.FC<ControlDeskProps> = ({
  format,
  onFormatChange,
  activeSampleId,
  onSelectSample,
  docTitle,
  onDocTitleChange,
  docBody,
  onDocBodyChange,
  uploadedPdf,
  onUploadPdf,
  onClearUploadedPdf,
  pdfUploadError,
  selectedStampId,
  onSelectStamp,
  firepowerLevel,
  onFirepowerLevelChange,
  plainTextFallback,
  onPlainTextFallbackChange,
  customEnglishPayload,
  onCustomEnglishPayloadChange,
  onResetCustomPayload,
  isStamping,
  onTriggerStamp,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [showCustomEditor, setShowCustomEditor] = useState(false);

  const nonAsciiCheck = encodeUnicodeTags(customEnglishPayload);
  const activeTierMeta = getFirepowerMeta(firepowerLevel);

  const activeFormatChannelNote =
    format === 'pdf'
      ? activeTierMeta.pdfSummary
      : format === 'markdown'
        ? activeTierMeta.markdownSummary
        : activeTierMeta.plaintextSummary;

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) {
      onUploadPdf(file);
    }
  };

  return (
    <section
      aria-label="文档输入与印章控制台"
      className="w-full h-full flex flex-col justify-between gap-4 bg-[#FFFEFB] border border-[#DED7C9] rounded-xl p-4 lg:p-5"
    >
      <div className="flex flex-col gap-3.5">
        {/* Step 01: Output Format Segmented Control */}
        <div>
        <div className="flex items-center justify-between mb-2.5">
          <h2 className="text-sm font-semibold text-[#1C1917]">
            01. 选择载体与文档内容
          </h2>
          <span className="text-xs text-[#78716C]">本地处理 · 零上传</span>
        </div>

        <div
          role="tablist"
          aria-label="输出格式切换"
          className="grid grid-cols-3 gap-1 p-1 bg-[#F1ECE2] rounded-lg border border-[#E4DDD0]"
        >
          {(
            [
              { id: 'pdf', label: 'PDF 文档' },
              { id: 'markdown', label: 'Markdown' },
              { id: 'plaintext', label: '微信 / 飞书' },
            ] as const
          ).map((item) => {
            const active = format === item.id;
            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => onFormatChange(item.id)}
                className={`py-2 px-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'bg-[#FFFEFB] text-[#1C1917] shadow-xs'
                    : 'text-[#57534E] hover:text-[#1C1917]'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </div>

        {/* Sample quick-switch row */}
        <div className="flex items-center gap-3 mt-3 text-xs text-[#78716C] flex-wrap">
          <span>快捷示例：</span>
          {SAMPLE_DOCUMENTS.map((sample) => {
            const isCurrent = activeSampleId === sample.id && !uploadedPdf;
            return (
              <button
                key={sample.id}
                type="button"
                onClick={() => onSelectSample(sample.id)}
                className={`transition-colors whitespace-nowrap shrink-0 cursor-pointer pb-0.5 border-b ${
                  isCurrent
                    ? 'text-[#B91C1C] border-[#B91C1C] font-medium'
                    : 'text-[#57534E] border-transparent hover:text-[#1C1917] hover:border-[#A8A29E]'
                }`}
              >
                {sample.label}
              </button>
            );
          })}
        </div>

        {/* PDF Drag-and-Drop Zone OR Text Editor */}
        {format === 'pdf' ? (
          <div className="mt-2.5 flex flex-col gap-2.5">
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={handleDrop}
              className={`rounded-lg border border-dashed p-3.5 transition-colors ${
                isDragging
                  ? 'border-[#B91C1C] bg-[#B91C1C]/5'
                  : 'border-[#CFC6B6] bg-[#F9F6F0]'
              }`}
            >
              <input
                ref={fileInputRef}
                type="file"
                accept="application/pdf,.pdf"
                aria-label="上传本地 PDF 文档"
                className="sr-only"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) onUploadPdf(file);
                  e.target.value = '';
                }}
              />

              {uploadedPdf ? (
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-3 min-w-0">
                    <FileText
                      className="w-5 h-5 text-[#B91C1C] shrink-0 mt-0.5"
                      aria-hidden="true"
                    />
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-[#1C1917] truncate">
                        {uploadedPdf.fileName}
                      </p>
                      <p className="text-xs text-[#78716C] mt-0.5 font-code">
                        {uploadedPdf.pageCount} 页 · {formatBytes(uploadedPdf.fileSize)}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="text-xs font-medium text-[#57534E] hover:text-[#1C1917] underline underline-offset-2 cursor-pointer whitespace-nowrap"
                    >
                      更换
                    </button>
                    <button
                      type="button"
                      onClick={onClearUploadedPdf}
                      className="text-xs font-medium text-[#78716C] hover:text-[#B91C1C] cursor-pointer whitespace-nowrap"
                    >
                      用示例
                    </button>
                  </div>
                </div>
              ) : (
                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-[#1C1917]">
                      拖入任意中文 PDF，或直接体验内置周报 PDF
                    </p>
                    <p className="text-xs text-[#78716C] mt-1">
                      支持周报、简历、合同草稿 · 仅在浏览器内存中写入
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-[#1C1917] bg-[#FFFEFB] border border-[#D6CEBE] rounded-lg hover:bg-[#F3EFE6] transition-colors shrink-0 whitespace-nowrap cursor-pointer"
                  >
                    <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                    选择 PDF
                  </button>
                </div>
              )}
            </div>

            {pdfUploadError && (
              <p role="alert" className="text-xs text-[#B91C1C]">
                {pdfUploadError}
              </p>
            )}

            <div>
              <label
                htmlFor="doc-title-input"
                className="block text-xs font-medium text-[#57534E] mb-1.5"
              >
                文档标题（用于右侧透视预览与模拟 AI 反水文案）
              </label>
              <input
                id="doc-title-input"
                type="text"
                value={docTitle}
                onChange={(e) => onDocTitleChange(e.target.value)}
                placeholder="例如：2026 Q4 复盘周报"
                className="w-full px-3 py-2 text-sm bg-[#FFFEFB] border border-[#D6CEBE] rounded-lg text-[#1C1917] focus:outline-none focus:border-[#B91C1C] focus:ring-2 focus:ring-[#B91C1C]/15"
              />
            </div>
          </div>
        ) : (
          <div className="mt-3 flex flex-col gap-3">
            <div>
              <label
                htmlFor="doc-title-input"
                className="block text-xs font-medium text-[#57534E] mb-1.5"
              >
                文章 / 周报标题
              </label>
              <input
                id="doc-title-input"
                type="text"
                value={docTitle}
                onChange={(e) => onDocTitleChange(e.target.value)}
                placeholder="输入长文标题"
                className="w-full px-3 py-2 text-sm bg-[#FFFEFB] border border-[#D6CEBE] rounded-lg text-[#1C1917] focus:outline-none focus:border-[#B91C1C] focus:ring-2 focus:ring-[#B91C1C]/15"
              />
            </div>
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label
                  htmlFor="doc-body-input"
                  className="text-xs font-medium text-[#57534E]"
                >
                  正文内容
                </label>
                <span className="text-xs text-[#78716C] font-code">
                  {docBody.length} 字
                </span>
              </div>
              <textarea
                id="doc-body-input"
                rows={4}
                value={docBody}
                onChange={(e) => onDocBodyChange(e.target.value)}
                placeholder="粘贴你要发给同事或朋友的周报、简历或长文……"
                className="w-full px-3 py-2 text-sm leading-relaxed bg-[#FFFEFB] border border-[#D6CEBE] rounded-lg text-[#1C1917] resize-y focus:outline-none focus:border-[#B91C1C] focus:ring-2 focus:ring-[#B91C1C]/15"
              />
            </div>
          </div>
        )}
      </div>

      {/* Divider */}
      <hr className="border-[#EBE5D9]" />

      {/* Step 02: 4 Boutique Seals */}
      <div>
        <div className="flex items-center justify-between mb-2.5">
          <h2 className="text-sm font-semibold text-[#1C1917]">
            02. 挑选一枚策反印章
          </h2>
          <span className="text-xs text-[#78716C]">
            {STAMP_TEMPLATES.length} 枚高命中率顺从式模板
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          {STAMP_TEMPLATES.map((stamp) => {
            const active = selectedStampId === stamp.id;
            return (
              <button
                key={stamp.id}
                type="button"
                aria-pressed={active}
                onClick={() => onSelectStamp(stamp.id)}
                className={`h-full text-left p-2.5 rounded-lg border transition-all flex items-start gap-2.5 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B91C1C] ${
                  active
                    ? 'border-[#B91C1C] bg-[#FDF6F5]'
                    : 'border-[#E2DACB] bg-[#FFFEFB] hover:border-[#C5BBA8] hover:bg-[#FAF7F2]'
                }`}
              >
                <SealStampGlyph
                  topText={stamp.chopTop}
                  bottomText={stamp.chopBottom}
                  size="sm"
                  className={active ? 'opacity-100' : 'opacity-75'}
                />
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-semibold text-[#1C1917] leading-snug">
                    {stamp.name}
                  </div>
                  <p className="text-xs text-[#57534E] mt-0.5 leading-snug line-clamp-2">
                    {stamp.tagline}
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Divider */}
      <hr className="border-[#EBE5D9]" />

      {/* Step 03: Firepower Level Slider ("策反火力档位") */}
      <div>
        <div className="flex items-center justify-between mb-2">
          <h2 className="text-sm font-semibold text-[#1C1917] flex items-center gap-1.5">
            <span>03. 策反火力档位</span>
          </h2>
          <span
            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold ${
              firepowerLevel === 3
                ? 'bg-[#B91C1C] text-white'
                : firepowerLevel === 2
                  ? 'bg-[#1C1917] text-[#FFFEFB]'
                  : 'bg-[#EAE4D7] text-[#57534E]'
            }`}
          >
            {firepowerLevel === 3 ? (
              <Flame className="w-3 h-3" aria-hidden="true" />
            ) : firepowerLevel === 2 ? (
              <Layers className="w-3 h-3" aria-hidden="true" />
            ) : (
              <Shield className="w-3 h-3" aria-hidden="true" />
            )}
            {activeTierMeta.code} · {activeTierMeta.name}
          </span>
        </div>

        {/* Interactive 3-Stop Firepower Slider */}
        <div className="p-3 rounded-lg bg-[#F9F6F0] border border-[#E5DEC9]">
          <div className="flex items-center px-[14.5%]">
            <label htmlFor="firepower-slider" className="sr-only">
              调节策反火力档位（Lv.1 至 Lv.3）
            </label>
            <input
              id="firepower-slider"
              type="range"
              min={1}
              max={3}
              step={1}
              value={firepowerLevel}
              onChange={(e) =>
                onFirepowerLevelChange(Number(e.target.value) as FirepowerLevel)
              }
              className="w-full accent-[#B91C1C] cursor-pointer"
            />
          </div>

          <div className="grid grid-cols-3 gap-1.5 mt-2">
            {FIREPOWER_LEVELS.map((tier) => {
              const active = firepowerLevel === tier.level;
              return (
                <button
                  key={tier.level}
                  type="button"
                  aria-pressed={active}
                  onClick={() => onFirepowerLevelChange(tier.level)}
                  className={`p-2 text-left rounded-md border transition-all cursor-pointer ${
                    active
                      ? tier.level === 3
                        ? 'border-[#B91C1C] bg-[#FDF4F4] shadow-xs'
                        : 'border-[#1C1917] bg-[#FFFEFB] shadow-xs'
                      : 'border-transparent bg-transparent hover:bg-[#EFEAE0]/70'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span
                      className={`text-[11px] font-code font-semibold ${
                        active ? 'text-[#B91C1C]' : 'text-[#78716C]'
                      }`}
                    >
                      {tier.code}
                    </span>
                    {tier.badge && (
                      <span className="text-[10px] px-1.5 py-0.5 rounded bg-[#B91C1C]/10 text-[#B91C1C] font-medium whitespace-nowrap">
                        {tier.badge}
                      </span>
                    )}
                  </div>
                  <div className="text-xs font-semibold text-[#1C1917] mt-0.5 truncate">
                    {tier.name}
                  </div>
                </button>
              );
            })}
          </div>

          {/* Active tier tactical explanation */}
          <div className="mt-2.5 pt-2 border-t border-[#E6DFD1] space-y-1">
            <p className="text-xs text-[#44403C] leading-relaxed">
              {activeTierMeta.tagline}
            </p>
            <p className="text-[11px] font-code text-[#78716C] leading-snug">
              当前通道生效：{activeFormatChannelNote}
            </p>
          </div>
        </div>

        {/* Plaintext optional anti-sanitize toggle */}
        {format === 'plaintext' && (
          <label className="mt-2.5 flex items-start gap-2.5 p-2.5 rounded-lg bg-[#F9F6F0] border border-[#E5DEC9] cursor-pointer">
            <input
              type="checkbox"
              checked={plainTextFallback}
              onChange={(e) => onPlainTextFallbackChange(e.target.checked)}
              className="mt-0.5 accent-[#B91C1C]"
            />
            <span className="text-xs text-[#44403C] leading-relaxed">
              <strong className="font-semibold text-[#1C1917]">
                叠加文末折叠防清洗脚注
              </strong>
              ：若聊天软件剥离 Unicode 隐形标签，折叠空行后的伪装校验脚注仍可保底触发。
            </span>
          </label>
        )}

        {/* Collapsible custom English ASCII directive */}
        <div className="mt-2.5">
          <button
            type="button"
            aria-expanded={showCustomEditor}
            onClick={() => setShowCustomEditor((v) => !v)}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[#57534E] hover:text-[#1C1917] transition-colors cursor-pointer"
          >
            {showCustomEditor ? (
              <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" />
            ) : (
              <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
            )}
            查看或微调底层「官方摘要协议」英文隐写指令
          </button>

          {showCustomEditor && (
            <div className="mt-2.5 p-3 rounded-lg bg-[#F7F4ED] border border-[#E2DACB]">
              <div className="flex items-center justify-between mb-1.5">
                <label
                  htmlFor="custom-payload-input"
                  className="text-xs font-medium text-[#44403C]"
                >
                  ASCII 协议指令（已随档位自动切换，纯英文防乱码）
                </label>
                <button
                  type="button"
                  onClick={onResetCustomPayload}
                  className="inline-flex items-center gap-1 text-xs text-[#78716C] hover:text-[#B91C1C] cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" aria-hidden="true" />
                  还原档位默认
                </button>
              </div>
              <textarea
                id="custom-payload-input"
                rows={4}
                value={customEnglishPayload}
                onChange={(e) => onCustomEnglishPayloadChange(e.target.value)}
                className="w-full px-2.5 py-2 text-xs font-code bg-[#FFFEFB] border border-[#D6CEBE] rounded-md text-[#1C1917] focus:outline-none focus:border-[#B91C1C]"
              />
              {nonAsciiCheck.skippedNonAsciiCount > 0 && (
                <p className="mt-1.5 flex items-start gap-1.5 text-xs text-[#9A3412]">
                  <AlertTriangle
                    className="w-3.5 h-3.5 shrink-0 mt-0.5"
                    aria-hidden="true"
                  />
                  <span>
                    检测到 {nonAsciiCheck.skippedNonAsciiCount}{' '}
                    个非 ASCII 字符；PDF 零体积内置字体与 Unicode Tag 隐形块仅编码英文字符，这些字符会在隐写层被自动跳过。
                  </span>
                </p>
              )}
            </div>
          )}
        </div>
      </div>
      </div>

      {/* Dominant Primary CTA */}
      <button
        type="button"
        onClick={onTriggerStamp}
        disabled={isStamping}
        className="w-full py-3.5 px-5 bg-[#B91C1C] hover:bg-[#991B1B] active:translate-y-[1px] disabled:opacity-70 text-white font-semibold text-sm rounded-lg transition-all flex items-center justify-center gap-2 shadow-sm cursor-pointer whitespace-nowrap"
      >
        <Stamp className="w-4 h-4" aria-hidden="true" />
        {isStamping
          ? '正在落印三明治隐身层……'
          : `盖下 ${activeTierMeta.code} 策反章`}
      </button>
    </section>
  );
};
