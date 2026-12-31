import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Check, Copy } from 'lucide-react';
import { CodeEditor, type CodeEditorHandle } from './components/CodeEditor';
import { DiagramPreview } from './components/DiagramPreview';
import { GrammarDrawer } from './components/GrammarDrawer';
import { TemplatesModal } from './components/TemplatesModal';
import { DEFAULT_CODE, DIAGRAM_TEMPLATES, type DiagramTemplate } from './data/templates';
import {
  validateAndRenderMermaid,
  type MermaidThemeOption,
  type ValidationResult,
} from './lib/mermaidValidator';

const STORAGE_CODE_KEY = 'mermaid-ink:code';
const STORAGE_THEME_KEY = 'mermaid-ink:ui-theme';
const STORAGE_DIAGRAM_THEME_KEY = 'mermaid-ink:diagram-theme';
const STORAGE_SPLIT_KEY = 'mermaid-ink:split-ratio';
const STORAGE_GUIDE_WIDTH_KEY = 'mermaid-ink:guide-width';

const DEFAULT_GUIDE_WIDTH = 340;
const MIN_GUIDE_WIDTH = 240;
const MAX_GUIDE_WIDTH = 560;

const INITIAL_VALIDATION: ValidationResult = {
  status: 'empty',
  diagramType: null,
  diagramLabel: 'Mermaid',
  svg: null,
  error: null,
  tips: [],
};

function getInitialDarkMode(): boolean {
  if (typeof window === 'undefined') return false;
  const saved = window.localStorage.getItem(STORAGE_THEME_KEY);
  if (saved === 'dark') return true;
  if (saved === 'light') return false;
  return window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false;
}

