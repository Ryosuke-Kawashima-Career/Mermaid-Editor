import mermaid from 'mermaid';

export type MermaidThemeOption = 'auto' | 'default' | 'neutral' | 'forest' | 'dark' | 'base';

export interface GrammarErrorDetail {
  line: number | null;
  column: number | null;
  summary: string;
  hint: string | null;
  rawMessage: string;
  caretSnippet: string | null;
}

export interface GrammarTip {
  line: number;
  message: string;
}

export interface ValidationResult {
  status: 'empty' | 'valid' | 'error';
  diagramType: string | null;
  diagramLabel: string;
  svg: string | null;
  error: GrammarErrorDetail | null;
  tips: GrammarTip[];
}

const DIAGRAM_LABELS: Record<string, string> = {
  flowchart: 'Flowchart',
  'flowchart-v2': 'Flowchart',
  'flowchart-elk': 'Flowchart',
  graph: 'Flowchart',
  sequence: 'Sequence Diagram',
  class: 'Class Diagram',
  classDiagram: 'Class Diagram',
  state: 'State Diagram',
  stateDiagram: 'State Diagram',
  er: 'ER Diagram',
  gantt: 'Gantt Chart',
  pie: 'Pie Chart',
  mindmap: 'Mindmap',
  timeline: 'Timeline',
  gitGraph: 'Git Graph',
  journey: 'User Journey',
  quadrantChart: 'Quadrant Chart',
  requirement: 'Requirement Diagram',
  c4: 'C4 Diagram',
  sankey: 'Sankey Diagram',
  xychart: 'XY Chart',
  block: 'Block Diagram',
  packet: 'Packet Diagram',
  kanban: 'Kanban Board',
  architecture: 'Architecture',
};

export function normalizeDiagramKey(rawType: string | null): string {
  if (!rawType) return 'flowchart';
  const lower = rawType.toLowerCase();
  if (lower.includes('flowchart') || lower === 'graph') return 'flowchart';
  if (lower.includes('sequence')) return 'sequence';
  if (lower.includes('class')) return 'class';
  if (lower.includes('state')) return 'state';
  if (lower === 'er' || lower.includes('erdiagram')) return 'er';
  if (lower.includes('gantt')) return 'gantt';
  return lower;
}

export function getDiagramLabel(rawType: string | null): string {
  if (!rawType) return 'Mermaid';
  return DIAGRAM_LABELS[rawType] ?? DIAGRAM_LABELS[normalizeDiagramKey(rawType)] ?? rawType;
}

function detectDiagramTypeFallback(code: string): string | null {
  const firstMeaningfulLine = code
    .split('\n')
    .map((line) => line.trim())
    .find((line) => line.length > 0 && !line.startsWith('%%') && !line.startsWith('---'));

  if (!firstMeaningfulLine) return null;

  const patterns: Array<[RegExp, string]> = [
    [/^flowchart\b/i, 'flowchart'],
    [/^graph\b/i, 'flowchart'],
    [/^sequenceDiagram\b/i, 'sequence'],
    [/^classDiagram\b/i, 'class'],
    [/^stateDiagram(-v2)?\b/i, 'state'],
    [/^erDiagram\b/i, 'er'],
    [/^gantt\b/i, 'gantt'],
    [/^pie\b/i, 'pie'],
    [/^mindmap\b/i, 'mindmap'],
    [/^timeline\b/i, 'timeline'],
    [/^gitGraph\b/i, 'gitGraph'],
    [/^journey\b/i, 'journey'],
    [/^quadrantChart\b/i, 'quadrantChart'],
    [/^xychart-beta\b/i, 'xychart'],
    [/^sankey-beta\b/i, 'sankey'],
    [/^block-beta\b/i, 'block'],
    [/^kanban\b/i, 'kanban'],
    [/^architecture-beta\b/i, 'architecture'],
  ];

  for (const [regex, type] of patterns) {
    if (regex.test(firstMeaningfulLine)) {
      return type;
    }
  }
  return null;
}

function detectDiagramTypeSafe(code: string): string | null {
  try {
    const detected = mermaid.detectType(code);
    if (detected) return detected;
  } catch {
    // Fallback to regex header inspection when parser cannot classify yet
  }
  return detectDiagramTypeFallback(code);
}

