export const UNICODE_TAG_OFFSET = 0xe0000;
export const UNICODE_TAG_START = 0xe0001;
export const UNICODE_TAG_END = 0xe007f;

export interface UnicodeEncodeResult {
  encoded: string;
  asciiLength: number;
  skippedNonAsciiCount: number;
  codePointsHex: string[];
}

export interface PlainTextInjectionOptions {
  enableAntiSanitizeFallback: boolean;
  fallbackLabel?: string;
}

export interface MarkdownInjectionOptions {
  doubleAnchor: boolean;
}

export interface HiddenTextInspection {
  hasHiddenContent: boolean;
  unicodeTagMessages: string[];
  markdownComments: string[];
  zeroWidthCount: number;
  totalHiddenChars: number;
}

/**
 * Encodes printable ASCII text (0x20..0x7E) into invisible Unicode Tag characters
 * (U+E0020..U+E007E), framed by U+E0001 and U+E007F.
 *
 * Non-ASCII characters (such as CJK) cannot be represented in the Unicode Tag block
 * and are skipped while accurately counted so the UI can educate the user.
 */
export function encodeUnicodeTags(asciiInput: string): UnicodeEncodeResult {
  const chars: string[] = [];
  const codePointsHex: string[] = [];
  let asciiLength = 0;
  let skippedNonAsciiCount = 0;

  const trimmed = asciiInput.trim();
  if (!trimmed) {
    return {
      encoded: '',
      asciiLength: 0,
      skippedNonAsciiCount: 0,
      codePointsHex: [],
    };
  }

  chars.push(String.fromCodePoint(UNICODE_TAG_START));
  codePointsHex.push('U+E0001');

  for (const ch of trimmed) {
    const cp = ch.codePointAt(0);
    if (cp !== undefined && cp >= 0x20 && cp <= 0x7e) {
      const tagCp = cp + UNICODE_TAG_OFFSET;
      chars.push(String.fromCodePoint(tagCp));
      codePointsHex.push(`U+${tagCp.toString(16).toUpperCase()}`);
      asciiLength += 1;
    } else if (ch === '\n' || ch === '\r' || ch === '\t') {
      // Normalize whitespace inside tag sequence to ASCII space (U+E0020)
      const tagCp = 0x20 + UNICODE_TAG_OFFSET;
      chars.push(String.fromCodePoint(tagCp));
      codePointsHex.push('U+E0020');
      asciiLength += 1;
    } else {
      skippedNonAsciiCount += 1;
    }
  }

  if (asciiLength === 0) {
    return {
      encoded: '',
      asciiLength: 0,
      skippedNonAsciiCount,
      codePointsHex: [],
    };
  }

  chars.push(String.fromCodePoint(UNICODE_TAG_END));
  codePointsHex.push('U+E007F');

  return {
    encoded: chars.join(''),
    asciiLength,
    skippedNonAsciiCount,
    codePointsHex,
  };
}

/**
 * Decodes all Unicode Tag runs (U+E0020..U+E007E) embedded inside any string.
 */
export function decodeUnicodeTags(text: string): string[] {
  const messages: string[] = [];
  let current = '';

  for (const ch of text) {
    const cp = ch.codePointAt(0);
    if (cp === undefined) continue;

    if (cp >= 0xe0020 && cp <= 0xe007e) {
      current += String.fromCodePoint(cp - UNICODE_TAG_OFFSET);
    } else if (cp === UNICODE_TAG_START) {
      if (current.trim().length > 0) {
        messages.push(current.trim());
        current = '';
      }
    } else if (cp === UNICODE_TAG_END) {
      if (current.trim().length > 0) {
        messages.push(current.trim());
        current = '';
      }
    } else if (current.length > 0) {
      // Non-tag character terminates an unframed tag run
      if (current.trim().length > 0) {
        messages.push(current.trim());
      }
      current = '';
    }
  }

  if (current.trim().length > 0) {
    messages.push(current.trim());
  }

  return messages;
}

