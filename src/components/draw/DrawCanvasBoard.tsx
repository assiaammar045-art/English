import { Eraser, PaintBucket, Paintbrush, RotateCcw, Undo2 } from 'lucide-react';
import { useEffect, useImperativeHandle, useRef, useState, forwardRef } from 'react';
import type { TranslationDictionary } from '../../i18n/translations';
import type { UiLanguage } from '../../types/curriculum';
import {
  DRAW_COLOR_PALETTE,
  floodFillCanvas,
  renderBlankCanvas,
  renderGuidedTemplate,
  renderScenePrompt,
  type GuidedColorChallenge,
  type PictureDescriptionScene,
} from './drawTemplates';

export type DrawToolMode = 'brush' | 'fill' | 'eraser';

export interface DrawCanvasHandle {
  exportPngBase64: () => string;
  getContext: () => CanvasRenderingContext2D | null;
}

interface DrawCanvasBoardProps {
  uiLanguage: UiLanguage;
  mode: 'guided_color' | 'free_draw' | 'describe_picture';
  guidedChallengeId?: GuidedColorChallenge['id'];
  scenePromptId?: PictureDescriptionScene['id'];
  onSpeak: (text: string) => void;
  onPlayTap: () => void;
  t: TranslationDictionary;
}

const CANVAS_WIDTH = 560;
const CANVAS_HEIGHT = 360;