const TOKEN_FRIENDLY_NAMES: Record<string, string> = {
  PS: 'opening parenthesis "("',
  PE: 'closing parenthesis ")"',
  SQS: 'opening bracket "["',
  SQE: 'closing bracket "]"',
  DIAMOND_START: 'opening brace "{"',
  DIAMOND_STOP: 'closing brace "}"',
  SEMI: 'semicolon ";"',
  NEWLINE: 'line break',
  EOF: 'end of diagram',
  ARROW: 'arrow',
  LINK: 'connection link',
  NODE_STRING: 'node label',
  ALPHA: 'identifier',
  SPACE: 'whitespace',
  STR: 'quoted string',
  END: '"end" keyword',
};

function friendlyToken(token: string): string {
  const cleaned = token.replace(/^['"]|['"]$/g, '');
  return TOKEN_FRIENDLY_NAMES[cleaned] ?? cleaned;
}

function buildActionableHint(
  code: string,
  diagramType: string | null,
  lineNumber: number | null,
  rawMessage: string
): string | null {
  const lines = code.split('\n');
  const offendingLine = lineNumber && lineNumber >= 1 && lineNumber <= lines.length
    ? lines[lineNumber - 1]
    : '';
  const trimmed = offendingLine.trim();
  const normalizedType = normalizeDiagramKey(diagramType);

  if (/No diagram type detected/i.test(rawMessage)) {
    return 'Start your diagram with a valid header on line 1, such as "flowchart TD", "sequenceDiagram", "classDiagram", "stateDiagram-v2", or "erDiagram".';
  }

  // Check unbalanced double quotes on offending line
  if (trimmed) {
    const quoteCount = (trimmed.match(/(?<!\\)"/g) || []).length;
    if (quoteCount % 2 === 1) {
      return 'This line has an unclosed double quote. Close the string with a matching ".';
    }
  }

  // Flowchart-specific checks
  if (normalizedType === 'flowchart') {
    // Unquoted parentheses inside square brackets e.g. A[Text (Note)]
    if (/\[[^\]"]*\([^\]"]*\)[^\]"]*\]/.test(trimmed)) {
      return 'Parentheses inside [...] node labels must be wrapped in double quotes, e.g. Check["Validate Input (Strict)"].';
    }

    // Single dash arrow -> instead of -->
    if (/(^|[^-<.=])\s*->\s*([^>]|$)/.test(trimmed)) {
      return 'Flowcharts require double dashes for solid arrows. Replace "->" with "-->" (or "---" for a plain line).';
    }

    // Lowercase "end" used as node identifier
    if (/(-->|---|-\.->|==>)\s*end(\b|\[|\(|\{)/i.test(trimmed) && /\bend\b/.test(trimmed)) {
      return 'Lowercase "end" is reserved for closing subgraphs. Rename the node ID (for example "End" or "endNode").';
    }

    // Missing direction after flowchart/graph
    if (lineNumber === 1 && /^(flowchart|graph)\s*$/i.test(trimmed)) {
      return 'Specify a layout direction after the header, such as "flowchart TD" (top-down) or "flowchart LR" (left-to-right).';
    }

    // Unclosed subgraph count
    const subgraphOpens = lines.filter((l) => /^\s*subgraph\b/.test(l)).length;
    const subgraphCloses = lines.filter((l) => /^\s*end\s*$/.test(l)).length;
    if (subgraphOpens > subgraphCloses) {
      return `You opened ${subgraphOpens} subgraph block${subgraphOpens > 1 ? 's' : ''} but only closed ${subgraphCloses}. Add a matching "end" line.`;
    }
    if (subgraphCloses > subgraphOpens) {
      return 'Found an extra "end" keyword without a matching opening "subgraph".';
    }
  }

  // Sequence diagram checks
  if (normalizedType === 'sequence') {
    if (/(->>|-->>|->|-->|-x|--x|-\)|--\))/.test(trimmed) && !trimmed.includes(':')) {
      return 'Sequence messages need a colon after the receiver, e.g. "Client->>Server: Request payload".';
    }
    const blockOpens = lines.filter((l) => /^\s*(loop|alt|opt|par|critical|break|rect)\b/.test(l)).length;
    const blockCloses = lines.filter((l) => /^\s*end\s*$/.test(l)).length;
    if (blockOpens > blockCloses) {
      return `Unclosed sequence block detected (${blockOpens} opened, ${blockCloses} closed). Add "end" to close the block.`;
    }
  }

  // Unbalanced brackets/braces check on offending line
  if (trimmed) {
    const openBraces = (trimmed.match(/\{/g) || []).length;
    const closeBraces = (trimmed.match(/\}/g) || []).length;
    const openBrackets = (trimmed.match(/\[/g) || []).length;
    const closeBrackets = (trimmed.match(/\]/g) || []).length;
    if (openBrackets !== closeBrackets) {
      return 'Square brackets "[" and "]" are unbalanced on this line.';
    }
    if (openBraces !== closeBraces && normalizedType === 'flowchart') {
      return 'Curly braces "{" and "}" are unbalanced on this line.';
    }
  }

  // Jison Expecting ... got ... translation
  const expectingMatch = rawMessage.match(/Expecting\s+([^,\n]+(?:,\s*[^,\n]+)*),?\s+got\s+'?([A-Z0-9_]+)'?/i);
  if (expectingMatch) {
    const gotToken = friendlyToken(expectingMatch[2]);
    const expectedList = expectingMatch[1]
      .split(',')
      .slice(0, 3)
      .map((t) => friendlyToken(t.trim()))
      .join(', ');
    return `Unexpected ${gotToken} on this line. The parser expected ${expectedList}.`;
  }

  return null;
}

function parseMermaidError(err: unknown, code: string, diagramType: string | null): GrammarErrorDetail {
  const errObj = err as {
    message?: string;
    str?: string;
    hash?: {
      line?: number;
      loc?: {
        first_line?: number;
        last_line?: number;
        first_column?: number;
      };
    };
  };

  const rawMessage = (errObj?.message || errObj?.str || String(err || 'Syntax error')).trim();
  const totalLines = code.split('\n').length;

  // Determine line number from structured hash or text message
  let line: number | null = null;
  if (typeof errObj?.hash?.loc?.first_line === 'number') {
    line = errObj.hash.loc.first_line;
  } else if (typeof errObj?.hash?.line === 'number') {
    line = errObj.hash.line + 1;
  }

  if (line === null) {
    const lineMatch =
      rawMessage.match(/Parse error on line (\d+)/i) ||
      rawMessage.match(/Lexical error on line (\d+)/i) ||
      rawMessage.match(/\bat line (\d+)/i) ||
      rawMessage.match(/\bline (\d+)/i);
    if (lineMatch) {
      line = parseInt(lineMatch[1], 10);
    }
  }

  if (line !== null) {
    line = Math.max(1, Math.min(line, totalLines));
  }

  // Extract column if available
  let column: number | null =
    typeof errObj?.hash?.loc?.first_column === 'number'
      ? errObj.hash.loc.first_column + 1
      : null;

  // Extract caret snippet block if Jison provided one
  let caretSnippet: string | null = null;
  const messageLines = rawMessage.split('\n');
  const caretIndex = messageLines.findIndex((l) => /^-+\^/.test(l));
  if (caretIndex > 0) {
    caretSnippet = `${messageLines[caretIndex - 1]}\n${messageLines[caretIndex]}`;
    if (column === null) {
      column = messageLines[caretIndex].indexOf('^') + 1;
    }
  }

  // Build concise single-line summary
  let summary = messageLines[0] || 'Invalid Mermaid syntax';
  if (/^Parse error on line \d+:?$/i.test(summary)) {
    const expectingLine = messageLines.find((l) => /^Expecting\b/i.test(l.trim()));
    if (expectingLine) {
      summary = expectingLine.trim();
    } else {
      summary = `Syntax error on line ${line ?? '?'}`;
    }
  }

  const hint = buildActionableHint(code, diagramType, line, rawMessage);

  return {
    line,
    column,
    summary,
    hint,
    rawMessage,
    caretSnippet,
  };
}

function collectGrammarTips(code: string, diagramType: string | null): GrammarTip[] {
  const tips: GrammarTip[] = [];
  const lines = code.split('\n');
  const normalized = normalizeDiagramKey(diagramType);

  lines.forEach((line, idx) => {
    const lineNum = idx + 1;
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('%%')) return;

    if (lineNum === 1 && /^graph\s+(TD|TB|LR|RL|BT)\b/i.test(trimmed)) {
      tips.push({
        line: lineNum,
        message: 'Consider using "flowchart" instead of legacy "graph" for newer shape and edge features.',
      });
    }

    if (normalized === 'state' && lineNum === 1 && /^stateDiagram\s*$/.test(trimmed)) {
      tips.push({
        line: lineNum,
        message: 'Consider "stateDiagram-v2" for improved layout and nested state support.',
      });
    }
  });

  return tips;
}

let renderSequence = 0;

function resolveTheme(themeOption: MermaidThemeOption, isDarkMode: boolean): 'default' | 'neutral' | 'forest' | 'dark' | 'base' {
  if (themeOption === 'auto') {
    return isDarkMode ? 'dark' : 'default';
  }
  return themeOption;
}

function cleanupStrayMermaidErrors() {
  if (typeof document === 'undefined') return;
  const strayNodes = document.querySelectorAll('div[id^="dmermaid-ink-"], svg[id^="mermaid-ink-"]');
  strayNodes.forEach((node) => {
    if (node.parentElement === document.body) {
      node.remove();
    }
  });
}

export async function validateAndRenderMermaid(
  code: string,
  themeOption: MermaidThemeOption,
  isDarkMode: boolean,
  onTiming?: (phase: 'parse' | 'render', milliseconds: number) => void
): Promise<ValidationResult> {
  const trimmed = code.trim();
  if (!trimmed) {
    return {
      status: 'empty',
      diagramType: null,
      diagramLabel: 'Empty draft',
      svg: null,
      error: null,
      tips: [],
    };
  }

  const effectiveTheme = resolveTheme(themeOption, isDarkMode);

  mermaid.initialize({
    startOnLoad: false,
    securityLevel: 'strict',
    suppressErrorRendering: true,
    theme: effectiveTheme,
    fontFamily: '"Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, sans-serif',
    flowchart: {
      curve: 'basis',
    },
  });

  const preliminaryType = detectDiagramTypeSafe(trimmed);

  let phase: 'parse' | 'render' = 'parse';
  let started = onTiming ? performance.now() : 0;
  try {
    const parseResult = await mermaid.parse(trimmed, { suppressErrors: false });
    onTiming?.('parse', performance.now() - started);
    const parsedType =
      (typeof parseResult === 'object' && parseResult && 'diagramType' in parseResult
        ? String(parseResult.diagramType)
        : null) || preliminaryType;

    renderSequence += 1;
    const renderId = `mermaid-ink-${renderSequence}`;
    phase = 'render';
    started = onTiming ? performance.now() : 0;
    const { svg } = await mermaid.render(renderId, trimmed);
    onTiming?.('render', performance.now() - started);
    cleanupStrayMermaidErrors();

    return {
      status: 'valid',
      diagramType: parsedType,
      diagramLabel: getDiagramLabel(parsedType),
      svg,
      error: null,
      tips: collectGrammarTips(code, parsedType),
    };
  } catch (err) {
    onTiming?.(phase, performance.now() - started);
    cleanupStrayMermaidErrors();
    const errorDetail = parseMermaidError(err, code, preliminaryType);
    return {
      status: 'error',
      diagramType: preliminaryType,
      diagramLabel: getDiagramLabel(preliminaryType),
      svg: null,
      error: errorDetail,
      tips: [],
    };
  }
}

export function downloadSvgFile(svgMarkup: string, filename = 'diagram.svg') {
  const blob = new Blob([svgMarkup], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export async function downloadPngFile(
  svgMarkup: string,
  backgroundColor: string,
  filename = 'diagram.png'
): Promise<void> {
  const parser = new DOMParser();
  const doc = parser.parseFromString(svgMarkup, 'image/svg+xml');
  const svgEl = doc.documentElement;

  let width = 800;
  let height = 600;
  const viewBox = svgEl.getAttribute('viewBox');
  if (viewBox) {
    const parts = viewBox.split(/[\s,]+/).map(Number);
    if (parts.length === 4 && parts[2] > 0 && parts[3] > 0) {
      width = parts[2];
      height = parts[3];
    }
  } else {
    const w = parseFloat(svgEl.getAttribute('width') || '');
    const h = parseFloat(svgEl.getAttribute('height') || '');
    if (!Number.isNaN(w) && w > 0) width = w;
    if (!Number.isNaN(h) && h > 0) height = h;
  }

  svgEl.setAttribute('width', String(Math.ceil(width)));
  svgEl.setAttribute('height', String(Math.ceil(height)));
  const serialized = new XMLSerializer().serializeToString(svgEl);

  const svgDataUrl = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(serialized)}`;

  await new Promise<void>((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const padding = 32;
      const scale = 2;
      const canvas = document.createElement('canvas');
      canvas.width = Math.ceil((width + padding * 2) * scale);
      canvas.height = Math.ceil((height + padding * 2) * scale);
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        reject(new Error('Canvas context unavailable'));
        return;
      }
      ctx.scale(scale, scale);
      ctx.fillStyle = backgroundColor;
      ctx.fillRect(0, 0, width + padding * 2, height + padding * 2);
      ctx.drawImage(img, padding, padding, width, height);

      canvas.toBlob((blob) => {
        if (!blob) {
          reject(new Error('PNG export failed'));
          return;
        }
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = filename;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        URL.revokeObjectURL(url);
        resolve();
      }, 'image/png');
    };
    img.onerror = () => reject(new Error('Unable to rasterize SVG'));
    img.src = svgDataUrl;
  });
}
