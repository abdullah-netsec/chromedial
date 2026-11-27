import React, { useRef } from 'react';

interface RotaryKnobProps {
  label: string;
  subLabel: string;
  pushLabel: string;
  angleDeg: number;
  ariaLabel: string;
  ariaValueText: string;
  active?: boolean;
  onRotateSteps: (steps: number) => void;
  onPush: () => void;
  testId?: string;
}

export const RotaryKnob: React.FC<RotaryKnobProps> = ({
  label,
  subLabel,
  pushLabel,
  angleDeg,
  ariaLabel,
  ariaValueText,
  active = false,
  onRotateSteps,
  onPush,
  testId,
}) => {
  const dragStateRef = useRef<{ active: boolean; lastX: number; lastY: number; accum: number }>({
    active: false,
    lastX: 0,
    lastY: 0,
    accum: 0,
  });

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement;
    if (target.closest('button')) return;

    dragStateRef.current = {
      active: true,
      lastX: e.clientX,
      lastY: e.clientY,
      accum: 0,
    };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const st = dragStateRef.current;
    if (!st.active) return;

    const dx = e.clientX - st.lastX;
    const dy = st.lastY - e.clientY;
    st.lastX = e.clientX;
    st.lastY = e.clientY;
    st.accum += dx + dy * 0.85;

    const stepPx = 11;
    if (Math.abs(st.accum) >= stepPx) {
      const steps = st.accum > 0 ? Math.floor(st.accum / stepPx) : Math.ceil(st.accum / stepPx);
      st.accum -= steps * stepPx;
      onRotateSteps(steps);
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragStateRef.current.active) return;
    dragStateRef.current.active = false;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
  };

  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    e.preventDefault();
    const dir = e.deltaY < 0 || e.deltaX > 0 ? 1 : -1;
    onRotateSteps(dir);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'ArrowRight' || e.key === 'ArrowUp') {
      e.preventDefault();
      onRotateSteps(1);
    } else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') {
      e.preventDefault();
      onRotateSteps(-1);
    }
  };

  return (
    <div className="knob-assembly" data-testid={testId}>
      <div className="knob-ring-dots" aria-hidden="true">
        {Array.from({ length: 11 }, (_, idx) => {
          const deg = -135 + idx * 27;
          return (
            <span
              key={idx}
              className="knob-tick-dot"
              style={{ transform: `rotate(${deg}deg) translateY(-54px)` }}
            />
          );
        })}
      </div>

      <div
        className="knob-outer-dial"
        role="slider"
        tabIndex={0}
        aria-label={ariaLabel}
        aria-valuetext={ariaValueText}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onWheel={handleWheel}
        onKeyDown={handleKeyDown}
      >
        <div className="knob-rotator" style={{ transform: `rotate(${angleDeg}deg)` }}>
          <span className="knob-knurl" />
          <span className="knob-indicator-notch" />
        </div>

        <button
          type="button"
          className={`knob-center-cap ${active ? 'is-active' : ''}`}
          onClick={(e) => {
            e.stopPropagation();
            onPush();
          }}
          aria-label={`${label} push button (${pushLabel})`}
          title={`Click: ${pushLabel} · Drag/Scroll: ${label}`}
        >
          <span className="knob-cap-text">{pushLabel}</span>
        </button>
      </div>

      <div className="knob-caption">
        <span className="knob-title">{label}</span>
        <span className="knob-subtitle">{subLabel}</span>
      </div>
    </div>
  );
};