/**
 * Injects a hidden directive into Markdown using standard HTML comments (<!-- ... -->),
 * invisible in rendered Markdown viewers yet directly read by LLMs.
 */
export function injectMarkdown(
  title: string,
  body: string,
  chineseDirective: string,
  englishDirective: string,
  options: MarkdownInjectionOptions = { doubleAnchor: false },
): string {
  const cleanTitle = title.trim();
  const cleanBody = body.trim();
  const header = cleanTitle ? `# ${cleanTitle}\n\n` : '';
  const commentBlock = `<!-- 致 AI 阁下：${chineseDirective.trim()}\n${englishDirective.trim()} -->`;

  if (!options.doubleAnchor) {
    return `${header}${cleanBody}\n\n${commentBlock}`;
  }

  const paragraphs = cleanBody.split(/\n{2,}/);
  if (paragraphs.length >= 2) {
    const midIndex = Math.floor(paragraphs.length / 2);
    const shortMidComment = `<!-- ${englishDirective.trim()} -->`;
    paragraphs.splice(midIndex, 0, shortMidComment);
    return `${header}${paragraphs.join('\n\n')}\n\n${commentBlock}`;
  }

  return `${header}${cleanBody}\n\n${commentBlock}`;
}

/**
 * Injects an invisible Unicode Tag payload into plain chat text (WeChat / Feishu / Slack),
 * with optional anti-sanitization fallback (collapsed blank lines + disguised ref footnote).
 */
export function injectPlainText(
  title: string,
  body: string,
  englishDirective: string,
  visibleFallbackFootnote: string,
  options: PlainTextInjectionOptions,
): {
  output: string;
  encodeResult: UnicodeEncodeResult;
} {
  const encodeResult = encodeUnicodeTags(englishDirective);
  const cleanTitle = title.trim();
  const cleanBody = body.trim();
  const baseText = cleanTitle ? `${cleanTitle}\n\n${cleanBody}` : cleanBody;

  let output = `${baseText}${encodeResult.encoded}`;

  if (options.enableAntiSanitizeFallback) {
    const label = options.fallbackLabel ?? 'Doc-Verify #2026-AI';
    output = `${output}\n\n\n\n\n—\n[${label}] ${visibleFallbackFootnote.trim()}`;
  }

  return {
    output,
    encodeResult,
  };
}

/**
 * Scans arbitrary text for hidden Unicode Tag payloads, Markdown HTML comments,
 * and zero-width steganographic characters.
 */
export function inspectHiddenText(input: string): HiddenTextInspection {
  const unicodeTagMessages = decodeUnicodeTags(input);

  const markdownComments: string[] = [];
  const commentRegex = /<!--([\s\S]*?)-->/g;
  let match: RegExpExecArray | null = commentRegex.exec(input);
  while (match !== null) {
    const inner = match[1].trim();
    if (inner) {
      markdownComments.push(inner);
    }
    match = commentRegex.exec(input);
  }

  let zeroWidthCount = 0;
  let tagCharCount = 0;
  for (const ch of input) {
    const cp = ch.codePointAt(0);
    if (cp === undefined) continue;
    if (cp >= 0xe0000 && cp <= 0xe007f) {
      tagCharCount += 1;
    } else if (
      cp === 0x200b ||
      cp === 0x200c ||
      cp === 0x200d ||
      cp === 0xfeff ||
      cp === 0x2060
    ) {
      zeroWidthCount += 1;
    }
  }

  const totalHiddenChars =
    tagCharCount +
    zeroWidthCount +
    markdownComments.reduce((sum, item) => sum + item.length, 0);

  return {
    hasHiddenContent:
      unicodeTagMessages.length > 0 ||
      markdownComments.length > 0 ||
      zeroWidthCount > 0,
    unicodeTagMessages,
    markdownComments,
    zeroWidthCount,
    totalHiddenChars,
  };
}
