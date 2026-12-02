import {useRef, useState, type PointerEvent} from 'react';

interface Props {
  width: number;
  onChange(width: number): void;
}

const MIN_WIDTH = 190;
const MAX_WIDTH = 480;
const clampWidth = (width: number) => Math.round(Math.max(MIN_WIDTH, Math.min(MAX_WIDTH, width)));

export function WorkspaceResizeHandle({width, onChange}: Props) {
  const drag = useRef<{pointerId: number; x: number; width: number} | null>(null);
  const [resizing, setResizing] = useState(false);

  const finish = (event: PointerEvent<HTMLDivElement>) => {
    if (drag.current?.pointerId !== event.pointerId) return;
    drag.current = null;
    setResizing(false);
    if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
  };

  return <div
    className="workspace-resizer"
    role="separator"
    aria-label="Ширина рабочего пространства"
    aria-orientation="vertical"
    aria-controls="workspace-tree-pane"
    aria-valuemin={MIN_WIDTH}
    aria-valuemax={MAX_WIDTH}
    aria-valuenow={width}
    tabIndex={0}
    title="Перетащите, чтобы изменить ширину рабочего пространства"
    data-resizing={resizing}
    onPointerDown={(event) => {
      if (event.button !== 0 || !event.isPrimary) return;
      event.preventDefault();
      event.currentTarget.setPointerCapture(event.pointerId);
      drag.current = {pointerId: event.pointerId, x: event.clientX, width: event.currentTarget.parentElement!.getBoundingClientRect().width};
      setResizing(true);
    }}
    onPointerMove={(event) => {
      if (drag.current?.pointerId !== event.pointerId) return;
      onChange(clampWidth(drag.current.width + event.clientX - drag.current.x));
    }}
    onPointerUp={finish}
    onPointerCancel={finish}
    onLostPointerCapture={() => {drag.current = null; setResizing(false);}}
    onKeyDown={(event) => {
      const step = event.shiftKey ? 40 : 10;
      const next = event.key === 'ArrowLeft' ? width - step : event.key === 'ArrowRight' ? width + step
        : event.key === 'Home' ? MIN_WIDTH : event.key === 'End' ? MAX_WIDTH : null;
      if (next === null) return;
      event.preventDefault();
      onChange(clampWidth(next));
    }}
  />;
}