export default function App() {
  const [code, setCode] = useState<string>(() => {
    if (typeof window === 'undefined') return DEFAULT_CODE;
    const saved = window.localStorage.getItem(STORAGE_CODE_KEY);
    return saved !== null ? saved : DEFAULT_CODE;
  });

  const [isDarkMode, setIsDarkMode] = useState<boolean>(getInitialDarkMode);
  const [diagramTheme, setDiagramTheme] = useState<MermaidThemeOption>(() => {
    if (typeof window === 'undefined') return 'auto';
    const saved = window.localStorage.getItem(STORAGE_DIAGRAM_THEME_KEY) as MermaidThemeOption | null;
    return saved || 'auto';
  });

  const [splitPercent, setSplitPercent] = useState<number>(() => {
    if (typeof window === 'undefined') return 46;
    const saved = parseFloat(window.localStorage.getItem(STORAGE_SPLIT_KEY) || '46');
    return Number.isNaN(saved) ? 46 : Math.max(28, Math.min(72, saved));
  });

  const [validation, setValidation] = useState<ValidationResult>(INITIAL_VALIDATION);
  const [lastValidSvg, setLastValidSvg] = useState<string | null>(null);
  const [isValidating, setIsValidating] = useState<boolean>(false);

  const [isTemplatesOpen, setIsTemplatesOpen] = useState<boolean>(false);
  const [isGuideOpen, setIsGuideOpen] = useState<boolean>(false);
  const [guideWidth, setGuideWidth] = useState<number>(() => {
    if (typeof window === 'undefined') return DEFAULT_GUIDE_WIDTH;
    const saved = parseInt(window.localStorage.getItem(STORAGE_GUIDE_WIDTH_KEY) || '', 10);
    return Number.isNaN(saved)
      ? DEFAULT_GUIDE_WIDTH
      : Math.max(MIN_GUIDE_WIDTH, Math.min(MAX_GUIDE_WIDTH, saved));
  });
  const [mobilePane, setMobilePane] = useState<'editor' | 'preview'>('editor');
  const [copiedSvg, setCopiedSvg] = useState<boolean>(false);

  const editorRef = useRef<CodeEditorHandle>(null);
  const mainRef = useRef<HTMLElement>(null);
  const workspaceRef = useRef<HTMLDivElement>(null);
  const validationSeqRef = useRef<number>(0);

  // Sync dark mode class on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (isDarkMode) {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    window.localStorage.setItem(STORAGE_THEME_KEY, isDarkMode ? 'dark' : 'light');
  }, [isDarkMode]);

  // Persist code draft
  useEffect(() => {
    window.localStorage.setItem(STORAGE_CODE_KEY, code);
  }, [code]);

  // Persist diagram theme
  useEffect(() => {
    window.localStorage.setItem(STORAGE_DIAGRAM_THEME_KEY, diagramTheme);
  }, [diagramTheme]);

  // Real-time debounced Mermaid grammar validation & SVG rendering
  useEffect(() => {
    const seq = validationSeqRef.current + 1;
    validationSeqRef.current = seq;
    setIsValidating(true);

    const timer = window.setTimeout(async () => {
      const result = await validateAndRenderMermaid(code, diagramTheme, isDarkMode);
      if (validationSeqRef.current !== seq) return;

      setValidation(result);
      setIsValidating(false);

      if (result.status === 'valid' && result.svg) {
        setLastValidSvg(result.svg);
      } else if (result.status === 'empty') {
        setLastValidSvg(null);
      }
    }, 160);

    return () => window.clearTimeout(timer);
  }, [code, diagramTheme, isDarkMode]);

  // Resizable split pane drag handler
  const handleStartResize = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    const workspace = workspaceRef.current;
    if (!workspace) return;

    let latestPercent = splitPercent;
    document.body.style.userSelect = 'none';
    document.body.style.cursor = 'col-resize';

    const handleMove = (moveEvent: PointerEvent) => {
      const rect = workspace.getBoundingClientRect();
      if (rect.width <= 0) return;
      const pct = ((moveEvent.clientX - rect.left) / rect.width) * 100;
      latestPercent = Math.max(28, Math.min(72, pct));
      setSplitPercent(latestPercent);
    };

    const handleUp = () => {
      document.body.style.userSelect = '';
      document.body.style.cursor = '';
      window.removeEventListener('pointermove', handleMove);
      window.removeEventListener('pointerup', handleUp);
      window.localStorage.setItem(STORAGE_SPLIT_KEY, String(Math.round(latestPercent)));
    };

    window.addEventListener('pointermove', handleMove);
    window.addEventListener('pointerup', handleUp);
  }, [splitPercent]);

  // Resizable grammar guide panel drag handler
  const handleStartGuideResize = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    const mainEl = mainRef.current;
    if (!mainEl) return;

    let latestWidth = guideWidth;
    document.body.style.userSelect = 'none';
    document.body.style.cursor = 'col-resize';

    const handleMove = (moveEvent: PointerEvent) => {
      const rect = mainEl.getBoundingClientRect();
      const maxAllowed = Math.min(MAX_GUIDE_WIDTH, Math.floor(rect.width * 0.48));
      const rawWidth = rect.right - moveEvent.clientX;
      latestWidth = Math.round(Math.max(MIN_GUIDE_WIDTH, Math.min(maxAllowed, rawWidth)));
      setGuideWidth(latestWidth);
    };

    const handleUp = () => {
      document.body.style.userSelect = '';
      document.body.style.cursor = '';
      window.removeEventListener('pointermove', handleMove);
      window.removeEventListener('pointerup', handleUp);
      window.localStorage.setItem(STORAGE_GUIDE_WIDTH_KEY, String(latestWidth));
    };

    window.addEventListener('pointermove', handleMove);
    window.addEventListener('pointerup', handleUp);
  }, [guideWidth]);

  const handleGuideResizeKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    e.preventDefault();
    const delta = e.key === 'ArrowLeft' ? 20 : -20;
    const maxAllowed = mainRef.current
      ? Math.min(MAX_GUIDE_WIDTH, Math.floor(mainRef.current.getBoundingClientRect().width * 0.48))
      : MAX_GUIDE_WIDTH;
    const nextWidth = Math.max(MIN_GUIDE_WIDTH, Math.min(maxAllowed, guideWidth + delta));
    setGuideWidth(nextWidth);
    window.localStorage.setItem(STORAGE_GUIDE_WIDTH_KEY, String(nextWidth));
  };

  const handleSelectTemplate = (template: DiagramTemplate) => {
    setCode(template.code);
    setMobilePane('editor');
  };

  const handleLoadErrorSample = () => {
    const sample = DIAGRAM_TEMPLATES.find((t) => t.id === 'error-demo');
    if (sample) {
      setCode(sample.code);
      setMobilePane('editor');
    }
  };

  const handleJumpToErrorLine = (line: number) => {
    setMobilePane('editor');
    requestAnimationFrame(() => {
      editorRef.current?.focusLine(line);
    });
  };

  const handleCopySvg = async () => {
    const svgToCopy = validation.status === 'valid' ? validation.svg : lastValidSvg;
    if (!svgToCopy) return;
    try {
      await navigator.clipboard.writeText(svgToCopy);
      setCopiedSvg(true);
      window.setTimeout(() => setCopiedSvg(false), 1600);
    } catch {
      // Clipboard unavailable
    }
  };

  const canCopySvg = Boolean(validation.status === 'valid' ? validation.svg : lastValidSvg);

  return (
    <div className="flex h-screen flex-col overflow-hidden bg-white text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      {/* Strict 3-Zone Top Bar */}
      <header className="flex h-14 shrink-0 items-center justify-between gap-8 border-b border-slate-200 bg-white px-5 dark:border-slate-800 dark:bg-slate-950">
        {/* Zone 1: Single text wordmark */}
        <a
          href="#top"
          onClick={(e) => {
            e.preventDefault();
          }}
          className="text-base font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0 dark:text-white"
        >
          Mermaid Ink
        </a>

        {/* Zone 2: Concise single-line navigation controls */}
        <nav
          aria-label="Playground tools"
          className="flex items-center gap-5 text-sm font-medium text-slate-600 dark:text-slate-300"
        >
          <button
            type="button"
            onClick={() => setIsTemplatesOpen(true)}
            className="transition-colors hover:text-slate-950 hover:underline hover:underline-offset-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 dark:hover:text-white whitespace-nowrap shrink-0"
          >
            Templates
          </button>
          <button
            type="button"
            onClick={() => setIsGuideOpen((prev) => !prev)}
            aria-pressed={isGuideOpen}
            className={`transition-colors hover:text-slate-950 hover:underline hover:underline-offset-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 dark:hover:text-white whitespace-nowrap shrink-0 ${
              isGuideOpen
                ? 'text-blue-700 underline underline-offset-4 dark:text-sky-400'
                : ''
            }`}
          >
            Grammar Guide
          </button>
          <button
            type="button"
            onClick={handleLoadErrorSample}
            className="hidden transition-colors hover:text-slate-950 hover:underline hover:underline-offset-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 sm:inline-block dark:hover:text-white whitespace-nowrap shrink-0"
          >
            Test Error
          </button>
          <button
            type="button"
            onClick={() => setIsDarkMode((prev) => !prev)}
            className="transition-colors hover:text-slate-950 hover:underline hover:underline-offset-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 dark:hover:text-white whitespace-nowrap shrink-0"
          >
            {isDarkMode ? 'Light Mode' : 'Dark Mode'}
          </button>
        </nav>

        {/* Zone 3: Single primary action */}
        <div className="shrink-0">
          <button
            type="button"
            onClick={handleCopySvg}
            disabled={!canCopySvg}
            className="inline-flex h-9 items-center gap-2 rounded-lg bg-blue-600 px-4 text-xs font-semibold text-white transition-colors hover:bg-blue-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2 disabled:opacity-45 dark:focus-visible:ring-offset-slate-950 whitespace-nowrap shrink-0"
          >
            {copiedSvg ? (
              <>
                <Check className="h-3.5 w-3.5" />
                <span>Copied SVG</span>
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5" />
                <span>Copy SVG</span>
              </>
            )}
          </button>
        </div>
      </header>

      {/* Mobile View Switcher (< lg) */}
      <div className="flex shrink-0 items-center justify-between border-b border-slate-200 bg-slate-50 px-4 py-2 lg:hidden dark:border-slate-800 dark:bg-slate-900">
        <div className="inline-flex rounded-lg bg-slate-200/80 p-0.5 dark:bg-slate-800" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={mobilePane === 'editor'}
            onClick={() => setMobilePane('editor')}
            className={`rounded-md px-3 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
              mobilePane === 'editor'
                ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-950 dark:text-white'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            Editor
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mobilePane === 'preview'}
            onClick={() => setMobilePane('preview')}
            className={`rounded-md px-3 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
              mobilePane === 'preview'
                ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-950 dark:text-white'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            Preview
          </button>
        </div>

        <span
          className={`text-xs font-medium ${
            validation.status === 'error'
              ? 'text-red-600 dark:text-red-400'
              : validation.status === 'valid'
                ? 'text-emerald-700 dark:text-emerald-400'
                : 'text-slate-500 dark:text-slate-400'
          }`}
        >
          {validation.status === 'error'
            ? `Error${validation.error?.line ? ` · Line ${validation.error.line}` : ''}`
            : validation.status === 'valid'
              ? 'Valid grammar'
              : 'Empty'}
        </span>
      </div>

      {/* Main Split Workspace + Docked Grammar Guide */}
      <main ref={mainRef} className="relative flex min-h-0 flex-1 overflow-hidden">
        {/* Editor + Preview Split Area */}
        <div
          ref={workspaceRef}
          className="relative flex min-h-0 min-w-0 flex-1 overflow-hidden"
          style={{ '--split-w': `${splitPercent}%` } as React.CSSProperties}
        >
          {/* Editor Pane */}
          <div
            className={`h-full min-h-0 min-w-0 shrink-0 flex-col lg:flex lg:w-[var(--split-w)] ${
              mobilePane === 'editor' ? 'flex w-full' : 'hidden'
            }`}
          >
            <CodeEditor
              ref={editorRef}
              code={code}
              onChange={setCode}
              validation={validation}
              isValidating={isValidating}
              onResetDefault={() => setCode(DEFAULT_CODE)}
            />
          </div>

          {/* Desktop Draggable Split Divider */}
          <div
            role="separator"
            aria-orientation="vertical"
            aria-label="Resize editor and preview panes"
            onPointerDown={handleStartResize}
            className="group relative hidden w-px shrink-0 cursor-col-resize bg-slate-200 transition-colors hover:bg-blue-500 lg:block dark:bg-slate-800 dark:hover:bg-blue-500"
          >
            <div className="absolute inset-y-0 -left-1.5 -right-1.5 z-20" />
          </div>

          {/* Preview Pane */}
          <div
            className={`h-full min-h-0 min-w-0 flex-1 flex-col lg:flex ${
              mobilePane === 'preview' ? 'flex w-full' : 'hidden'
            }`}
          >
            <DiagramPreview
              code={code}
              validation={validation}
              lastValidSvg={lastValidSvg}
              diagramTheme={diagramTheme}
              onDiagramThemeChange={setDiagramTheme}
              isDarkMode={isDarkMode}
              onJumpToErrorLine={handleJumpToErrorLine}
              onSelectTemplateCode={(tplCode) => setCode(tplCode)}
            />
          </div>
        </div>

        {/* Desktop Draggable Divider for Grammar Guide */}
        {isGuideOpen && (
          <div
            role="separator"
            aria-orientation="vertical"
            aria-label="Resize grammar guide panel"
            aria-valuemin={MIN_GUIDE_WIDTH}
            aria-valuemax={MAX_GUIDE_WIDTH}
            aria-valuenow={guideWidth}
            tabIndex={0}
            title="Drag to resize grammar guide (double-click to reset)"
            onPointerDown={handleStartGuideResize}
            onKeyDown={handleGuideResizeKeyDown}
            onDoubleClick={() => {
              setGuideWidth(DEFAULT_GUIDE_WIDTH);
              window.localStorage.setItem(STORAGE_GUIDE_WIDTH_KEY, String(DEFAULT_GUIDE_WIDTH));
            }}
            className="group relative hidden w-px shrink-0 cursor-col-resize bg-slate-200 transition-colors hover:bg-blue-500 focus-visible:bg-blue-600 focus-visible:outline-none lg:block dark:bg-slate-800 dark:hover:bg-blue-500"
          >
            <div className="absolute inset-y-0 -left-1.5 -right-1.5 z-20" />
          </div>
        )}

        {/* Non-overlapping Docked Grammar Guide (Desktop) / Overlay (Mobile) */}
        <GrammarDrawer
          isOpen={isGuideOpen}
          onClose={() => setIsGuideOpen(false)}
          detectedDiagramType={validation.diagramType}
          width={guideWidth}
          onInsertSnippet={(snippet) => {
            setMobilePane('editor');
            editorRef.current?.insertSnippet(snippet);
          }}
        />
      </main>

      {/* Templates Modal */}
      <TemplatesModal
        isOpen={isTemplatesOpen}
        onClose={() => setIsTemplatesOpen(false)}
        onSelectTemplate={handleSelectTemplate}
      />
    </div>
  );
}
