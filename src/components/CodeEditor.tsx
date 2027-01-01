import React, {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Copy,
  CornerDownRight,
  Highlighter,
  Info,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import type { ValidationResult } from '../lib/mermaidValidator';
import { TOKEN_CLASS_MAP, tokenizeMermaidLine } from '../lib/mermaidHighlighter';

export interface CodeEditorHandle {
  focusLine: (lineNumber: number) => void;
  insertSnippet: (snippet: string) => void;
}

interface CodeEditorProps {
  code: string;
  onChange: (nextCode: string) => void;
  validation: ValidationResult;
  isValidating: boolean;
  onResetDefault: () => void;
}

const LINE_HEIGHT_PX = 22;
const STORAGE_HIGHLIGHT_KEY = 'mermaid-ink:syntax-highlight';

export const CodeEditor = forwardRef<CodeEditorHandle, CodeEditorProps>(
  function CodeEditor({ code, onChange, validation, isValidating, onResetDefault }, ref) {
    const textareaRef = useRef<HTMLTextAreaElement>(null);
    const gutterRef = useRef<HTMLDivElement>(null);
    const syntaxLayerRef = useRef<HTMLDivElement>(null);

    const [cursorPos, setCursorPos] = useState({ line: 1, col: 1 });
    const [copiedCode, setCopiedCode] = useState(false);
    const [showRawError, setShowRawError] = useState(false);
    const [syntaxHighlight, setSyntaxHighlight] = useState<boolean>(() => {
      if (typeof window === 'undefined') return true;
      return window.localStorage.getItem(STORAGE_HIGHLIGHT_KEY) !== 'false';
    });

    const lines = useMemo(() => code.split('\n'), [code]);
    const tokenizedLines = useMemo(
      () => (syntaxHighlight ? lines.map((line, idx) => tokenizeMermaidLine(line, idx)) : []),
      [lines, syntaxHighlight]
    );

    const errorLine = validation.status === 'error' ? validation.error?.line ?? null : null;
    const tipLines = useMemo(
      () => new Set(validation.tips.map((t) => t.line)),
      [validation.tips]
    );

    useEffect(() => {
      window.localStorage.setItem(STORAGE_HIGHLIGHT_KEY, String(syntaxHighlight));
    }, [syntaxHighlight]);

    const syncScroll = useCallback(() => {
      const ta = textareaRef.current;
      if (!ta) return;
      if (gutterRef.current) {
        gutterRef.current.scrollTop = ta.scrollTop;
      }
      if (syntaxLayerRef.current) {
        syntaxLayerRef.current.scrollTop = ta.scrollTop;
        syntaxLayerRef.current.scrollLeft = ta.scrollLeft;
      }
    }, []);

    // Keep overlay scroll aligned after programmatic code changes
    useEffect(() => {
      syncScroll();
    }, [code, syntaxHighlight, syncScroll]);

    const updateCursorPosition = useCallback((el: HTMLTextAreaElement) => {
      const selectionStart = el.selectionStart ?? 0;
      const before = el.value.slice(0, selectionStart);
      const split = before.split('\n');
      setCursorPos({
        line: split.length,
        col: split[split.length - 1].length + 1,
      });
    }, []);

    const focusLine = useCallback(
      (lineNumber: number) => {
        const ta = textareaRef.current;
        if (!ta) return;

        const allLines = ta.value.split('\n');
        const clampedLine = Math.max(1, Math.min(lineNumber, allLines.length));
        let offset = 0;
        for (let i = 0; i < clampedLine - 1; i += 1) {
          offset += allLines[i].length + 1;
        }
        const lineLength = allLines[clampedLine - 1].length;

        ta.focus();
        ta.setSelectionRange(offset, offset + lineLength);
        updateCursorPosition(ta);

        const targetScroll = Math.max(0, (clampedLine - 4) * LINE_HEIGHT_PX);
        ta.scrollTop = targetScroll;
        ta.scrollLeft = 0;
        syncScroll();
      },
      [syncScroll, updateCursorPosition]
    );

    const insertSnippet = useCallback(
      (snippet: string) => {
        const ta = textareaRef.current;
        if (!ta) {
          onChange(code ? `${code.trimEnd()}\n${snippet}\n` : `${snippet}\n`);
          return;
        }
        const start = ta.selectionStart ?? code.length;
        const end = ta.selectionEnd ?? code.length;
        const needsLeadingNewline = start > 0 && code[start - 1] !== '\n';
        const insertion = `${needsLeadingNewline ? '\n' : ''}${snippet}\n`;
        const nextCode = `${code.slice(0, start)}${insertion}${code.slice(end)}`;
        onChange(nextCode);

        requestAnimationFrame(() => {
          ta.focus();
          const nextCursor = start + insertion.length;
          ta.setSelectionRange(nextCursor, nextCursor);
          updateCursorPosition(ta);
          syncScroll();
        });
      },
      [code, onChange, syncScroll, updateCursorPosition]
    );

    useImperativeHandle(ref, () => ({ focusLine, insertSnippet }), [focusLine, insertSnippet]);

    const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
      const ta = e.currentTarget;
      const start = ta.selectionStart;
      const end = ta.selectionEnd;

      // Tab / Shift+Tab indentation
      if (e.key === 'Tab') {
        e.preventDefault();
        if (start === end && !e.shiftKey) {
          const next = `${code.slice(0, start)}  ${code.slice(end)}`;
          onChange(next);
          requestAnimationFrame(() => {
            ta.setSelectionRange(start + 2, start + 2);
            updateCursorPosition(ta);
          });
          return;
        }

        const lineStart = code.lastIndexOf('\n', start - 1) + 1;
        const lineEndIndex = code.indexOf('\n', end);
        const blockEnd = lineEndIndex === -1 ? code.length : lineEndIndex;
        const selectedBlock = code.slice(lineStart, blockEnd);
        const blockLines = selectedBlock.split('\n');

        let deltaStart = 0;
        let deltaTotal = 0;

        const transformed = blockLines.map((line, idx) => {
          if (e.shiftKey) {
            if (line.startsWith('  ')) {
              if (idx === 0) deltaStart = -2;
              deltaTotal -= 2;
              return line.slice(2);
            }
            if (line.startsWith(' ') || line.startsWith('\t')) {
              if (idx === 0) deltaStart = -1;
              deltaTotal -= 1;
              return line.slice(1);
            }
            return line;
          }
          if (idx === 0) deltaStart = 2;
          deltaTotal += 2;
          return `  ${line}`;
        });

        const next = `${code.slice(0, lineStart)}${transformed.join('\n')}${code.slice(blockEnd)}`;
        onChange(next);
        requestAnimationFrame(() => {
          ta.setSelectionRange(
            Math.max(lineStart, start + deltaStart),
            Math.max(lineStart, end + deltaTotal)
          );
          updateCursorPosition(ta);
        });
        return;
      }

      // Smart Enter auto-indent
      if (e.key === 'Enter') {
        const lineStart = code.lastIndexOf('\n', start - 1) + 1;
        const currentLine = code.slice(lineStart, start);
        const indentMatch = currentLine.match(/^(\s*)/);
        const baseIndent = indentMatch ? indentMatch[1] : '';
        const trimmedLine = currentLine.trim();
        const opensBlock =
          /^(subgraph|loop|alt|else|opt|par|and|critical|rect|section)\b/i.test(trimmedLine) ||
          trimmedLine.endsWith('{');

        if (baseIndent.length > 0 || opensBlock) {
          e.preventDefault();
          const extraIndent = opensBlock ? '  ' : '';
          const insertion = `\n${baseIndent}${extraIndent}`;
          const next = `${code.slice(0, start)}${insertion}${code.slice(end)}`;
          onChange(next);
          requestAnimationFrame(() => {
            const nextPos = start + insertion.length;
            ta.setSelectionRange(nextPos, nextPos);
            updateCursorPosition(ta);
          });
        }
        return;
      }

      // Cmd/Ctrl + / toggle Mermaid comment (%% )
      if ((e.metaKey || e.ctrlKey) && e.key === '/') {
        e.preventDefault();
        const lineStart = code.lastIndexOf('\n', start - 1) + 1;
        const lineEndIndex = code.indexOf('\n', end);
        const blockEnd = lineEndIndex === -1 ? code.length : lineEndIndex;
        const currentLine = code.slice(lineStart, blockEnd);

        const isCommented = /^\s*%%/.test(currentLine);
        const updatedLine = isCommented
          ? currentLine.replace(/^(\s*)%%\s?/, '$1')
          : currentLine.replace(/^(\s*)/, '$1%% ');

        const next = `${code.slice(0, lineStart)}${updatedLine}${code.slice(blockEnd)}`;
        onChange(next);
        requestAnimationFrame(() => {
          const diff = updatedLine.length - currentLine.length;
          ta.setSelectionRange(Math.max(lineStart, start + diff), Math.max(lineStart, end + diff));
          updateCursorPosition(ta);
        });
      }
    };

    const handleCopyCode = async () => {
      try {
        await navigator.clipboard.writeText(code);
        setCopiedCode(true);
        window.setTimeout(() => setCopiedCode(false), 1600);
      } catch {
        // Fallback ignored if clipboard denied
      }
    };

    return (
      <section
        aria-label="Mermaid code editor"
        className="@container flex h-full min-h-0 flex-col bg-white dark:bg-slate-950"
      >
        {/* Editor Utility Toolbar */}
        <div className="flex h-11 shrink-0 items-center justify-between gap-2 overflow-hidden border-b border-slate-200 px-3 @[420px]:px-4 dark:border-slate-800">
          <div className="flex min-w-0 flex-1 items-center gap-1.5 overflow-hidden text-xs text-slate-500 dark:text-slate-400">
            <span className="shrink-0 font-semibold text-slate-800 dark:text-slate-200 whitespace-nowrap">
              Source
            </span>
            <span aria-hidden="true" className="shrink-0">
              ·
            </span>
            <span className="min-w-0 truncate font-mono tabular-nums">
              Ln {cursorPos.line}, Col {cursorPos.col}
            </span>
            <span aria-hidden="true" className="hidden shrink-0 @[580px]:inline">
              ·
            </span>
            <span className="hidden shrink-0 font-mono tabular-nums whitespace-nowrap @[580px]:inline">
              {lines.length} {lines.length === 1 ? 'line' : 'lines'}
            </span>
          </div>

          <div className="flex shrink-0 items-center gap-1">
            <button
              type="button"
              onClick={() => setSyntaxHighlight((prev) => !prev)}
              aria-pressed={syntaxHighlight}
              className={`inline-flex h-8 items-center gap-1.5 rounded-md px-2 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 whitespace-nowrap shrink-0 ${
                syntaxHighlight
                  ? 'bg-slate-100 text-slate-900 dark:bg-slate-800 dark:text-white'
                  : 'text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white'
              }`}
              title={syntaxHighlight ? 'Turn off syntax highlighting' : 'Turn on syntax highlighting'}
            >
              <Highlighter className="h-3.5 w-3.5 shrink-0" />
              <span className="hidden @[470px]:inline">Syntax</span>
              <span className="sr-only @[470px]:hidden">Toggle syntax highlighting</span>
            </button>

            <button
              type="button"
              onClick={handleCopyCode}
              disabled={!code.trim()}
              className="inline-flex h-8 items-center gap-1.5 rounded-md px-2 text-xs font-medium text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 disabled:opacity-40 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white whitespace-nowrap shrink-0"
              title="Copy Mermaid source"
            >
              {copiedCode ? (
                <>
                  <Check className="h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                  <span className="hidden @[400px]:inline">Copied</span>
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5 shrink-0" />
                  <span className="hidden @[400px]:inline">Copy code</span>
                </>
              )}
              <span className="sr-only @[400px]:hidden">Copy code</span>
            </button>

            <button
              type="button"
              onClick={onResetDefault}
              className="inline-flex h-8 items-center gap-1.5 rounded-md px-2 text-xs font-medium text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white whitespace-nowrap shrink-0"
              title="Reset to starter diagram"
            >
              <RotateCcw className="h-3.5 w-3.5 shrink-0" />
              <span className="hidden @[530px]:inline">Reset</span>
              <span className="sr-only @[530px]:hidden">Reset diagram</span>
            </button>

            <button
              type="button"
              onClick={() => onChange('')}
              disabled={!code}
              className="inline-flex h-8 items-center gap-1 rounded-md px-2 text-xs font-medium text-slate-500 transition-colors hover:bg-slate-100 hover:text-red-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 disabled:opacity-40 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-red-400 whitespace-nowrap shrink-0"
              title="Clear editor"
            >
              <Trash2 className="h-3.5 w-3.5 shrink-0" />
              <span className="sr-only">Clear editor</span>
            </button>
          </div>
        </div>

        {/* Code Writing Surface with Synced Line Numbers & Syntax Highlighting */}
        <div className="relative flex min-h-0 flex-1 overflow-hidden">
          {/* Line Number Gutter */}
          <div
            ref={gutterRef}
            aria-hidden="true"
            className="w-12 shrink-0 select-none overflow-hidden border-r border-slate-200 bg-slate-50/80 pt-4 pb-12 text-right font-mono text-[13px] leading-[22px] text-slate-400 tabular-nums dark:border-slate-800 dark:bg-slate-900/60 dark:text-slate-500"
          >
            {lines.map((_, idx) => {
              const lineNum = idx + 1;
              const isErr = errorLine === lineNum;
              const isTip = !isErr && tipLines.has(lineNum);
              return (
                <div
                  key={lineNum}
                  onClick={() => focusLine(lineNum)}
                  className={`h-[22px] cursor-pointer pr-3 transition-colors ${
                    isErr
                      ? 'bg-red-500/15 font-semibold text-red-600 dark:bg-red-500/20 dark:text-red-400'
                      : isTip
                        ? 'text-amber-600 dark:text-amber-400'
                        : 'hover:text-slate-700 dark:hover:text-slate-300'
                  }`}
                >
                  {lineNum}
                </div>
              );
            })}
          </div>

          {/* Textarea + Pixel-Aligned Syntax Highlighting Layer */}
          <div className="relative min-w-0 flex-1 overflow-hidden">
            {/* Syntax & Error Line Backdrop */}
            <div
              ref={syntaxLayerRef}
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 overflow-hidden"
            >
              <div
                className="mermaid-source-text min-w-full w-max pt-4 pb-12 font-mono text-[13.5px] leading-[22px]"
                style={{ tabSize: 2 }}
              >
                {lines.map((lineText, idx) => {
                  const lineNum = idx + 1;
                  const isErr = errorLine === lineNum;
                  const tokens = syntaxHighlight ? tokenizedLines[idx] : null;
                  return (
                    <div
                      key={lineNum}
                      className={`h-[22px] pl-4 pr-16 whitespace-pre ${
                        isErr ? 'bg-red-500/10 dark:bg-red-500/15' : ''
                      }`}
                    >
                      {syntaxHighlight ? (
                        tokens && tokens.length > 0 ? (
                          tokens.map((token, tokenIdx) => (
                            <span key={tokenIdx} className={TOKEN_CLASS_MAP[token.type]}>
                              {token.value}
                            </span>
                          ))
                        ) : (
                          ' '
                        )
                      ) : (
                        <span className="invisible">{lineText || ' '}</span>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            <textarea
              ref={textareaRef}
              value={code}
              onChange={(e) => {
                onChange(e.target.value);
                updateCursorPosition(e.target);
              }}
              onScroll={syncScroll}
              onKeyDown={handleKeyDown}
              onClick={(e) => updateCursorPosition(e.currentTarget)}
              onKeyUp={(e) => updateCursorPosition(e.currentTarget)}
              wrap="off"
              spellCheck={false}
              autoCapitalize="off"
              autoComplete="off"
              autoCorrect="off"
              placeholder="Write Mermaid syntax here (e.g. flowchart TD)..."
              aria-label="Mermaid diagram code"
              className={`mermaid-source-text editor-scroll relative z-10 h-full w-full resize-none overflow-auto whitespace-pre bg-transparent px-4 py-4 font-mono text-[13.5px] leading-[22px] placeholder:text-slate-400 focus:outline-none dark:placeholder:text-slate-500 ${
                syntaxHighlight
                  ? 'text-transparent caret-slate-900 selection:bg-blue-500/20 dark:caret-slate-100 dark:selection:bg-blue-400/30'
                  : 'text-slate-900 dark:text-slate-100'
              }`}
              style={{ tabSize: 2 }}
            />
          </div>
        </div>

        {/* Grammar Diagnostics Footer */}
        <div
          aria-live="polite"
          className={`shrink-0 border-t transition-colors ${
            validation.status === 'error'
              ? 'border-red-200 bg-red-50/70 dark:border-red-900/60 dark:bg-red-950/30'
              : 'border-slate-200 bg-slate-50/80 dark:border-slate-800 dark:bg-slate-900/60'
          }`}
        >
          {validation.status === 'error' && validation.error ? (
            <div className="px-4 py-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex min-w-0 items-center gap-2 text-xs font-semibold text-red-700 dark:text-red-400">
                  <AlertCircle className="h-4 w-4 shrink-0" />
                  <span>Syntax error</span>
                  {validation.error.line !== null && (
                    <>
                      <span aria-hidden="true" className="text-red-400 dark:text-red-600">
                        ·
                      </span>
                      <span className="font-mono tabular-nums">
                        Line {validation.error.line}
                        {validation.error.column ? `, Col ${validation.error.column}` : ''}
                      </span>
                    </>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  {validation.error.line !== null && (
                    <button
                      type="button"
                      onClick={() => focusLine(validation.error!.line!)}
                      className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-red-700 transition-colors hover:bg-red-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-600 dark:text-red-300 dark:hover:bg-red-900/50 whitespace-nowrap shrink-0"
                    >
                      <CornerDownRight className="h-3.5 w-3.5" />
                      <span>Jump to line {validation.error.line}</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setShowRawError((prev) => !prev)}
                    className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-slate-600 transition-colors hover:bg-slate-200/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 dark:text-slate-400 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
                  >
                    {showRawError ? (
                      <ChevronDown className="h-3.5 w-3.5" />
                    ) : (
                      <ChevronRight className="h-3.5 w-3.5" />
                    )}
                    <span>Parser detail</span>
                  </button>
                </div>
              </div>

              {validation.error.hint ? (
                <p className="mt-1.5 text-[13px] leading-relaxed text-slate-800 dark:text-slate-200">
                  {validation.error.hint}
                </p>
              ) : (
                <p className="mt-1.5 font-mono text-xs leading-relaxed text-red-800 dark:text-red-300">
                  {validation.error.summary}
                </p>
              )}

              {validation.error.caretSnippet && !showRawError && (
                <pre className="mt-2 overflow-x-auto rounded-md border border-red-200/80 bg-white/80 px-3 py-2 font-mono text-xs leading-snug text-slate-800 dark:border-red-900/50 dark:bg-slate-950/70 dark:text-slate-200">
                  {validation.error.caretSnippet}
                </pre>
              )}

              {showRawError && (
                <pre className="mt-2 max-h-32 overflow-auto rounded-md border border-red-200/80 bg-white/90 px-3 py-2 font-mono text-xs leading-snug text-slate-700 dark:border-red-900/50 dark:bg-slate-950/80 dark:text-slate-300">
                  {validation.error.rawMessage}
                </pre>
              )}
            </div>
          ) : validation.status === 'valid' ? (
            <div className="px-4 py-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2 text-emerald-700 dark:text-emerald-400">
                  <CheckCircle2 className="h-4 w-4 shrink-0" />
                  <span className="font-medium">
                    Valid {validation.diagramLabel} grammar
                  </span>
                  {isValidating && (
                    <span className="text-slate-400 dark:text-slate-500">· Checking...</span>
                  )}
                </div>

                <span className="hidden text-slate-500 dark:text-slate-400 sm:inline">
                  Tab indents · Cmd+/ comments
                </span>
              </div>

              {validation.tips.length > 0 && (
                <div className="mt-1.5 flex items-start gap-2 border-t border-slate-200/80 pt-1.5 text-xs text-amber-800 dark:border-slate-800 dark:text-amber-300">
                  <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  <button
                    type="button"
                    onClick={() => focusLine(validation.tips[0].line)}
                    className="text-left hover:underline"
                  >
                    Line {validation.tips[0].line}: {validation.tips[0].message}
                  </button>
                </div>
              )}
            </div>
          ) : (
            <div className="flex items-center justify-between px-4 py-2.5 text-xs text-slate-500 dark:text-slate-400">
              <span>Type Mermaid code or choose a template to check grammar.</span>
              <span className="hidden sm:inline">Auto-saved locally</span>
            </div>
          )}
        </div>
      </section>
    );
  }
);
