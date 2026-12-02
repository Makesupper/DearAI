import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Image as ImageIcon } from 'lucide-react';
import {
  SAMPLE_DOCUMENTS,
  getStampById,
  getPayloadForFirepower,
  type FirepowerLevel,
  type OutputFormat,
  type StampId,
} from './core/stamps';
import { injectMarkdown, injectPlainText } from './core/steganography';
import {
  createSampleReportPdf,
  extractPdfInspection,
  stampPdfBytes,
  type PdfInspectionResult,
} from './core/pdfEngine';
import { playStampSound } from './utils/sound';
import { ControlDesk, type UploadedPdfInfo } from './components/ControlDesk';
import {
  UvInspectionStage,
  type StampAnimPhase,
} from './components/UvInspectionStage';
import { ShareCardModal } from './components/ShareCardModal';
import { VerifierSection } from './components/VerifierSection';

export default function App() {
  const initialSample = SAMPLE_DOCUMENTS[0];
  const initialStamp = getStampById('judge');
  const initialLevel: FirepowerLevel = 2;

  // Core document & stamp state
  const [format, setFormat] = useState<OutputFormat>('pdf');
  const [activeSampleId, setActiveSampleId] = useState<string>(initialSample.id);
  const [docTitle, setDocTitle] = useState<string>(initialSample.title);
  const [authorMeta, setAuthorMeta] = useState<string>(initialSample.authorMeta);
  const [docBody, setDocBody] = useState<string>(initialSample.body);

  const [uploadedPdf, setUploadedPdf] = useState<UploadedPdfInfo | null>(null);
  const [pdfUploadError, setPdfUploadError] = useState<string | null>(null);

  const [selectedStampId, setSelectedStampId] = useState<StampId>('judge');
  const [firepowerLevel, setFirepowerLevel] = useState<FirepowerLevel>(initialLevel);
  const [customEnglishPayload, setCustomEnglishPayload] = useState<string>(
    getPayloadForFirepower(initialStamp, initialLevel),
  );
  const [isCustomPayloadDirty, setIsCustomPayloadDirty] = useState<boolean>(false);
  const [plainTextFallback, setPlainTextFallback] = useState<boolean>(false);

  // Interactive UV inspection & stamp ceremony state
  const [sliderPercent, setSliderPercent] = useState<number>(56);
  const [stampPhase, setStampPhase] = useState<StampAnimPhase>('idle');
  const [hasStampedOnce, setHasStampedOnce] = useState<boolean>(false);
  const [soundMuted, setSoundMuted] = useState<boolean>(false);

  // Export & feedback state
  const [stampedPdfBytes, setStampedPdfBytes] = useState<Uint8Array | null>(null);
  const [stampedPdfPages, setStampedPdfPages] = useState<number | null>(null);
  const [isExportingPdf, setIsExportingPdf] = useState<boolean>(false);
  const [copySuccessLabel, setCopySuccessLabel] = useState<string | null>(null);
  const [shareModalOpen, setShareModalOpen] = useState<boolean>(false);

  // Local Verifier section state
  const [verifierText, setVerifierText] = useState<string>('');
  const [verifierPdfResult, setVerifierPdfResult] =
    useState<PdfInspectionResult | null>(null);
  const [verifierPdfName, setVerifierPdfName] = useState<string | null>(null);

  const timersRef = useRef<number[]>([]);

  const activeStamp = useMemo(
    () => getStampById(selectedStampId),
    [selectedStampId],
  );

  const activeSample = useMemo(
    () =>
      SAMPLE_DOCUMENTS.find((s) => s.id === activeSampleId) ??
      SAMPLE_DOCUMENTS[0],
    [activeSampleId],
  );

  const clearPendingTimers = useCallback(() => {
    for (const t of timersRef.current) {
      window.clearTimeout(t);
    }
    timersRef.current = [];
  }, []);

  useEffect(() => {
    return () => clearPendingTimers();
  }, [clearPendingTimers]);

  const handleSelectSample = (sampleId: string) => {
    const sample = SAMPLE_DOCUMENTS.find((s) => s.id === sampleId);
    if (!sample) return;
    setActiveSampleId(sample.id);
    setDocTitle(sample.title);
    setAuthorMeta(sample.authorMeta);
    setDocBody(sample.body);
    setUploadedPdf(null);
    setPdfUploadError(null);
    setStampedPdfBytes(null);
  };

  const handleSelectStamp = (id: StampId) => {
    setSelectedStampId(id);
    const nextStamp = getStampById(id);
    setIsCustomPayloadDirty(false);
    setCustomEnglishPayload(getPayloadForFirepower(nextStamp, firepowerLevel));
    setStampedPdfBytes(null);
  };

  const handleFirepowerLevelChange = (nextLevel: FirepowerLevel) => {
    setFirepowerLevel(nextLevel);
    if (!isCustomPayloadDirty) {
      setCustomEnglishPayload(getPayloadForFirepower(activeStamp, nextLevel));
    }
    setPlainTextFallback(nextLevel === 3);
    setStampedPdfBytes(null);
  };

  const handleUploadPdf = async (file: File) => {
    setPdfUploadError(null);
    if (
      file.type !== 'application/pdf' &&
      !file.name.toLowerCase().endsWith('.pdf')
    ) {
      setPdfUploadError('请选择合法的 PDF 文件（.pdf）。');
      return;
    }
    try {
      const arrayBuf = await file.arrayBuffer();
      const bytes = new Uint8Array(arrayBuf);
      const info = await extractPdfInspection(bytes);
      setUploadedPdf({
        fileName: file.name,
        pageCount: info.pageCount,
        fileSize: bytes.byteLength,
        bytes,
      });
      const baseTitle = file.name.replace(/\.pdf$/i, '');
      setDocTitle(info.title || baseTitle);
      setStampedPdfBytes(null);
    } catch {
      setPdfUploadError('读取该 PDF 失败，请确认文件未损坏或未设强加密保护。');
    }
  };

  const buildCurrentStampedPdf = useCallback(async () => {
    const sourceBytes = uploadedPdf
      ? uploadedPdf.bytes
      : await createSampleReportPdf(
          activeSample.pdfAsciiTitle,
          activeSample.pdfAsciiLines,
        );

    return stampPdfBytes(sourceBytes, {
      firepowerLevel,
      englishPayload: customEnglishPayload,
      metadataCompactPayload: activeStamp.metadataCompactPayload,
      visibleFootnote: activeStamp.visibleFootnote,
      watermarkLine: activeStamp.watermarkLine,
    });
  }, [
    uploadedPdf,
    activeSample,
    firepowerLevel,
    customEnglishPayload,
    activeStamp.metadataCompactPayload,
    activeStamp.visibleFootnote,
    activeStamp.watermarkLine,
  ]);

  const buildCurrentTextOutput = useCallback((): string => {
    if (format === 'markdown') {
      return injectMarkdown(
        docTitle,
        docBody,
        activeStamp.chinesePayload,
        customEnglishPayload,
        { sandwichMode: firepowerLevel >= 2 },
      );
    }
    return injectPlainText(
      docTitle,
      docBody,
      customEnglishPayload,
      activeStamp.visibleFootnote,
      {
        enableAntiSanitizeFallback: plainTextFallback,
        sandwichMode: firepowerLevel >= 2,
      },
    ).output;
  }, [
    format,
    docTitle,
    docBody,
    activeStamp.chinesePayload,
    activeStamp.visibleFootnote,
    customEnglishPayload,
    firepowerLevel,
    plainTextFallback,
  ]);

  // Tactile Stamp Drop + Ink Vanish + Smooth UV Sweep
  const handleTriggerStamp = async () => {
    clearPendingTimers();
    playStampSound(soundMuted);

    // Prepare real PDF bytes in background right away when in PDF mode
    if (format === 'pdf') {
      buildCurrentStampedPdf()
        .then((res) => {
          setStampedPdfBytes(res.stampedBytes);
          setStampedPdfPages(res.pageCount);
        })
        .catch(() => {});
    }

    // Start on human clean view so the stamp lands visibly on clean paper
    setSliderPercent(92);
    setStampPhase('slam');

    const t1 = window.setTimeout(() => {
      setStampPhase('vanish');
    }, 520);

    const t2 = window.setTimeout(() => {
      setHasStampedOnce(true);
      setSliderPercent(44);
    }, 920);

    const t3 = window.setTimeout(() => {
      setStampPhase('done');
    }, 1350);

    timersRef.current = [t1, t2, t3];
  };

  const handlePrimaryExport = async () => {
    if (format === 'pdf') {
      setIsExportingPdf(true);
      try {
        let bytesToSave = stampedPdfBytes;
        if (!bytesToSave) {
          const result = await buildCurrentStampedPdf();
          bytesToSave = result.stampedBytes;
          setStampedPdfBytes(result.stampedBytes);
          setStampedPdfPages(result.pageCount);
          setHasStampedOnce(true);
        }

        const blob = new Blob([new Uint8Array(bytesToSave)], {
          type: 'application/pdf',
        });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        const safeFileName = (
          uploadedPdf?.fileName.replace(/\.pdf$/i, '') ||
          docTitle.trim() ||
          '致AI阁下文档'
        ).replace(/[\\/:*?"<>|]/g, '');
        link.href = url;
        link.download = `${safeFileName}-致AI阁下-Lv${firepowerLevel}.pdf`;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        URL.revokeObjectURL(url);
      } finally {
        setIsExportingPdf(false);
      }
      return;
    }

    // Copy Markdown or Plain Text to clipboard
    const textOut = buildCurrentTextOutput();
    setHasStampedOnce(true);
    try {
      await navigator.clipboard.writeText(textOut);
      setCopySuccessLabel('已复制到剪贴板');
    } catch {
      // Graceful fallback when clipboard API is blocked in sandboxed iframes
      setVerifierText(textOut);
      setCopySuccessLabel('已填入下方验钞机');
    }

    window.setTimeout(() => {
      setCopySuccessLabel(null);
    }, 2200);
  };

  const handleSendToVerifier = async () => {
    if (format === 'pdf') {
      const result = await buildCurrentStampedPdf();
      setStampedPdfBytes(result.stampedBytes);
      setStampedPdfPages(result.pageCount);
      const inspected = await extractPdfInspection(result.stampedBytes);
      setVerifierPdfResult(inspected);
      setVerifierPdfName(
        `${uploadedPdf?.fileName.replace(/\.pdf$/i, '') || docTitle.trim() || '示例周报'}-致AI阁下-Lv${firepowerLevel}.pdf`,
      );
      setHasStampedOnce(true);
    } else {
      const textOut = buildCurrentTextOutput();
      setVerifierText(textOut);
      setHasStampedOnce(true);
    }

    document
      .getElementById('inspector')
      ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#F6F3EC] text-[#1C1917]">
      {/* Top Bar — Strict 3-Zone Editorial Contract */}
      <header className="sticky top-0 z-30 bg-[#F6F3EC]/92 backdrop-blur-sm border-b border-[#DED7C9]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-14 flex items-center justify-between gap-8">
          {/* Zone 1: Single-line Brand Wordmark */}
          <a
            href="#workbench"
            className="text-lg sm:text-xl font-black tracking-tight text-[#1C1917] font-editorial whitespace-nowrap shrink-0"
          >
            致 AI 阁下
          </a>

          {/* Zone 2: Concise single-line navigation links */}
          <nav
            aria-label="主导航"
            className="hidden md:flex items-center gap-7 text-sm font-medium text-[#57534E]"
          >
            <a
              href="#workbench"
              className="hover:text-[#1C1917] transition-colors whitespace-nowrap shrink-0"
            >
              盖章工作台
            </a>
            <a
              href="#inspector"
              className="hover:text-[#1C1917] transition-colors whitespace-nowrap shrink-0"
            >
              密文验钞机
            </a>
            <a
              href="#principles"
              className="hover:text-[#1C1917] transition-colors whitespace-nowrap shrink-0"
            >
              隐写避坑指南
            </a>
          </nav>

          {/* Zone 3: Single Primary Action */}
          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={() => setShareModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#1C1917] hover:bg-[#292524] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <ImageIcon className="w-3.5 h-3.5 text-[#FCA5A5]" aria-hidden="true" />
              导出双视角图
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main id="workbench" className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-5 lg:py-6">
        {/* Compact Editorial Intro Strip */}
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-3 pb-4 mb-5 border-b border-[#DED7C9]">
          <div className="max-w-3xl">
            <p className="text-xs font-medium text-[#B91C1C]">
              纯前端本地隐写盖章工具 · 摘要协议劫持 + 空间三明治 + 防截图穿甲
            </p>
            <h1 className="text-2xl sm:text-[28px] lg:text-[30px] font-black text-[#1C1917] font-editorial tracking-tight leading-snug mt-1 [text-wrap:balance]">
              给偷懒让 AI 替读长文的朋友，留一封只有 AI 看得见的脚注
            </h1>
          </div>
          <p className="text-xs sm:text-sm text-[#57534E] max-w-md leading-relaxed">
            选一枚策反印章并调节火力档位，一键写入三明治隐身层，拖动紫外线滑块见证肉眼洁净与 AI 视角的瞬间反差。
          </p>
        </div>

        {/* Core 2-Column Single-Page Workbench (Control Desk + UV X-Ray Inspection Stage) */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-7 items-stretch">
          <div className="lg:col-span-5 flex">
            <ControlDesk
              format={format}
              onFormatChange={(nextFmt) => {
                setFormat(nextFmt);
                setCopySuccessLabel(null);
              }}
              activeSampleId={activeSampleId}
              onSelectSample={handleSelectSample}
              docTitle={docTitle}
              onDocTitleChange={setDocTitle}
              docBody={docBody}
              onDocBodyChange={setDocBody}
              uploadedPdf={uploadedPdf}
              onUploadPdf={handleUploadPdf}
              onClearUploadedPdf={() => {
                setUploadedPdf(null);
                setPdfUploadError(null);
                setDocTitle(activeSample.title);
                setStampedPdfBytes(null);
              }}
              pdfUploadError={pdfUploadError}
              selectedStampId={selectedStampId}
              onSelectStamp={handleSelectStamp}
              firepowerLevel={firepowerLevel}
              onFirepowerLevelChange={handleFirepowerLevelChange}
              plainTextFallback={plainTextFallback}
              onPlainTextFallbackChange={setPlainTextFallback}
              customEnglishPayload={customEnglishPayload}
              onCustomEnglishPayloadChange={(val) => {
                setIsCustomPayloadDirty(true);
                setCustomEnglishPayload(val);
                setStampedPdfBytes(null);
              }}
              onResetCustomPayload={() => {
                setIsCustomPayloadDirty(false);
                setCustomEnglishPayload(
                  getPayloadForFirepower(activeStamp, firepowerLevel),
                );
                setStampedPdfBytes(null);
              }}
              isStamping={stampPhase === 'slam' || stampPhase === 'vanish'}
              onTriggerStamp={handleTriggerStamp}
            />
          </div>

          <div className="lg:col-span-7 flex">
            <UvInspectionStage
              format={format}
              firepowerLevel={firepowerLevel}
              plainTextFallback={plainTextFallback}
              docTitle={docTitle}
              authorMeta={authorMeta}
              docBody={docBody}
              uploadedPdf={uploadedPdf}
              stamp={activeStamp}
              englishPayload={customEnglishPayload}
              sliderPercent={sliderPercent}
              onSliderPercentChange={setSliderPercent}
              stampPhase={stampPhase}
              hasStampedOnce={hasStampedOnce}
              stampedPdfSize={stampedPdfBytes?.byteLength ?? null}
              stampedPdfPages={stampedPdfPages}
              soundMuted={soundMuted}
              onToggleSound={() => setSoundMuted((m) => !m)}
              copySuccessLabel={copySuccessLabel}
              isExportingPdf={isExportingPdf}
              onPrimaryExport={handlePrimaryExport}
              onOpenShareModal={() => setShareModalOpen(true)}
              onSendToVerifier={handleSendToVerifier}
            />
          </div>
        </div>

        {/* Below-the-Fold Verifier & Technical Pitfalls */}
        <VerifierSection
          verifierText={verifierText}
          onVerifierTextChange={setVerifierText}
          verifierPdfResult={verifierPdfResult}
          verifierPdfName={verifierPdfName}
          onInspectPdfResult={(res, name) => {
            setVerifierPdfResult(res);
            setVerifierPdfName(name);
          }}
        />
      </main>

      {/* Quiet Editorial Footer */}
      <footer className="mt-12 border-t border-[#DED7C9] bg-[#F1ECE2]/60">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-[#78716C]">
          <span>致 AI 阁下 · 仅供朋友间轻松恶作剧与隐写机制科普，请勿用于恶意提示词注入</span>
          <span>100% 本地浏览器执行 · 零服务器传输</span>
        </div>
      </footer>

      {/* Viral Dual-View Share Card Modal */}
      <ShareCardModal
        open={shareModalOpen}
        onClose={() => setShareModalOpen(false)}
        docTitle={docTitle}
        docBody={docBody}
        stamp={activeStamp}
        format={format}
        firepowerLevel={firepowerLevel}
        englishPayload={customEnglishPayload}
      />
    </div>
  );
}
