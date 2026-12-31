import React, { useEffect, useState } from 'react';
import { Check, Copy, Plus, X } from 'lucide-react';
import { GRAMMAR_GUIDE } from '../data/templates';
import { normalizeDiagramKey } from '../lib/mermaidValidator';

interface GrammarDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  detectedDiagramType: string | null;
  onInsertSnippet: (snippet: string) => void;
  width: number;
}

export function GrammarDrawer({
  isOpen,
  onClose,
  detectedDiagramType,
  onInsertSnippet,
  width,
}: GrammarDrawerProps) {
  const [selectedKey, setSelectedKey] = useState<string>('flowchart');
  const [copiedIndex, setCopiedIndex] = useState<number | null>(null);

  useEffect(() => {
    if (isOpen && detectedDiagramType) {
      const normalized = normalizeDiagramKey(detectedDiagramType);
      const exists = GRAMMAR_GUIDE.some((section) => section.diagramKey === normalized);
      if (exists) {
        setSelectedKey(normalized);
      }
    }
  }, [isOpen, detectedDiagramType]);

  // Only bind Escape dismissal when rendered as a mobile overlay (< 1024px)
  useEffect(() => {
    if (!isOpen) return;
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && window.innerWidth < 1024) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const activeSection =
    GRAMMAR_GUIDE.find((section) => section.diagramKey === selectedKey) ?? GRAMMAR_GUIDE[0];

  const handleCopySnippet = async (syntax: string, idx: number) => {
    try {
      await navigator.clipboard.writeText(syntax);
      setCopiedIndex(idx);
      window.setTimeout(() => setCopiedIndex(null), 1400);
    } catch {
      // Ignore clipboard permission errors
    }
  };

  const handleInsert = (syntax: string) => {
    onInsertSnippet(syntax);
    // Keep docked guide open on desktop so users can keep referencing it; close overlay on mobile
    if (window.innerWidth < 1024) {
      onClose();
    }
  };

  const panelContent = (
    <aside
      aria-label="Mermaid grammar reference"
      className="flex h-full w-full flex-col border-l border-slate-200 bg-white lg:border-l-0 dark:border-slate-800 dark:bg-slate-950"
      onClick={(e) => e.stopPropagation()}
    >
      {/* Panel Header */}
      <div className="flex h-11 shrink-0 items-center justify-between gap-3 border-b border-slate-200 px-4 dark:border-slate-800">
        <h2 className="text-xs font-semibold text-slate-900 dark:text-slate-100 whitespace-nowrap">
          Grammar Guide
        </h2>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close grammar guide"
          className="inline-flex h-7 w-7 items-center justify-center rounded-md text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Diagram Type Selector Tabs */}
      <div className="shrink-0 border-b border-slate-200 px-4 py-2.5 dark:border-slate-800">
        <div className="flex flex-wrap gap-1" role="tablist" aria-label="Diagram grammar categories">
          {GRAMMAR_GUIDE.map((section) => {
            const active = section.diagramKey === activeSection.diagramKey;
            return (
              <button
                key={section.diagramKey}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setSelectedKey(section.diagramKey)}
                className={`rounded-md px-2 py-1 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100'
                }`}
              >
                {section.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Grammar Rules List */}
      <div className="editor-scroll flex-1 overflow-y-auto px-4 py-4">
        <div className="border-b border-slate-200 pb-3.5 dark:border-slate-800">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Declaration header
          </p>
          <code className="mt-1 block font-mono text-xs font-medium text-blue-700 dark:text-sky-400">
            {activeSection.headerSyntax}
          </code>
        </div>

        <div className="divide-y divide-slate-200 dark:divide-slate-800">
          {activeSection.rules.map((rule, idx) => (
            <div key={rule.title} className="py-3.5">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                  {rule.title}
                </h3>
                <div className="flex items-center gap-0.5">
                  <button
                    type="button"
                    onClick={() => handleCopySnippet(rule.syntax, idx)}
                    className="inline-flex h-7 items-center gap-1 rounded-md px-2 text-xs font-medium text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white whitespace-nowrap"
                  >
                    {copiedIndex === idx ? (
                      <>
                        <Check className="h-3 w-3 text-emerald-600 dark:text-emerald-400" />
                        <span>Copied</span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-3 w-3" />
                        <span>Copy</span>
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleInsert(rule.syntax)}
                    className="inline-flex h-7 items-center gap-1 rounded-md px-2 text-xs font-medium text-blue-700 transition-colors hover:bg-blue-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 dark:text-sky-400 dark:hover:bg-slate-800 whitespace-nowrap"
                  >
                    <Plus className="h-3 w-3" />
                    <span>Insert</span>
                  </button>
                </div>
              </div>

              <pre className="mt-2 overflow-x-auto rounded-md border border-slate-200 bg-slate-50 px-2.5 py-2 font-mono text-[11.5px] leading-relaxed text-slate-800 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200">
                {rule.syntax}
              </pre>

              <p className="mt-1.5 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                {rule.description}
              </p>
            </div>
          ))}
        </div>
      </div>
    </aside>
  );

  return (
    <>
      {/* Desktop: Non-overlapping resizable right panel */}
      <div
        className="hidden h-full shrink-0 lg:block"
        style={{ width: `${width}px` }}
      >
        {panelContent}
      </div>

      {/* Mobile / Narrow Tablet: Slide-over drawer */}
      <div
        className="fixed inset-0 z-50 flex justify-end bg-slate-950/30 backdrop-blur-[1px] lg:hidden"
        onClick={onClose}
        role="dialog"
        aria-modal="true"
        aria-label="Mermaid grammar reference"
      >
        <div className="h-full w-full max-w-sm">{panelContent}</div>
      </div>
    </>
  );
}
