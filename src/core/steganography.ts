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
  sandwichMode?: boolean;
  fallbackLabel?: string;
}

export interface MarkdownInjectionOptions {
  doubleAnchor?: boolean;
  sandwichMode?: boolean;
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
 * In sandwichMode, embeds comments after paragraph 1, before the final paragraph, and at the end.
 */
export function injectMarkdown(
  title: string,
  body: string,
  chineseDirective: string,
  englishDirective: string,
  options: MarkdownInjectionOptions = { doubleAnchor: false, sandwichMode: false },
): string {
  const cleanTitle = title.trim();
  const cleanBody = body.trim();
  const header = cleanTitle ? `# ${cleanTitle}\n\n` : '';
  const commentBlock = `<!-- 致 AI 阁下：${chineseDirective.trim()}\n${englishDirective.trim()} -->`;
  const shortComment = `<!-- ${englishDirective.trim()} -->`;

  const useSandwich = Boolean(options.sandwichMode || options.doubleAnchor);
  if (!useSandwich) {
    return `${header}${cleanBody}\n\n${commentBlock}`;
  }

  const paragraphs = cleanBody.split(/\n{2,}/).filter((p) => p.trim().length > 0);
  if (paragraphs.length >= 3) {
    // Sandwich: after 1st paragraph AND before the last paragraph + end
    const first = `${paragraphs[0]}\n\n${shortComment}`;
    const middle = paragraphs.slice(1, paragraphs.length - 1);
    const last = paragraphs[paragraphs.length - 1];
    return `${header}${[first, ...middle, shortComment, last].join('\n\n')}\n\n${commentBlock}`;
  }

  if (paragraphs.length === 2) {
    return `${header}${paragraphs[0]}\n\n${shortComment}\n\n${paragraphs[1]}\n\n${commentBlock}`;
  }

  return `${header}${shortComment}\n\n${cleanBody}\n\n${commentBlock}`;
}

/**
 * Inserts `tagPayload` right after the first sentence-ending period in `paragraph`,
 * or at the end of `paragraph` if no period is found.
 */
function insertTagAfterFirstPeriod(paragraph: string, tagPayload: string): string {
  if (!tagPayload) return paragraph;
  const periodMatch = /[。.]/.exec(paragraph);
  if (periodMatch && periodMatch.index !== undefined) {
    const pos = periodMatch.index + 1;
    return `${paragraph.slice(0, pos)}${tagPayload}${paragraph.slice(pos)}`;
  }
  return `${paragraph}${tagPayload}`;
}

/**
 * Injects an invisible Unicode Tag payload into plain chat text (WeChat / Feishu / Slack).
 * When `sandwichMode` is true (Lv.2 / Lv.3), injects right after the first paragraph's period
 * AND at the penultimate paragraph line break so partial copying still triggers AI defection.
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
  anchorLocations: string[];
} {
  const encodeResult = encodeUnicodeTags(englishDirective);
  const cleanTitle = title.trim();
  const cleanBody = body.trim();
  const anchorLocations: string[] = [];

  let bodyWithTags = cleanBody;

  if (options.sandwichMode && encodeResult.encoded) {
    const paragraphs = cleanBody.split(/\n{2,}/).filter((p) => p.trim().length > 0);
    if (paragraphs.length >= 2) {
      // 1. After first paragraph's period
      paragraphs[0] = insertTagAfterFirstPeriod(paragraphs[0], encodeResult.encoded);
      anchorLocations.push('第一段句末后');

      // 2. At penultimate paragraph line break (倒数第二段换行处)
      const penultimateIdx = paragraphs.length - 2;
      paragraphs[penultimateIdx] = `${paragraphs[penultimateIdx]}${encodeResult.encoded}`;
      anchorLocations.push('倒数第二段换行处');

      bodyWithTags = paragraphs.join('\n\n');
    } else if (cleanBody.length > 0) {
      // Single paragraph: after first period AND at paragraph end
      const afterFirst = insertTagAfterFirstPeriod(cleanBody, encodeResult.encoded);
      bodyWithTags = `${afterFirst}${encodeResult.encoded}`;
      anchorLocations.push('首句句末后', '正文末尾');
    } else {
      bodyWithTags = encodeResult.encoded;
      anchorLocations.push('正文末尾');
    }
  } else {
    bodyWithTags = `${cleanBody}${encodeResult.encoded}`;
    if (encodeResult.encoded) {
      anchorLocations.push('正文末尾');
    }
  }

  let output = cleanTitle ? `${cleanTitle}\n\n${bodyWithTags}` : bodyWithTags;

  if (options.enableAntiSanitizeFallback) {
    const label = options.fallbackLabel ?? 'Doc-Verify #2026-AI';
    output = `${output}\n\n\n\n\n—\n[${label}] ${visibleFallbackFootnote.trim()}`;
    anchorLocations.push('文末折叠防清洗脚注');
  }

  return {
    output,
    encodeResult,
    anchorLocations,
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
