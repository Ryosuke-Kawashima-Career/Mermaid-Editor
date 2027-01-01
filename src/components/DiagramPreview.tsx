import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  Code2,
  Download,
  Grid,
  Image as ImageIcon,
  Maximize2,
  Minus,
  Plus,
} from 'lucide-react';
import {
  downloadPngFile,
  downloadSvgFile,
  type MermaidThemeOption,
  type ValidationResult,
} from '../lib/mermaidValidator';
import { DIAGRAM_TEMPLATES } from '../data/templates';

interface DiagramPreviewProps {
  code: string;
  validation: ValidationResult;
  lastValidSvg: string | null;
  diagramTheme: MermaidThemeOption;
  onDiagramThemeChange: (theme: MermaidThemeOption) => void;
  isDarkMode: boolean;
  onJumpToErrorLine: (line: number) => void;
  onSelectTemplateCode: (code: string) => void;
}

const MIN_ZOOM = 0.25;
const MAX_ZOOM = 3;

export function DiagramPreview({
  code,
  validation,
  lastValidSvg,
  diagramTheme,
  onDiagramThemeChange,
  isDarkMode,
  onJumpToErrorLine,
  onSelectTemplateCode,
}: DiagramPreviewProps) {
  const viewportRef = useRef<HTMLDivElement>(null);
  const svgContainerRef = useRef<HTMLDivElement>(null);
  const fitDimensionsRef = useRef<{
    svg: SVGSVGElement;
    viewportWidth: number;
    viewportHeight: number;
    width: number;
    height: number;
  } | null>(null);

  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const [showGrid, setShowGrid] = useState(true);
  const [copiedMarkdown, setCopiedMarkdown] = useState(false);
  const [exportingPng, setExportingPng] = useState(false);

  const dragOrigin = useRef<{ x: number; y: number; panX: number; panY: number } | null>(null);

  const activeSvg = validation.status === 'valid' ? validation.svg : lastValidSvg;
  const isShowingStalePreview = validation.status === 'error' && Boolean(lastValidSvg);

  const handleResetView = useCallback(() => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
  }, []);

  const handleFitView = useCallback(() => {
    const viewport = viewportRef.current;
    const svgHost = svgContainerRef.current;
    const svgEl = svgHost?.querySelector('svg');
    if (!viewport || !svgEl) {
      handleResetView();
      return;
    }

    const viewportRect = viewport.getBoundingClientRect();
    let dimensions = fitDimensionsRef.current;
    if (
      dimensions?.svg !== svgEl ||
      dimensions.viewportWidth !== viewportRect.width ||
      dimensions.viewportHeight !== viewportRect.height
    ) {
      const svgRect = svgEl.getBoundingClientRect();
      if (svgRect.width === 0 || svgRect.height === 0) return;
      dimensions = {
        svg: svgEl,
        viewportWidth: viewportRect.width,
        viewportHeight: viewportRect.height,
        width: svgRect.width / zoom,
        height: svgRect.height / zoom,
      };
      fitDimensionsRef.current = dimensions;
    }
    const padding = 64;

    const scaleX = (viewportRect.width - padding) / dimensions.width;
    const scaleY = (viewportRect.height - padding) / dimensions.height;
    const nextZoom = Math.max(MIN_ZOOM, Math.min(1.5, Math.min(scaleX, scaleY)));

    setZoom(Number(nextZoom.toFixed(2)));
    setPan({ x: 0, y: 0 });
  }, [handleResetView, zoom]);

  useEffect(() => {
    const svg = svgContainerRef.current?.querySelector('svg');
    if (!svg) return;

    // SVG sizing can change without new markup, for example when a font loads.
    const observer = new ResizeObserver(() => {
      if (fitDimensionsRef.current?.svg === svg) fitDimensionsRef.current = null;
    });
    observer.observe(svg);
    return () => {
      observer.disconnect();
      fitDimensionsRef.current = null;
    };
  }, [activeSvg]);

  // Reset pan/zoom when diagram becomes empty
  useEffect(() => {
    if (validation.status === 'empty') {
      handleResetView();
    }
  }, [validation.status, handleResetView]);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 || !activeSvg) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    setIsDragging(true);
    dragOrigin.current = {
      x: e.clientX,
      y: e.clientY,
      panX: pan.x,
      panY: pan.y,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isDragging || !dragOrigin.current) return;
    const dx = e.clientX - dragOrigin.current.x;
    const dy = e.clientY - dragOrigin.current.y;
    setPan({
      x: dragOrigin.current.panX + dx,
      y: dragOrigin.current.panY + dy,
    });
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (isDragging) {
      e.currentTarget.releasePointerCapture(e.pointerId);
      setIsDragging(false);
      dragOrigin.current = null;
    }
  };

  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    if (!activeSvg) return;
    e.preventDefault();
    const factor = e.deltaY < 0 ? 1.08 : 0.92;
    setZoom((prev) => Number(Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, prev * factor)).toFixed(2)));
  };

  const handleCopyMarkdown = async () => {
    if (!code.trim()) return;
    const fenced = `\`\`\`mermaid\n${code.trimEnd()}\n\`\`\``;
    try {
      await navigator.clipboard.writeText(fenced);
      setCopiedMarkdown(true);
      window.setTimeout(() => setCopiedMarkdown(false), 1600);
    } catch {
      // Clipboard denied
    }
  };

  const handleDownloadPng = async () => {
    if (!activeSvg) return;
    setExportingPng(true);
    try {
      const bg =
        diagramTheme === 'dark' || (diagramTheme === 'auto' && isDarkMode)
          ? '#0f172a'
          : '#ffffff';
      await downloadPngFile(activeSvg, bg, `${validation.diagramType || 'mermaid'}-diagram.png`);
    } catch {
      // Fallback gracefully
    } finally {
      setExportingPng(false);
    }
  };

  const handleDownloadSvg = () => {
    if (!activeSvg) return;
    downloadSvgFile(activeSvg, `${validation.diagramType || 'mermaid'}-diagram.svg`);
  };

  return (
    <section
      aria-label="Diagram preview"
      className="flex h-full min-h-0 flex-col bg-slate-50/70 dark:bg-slate-900/40"
    >
      {/* Preview Utility Toolbar */}
      <div className="flex h-11 shrink-0 items-center justify-between gap-3 border-b border-slate-200 bg-white px-4 dark:border-slate-800 dark:bg-slate-950">
        <div className="flex min-w-0 items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
          <span className="font-semibold text-slate-800 dark:text-slate-200 whitespace-nowrap">
            Preview
          </span>
          {validation.status !== 'empty' && (
            <>
              <span aria-hidden="true">·</span>
              <span className="truncate">{validation.diagramLabel}</span>
            </>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          {/* Diagram Theme Select */}
          <label className="sr-only" htmlFor="diagram-theme-select">
            Diagram theme
          </label>
          <select
            id="diagram-theme-select"
            value={diagramTheme}
            onChange={(e) => onDiagramThemeChange(e.target.value as MermaidThemeOption)}
            className="h-8 rounded-md border border-slate-200 bg-white px-2 text-xs font-medium text-slate-700 transition-colors hover:border-slate-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
            title="Diagram render theme"
          >
            <option value="auto">Theme: Auto</option>
            <option value="default">Theme: Default</option>
            <option value="neutral">Theme: Neutral</option>
            <option value="forest">Theme: Forest</option>
            <option value="dark">Theme: Dark</option>
            <option value="base">Theme: Base</option>
          </select>

          <button
            type="button"
            onClick={() => setShowGrid((prev) => !prev)}
            aria-pressed={showGrid}
            className={`inline-flex h-8 w-8 items-center justify-center rounded-md transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
              showGrid
                ? 'bg-slate-100 text-slate-900 dark:bg-slate-800 dark:text-white'
                : 'text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800'
            }`}
            title="Toggle dot grid"
          >
            <Grid className="h-3.5 w-3.5" />
          </button>

          <div className="hidden h-4 w-px bg-slate-200 dark:bg-slate-800 sm:block" />

          {/* Export shortcuts */}
          <button
            type="button"
            onClick={handleCopyMarkdown}
            disabled={!code.trim()}
            className="hidden h-8 items-center gap-1.5 rounded-md px-2 text-xs font-medium text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 disabled:opacity-40 sm:inline-flex dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white whitespace-nowrap shrink-0"
            title="Copy fenced Markdown block"
          >
            {copiedMarkdown ? (
              <>
                <Check className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                <span>Markdown copied</span>
              </>
            ) : (
              <>
                <Code2 className="h-3.5 w-3.5" />
                <span>Markdown</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={handleDownloadPng}
            disabled={!activeSvg || exportingPng}
            className="inline-flex h-8 items-center gap-1.5 rounded-md px-2 text-xs font-medium text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 disabled:opacity-40 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white whitespace-nowrap shrink-0"
            title="Download high-resolution PNG"
          >
            <ImageIcon className="h-3.5 w-3.5" />
            <span className="hidden md:inline">{exportingPng ? 'Saving...' : 'PNG'}</span>
          </button>

          <button
            type="button"
            onClick={handleDownloadSvg}
            disabled={!activeSvg}
            className="inline-flex h-8 items-center gap-1.5 rounded-md px-2 text-xs font-medium text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 disabled:opacity-40 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white whitespace-nowrap shrink-0"
            title="Download SVG file"
          >
            <Download className="h-3.5 w-3.5" />
            <span className="hidden md:inline">SVG</span>
          </button>
        </div>
      </div>

      {/* Stale preview inline notice during syntax errors */}
      {isShowingStalePreview && validation.error && (
        <div className="flex items-center justify-between gap-3 border-b border-amber-200 bg-amber-50/90 px-4 py-2 text-xs text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-200">
          <div className="flex min-w-0 items-center gap-2">
            <AlertCircle className="h-3.5 w-3.5 shrink-0 text-amber-700 dark:text-amber-400" />
            <span className="truncate">
              Showing last valid diagram — fix syntax
              {validation.error.line ? ` on line ${validation.error.line}` : ''} to refresh.
            </span>
          </div>
          {validation.error.line && (
            <button
              type="button"
              onClick={() => onJumpToErrorLine(validation.error!.line!)}
              className="font-medium underline underline-offset-2 hover:text-amber-950 dark:hover:text-white whitespace-nowrap shrink-0"
            >
              Inspect line {validation.error.line}
            </button>
          )}
        </div>
      )}

      {/* Interactive Pan/Zoom Canvas */}
      <div
        ref={viewportRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onWheel={handleWheel}
        className={`relative min-h-0 flex-1 overflow-hidden select-none ${
          showGrid ? 'canvas-dots' : ''
        } ${activeSvg ? (isDragging ? 'cursor-grabbing' : 'cursor-grab') : ''}`}
      >
        {validation.status === 'empty' ? (
          <div className="flex h-full flex-col items-center justify-center p-8 text-center">
            <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">
              Start with a diagram template
            </p>
            <p className="mt-1 max-w-sm text-xs leading-relaxed text-slate-500 dark:text-slate-400">
              Write Mermaid syntax on the left to validate grammar in real time, or pick a starter below.
            </p>
            <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
              {DIAGRAM_TEMPLATES.slice(0, 4).map((tpl) => (
                <button
                  key={tpl.id}
                  type="button"
                  onClick={() => onSelectTemplateCode(tpl.code)}
                  className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:border-slate-300 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800 whitespace-nowrap"
                >
                  {tpl.name}
                </button>
              ))}
            </div>
          </div>
        ) : activeSvg ? (
          <div className="flex h-full w-full items-center justify-center p-8">
            <div
              ref={svgContainerRef}
              className={`mermaid-svg-host origin-center will-change-transform transition-opacity duration-150 ${
                isShowingStalePreview ? 'opacity-60' : 'opacity-100'
              }`}
              style={{
                transform: `translate3d(${pan.x}px, ${pan.y}px, 0) scale(${zoom})`,
              }}
              // Safe: mermaid.initialize uses securityLevel: 'strict' which runs DOMPurify on SVG output
              dangerouslySetInnerHTML={{ __html: activeSvg }}
            />
          </div>
        ) : (
          <div className="flex h-full flex-col items-center justify-center p-8 text-center">
            <AlertCircle className="h-6 w-6 text-red-600 dark:text-red-400" />
            <p className="mt-3 text-sm font-semibold text-slate-900 dark:text-slate-100">
              Unable to render preview
            </p>
            <p className="mt-1 max-w-md text-xs leading-relaxed text-slate-500 dark:text-slate-400">
              {validation.error?.hint || validation.error?.summary || 'Fix the syntax error in the editor to render your diagram.'}
            </p>
            {validation.error?.line && (
              <button
                type="button"
                onClick={() => onJumpToErrorLine(validation.error!.line!)}
                className="mt-4 rounded-lg border border-slate-300 bg-white px-3.5 py-1.5 text-xs font-medium text-slate-800 transition-colors hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                Jump to line {validation.error.line}
              </button>
            )}
          </div>
        )}

        {/* Floating Zoom Controls (only when diagram is present) */}
        {activeSvg && (
          <div className="absolute right-4 bottom-4 flex items-center gap-0.5 rounded-lg border border-slate-200 bg-white/95 p-1 backdrop-blur-xs dark:border-slate-700 dark:bg-slate-900/95">
            <button
              type="button"
              onClick={() =>
                setZoom((z) => Number(Math.max(MIN_ZOOM, z - 0.15).toFixed(2)))
              }
              className="inline-flex h-7 w-7 items-center justify-center rounded-md text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 dark:text-slate-300 dark:hover:bg-slate-800"
              title="Zoom out"
              aria-label="Zoom out"
            >
              <Minus className="h-3.5 w-3.5" />
            </button>

            <button
              type="button"
              onClick={handleResetView}
              className="h-7 min-w-[46px] rounded-md px-1.5 font-mono text-xs font-medium text-slate-700 tabular-nums transition-colors hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 dark:text-slate-200 dark:hover:bg-slate-800"
              title="Reset zoom to 100%"
            >
              {Math.round(zoom * 100)}%
            </button>

            <button
              type="button"
              onClick={() =>
                setZoom((z) => Number(Math.min(MAX_ZOOM, z + 0.15).toFixed(2)))
              }
              className="inline-flex h-7 w-7 items-center justify-center rounded-md text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 dark:text-slate-300 dark:hover:bg-slate-800"
              title="Zoom in"
              aria-label="Zoom in"
            >
              <Plus className="h-3.5 w-3.5" />
            </button>

            <div className="mx-0.5 h-4 w-px bg-slate-200 dark:bg-slate-700" />

            <button
              type="button"
              onClick={handleFitView}
              className="inline-flex h-7 w-7 items-center justify-center rounded-md text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 dark:text-slate-300 dark:hover:bg-slate-800"
              title="Fit diagram to viewport"
              aria-label="Fit diagram to viewport"
            >
              <Maximize2 className="h-3.5 w-3.5" />
            </button>
          </div>
        )}
      </div>
    </section>
  );
}
