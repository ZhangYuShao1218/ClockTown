import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { GripHorizontal, Maximize2, Minus, X } from "lucide-react";

interface ModalProps {
  isOpen: boolean;
  onClose: () => void;
  title: React.ReactNode;
  children: React.ReactNode;
  maxWidth?: string;
  noOverlay?: boolean;
  contentClass?: string;
  /** 手機（<640）留小邊距、近滿版，適合大型內容（夜晚順序、角色資訊等） */
  fullBleedOnMobile?: boolean;
  /** 內距 class，預設 `p-5 sm:p-8`；橫向捲動類內容可傳 `p-2 sm:p-3` 讓拖曳區更寬 */
  bodyPad?: string;
  /**
   * 桌機時關閉 modal 本體的捲動並允許內容溢出顯示。
   * 給「hover 展開抽屜」等需要往外浮出、且本身不該出現捲軸的內容用（手機仍可捲動）。
   */
  disableScroll?: boolean;
  /** 允許按住標題列拖曳移動視窗位置 */
  draggable?: boolean;
  /** 允許拖曳右下角自由調整視窗大小 */
  resizable?: boolean;
  /** 點擊背景空白處是否自動關閉（預設 true） */
  closeOnBackdropClick?: boolean;
  /** 是否在右上角顯示關閉按鈕 */
  showCloseButton?: boolean;
  /** 是否在標題列顯示縮小/展開按鈕 */
  minimizable?: boolean;
  /** 自訂外層定位對齊 class（預設 "items-center justify-center"） */
  positionClass?: string;
}

