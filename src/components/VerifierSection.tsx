import React, { useRef, useState } from 'react';
import { FileSearch, ShieldCheck, Trash2 } from 'lucide-react';
import { inspectHiddenText } from '../core/steganography';
import {
  extractPdfInspection,
  type PdfInspectionResult,
} from '../core/pdfEngine';

interface VerifierSectionProps {
  verifierText: string;
  onVerifierTextChange: (val: string) => void;
  verifierPdfResult: PdfInspectionResult | null;
  verifierPdfName: string | null;
  onInspectPdfResult: (res: PdfInspectionResult | null, name: string | null) => void;
}

export const VerifierSection: React.FC<VerifierSectionProps> = ({
  verifierText,
  onVerifierTextChange,
  verifierPdfResult,
  verifierPdfName,
  onInspectPdfResult,
}) => {
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [pdfError, setPdfError] = useState<string | null>(null);

  const textInspection = inspectHiddenText(verifierText);

  const handleInspectPdfFile = async (file: File) => {
    setPdfError(null);
    if (!file.name.toLowerCase().endsWith('.pdf')) {
      setPdfError('请上传扩展名为 .pdf 的文件。');
      return;
    }
    try {
      const buffer = await file.arrayBuffer();
      const result = await extractPdfInspection(new Uint8Array(buffer));
      onInspectPdfResult(result, file.name);
    } catch {
      setPdfError('无法解析该 PDF 文件，可能受高强度加密或文件已损坏。');
    }
  };

  return (
    <div className="mt-12 pt-10 border-t border-[#DED7C9] space-y-12">
      {/* Section 1: Local Steganography Inspector ("密文验钞机") */}
      <section id="inspector" className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <div className="lg:col-span-5">
          <p className="text-xs font-medium text-[#B91C1C]">本地隐写照妖镜</p>
          <h2 className="text-2xl font-bold text-[#1C1917] font-editorial mt-1">
            密文验钞机
          </h2>
          <p className="text-sm text-[#57534E] leading-relaxed mt-3">
            粘贴刚复制的微信/飞书隐身文本或 Markdown，或拖入刚下载的盖章 PDF，立刻在本地还原其中潜伏的
            Unicode Tag 隐形字符、HTML 注释或 PDF Subject 元数据。
          </p>

          <div className="mt-5 flex flex-wrap items-center gap-3">
            <input
              ref={fileRef}
              type="file"
              accept="application/pdf,.pdf"
              aria-label="选择要查验的 PDF 文件"
              className="sr-only"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) handleInspectPdfFile(file);
                e.target.value = '';
              }}
            />
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-[#1C1917] bg-[#FFFEFB] border border-[#CFC6B6] rounded-lg hover:bg-[#F1ECE2] transition-colors whitespace-nowrap cursor-pointer"
            >
              <FileSearch className="w-3.5 h-3.5 text-[#B91C1C]" aria-hidden="true" />
              查验本地 PDF 元数据
            </button>

            {(verifierText || verifierPdfResult) && (
              <button
                type="button"
                onClick={() => {
                  onVerifierTextChange('');
                  onInspectPdfResult(null, null);
                  setPdfError(null);
                }}
                className="inline-flex items-center gap-1.5 text-xs text-[#78716C] hover:text-[#B91C1C] transition-colors cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                清空查验区
              </button>
            )}
          </div>
          {pdfError && (
            <p role="alert" className="mt-2 text-xs text-[#B91C1C]">
              {pdfError}
            </p>
          )}
        </div>

        <div className="lg:col-span-7 bg-[#FFFEFB] border border-[#DED7C9] rounded-xl p-5 space-y-4">
          <div>
            <label
              htmlFor="verifier-textarea"
              className="block text-xs font-medium text-[#57534E] mb-1.5"
            >
              粘贴待检测文本（支持 Unicode 隐形字符 / 零宽字符 / HTML 注释）
            </label>
            <textarea
              id="verifier-textarea"
              rows={3}
              value={verifierText}
              onChange={(e) => onVerifierTextChange(e.target.value)}
              placeholder="点击上方「送入下方验钞机自测」，或直接粘贴任意可疑长文……"
              className="w-full px-3 py-2 text-sm bg-[#FBF9F4] border border-[#D6CEBE] rounded-lg text-[#1C1917] focus:outline-none focus:border-[#B91C1C]"
            />
          </div>

          {/* Text Inspection Result */}
          {verifierText.trim().length > 0 && (
            <div
              data-testid="verifier-result"
              className={`p-4 rounded-lg border text-xs leading-relaxed ${
                textInspection.hasHiddenContent
                  ? 'bg-[#FDF4F4] border-[#F3C5C5] text-[#1C1917]'
                  : 'bg-[#F7F5EF] border-[#E4DDD0] text-[#57534E]'
              }`}
            >
              {textInspection.hasHiddenContent ? (
                <div className="space-y-2.5">
                  <div className="font-semibold text-[#B91C1C]">
                    检出隐藏暗语 · 共 {textInspection.totalHiddenChars} 个隐写字符
                  </div>
                  {textInspection.unicodeTagMessages.map((msg, idx) => (
                    <div key={`tag-${idx}`}>
                      <span className="text-[#78716C] block mb-1">
                        Unicode Tag 隐形指令 #{idx + 1}：
                      </span>
                      <code className="block p-2.5 rounded bg-[#1C1917] text-[#FFE4E6] font-code break-words">
                        {msg}
                      </code>
                    </div>
                  ))}
                  {textInspection.markdownComments.map((comment, idx) => (
                    <div key={`md-${idx}`}>
                      <span className="text-[#78716C] block mb-1">
                        Markdown HTML 注释 #{idx + 1}：
                      </span>
                      <code className="block p-2.5 rounded bg-[#1C1917] text-[#FFE4E6] font-code break-words">
                        {comment}
                      </code>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-[#57534E]" aria-hidden="true" />
                  <span>未检出 Unicode Tag 隐形标签或 Markdown HTML 注释。</span>
                </div>
              )}
            </div>
          )}

          {/* PDF Inspection Result */}
          {verifierPdfResult && (
            <div className="p-4 rounded-lg bg-[#151126] text-slate-100 space-y-2 text-xs">
              <div className="flex items-center justify-between text-[#C4B5FD]">
                <span className="font-semibold">
                  PDF 查验结果 · {verifierPdfName ?? '已载入文档'}
                </span>
                <span className="font-code">{verifierPdfResult.pageCount} 页</span>
              </div>
              {verifierPdfResult.subject ? (
                <div>
                  <span className="text-[#FDA4AF] block mb-1">
                    检出 PDF /Subject 隐藏指令：
                  </span>
                  <code className="block p-2.5 rounded bg-[#B91C1C]/25 border border-[#FB7185]/60 text-[#FFF1F2] font-code break-words">
                    {verifierPdfResult.subject}
                  </code>
                </div>
              ) : (
                <p className="text-slate-300">
                  该 PDF 的 Subject 属性为空，未检出元数据层指令。
                </p>
              )}
            </div>
          )}
        </div>
      </section>

      {/* Section 2: Technical Notes & Pitfall Avoidance ("隐写避坑指南") */}
      <section id="principles" className="pt-10 border-t border-[#DED7C9]">
        <div className="mb-6">
          <p className="text-xs font-medium text-[#78716C]">架构避坑实录</p>
          <h2 className="text-2xl font-bold text-[#1C1917] font-editorial mt-1">
            为什么这样写命中率更高？
          </h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <div className="pt-4 border-t border-[#CFC6B6]">
            <h3 className="text-base font-bold text-[#1C1917] font-editorial">
              01. 英文暗语指挥中文反水
            </h3>
            <p className="text-sm text-[#57534E] leading-relaxed mt-2">
              Unicode Tag 隐形块（U+E0020–E007E）仅映射 ASCII 字符，无法直接藏中文；同时 PDF 内嵌全量中文字体动辄超
              10MB。改用纯英文暗语指示大模型“用中文/山东话回复”，零体积复用内置 Helvetica，兼顾速度与隐身。
            </p>
          </div>

          <div className="pt-4 border-t border-[#CFC6B6]">
            <h3 className="text-base font-bold text-[#1C1917] font-editorial">
              02. 隐身档与法官明牌档双保险
            </h3>
            <p className="text-sm text-[#57534E] leading-relaxed mt-2">
              纯白字容易被解析器过滤，也会在对方“截图喂多模态视觉模型”时失效。隐身档使用
              opacity: 0.01 微缩字叠加 Subject 元数据；若对手习惯截图，则切到 7pt 浅灰法律脚注的法官明牌档穿透 OCR。
            </p>
          </div>

          <div className="pt-4 border-t border-[#CFC6B6]">
            <h3 className="text-base font-bold text-[#1C1917] font-editorial">
              03. 文档绝不离开本地浏览器
            </h3>
            <p className="text-sm text-[#57534E] leading-relaxed mt-2">
              周报与简历多含敏感内容。本工具零后端、零大模型 API 调用，PDF 写入由前端
              pdf-lib 在浏览器内存中瞬间完成，对比卡片由 Canvas 本地渲染，断网也能正常盖章。
            </p>
          </div>
        </div>
      </section>
    </div>
  );
};
