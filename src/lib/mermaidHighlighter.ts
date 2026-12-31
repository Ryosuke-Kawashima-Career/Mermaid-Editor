export type MermaidTokenType =
  | 'plain'
  | 'comment'
  | 'directive'
  | 'header'
  | 'keyword'
  | 'arrow'
  | 'string'
  | 'bracket'
  | 'number'
  | 'modifier';

export interface MermaidToken {
  type: MermaidTokenType;
  value: string;
}

const DIAGRAM_HEADERS = new Set([
  'flowchart',
  'flowchart-v2',
  'flowchart-elk',
  'graph',
  'sequenceDiagram',
  'classDiagram',
  'classDiagram-v2',
  'stateDiagram',
  'stateDiagram-v2',
  'erDiagram',
  'gantt',
  'pie',
  'mindmap',
  'timeline',
  'gitGraph',
  'journey',
  'quadrantChart',
  'requirementDiagram',
  'C4Context',
  'C4Container',
  'C4Component',
  'C4Dynamic',
  'C4Deployment',
  'sankey-beta',
  'xychart-beta',
  'block-beta',
  'packet-beta',
  'kanban',
  'architecture-beta',
]);

const DIRECTIONS = new Set(['TD', 'TB', 'BT', 'RL', 'LR']);

const KEYWORDS = new Set([
  'subgraph',
  'end',
  'direction',
  'participant',
  'actor',
  'create',
  'destroy',
  'as',
  'autonumber',
  'activate',
  'deactivate',
  'note',
  'Note',
  'over',
  'loop',
  'alt',
  'else',
  'opt',
  'par',
  'and',
  'critical',
  'option',
  'break',
  'rect',
  'box',
  'class',
  'namespace',
  'interface',
  'state',
  'section',
  'title',
  'dateFormat',
  'axisFormat',
  'tickInterval',
  'excludes',
  'includes',
  'todayMarker',
  'showData',
  'style',
  'classDef',
  'linkStyle',
  'click',
  'call',
  'href',
  'commit',
  'branch',
  'checkout',
  'merge',
  'cherry-pick',
  'accTitle',
  'accDescr',
  'left',
  'right',
  'of',
]);

const MODIFIERS = new Set([
  'PK',
  'FK',
  'UK',
  'done',
  'active',
  'crit',
  'milestone',
  'after',
  'until',
  'String',
  'Number',
  'Boolean',
  'Date',
  'void',
  'int',
  'float',
  'double',
  'string',
  'text',
  'uuid',
  'boolean',
  'varchar',
  'timestamp',
]);

// Combined regex ordered from longest / highest-precedence tokens to shortest
const TOKEN_REGEX = new RegExp(
  [
    // 1. Mermaid directive %%{...}%%
    '(?<directive>%%\\{[^\\n]*?\\}%%)',
    // 2. Line comment %%...
    '(?<comment>%%[^\\n]*)',
    // 3. Double-quoted or backtick strings
    '(?<string>"(?:\\\\.|[^"\\\\])*"|`(?:\\\\.|[^`\\\\])*`)',
    // 4. ER crow-foot relationships (e.g. ||--o{, }o--||, ||..|{, |o--o|)
    '(?<erArrow>(?:\\|\\||\\|o|o\\||\\}o|\\}\\|)(?:--|\\.{2})(?:o\\{|\\|\\{|\\|\\||o\\||\\|o)(?![A-Za-z0-9_]))',
    // 5. Class / Flowchart / Sequence arrows & connectors (longest first)
    '(?<arrow><-->|<==>|o--o|x--x|<\\|--|--\\|>|<\\|\\.\\.|\\.\\.\\|>|\\*--|--\\*|o--|--o|<<-->>|->>|-->>|-x|--x|-\\)|--\\)|-\\.->|-\\.-|==>|===|-->|---|\\.\\.>|<-\\.-|<--|->|--)',
    // 6. Multi-character node shapes & single brackets / punctuation
    '(?<bracket>\\(\\[|\\]\\)|\\[\\(|\\)\\]|\\(\\(|\\)\\)|\\{\\{|\\}\\}|\\[\\[|\\]\\]|\\[\\*\\]|\\[|\\]|\\(|\\)|\\{|\\}|\\||:::|::|:|;)',
    // 7. ISO dates, durations (4d, 2w, 12h), cardinality ranges (0..*), and numbers
    '(?<number>\\b\\d{4}-\\d{2}-\\d{2}\\b|\\b\\d+(?:\\.\\d+)?(?:ms|s|m|h|d|w)\\b|\\b\\d+\\.\\.(?:\\d+|\\*)|\\b\\d+(?:\\.\\d+)?\\b)',
    // 8. Known hyphenated Mermaid headers/keywords + standard identifiers
    '(?<word>\\b(?:flowchart-v2|flowchart-elk|classDiagram-v2|stateDiagram-v2|sankey-beta|xychart-beta|block-beta|packet-beta|architecture-beta|cherry-pick)\\b|[A-Za-z_][A-Za-z0-9_]*)',
  ].join('|'),
  'g'
);

export function tokenizeMermaidLine(line: string, lineIndex: number): MermaidToken[] {
  if (!line) return [];

  const tokens: MermaidToken[] = [];
  let lastIndex = 0;

  // Reset regex state before scanning each line
  TOKEN_REGEX.lastIndex = 0;

  let match: RegExpExecArray | null;
  while ((match = TOKEN_REGEX.exec(line)) !== null) {
    const start = match.index;
    const text = match[0];

    if (start > lastIndex) {
      tokens.push({ type: 'plain', value: line.slice(lastIndex, start) });
    }

    const groups = match.groups;
    let type: MermaidTokenType = 'plain';

    if (groups?.directive) {
      type = 'directive';
    } else if (groups?.comment) {
      type = 'comment';
    } else if (groups?.string) {
      type = 'string';
    } else if (groups?.erArrow || groups?.arrow) {
      type = 'arrow';
    } else if (groups?.bracket) {
      type = 'bracket';
    } else if (groups?.number) {
      type = 'number';
    } else if (groups?.word) {
      if (DIAGRAM_HEADERS.has(text)) {
        type = 'header';
      } else if (DIRECTIONS.has(text) && (lineIndex === 0 || /^\s*(flowchart|graph|direction)\b/.test(line))) {
        type = 'header';
      } else if (KEYWORDS.has(text)) {
        type = 'keyword';
      } else if (MODIFIERS.has(text)) {
        type = 'modifier';
      } else {
        type = 'plain';
      }
    }

    tokens.push({ type, value: text });
    lastIndex = start + text.length;
  }

  if (lastIndex < line.length) {
    tokens.push({ type: 'plain', value: line.slice(lastIndex) });
  }

  return tokens;
}

export const TOKEN_CLASS_MAP: Record<MermaidTokenType, string> = {
  plain: 'text-slate-800 dark:text-slate-200',
  comment: 'text-slate-500 dark:text-slate-400',
  directive: 'text-indigo-700 font-medium dark:text-indigo-400',
  header: 'text-blue-700 font-semibold dark:text-sky-400',
  keyword: 'text-violet-700 font-medium dark:text-violet-400',
  arrow: 'text-amber-700 font-semibold dark:text-amber-400',
  string: 'text-emerald-700 dark:text-emerald-400',
  bracket: 'text-teal-700 dark:text-teal-400',
  number: 'text-rose-700 dark:text-rose-400',
  modifier: 'text-cyan-700 font-medium dark:text-cyan-400',
};
