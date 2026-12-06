import React, { useCallback, useEffect, useRef, useState } from 'react';

const clamp = (value, min, max) => Math.min(Math.max(value, min), max);

const readStoredRatio = (storageKey, fallback, minRatio, maxRatio) => {
  if (!storageKey) return fallback;
  try {
    const raw = window.localStorage.getItem(storageKey);
    if (raw === null) return fallback;
    const parsed = Number(raw);
    if (!Number.isFinite(parsed)) return fallback;
    return clamp(parsed, minRatio, maxRatio);
  } catch {
    return fallback;
  }
};

const writeStoredRatio = (storageKey, ratio) => {
  if (!storageKey) return;
  try {
    window.localStorage.setItem(storageKey, String(Math.round(ratio * 100) / 100));
  } catch {
    // Ignore storage quota or privacy mode errors.
  }
};

/**
 * Cursor-draggable split frame container for horizontal (left/right) or
 * vertical (top/bottom) IDE panes with keyboard accessibility and persistence.
 */
const ResizableSplitPane = ({
  direction = 'horizontal',
  defaultRatio = 50,
  minPrimaryPx = 220,
  minSecondaryPx = 220,
  minRatio = 15,
  maxRatio = 85,
  stackBelow = direction === 'horizontal' ? 992 : 0,
  gutterSize = 10,
  collapsedPane = null,
  storageKey,
  separatorLabel = 'Resize panels',
  className = '',
  primaryClassName = '',
  secondaryClassName = '',
  primary,
  secondary,
}) => {
  const isHorizontal = direction === 'horizontal';
  const containerRef = useRef(null);
  const cleanupDragRef = useRef(null);

  const [ratio, setRatio] = useState(() =>
    readStoredRatio(storageKey, clamp(defaultRatio, minRatio, maxRatio), minRatio, maxRatio)
  );
  const ratioRef = useRef(ratio);
  ratioRef.current = ratio;

  const [isDragging, setIsDragging] = useState(false);
  const [isStacked, setIsStacked] = useState(() => {
    if (!stackBelow || typeof window === 'undefined' || !window.matchMedia) return false;
    return window.matchMedia(`(max-width: ${stackBelow - 0.02}px)`).matches;
  });

  useEffect(() => {
    if (!stackBelow || typeof window === 'undefined' || !window.matchMedia) {
      setIsStacked(false);
      return undefined;
    }
    const media = window.matchMedia(`(max-width: ${stackBelow - 0.02}px)`);
    const sync = () => setIsStacked(media.matches);
    sync();
    media.addEventListener('change', sync);
    return () => media.removeEventListener('change', sync);
  }, [stackBelow]);

  useEffect(() => () => {
    if (cleanupDragRef.current) cleanupDragRef.current();
  }, []);

  const updateRatio = useCallback(
    (nextRatio, persist = false) => {
      const clamped = clamp(nextRatio, minRatio, maxRatio);
      ratioRef.current = clamped;
      setRatio(clamped);
      if (persist) writeStoredRatio(storageKey, clamped);
    },
    [maxRatio, minRatio, storageKey]
  );

  const handlePointerDown = (event) => {
    if (isStacked) return;
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    const container = containerRef.current;
    if (!container) return;

    event.preventDefault();
    if (cleanupDragRef.current) cleanupDragRef.current();

    const prevCursor = document.body.style.cursor;
    const prevUserSelect = document.body.style.userSelect;
    document.body.style.cursor = isHorizontal ? 'col-resize' : 'row-resize';
    document.body.style.userSelect = 'none';
    setIsDragging(true);

    const computeAndApply = (clientX, clientY) => {
      const rect = container.getBoundingClientRect();
      const totalSize = isHorizontal ? rect.width : rect.height;
      const trackSize = totalSize - gutterSize;
      if (trackSize <= 0) return;

      const pointerOffset = (isHorizontal ? clientX - rect.left : clientY - rect.top) - gutterSize / 2;
      const minPx = Math.min(minPrimaryPx, trackSize * 0.45);
      const maxPx = Math.max(minPx, trackSize - Math.min(minSecondaryPx, trackSize * 0.45));
      const clampedPx = clamp(pointerOffset, minPx, maxPx);
      updateRatio((clampedPx / trackSize) * 100, false);
    };

    const handlePointerMove = (moveEvent) => {
      computeAndApply(moveEvent.clientX, moveEvent.clientY);
    };

    const stopDragging = () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', stopDragging);
      window.removeEventListener('pointercancel', stopDragging);
      document.body.style.cursor = prevCursor;
      document.body.style.userSelect = prevUserSelect;
      cleanupDragRef.current = null;
      setIsDragging(false);
      writeStoredRatio(storageKey, ratioRef.current);
    };

    cleanupDragRef.current = stopDragging;
    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', stopDragging);
    window.addEventListener('pointercancel', stopDragging);
  };

  const handleKeyDown = (event) => {
    if (isStacked) return;
    const step = event.shiftKey ? 5 : 2;
    const decreaseKey = isHorizontal ? 'ArrowLeft' : 'ArrowUp';
    const increaseKey = isHorizontal ? 'ArrowRight' : 'ArrowDown';

    if (event.key === decreaseKey) {
      event.preventDefault();
      updateRatio(ratioRef.current - step, true);
    } else if (event.key === increaseKey) {
      event.preventDefault();
      updateRatio(ratioRef.current + step, true);
    } else if (event.key === 'Home') {
      event.preventDefault();
      updateRatio(minRatio, true);
    } else if (event.key === 'End') {
      event.preventDefault();
      updateRatio(maxRatio, true);
    } else if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      updateRatio(defaultRatio, true);
    }
  };

  const handleReset = () => {
    if (!isStacked) updateRatio(defaultRatio, true);
  };

  const isSecondaryCollapsed = !isStacked && collapsedPane === 'secondary';
  const primaryStyle = isStacked
    ? undefined
    : isSecondaryCollapsed
    ? { flex: '1 1 0%' }
    : { flex: `${ratio} 1 0%` };
  const secondaryStyle = isStacked
    ? undefined
    : isSecondaryCollapsed
    ? { flex: '0 0 auto' }
    : { flex: `${100 - ratio} 1 0%` };

  return (
    <div
      ref={containerRef}
      className={`resizable-split is-${isHorizontal ? 'horizontal' : 'vertical'}${isStacked ? ' is-stacked' : ''}${isSecondaryCollapsed ? ' is-secondary-collapsed' : ''}${isDragging ? ' is-dragging' : ''}${className ? ` ${className}` : ''}`}
      style={{ '--split-gutter': `${gutterSize}px` }}
    >
      <div
        className={`resizable-split-pane is-primary${primaryClassName ? ` ${primaryClassName}` : ''}`}
        style={primaryStyle}
      >
        {primary}
      </div>

      {!isStacked && !isSecondaryCollapsed && (
        <div
          role="separator"
          tabIndex={0}
          aria-label={`${separatorLabel} (double-click or press Enter to reset)`}
          aria-orientation={isHorizontal ? 'vertical' : 'horizontal'}
          aria-valuemin={minRatio}
          aria-valuemax={maxRatio}
          aria-valuenow={Math.round(ratio)}
          title="Drag to resize frames (double-click to reset)"
          className={`resizable-split-handle is-${isHorizontal ? 'horizontal' : 'vertical'}${isDragging ? ' is-active' : ''}`}
          onPointerDown={handlePointerDown}
          onDoubleClick={handleReset}
          onKeyDown={handleKeyDown}
        >
          <span className="resizable-split-grip" aria-hidden="true" />
        </div>
      )}

      <div
        className={`resizable-split-pane is-secondary${secondaryClassName ? ` ${secondaryClassName}` : ''}`}
        style={secondaryStyle}
      >
        {secondary}
      </div>
    </div>
  );
};

export default ResizableSplitPane;
