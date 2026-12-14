/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */
import React, { useState, useRef, useEffect } from 'react';
import { GeneratedImage } from '../types';
import {
  exportInfographic,
  ExportFormat,
  getInfographicDimensions,
  ImageDimensions,
} from '../utils/exportInfographic';
import {
  Download,
  ChevronDown,
  Image as ImageIcon,
  FileCode2,
  FileText,
  Check,
  Loader2,
  AlertCircle,
} from 'lucide-react';

interface DownloadMenuProps {
  image: GeneratedImage;
  variant?: 'overlay' | 'toolbar';
  onOpenChange?: (isOpen: boolean) => void;
}

interface FormatOption {
  format: ExportFormat;
  label: string;
  badge: string;
  description: string;
  icon: React.ComponentType<{ className?: string }>;
}

const FORMAT_OPTIONS: FormatOption[] = [
  {
    format: 'png',
    label: 'High-Res PNG',
    badge: '2× HD',
    description: 'Lossless upscaled raster image',
    icon: ImageIcon,
  },
  {
    format: 'svg',
    label: 'Scalable Vector SVG',
    badge: 'SVG',
    description: 'Editable vector for Figma & web',
    icon: FileCode2,
  },
  {
    format: 'pdf',
    label: 'Print-Ready PDF',
    badge: 'PDF',
    description: 'Full-bleed document layout',
    icon: FileText,
  },
];

const DownloadMenu: React.FC<DownloadMenuProps> = ({
  image,
  variant = 'overlay',
  onOpenChange,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [exportingFormat, setExportingFormat] = useState<ExportFormat | null>(null);
  const [completedFormat, setCompletedFormat] = useState<ExportFormat | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);
  const [dimensions, setDimensions] = useState<ImageDimensions | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  const setMenuOpen = (next: boolean) => {
    setIsOpen(next);
    onOpenChange?.(next);
    if (!next) {
      setExportError(null);
    }
  };

  useEffect(() => {
    let isMounted = true;
    getInfographicDimensions(image.data)
      .then((dims) => {
        if (isMounted) setDimensions(dims);
      })
      .catch(() => {
        if (isMounted) setDimensions(null);
      });
    return () => {
      isMounted = false;
    };
  }, [image.data]);

  useEffect(() => {
    if (!isOpen) return;

    const handleClickOutside = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setMenuOpen(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setMenuOpen(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen]);

  const handleExport = async (format: ExportFormat) => {
    if (exportingFormat) return;
    setExportingFormat(format);
    setExportError(null);
    setCompletedFormat(null);

    try {
      await exportInfographic(image, format);
      setCompletedFormat(format);
      window.setTimeout(() => {
        setCompletedFormat((prev) => (prev === format ? null : prev));
      }, 2200);
    } catch (err) {
      console.error(`Failed to export ${format}:`, err);
      setExportError(`Could not export as ${format.toUpperCase()}. Please try again.`);
    } finally {
      setExportingFormat(null);
    }
  };

  const triggerClasses =
    variant === 'overlay'
      ? 'bg-black/65 backdrop-blur-md text-white px-3.5 py-2.5 rounded-xl shadow-lg hover:bg-cyan-600 transition-colors border border-white/15 flex items-center gap-2 text-sm font-semibold'
      : 'bg-white/80 dark:bg-slate-800/90 backdrop-blur-md text-slate-900 dark:text-white px-3.5 py-2 rounded-lg shadow-lg hover:bg-cyan-600 hover:text-white transition-colors border border-black/10 dark:border-white/15 flex items-center gap-2 text-sm font-semibold';

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setMenuOpen(!isOpen)}
        aria-haspopup="menu"
        aria-expanded={isOpen}
        className={triggerClasses}
        title="Export Infographic"
      >
        {exportingFormat ? (
          <Loader2 className="w-4 h-4 animate-spin" />
        ) : (
          <Download className="w-4 h-4" />
        )}
        <span className="hidden sm:inline">Export</span>
        <ChevronDown
          className={`w-4 h-4 transition-transform duration-200 ${isOpen ? 'rotate-180' : ''}`}
        />
      </button>

      {isOpen && (
        <div
          role="menu"
          aria-label="Export infographic formats"
          className="absolute right-0 mt-2 w-72 rounded-2xl bg-white/95 dark:bg-slate-900/95 backdrop-blur-xl shadow-2xl border border-slate-200 dark:border-slate-700/80 p-2 z-[60] animate-in fade-in zoom-in-95 duration-150"
        >
          <div className="px-3 py-2 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Export Infographic
            </span>
            {dimensions && (
              <span className="text-[11px] font-mono text-cyan-600 dark:text-cyan-400">
                {dimensions.highResWidth} × {dimensions.highResHeight}px
              </span>
            )}
          </div>

          <div className="py-1 space-y-1">
            {FORMAT_OPTIONS.map((option) => {
              const Icon = option.icon;
              const isExporting = exportingFormat === option.format;
              const isCompleted = completedFormat === option.format;

              return (
                <button
                  key={option.format}
                  type="button"
                  role="menuitem"
                  disabled={exportingFormat !== null}
                  onClick={() => handleExport(option.format)}
                  className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-left transition-colors hover:bg-slate-100 dark:hover:bg-slate-800/80 disabled:opacity-60 disabled:cursor-wait group"
                >
                  <div
                    className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 transition-colors ${
                      isCompleted
                        ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                        : 'bg-cyan-500/10 text-cyan-600 dark:text-cyan-400 group-hover:bg-cyan-500 group-hover:text-white'
                    }`}
                  >
                    {isExporting ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : isCompleted ? (
                      <Check className="w-4 h-4" />
                    ) : (
                      <Icon className="w-4 h-4" />
                    )}
                  </div>

                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                        {option.label}
                      </span>
                      <span className="text-[10px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700 shrink-0">
                        {isCompleted ? 'Saved' : option.badge}
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">
                      {isExporting ? 'Preparing high-res file...' : option.description}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>

          {exportError && (
            <div className="mt-1 px-3 py-2 rounded-xl bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900/50 flex items-center gap-2 text-xs text-red-600 dark:text-red-400">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{exportError}</span>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default DownloadMenu;
