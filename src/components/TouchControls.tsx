import { useRef, useState } from 'react';
import { Zap } from 'lucide-react';

interface TouchControlsProps {
  boostEnergy: number;
  isBoosting: boolean;
  onDirectionChange: (angle: number | null) => void;
  onBoostChange: (active: boolean) => void;
}

const JOYSTICK_RADIUS = 52;
const KNOB_MAX_DIST = 34;

export function TouchControls({
  boostEnergy,
  isBoosting,
  onDirectionChange,
  onBoostChange,
}: TouchControlsProps) {
  const zoneRef = useRef<HTMLDivElement | null>(null);
  const pointerIdRef = useRef<number | null>(null);
  const centerRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const [knob, setKnob] = useState<{ x: number; y: number; active: boolean }>({
    x: 0,
    y: 0,
    active: false,
  });

  const handleJoystickDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    if (pointerIdRef.current !== null) return;
    const target = e.currentTarget;
    target.setPointerCapture(e.pointerId);
    pointerIdRef.current = e.pointerId;

    const rect = target.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    centerRef.current = { x: cx, y: cy };
    updateKnob(e.clientX, e.clientY);
  };

  const handleJoystickMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (pointerIdRef.current !== e.pointerId) return;
    e.stopPropagation();
    updateKnob(e.clientX, e.clientY);
  };

  const handleJoystickUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (pointerIdRef.current !== e.pointerId) return;
    e.stopPropagation();
    pointerIdRef.current = null;
    setKnob({ x: 0, y: 0, active: false });
    onDirectionChange(null);
  };

  const updateKnob = (clientX: number, clientY: number) => {
    const dx = clientX - centerRef.current.x;
    const dy = clientY - centerRef.current.y;
    const dist = Math.hypot(dx, dy);
    const clampedDist = Math.min(dist, KNOB_MAX_DIST);
    const angle = Math.atan2(dy, dx);

    setKnob({
      x: dist > 2 ? Math.cos(angle) * clampedDist : 0,
      y: dist > 2 ? Math.sin(angle) * clampedDist : 0,
      active: true,
    });

    if (dist > 6) {
      onDirectionChange(angle);
    }
  };

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-0 z-20 flex items-end justify-between px-5 pb-5 sm:px-8 sm:pb-7 touch-none-game">
      {/* Left Thumb Virtual Joystick */}
      <div
        ref={zoneRef}
        onPointerDown={handleJoystickDown}
        onPointerMove={handleJoystickMove}
        onPointerUp={handleJoystickUp}
        onPointerCancel={handleJoystickUp}
        className="pointer-events-auto relative flex items-center justify-center rounded-full border border-slate-500/40 bg-slate-900/65 touch-none-game"
        style={{ width: JOYSTICK_RADIUS * 2, height: JOYSTICK_RADIUS * 2 }}
        aria-label="Joystick virtual"
      >
        <div className="absolute inset-3 rounded-full border border-slate-400/20 pointer-events-none" />
        <div
          className={`w-11 h-11 rounded-full transition-colors duration-100 pointer-events-none flex items-center justify-center ${
            knob.active
              ? 'bg-emerald-400 shadow-[0_0_16px_rgba(16,185,129,0.55)]'
              : 'bg-slate-200/80'
          }`}
          style={{
            transform: `translate(${knob.x}px, ${knob.y}px)`,
          }}
        >
          <div className="w-3.5 h-3.5 rounded-full bg-slate-900/50" />
        </div>
      </div>

      {/* Right Thumb Boost Button */}
      <button
        type="button"
        onPointerDown={(e) => {
          e.stopPropagation();
          e.currentTarget.setPointerCapture(e.pointerId);
          onBoostChange(true);
        }}
        onPointerUp={(e) => {
          e.stopPropagation();
          onBoostChange(false);
        }}
        onPointerCancel={(e) => {
          e.stopPropagation();
          onBoostChange(false);
        }}
        className={`pointer-events-auto relative flex flex-col items-center justify-center w-[76px] h-[76px] rounded-full border-2 transition-transform duration-100 touch-none-game focus-visible:outline-2 focus-visible:outline-emerald-400 ${
          isBoosting
            ? 'scale-95 bg-amber-500 border-amber-300 text-slate-950 shadow-[0_0_24px_rgba(245,158,11,0.6)]'
            : boostEnergy > 10
              ? 'bg-slate-900/80 border-amber-400/70 text-amber-300'
              : 'bg-slate-900/70 border-slate-600/60 text-slate-500'
        }`}
        aria-label="Tombol Boost"
      >
        <Zap className="w-6 h-6" strokeWidth={2.4} />
        <span className="text-[11px] font-bold tracking-wide mt-0.5 whitespace-nowrap">
          BOOST
        </span>
      </button>
    </div>
  );
}