export const Modal = ({
  isOpen,
  onClose,
  title,
  children,
  maxWidth = "max-w-lg",
  noOverlay = false,
  contentClass = "bg-slate-900/95",
  fullBleedOnMobile = false,
  bodyPad = "p-5 sm:p-8",
  disableScroll = false,
  draggable = false,
  resizable = false,
  closeOnBackdropClick = true,
  showCloseButton = false,
  minimizable = false,
  positionClass = "items-center justify-center",
}: ModalProps) => {
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [size, setSize] = useState<{ width: number; height: number } | null>(null);
  const [isMinimized, setIsMinimized] = useState(false);
  const dialogRef = useRef<HTMLDivElement>(null);
  const offsetRef = useRef({ x: 0, y: 0 });
  const sizeRef = useRef<{ width: number; height: number } | null>(null);
  const wasDraggingRef = useRef(false);

  useEffect(() => {
    if (!isOpen) {
      setOffset({ x: 0, y: 0 });
      setSize(null);
      setIsMinimized(false);
      offsetRef.current = { x: 0, y: 0 };
      sizeRef.current = null;
      wasDraggingRef.current = false;
    }
  }, [isOpen]);

  useEffect(() => {
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    if (isOpen) {
      window.addEventListener("keydown", handleEsc);
    }
    return () => window.removeEventListener("keydown", handleEsc);
  }, [isOpen, onClose]);

  const handleDragStart = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!draggable || e.button !== 0) return;
    e.preventDefault();
    wasDraggingRef.current = false;
    const startX = e.clientX;
    const startY = e.clientY;
    const originX = offsetRef.current.x;
    const originY = offsetRef.current.y;

    const handleMove = (moveEvent: PointerEvent) => {
      const dx = moveEvent.clientX - startX;
      const dy = moveEvent.clientY - startY;
      if (Math.abs(dx) > 3 || Math.abs(dy) > 3) {
        wasDraggingRef.current = true;
      }
      const maxX = window.innerWidth * 0.45;
      const maxY = window.innerHeight * 0.45;
      const next = {
        x: Math.max(-maxX, Math.min(maxX, originX + dx)),
        y: Math.max(-maxY, Math.min(maxY, originY + dy)),
      };
      offsetRef.current = next;
      if (dialogRef.current) {
        dialogRef.current.style.transform = `translate3d(${next.x}px, ${next.y}px, 0)`;
      }
    };

    const handleUp = () => {
      window.removeEventListener("pointermove", handleMove);
      window.removeEventListener("pointerup", handleUp);
      window.removeEventListener("pointercancel", handleUp);
      setOffset(offsetRef.current);
      setTimeout(() => { wasDraggingRef.current = false; }, 0);
    };

    window.addEventListener("pointermove", handleMove);
    window.addEventListener("pointerup", handleUp);
    window.addEventListener("pointercancel", handleUp);
  };

  const handleResizeStart = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!resizable || e.button !== 0 || !dialogRef.current) return;
    e.preventDefault();
    e.stopPropagation();
    const rect = dialogRef.current.getBoundingClientRect();
    const startX = e.clientX;
    const startY = e.clientY;
    const originW = rect.width;
    const originH = rect.height;

    const handleMove = (moveEvent: PointerEvent) => {
      const dx = moveEvent.clientX - startX;
      const dy = moveEvent.clientY - startY;
      const maxW = window.innerWidth * 0.95;
      const maxH = window.innerHeight * 0.92;
      const nextW = Math.max(300, Math.min(maxW, originW + dx));
      const nextH = Math.max(220, Math.min(maxH, originH + dy));
      sizeRef.current = { width: nextW, height: nextH };
      if (dialogRef.current) {
        dialogRef.current.style.width = `${nextW}px`;
        dialogRef.current.style.height = `${nextH}px`;
        dialogRef.current.style.maxWidth = "none";
        dialogRef.current.style.maxHeight = "none";
      }
    };

    const handleUp = () => {
      window.removeEventListener("pointermove", handleMove);
      window.removeEventListener("pointerup", handleUp);
      window.removeEventListener("pointercancel", handleUp);
      if (sizeRef.current) {
        setSize(sizeRef.current);
      }
    };

    window.addEventListener("pointermove", handleMove);
    window.addEventListener("pointerup", handleUp);
    window.addEventListener("pointercancel", handleUp);
  };

  if (!isOpen) return null;

  const heightClass = disableScroll
    ? `${fullBleedOnMobile ? "max-h-[95svh]" : "max-h-[92svh]"} sm:max-h-none`
    : fullBleedOnMobile
      ? "max-h-[95svh] sm:max-h-[92svh]"
      : "max-h-[92svh]";
  const overflowClass = resizable
    ? "overflow-hidden flex flex-col"
    : disableScroll
      ? "overflow-y-auto sm:overflow-visible"
      : "overflow-y-auto";

  // 懸浮視窗（noOverlay + 不自動關閉）不擋住後方畫面點擊
  const passthroughBackdrop = noOverlay && !closeOnBackdropClick;

  const dialogStyle: React.CSSProperties = {
    ...(draggable ? { transform: `translate3d(${offset.x}px, ${offset.y}px, 0)`, willChange: "transform" } : {}),
    ...(size
      ? isMinimized
        ? { width: `${size.width}px`, maxWidth: "none" }
        : { width: `${size.width}px`, height: `${size.height}px`, maxWidth: "none", maxHeight: "none" }
      : {}),
  };

  return createPortal(
    <div
      className={`fixed inset-0 z-50 flex ${positionClass} ${fullBleedOnMobile ? "p-2 sm:p-4" : "p-3 sm:p-4"} ${noOverlay ? "" : "bg-black/80 backdrop-blur-sm"} ${passthroughBackdrop ? "pointer-events-none" : ""}`}
      onClick={() => {
        if (!closeOnBackdropClick || wasDraggingRef.current) return;
        onClose();
      }}
    >
      <div
        ref={dialogRef}
        className={`relative pointer-events-auto w-full ${size ? "" : maxWidth} rounded-xl ${size && !isMinimized ? "" : heightClass} ${overflowClass} custom-scrollbar border-2 border-slate-500 ${contentClass} backdrop-blur-2xl ${isMinimized ? "px-4 py-2.5" : bodyPad} shadow-2xl ${draggable ? "" : "animate-in fade-in zoom-in-95 duration-200"}`}
        style={dialogStyle}
        onClick={(e) => e.stopPropagation()}
      >
        {title || showCloseButton || minimizable ? (
          <div
            onPointerDown={handleDragStart}
            title={draggable ? "按住拖曳移動視窗" : undefined}
            className={`relative flex justify-between items-center shrink-0 ${isMinimized ? "mb-0" : "mb-3 sm:mb-4"} ${draggable ? "cursor-grab active:cursor-grabbing select-none touch-none" : ""}`}
          >
            <h2 className="text-xl sm:text-2xl font-bold text-white/90 tracking-widest pr-6 truncate">{title}</h2>
            <div className={`flex items-center gap-1 shrink-0 ${draggable || showCloseButton || minimizable ? "-mr-1.5 sm:-mr-2" : ""}`}>
              {draggable && <GripHorizontal className="w-5 h-5 text-white/40 mr-0.5" />}
              {minimizable && (
                <button
                  type="button"
                  onPointerDown={(e) => e.stopPropagation()}
                  onClick={() => setIsMinimized((prev) => !prev)}
                  aria-label={isMinimized ? "展開視窗" : "縮小視窗"}
                  title={isMinimized ? "展開" : "縮小"}
                  className="p-1.5 rounded-lg text-white/60 hover:text-amber-300 hover:bg-white/10 transition-colors"
                >
                  {isMinimized ? <Maximize2 className="w-4 h-4" /> : <Minus className="w-4 h-4" />}
                </button>
              )}
              {showCloseButton && (
                <button
                  type="button"
                  onPointerDown={(e) => e.stopPropagation()}
                  onClick={onClose}
                  aria-label="關閉視窗"
                  title="關閉"
                  className="p-1.5 rounded-lg text-white/60 hover:text-white hover:bg-white/10 transition-colors"
                >
                  <X className="w-5 h-5" />
                </button>
              )}
            </div>
          </div>
        ) : null}
        {!isMinimized && (
          <div className={`text-sm text-white/80 space-y-4 ${resizable ? "flex-1 min-h-0 flex flex-col" : ""}`}>
            {children}
          </div>
        )}
        {resizable && !isMinimized && (
          <div
            onPointerDown={handleResizeStart}
            title="拖曳調整視窗大小"
            className="absolute bottom-0 right-0 w-6 h-6 cursor-nwse-resize touch-none flex items-end justify-end p-1 text-white/40 hover:text-amber-400 transition-colors"
          >
            <svg width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round">
              <path d="M11 5L5 11" />
              <path d="M11 9L9 11" />
            </svg>
          </div>
        )}
      </div>
    </div>,
    document.body
  );
};
