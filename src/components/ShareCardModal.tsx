import React, { useEffect, useMemo, useState } from 'react';
import { Download, X } from 'lucide-react';
import type { FirepowerLevel, OutputFormat, StampTemplate } from '../core/stamps';
import {
  renderShareCardDataUrl,
  type ShareAspect,
} from '../utils/shareCardCanvas';

interface ShareCardModalProps {
  open: boolean;
  onClose: () => void;
  docTitle: string;
  docBody: string;
  stamp: StampTemplate;
  format: OutputFormat;
  firepowerLevel: FirepowerLevel;
  englishPayload: string;
}

export const ShareCardModal: React.FC<ShareCardModalProps> = ({
  open,
  onClose,
  docTitle,
  docBody,
  stamp,
  format,
  firepowerLevel,
  englishPayload,
}) => {
  const [aspect, setAspect] = useState<ShareAspect>('3:4');

  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, onClose]);

  const dataUrl = useMemo(() => {
    if (!open) return '';
    return renderShareCardDataUrl({
      aspect,
      docTitle,
      docBody,
      stamp,
      format,
      firepowerLevel,
      englishPayload,
    });
  }, [open, aspect, docTitle, docBody, stamp, format, firepowerLevel, englishPayload]);

  if (!open) return null;

  const handleDownload = () => {
    if (!dataUrl) return;
    const link = document.createElement('a');
    link.href = dataUrl;
    const safeName = (docTitle.trim() || '致AI阁下').replace(/[\\/:*?"<>|]/g, '');
    link.download = `${safeName}-双视角对比图-${aspect.replace(':', 'x')}.png`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="share-card-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#1C1917]/65 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        className="w-full max-w-3xl bg-[#FFFEFB] border border-[#DED7C9] rounded-xl overflow-hidden shadow-2xl flex flex-col max-h-[92vh]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div className="flex items-center justify-between gap-4 px-6 py-4 border-b border-[#EBE5D9]">
          <div>
            <h2
              id="share-card-modal-title"
              className="text-base font-bold text-[#1C1917] font-editorial"
            >
              导出双视角对比图
            </h2>
            <p className="text-xs text-[#78716C] mt-0.5">
              左侧人类洁净视图 · 右侧 AI 紫外线显形与反水实录，免拼图直发社区
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="关闭导出窗口"
            className="p-2 rounded-lg text-[#57534E] hover:text-[#1C1917] hover:bg-[#F1ECE2] transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        {/* Aspect Ratio Switcher */}
        <div className="px-6 py-3 bg-[#F7F4ED] border-b border-[#EBE5D9] flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-1 p-1 bg-[#EAE4D7] rounded-lg">
            <button
              type="button"
              onClick={() => setAspect('3:4')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                aspect === '3:4'
                  ? 'bg-[#FFFEFB] text-[#1C1917] shadow-xs'
                  : 'text-[#57534E] hover:text-[#1C1917]'
              }`}
            >
              3:4 竖版（小红书 / 朋友圈）
            </button>
            <button
              type="button"
              onClick={() => setAspect('4:3')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                aspect === '4:3'
                  ? 'bg-[#FFFEFB] text-[#1C1917] shadow-xs'
                  : 'text-[#57534E] hover:text-[#1C1917]'
              }`}
            >
              4:3 横版（即刻 / X）
            </button>
          </div>

          <button
            type="button"
            onClick={handleDownload}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#B91C1C] hover:bg-[#991B1B] rounded-lg transition-colors whitespace-nowrap cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            保存高清 PNG
          </button>
        </div>

        {/* Rendered Preview */}
        <div className="p-6 overflow-y-auto flex items-center justify-center bg-[#EFEAE0]">
          {dataUrl ? (
            <img
              src={dataUrl}
              alt="人类肉眼视角与 AI 紫外线透视双视角对比卡片预览"
              className={`rounded-lg border border-[#D6CEBE] shadow-md ${
                aspect === '3:4' ? 'max-h-[58vh] w-auto' : 'max-w-full max-h-[58vh] w-auto'
              }`}
            />
          ) : (
            <p className="text-sm text-[#57534E]">正在渲染对比卡片……</p>
          )}
        </div>
      </div>
    </div>
  );
};