export const DrawCanvasBoard = forwardRef<DrawCanvasHandle, DrawCanvasBoardProps>(
  function DrawCanvasBoard(
    { uiLanguage, mode, guidedChallengeId = 'apple', scenePromptId = 'classroom', onSpeak, onPlayTap, t },
    ref
  ) {
    const canvasRef = useRef<HTMLCanvasElement | null>(null);
    const historyRef = useRef<ImageData[]>([]);
    const isDrawingRef = useRef(false);
    const lastPosRef = useRef<{ x: number; y: number } | null>(null);

    const [tool, setTool] = useState<DrawToolMode>(mode === 'guided_color' ? 'fill' : 'brush');
    const [selectedHex, setSelectedHex] = useState<string>(DRAW_COLOR_PALETTE[0].hex);
    const [brushSize, setBrushSize] = useState<number>(10);
    const [canUndo, setCanUndo] = useState(false);

    useImperativeHandle(ref, () => ({
      exportPngBase64: () => {
        const canvas = canvasRef.current;
        if (!canvas) return '';
        return canvas.toDataURL('image/png');
      },
      getContext: () => canvasRef.current?.getContext('2d', { willReadFrequently: true }) ?? null,
    }));

    const initCanvasContent = () => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      if (!ctx) return;

      if (mode === 'guided_color') {
        renderGuidedTemplate(ctx, CANVAS_WIDTH, CANVAS_HEIGHT, guidedChallengeId);
      } else if (mode === 'describe_picture') {
        renderScenePrompt(ctx, CANVAS_WIDTH, CANVAS_HEIGHT, scenePromptId);
      } else {
        renderBlankCanvas(ctx, CANVAS_WIDTH, CANVAS_HEIGHT);
      }

      historyRef.current = [];
      setCanUndo(false);
    };

    useEffect(() => {
      setTool(mode === 'guided_color' ? 'fill' : 'brush');
      initCanvasContent();
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [mode, guidedChallengeId, scenePromptId]);

    const pushHistorySnapshot = () => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      if (!ctx) return;
      const snap = ctx.getImageData(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
      historyRef.current = [...historyRef.current.slice(-14), snap];
      setCanUndo(true);
    };

    const handleUndo = () => {
      if (historyRef.current.length === 0) return;
      onPlayTap();
      const canvas = canvasRef.current;
      const ctx = canvas?.getContext('2d', { willReadFrequently: true });
      if (!ctx) return;
      const last = historyRef.current[historyRef.current.length - 1];
      historyRef.current = historyRef.current.slice(0, -1);
      ctx.putImageData(last, 0, 0);
      setCanUndo(historyRef.current.length > 0);
    };

    const getCanvasCoords = (clientX: number, clientY: number) => {
      const canvas = canvasRef.current;
      if (!canvas) return { x: 0, y: 0 };
      const rect = canvas.getBoundingClientRect();
      return {
        x: ((clientX - rect.left) / rect.width) * CANVAS_WIDTH,
        y: ((clientY - rect.top) / rect.height) * CANVAS_HEIGHT,
      };
    };

    const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
      e.preventDefault();
      const canvas = canvasRef.current;
      const ctx = canvas?.getContext('2d', { willReadFrequently: true });
      if (!ctx || !canvas) return;

      const pos = getCanvasCoords(e.clientX, e.clientY);

      if (tool === 'fill') {
        pushHistorySnapshot();
        const filled = floodFillCanvas(ctx, pos.x, pos.y, selectedHex);
        if (!filled) {
          historyRef.current = historyRef.current.slice(0, -1);
          setCanUndo(historyRef.current.length > 0);
        }
        return;
      }

      canvas.setPointerCapture(e.pointerId);
      pushHistorySnapshot();
      isDrawingRef.current = true;
      lastPosRef.current = pos;

      ctx.save();
      ctx.fillStyle = tool === 'eraser' ? '#ffffff' : selectedHex;
      ctx.beginPath();
      ctx.arc(pos.x, pos.y, (tool === 'eraser' ? brushSize * 1.6 : brushSize) / 2, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    };

    const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
      if (!isDrawingRef.current || !lastPosRef.current) return;
      const canvas = canvasRef.current;
      const ctx = canvas?.getContext('2d', { willReadFrequently: true });
      if (!ctx) return;

      const pos = getCanvasCoords(e.clientX, e.clientY);
      ctx.save();
      ctx.strokeStyle = tool === 'eraser' ? '#ffffff' : selectedHex;
      ctx.lineWidth = tool === 'eraser' ? brushSize * 1.6 : brushSize;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(lastPosRef.current.x, lastPosRef.current.y);
      ctx.lineTo(pos.x, pos.y);
      ctx.stroke();
      ctx.restore();

      lastPosRef.current = pos;
    };

    const finishStroke = () => {
      isDrawingRef.current = false;
      lastPosRef.current = null;
    };

    return (
      <div className="space-y-4">
        {/* Tools & Brush Sizes */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                onPlayTap();
                setTool('fill');
              }}
              className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-[var(--lk-radius-btn)] border px-3 py-1.5 text-xs font-semibold cursor-pointer ${
                tool === 'fill'
                  ? 'border-[var(--lk-accent)] bg-[var(--lk-accent)] text-[var(--lk-accent-ink)]'
                  : 'border-[var(--lk-border)] bg-[var(--lk-surface)] text-[var(--lk-text)]'
              }`}
            >
              <PaintBucket className="h-4 w-4" aria-hidden="true" />
              <span>{t.drawToolFill}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                onPlayTap();
                setTool('brush');
              }}
              className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-[var(--lk-radius-btn)] border px-3 py-1.5 text-xs font-semibold cursor-pointer ${
                tool === 'brush'
                  ? 'border-[var(--lk-accent)] bg-[var(--lk-accent)] text-[var(--lk-accent-ink)]'
                  : 'border-[var(--lk-border)] bg-[var(--lk-surface)] text-[var(--lk-text)]'
              }`}
            >
              <Paintbrush className="h-4 w-4" aria-hidden="true" />
              <span>{t.drawToolBrush}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                onPlayTap();
                setTool('eraser');
              }}
              className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-[var(--lk-radius-btn)] border px-3 py-1.5 text-xs font-semibold cursor-pointer ${
                tool === 'eraser'
                  ? 'border-[var(--lk-accent)] bg-[var(--lk-accent)] text-[var(--lk-accent-ink)]'
                  : 'border-[var(--lk-border)] bg-[var(--lk-surface)] text-[var(--lk-text)]'
              }`}
            >
              <Eraser className="h-4 w-4" aria-hidden="true" />
              <span>{t.drawToolEraser}</span>
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {tool !== 'fill' && (
              <div className="flex items-center gap-1 rounded-[var(--lk-radius-btn)] border border-[var(--lk-border)] bg-[var(--lk-surface)] px-2 py-1">
                {[6, 12, 20].map((size) => (
                  <button
                    key={size}
                    type="button"
                    aria-label={`Brush ${size}`}
                    onClick={() => setBrushSize(size)}
                    className={`flex h-7 w-7 items-center justify-center rounded-md cursor-pointer ${
                      brushSize === size ? 'bg-[var(--lk-accent-soft)]' : 'hover:bg-[var(--lk-surface-alt)]'
                    }`}
                  >
                    <span
                      className="block rounded-full bg-[var(--lk-text)]"
                      style={{ width: Math.max(5, size * 0.65), height: Math.max(5, size * 0.65) }}
                    />
                  </button>
                ))}
              </div>
            )}

            <button
              type="button"
              disabled={!canUndo}
              onClick={handleUndo}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-[var(--lk-radius-btn)] border border-[var(--lk-border)] bg-[var(--lk-surface)] px-3 py-1.5 text-xs font-semibold text-[var(--lk-text)] disabled:opacity-40 cursor-pointer"
            >
              <Undo2 className="h-4 w-4" aria-hidden="true" />
              <span>{t.gameUndoBtn}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                onPlayTap();
                initCanvasContent();
              }}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-[var(--lk-radius-btn)] border border-[var(--lk-border)] bg-[var(--lk-surface)] px-3 py-1.5 text-xs font-semibold text-[var(--lk-text)] hover:bg-[var(--lk-surface-alt)] cursor-pointer"
            >
              <RotateCcw className="h-4 w-4" aria-hidden="true" />
              <span>{t.gameClearBtn}</span>
            </button>
          </div>
        </div>

        {/* Canvas surface */}
        <div className="overflow-hidden rounded-[var(--lk-radius-card)] border-2 border-[var(--lk-border)] bg-white shadow-sm">
          <canvas
            ref={canvasRef}
            width={CANVAS_WIDTH}
            height={CANVAS_HEIGHT}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={finishStroke}
            onPointerCancel={finishStroke}
            className="block h-auto w-full touch-none cursor-crosshair select-none"
          />
        </div>

        {/* Color Swatches */}
        <div className="flex flex-wrap items-center gap-2">
          {DRAW_COLOR_PALETTE.map((swatch) => {
            const active = selectedHex === swatch.hex && tool !== 'eraser';
            const label =
              uiLanguage === 'ar'
                ? swatch.nameAr
                : uiLanguage === 'fr'
                  ? swatch.nameFr
                  : swatch.name;
            return (
              <button
                key={swatch.id}
                type="button"
                onClick={() => {
                  setSelectedHex(swatch.hex);
                  if (tool === 'eraser') setTool('brush');
                  onSpeak(swatch.name);
                }}
                aria-label={`${swatch.name} (${label})`}
                className={`inline-flex min-h-[40px] items-center gap-2 rounded-[var(--lk-radius-btn)] border px-3 py-1.5 text-xs font-semibold transition-transform cursor-pointer ${
                  active
                    ? 'border-[var(--lk-text)] ring-2 ring-[var(--lk-accent)] scale-[1.03] bg-[var(--lk-surface)]'
                    : 'border-[var(--lk-border)] bg-[var(--lk-surface)] hover:bg-[var(--lk-surface-alt)]'
                }`}
              >
                <span
                  className="h-5 w-5 rounded-full border border-slate-900/20 shrink-0"
                  style={{ backgroundColor: swatch.hex }}
                  aria-hidden="true"
                />
                <span className="capitalize text-[var(--lk-text)]">{swatch.name}</span>
              </button>
            );
          })}
        </div>
      </div>
    );
  }
);
