import { useEffect, useRef, useState } from 'react';
import { MonsoonDashEngine } from './game/engine';
import { formatInteger } from './game/rules';
import {
  ActivePowerUps,
  HudSnapshot,
  MilestoneToast,
  POWERUP_COLORS,
  POWERUP_DURATIONS,
  POWERUP_LABELS,
  PowerUpKind,
  ProjectedPopup,
} from './game/types';

const INITIAL_HUD: HudSnapshot = {
  phase: 'title',
  score: 0,
  bestScore: 0,
  distance: 0,
  chaiCount: 0,
  comboCount: 0,
  comboMultiplier: 1,
  comboFraction: 0,
  speedKmh: 48,
  muted: false,
  powerUps: { magnet: 0, shield: 0, nitro: 0, slowmo: 0 },
  crashReason: '',
  isNewBest: false,
};

const POWER_ORDER: PowerUpKind[] = ['shield', 'magnet', 'nitro', 'slowmo'];

function PowerIcon({ kind }: { kind: PowerUpKind }) {
  if (kind === 'magnet') {
    return (
      <svg viewBox="0 0 24 24" className="w-4 h-4 shrink-0" aria-hidden="true">
        <path
          d="M5 4h4v7a3 3 0 0 0 6 0V4h4v7a7 7 0 0 1-14 0V4Z"
          fill="#38bdf8"
          stroke="#062238"
          strokeWidth="1.5"
        />
        <rect x="5" y="4" width="4" height="3" fill="#e0f2fe" />
        <rect x="15" y="4" width="4" height="3" fill="#e0f2fe" />
      </svg>
    );
  }
  if (kind === 'shield') {
    return (
      <svg viewBox="0 0 24 24" className="w-4 h-4 shrink-0" aria-hidden="true">
        <path
          d="M12 2.5 4.5 5.8v5.9c0 4.6 3.1 8.4 7.5 9.8 4.4-1.4 7.5-5.2 7.5-9.8V5.8L12 2.5Z"
          fill="#34d399"
          stroke="#04291d"
          strokeWidth="1.5"
        />
        <path d="M12 5.4v12.8" stroke="#a7f3d0" strokeWidth="1.2" strokeLinecap="round" />
      </svg>
    );
  }
  if (kind === 'nitro') {
    return (
      <svg viewBox="0 0 24 24" className="w-4 h-4 shrink-0" aria-hidden="true">
        <path
          d="M13.5 2 5 13h6l-1 9 9-11.5h-6L13.5 2Z"
          fill="#fb923c"
          stroke="#3b1203"
          strokeWidth="1.5"
          strokeLinejoin="round"
        />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 24 24" className="w-4 h-4 shrink-0" aria-hidden="true">
      <path
        d="M12 3a9 9 0 0 0-9 9h18a9 9 0 0 0-9-9Z"
        fill="#facc15"
        stroke="#382803"
        strokeWidth="1.5"
      />
      <path d="M12 12v6.5a2 2 0 0 1-4 0" fill="none" stroke="#f8fafc" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
}

function ChaiIcon() {
  return (
    <svg viewBox="0 0 24 24" className="w-5 h-5 shrink-0" aria-hidden="true">
      <path
        d="M6 6h12l-1.6 13.5a1.5 1.5 0 0 1-1.5 1.3H9.1a1.5 1.5 0 0 1-1.5-1.3L6 6Z"
        fill="#fbbf24"
        stroke="#3b2104"
        strokeWidth="1.5"
      />
      <ellipse cx="12" cy="6" rx="6" ry="1.8" fill="#d97706" stroke="#3b2104" strokeWidth="1.2" />
      <path d="M9.5 10.5l.8 7M14.5 10.5l-.8 7" stroke="#fef08a" strokeWidth="1.2" strokeLinecap="round" />
    </svg>
  );
}

function TitleEmblem() {
  return (
    <svg
      viewBox="0 0 540 128"
      className="w-[min(86vw,500px)] h-auto drop-shadow-[0_10px_28px_rgba(0,0,0,0.75)]"
      role="img"
      aria-label="Monsoon Dash"
    >
      {/* Subtle marigold & emerald speed slash accent */}
      <path d="M44 98 L496 98" stroke="#f4b41a" strokeWidth="3.5" strokeLinecap="round" opacity="0.92" />
      <path d="M110 107 L430 107" stroke="#188a55" strokeWidth="2.5" strokeLinecap="round" opacity="0.9" />
      {/* Mini autorickshaw crest silhouette */}
      <g transform="translate(242, 4)">
        <rect x="4" y="14" width="48" height="16" rx="6" fill="#116b42" stroke="#082417" strokeWidth="1.5" />
        <rect x="6" y="12" width="44" height="7" rx="3" fill="#f4b41a" />
        <path d="M10 12 C12 2, 44 2, 46 12 Z" fill="#111827" />
        <circle cx="15" cy="30" r="4.5" fill="#0f172a" stroke="#e2e8f0" strokeWidth="1.5" />
        <circle cx="41" cy="30" r="4.5" fill="#0f172a" stroke="#e2e8f0" strokeWidth="1.5" />
        <circle cx="52" cy="19" r="2.8" fill="#fef08a" />
      </g>
      <text
        x="270"
        y="84"
        textAnchor="middle"
        fill="#f8fafc"
        stroke="#060c1f"
        strokeWidth="6"
        paintOrder="stroke fill"
        style={{
          fontFamily: "'Chakra Petch', system-ui, sans-serif",
          fontSize: '58px',
          fontWeight: 700,
          letterSpacing: '0.08em',
        }}
      >
        MONSOON DASH
      </text>
      <text
        x="270"
        y="122"
        textAnchor="middle"
        fill="#fde047"
        style={{
          fontFamily: "'Plus Jakarta Sans', system-ui, sans-serif",
          fontSize: '12px',
          fontWeight: 600,
          letterSpacing: '0.28em',
        }}
      >
        MUMBAI MIDNIGHT RUNNER
      </text>
    </svg>
  );
}

export default function App() {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<MonsoonDashEngine | null>(null);
  const powerBarRefs = useRef<Record<PowerUpKind, HTMLDivElement | null>>({
    shield: null,
    magnet: null,
    nitro: null,
    slowmo: null,
  });

  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const [popups, setPopups] = useState<ProjectedPopup[]>([]);
  const [toast, setToast] = useState<MilestoneToast | null>(null);
  const toastTimerRef = useRef<number>(0);

  // Touch swipe tracking for mobile
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);

  useEffect(() => {
    const mountEl = canvasMountRef.current;
    if (!mountEl) return;

    const params = new URLSearchParams(window.location.search);
    const autoStart = params.get('autostart') === '1';

    const engine = new MonsoonDashEngine(
      mountEl,
      {
        onHudUpdate: (snapshot) => {
          setHud(snapshot);
        },
        onPopup: (popup) => {
          setPopups((prev) => [...prev.slice(-6), popup]);
          window.setTimeout(() => {
            setPopups((prev) => prev.filter((item) => item.id !== popup.id));
          }, 900);
        },
        onToast: (nextToast) => {
          setToast(nextToast);
          window.clearTimeout(toastTimerRef.current);
          toastTimerRef.current = window.setTimeout(() => {
            setToast((curr) => (curr?.id === nextToast.id ? null : curr));
          }, 1550);
        },
        onPowerBarFrame: (powerUps: ActivePowerUps) => {
          for (const kind of POWER_ORDER) {
            const bar = powerBarRefs.current[kind];
            if (bar) {
              const frac = Math.max(0, Math.min(1, powerUps[kind] / POWERUP_DURATIONS[kind]));
              bar.style.transform = `scaleX(${frac})`;
            }
          }
        },
      },
      autoStart,
    );
    engineRef.current = engine;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.repeat && (e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'KeyW')) {
        return;
      }
      const state = document.body.dataset.state;
      if (e.code === 'KeyM') {
        engine.toggleMute();
        return;
      }
      if (e.code === 'KeyP' || e.code === 'Escape') {
        if (state === 'playing' || state === 'paused') {
          e.preventDefault();
          engine.togglePause();
        }
        return;
      }
      if (e.code === 'KeyR' && (state === 'playing' || state === 'paused' || state === 'gameover')) {
        engine.startGame();
        return;
      }
      if (state === 'title') {
        if (e.code === 'Enter' || e.code === 'Space') {
          e.preventDefault();
          engine.startGame();
        }
        return;
      }
      if (state === 'gameover') {
        if (e.code === 'Enter' || e.code === 'Space') {
          e.preventDefault();
          engine.startGame();
        }
        return;
      }
      if (state !== 'playing') return;

      if (e.code === 'ArrowLeft' || e.code === 'KeyA') {
        e.preventDefault();
        engine.moveLane(-1);
      } else if (e.code === 'ArrowRight' || e.code === 'KeyD') {
        e.preventDefault();
        engine.moveLane(1);
      } else if (e.code === 'ArrowUp' || e.code === 'KeyW' || e.code === 'Space') {
        e.preventDefault();
        engine.requestJump();
      } else if (e.code === 'ArrowDown' || e.code === 'KeyS') {
        e.preventDefault();
        engine.requestSlam();
      }
    };

    const handleKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'ArrowUp' || e.code === 'KeyW' || e.code === 'Space') {
        engine.releaseJump();
      }
    };

    const handleTouchStart = (e: TouchEvent) => {
      if (e.touches.length === 0) return;
      touchStartRef.current = {
        x: e.touches[0].clientX,
        y: e.touches[0].clientY,
      };
    };

    const handleTouchEnd = (e: TouchEvent) => {
      if (!touchStartRef.current || e.changedTouches.length === 0) return;
      const dx = e.changedTouches[0].clientX - touchStartRef.current.x;
      const dy = e.changedTouches[0].clientY - touchStartRef.current.y;
      touchStartRef.current = null;
      const absX = Math.abs(dx);
      const absY = Math.abs(dy);
      if (Math.max(absX, absY) < 26) return;
      if (absX > absY) {
        engine.moveLane(dx > 0 ? 1 : -1);
      } else if (dy < 0) {
        engine.requestJump();
      } else {
        engine.requestSlam();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    mountEl.addEventListener('touchstart', handleTouchStart, { passive: true });
    mountEl.addEventListener('touchend', handleTouchEnd, { passive: true });

    return () => {
      window.clearTimeout(toastTimerRef.current);
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
      mountEl.removeEventListener('touchstart', handleTouchStart);
      mountEl.removeEventListener('touchend', handleTouchEnd);
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  const handleStartClick = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.currentTarget.blur();
    engineRef.current?.startGame();
  };

  const activePowerKinds = POWER_ORDER.filter((k) => hud.powerUps[k] > 0.05);

  return (
    <div className="relative w-full h-full overflow-hidden bg-[#060a18]">
      {/* Isolated WebGL canvas host outside sibling HUD overlays */}
      <div ref={canvasMountRef} className="fixed inset-0 z-0" />

      {/* Projected 3D->2D floating score popups */}
      <div className="fixed inset-0 z-10 pointer-events-none overflow-hidden">
        {popups.map((p) => (
          <div
            key={p.id}
            className="popup-float absolute font-display font-bold text-xl tracking-wide hud-text-shadow whitespace-nowrap"
            style={{ left: p.x, top: p.y, color: p.color }}
          >
            {p.text}
          </div>
        ))}
      </div>

      {/* Milestone / Combo / Power-up toast banner */}
      {toast && hud.phase === 'playing' && (
        <div
          key={toast.id}
          className="toast-pop fixed top-20 left-1/2 z-20 pointer-events-none px-4 py-1.5 rounded-md font-display text-sm font-bold tracking-wider uppercase hud-text-shadow whitespace-nowrap"
          style={{
            backgroundColor: 'rgba(8, 13, 28, 0.86)',
            border: `1px solid ${toast.accent}`,
            color: toast.accent,
          }}
        >
          {toast.text}
        </div>
      )}

      {/* Top-right utility icon controls (visible across all states) */}
      <div className="fixed top-4 right-4 z-30 flex items-center gap-2 pointer-events-auto">
        {hud.phase === 'playing' && (
          <div className="hidden sm:flex flex-col items-end mr-2 leading-tight hud-text-shadow pointer-events-none">
            <span className="text-[10px] uppercase tracking-[0.2em] text-slate-300/80 font-semibold">
              Best
            </span>
            <span className="font-display text-lg font-bold tabular-nums text-amber-300">
              {formatInteger(hud.bestScore)}
            </span>
          </div>
        )}
        <button
          type="button"
          tabIndex={-1}
          aria-label={hud.muted ? 'Unmute audio' : 'Mute audio'}
          onClick={(e) => {
            e.currentTarget.blur();
            engineRef.current?.toggleMute();
          }}
          className="w-10 h-10 rounded-md flex items-center justify-center bg-[#090f24]/85 border border-slate-400/30 text-slate-100 hover:border-amber-400/80 hover:text-amber-300 transition-colors cursor-pointer"
        >
          {hud.muted ? (
            <svg viewBox="0 0 24 24" className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M11 5 6 9H2v6h4l5 4V5Z" />
              <line x1="23" y1="9" x2="17" y2="15" />
              <line x1="17" y1="9" x2="23" y2="15" />
            </svg>
          ) : (
            <svg viewBox="0 0 24 24" className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M11 5 6 9H2v6h4l5 4V5Z" />
              <path d="M15.54 8.46a5 5 0 0 1 0 7.07" />
              <path d="M19.07 4.93a10 10 0 0 1 0 14.14" />
            </svg>
          )}
        </button>

        {(hud.phase === 'playing' || hud.phase === 'paused') && (
          <>
            <button
              type="button"
              tabIndex={-1}
              aria-label={hud.phase === 'paused' ? 'Resume game' : 'Pause game'}
              onClick={(e) => {
                e.currentTarget.blur();
                engineRef.current?.togglePause();
              }}
              className="w-10 h-10 rounded-md flex items-center justify-center bg-[#090f24]/85 border border-slate-400/30 text-slate-100 hover:border-amber-400/80 hover:text-amber-300 transition-colors cursor-pointer"
            >
              {hud.phase === 'paused' ? (
                <svg viewBox="0 0 24 24" className="w-5 h-5" fill="currentColor">
                  <path d="M8 5v14l11-7-11-7Z" />
                </svg>
              ) : (
                <svg viewBox="0 0 24 24" className="w-5 h-5" fill="currentColor">
                  <rect x="6" y="5" width="4" height="14" rx="1" />
                  <rect x="14" y="5" width="4" height="14" rx="1" />
                </svg>
              )}
            </button>
            <button
              type="button"
              tabIndex={-1}
              aria-label="Restart run"
              onClick={(e) => {
                e.currentTarget.blur();
                engineRef.current?.startGame();
              }}
              className="w-10 h-10 rounded-md flex items-center justify-center bg-[#090f24]/85 border border-slate-400/30 text-slate-100 hover:border-amber-400/80 hover:text-amber-300 transition-colors cursor-pointer"
            >
              <svg viewBox="0 0 24 24" className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M3 12a9 9 0 1 0 3-6.7L3 8" />
                <path d="M3 3v5h5" />
              </svg>
            </button>
          </>
        )}
      </div>

      {/* PLAYING HUD — minimal perimeter corner clusters leaving >=85% clear viewport */}
      {hud.phase === 'playing' && (
        <div className="fixed inset-0 z-20 pointer-events-none">
          {/* Top-left Score, Distance, Chai & Combo */}
          <div className="fixed top-4 left-4 flex flex-col gap-1 hud-text-shadow">
            <div className="flex items-baseline gap-3">
              <span
                data-testid="hud-score"
                className="font-display text-4xl sm:text-5xl font-bold tabular-nums tracking-tight text-slate-50 leading-none"
              >
                {formatInteger(hud.score)}
              </span>
              {hud.comboMultiplier > 1 && (
                <span className="font-display text-xl font-bold tabular-nums text-amber-300">
                  {hud.comboMultiplier}x
                </span>
              )}
            </div>

            <div className="flex items-center gap-2 text-xs sm:text-sm font-semibold text-slate-200/95 tabular-nums">
              <span>{formatInteger(hud.distance)} m</span>
              <span aria-hidden="true" className="text-slate-400">·</span>
              <span className="inline-flex items-center gap-1 text-amber-300">
                <ChaiIcon />
                {formatInteger(hud.chaiCount)}
              </span>
              <span aria-hidden="true" className="text-slate-400">·</span>
              <span className="text-slate-300">{hud.speedKmh} km/h</span>
            </div>

            {/* Combo decay bar */}
            {hud.comboCount > 0 && (
              <div className="w-36 h-1.5 rounded-sm bg-slate-900/80 overflow-hidden mt-0.5">
                <div
                  className="h-full bg-amber-400 origin-left transition-transform duration-75"
                  style={{ transform: `scaleX(${Math.max(0, Math.min(1, hud.comboFraction))})` }}
                />
              </div>
            )}
          </div>

          {/* Bottom-center active power-up timers */}
          {activePowerKinds.length > 0 && (
            <div className="fixed bottom-5 left-1/2 -translate-x-1/2 flex items-center gap-3 px-4 py-2 rounded-md bg-[#080d1e]/85 border border-slate-500/30">
              {activePowerKinds.map((kind) => (
                <div key={kind} className="flex flex-col gap-1 min-w-[92px]">
                  <div className="flex items-center justify-between gap-2 text-[11px] font-semibold leading-none">
                    <span className="inline-flex items-center gap-1.5" style={{ color: POWERUP_COLORS[kind] }}>
                      <PowerIcon kind={kind} />
                      <span className="whitespace-nowrap">{kind === 'slowmo' ? 'Slow-Mo' : kind.charAt(0).toUpperCase() + kind.slice(1)}</span>
                    </span>
                    <span className="font-display tabular-nums text-slate-200">
                      {hud.powerUps[kind].toFixed(1)}s
                    </span>
                  </div>
                  <div className="w-full h-1.5 rounded-sm bg-slate-800 overflow-hidden">
                    <div
                      ref={(el) => {
                        powerBarRefs.current[kind] = el;
                      }}
                      className="h-full origin-left"
                      style={{
                        backgroundColor: POWERUP_COLORS[kind],
                        transform: `scaleX(${Math.max(0, Math.min(1, hud.powerUps[kind] / POWERUP_DURATIONS[kind]))})`,
                      }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TITLE SCREEN — Live autonomous cruising unobstructed below SVG lockup & primary CTA */}
      {hud.phase === 'title' && (
        <div className="fixed inset-0 z-20 flex flex-col items-center justify-between py-8 sm:py-10 px-6 pointer-events-none">
          <div className="flex flex-col items-center gap-4 mt-1 pointer-events-auto">
            <TitleEmblem />
            <button
              type="button"
              data-start="true"
              onClick={handleStartClick}
              className="font-display font-bold text-lg sm:text-xl tracking-[0.14em] uppercase px-12 py-3 rounded-md bg-amber-400 text-slate-950 border-2 border-amber-200 shadow-[0_8px_28px_rgba(244,180,26,0.42)] hover:bg-amber-300 active:scale-[0.98] transition-all cursor-pointer whitespace-nowrap"
            >
              Play
            </button>
            {hud.bestScore > 0 && (
              <div className="text-sm font-semibold text-amber-300 tabular-nums hud-text-shadow">
                Best Score · {formatInteger(hud.bestScore)}
              </div>
            )}
          </div>

          <div className="text-xs font-medium text-slate-200/90 tracking-wide hud-text-shadow text-center mb-1">
            A/D or ←/→ Steer · W/↑/Space Jump · S/↓ Slam · P Pause · M Mute
          </div>
        </div>
      )}

      {/* PAUSED MODAL */}
      {hud.phase === 'paused' && (
        <div className="fixed inset-0 z-30 flex items-center justify-center bg-slate-950/65 p-4">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="pause-title"
            className="w-full max-w-sm rounded-lg bg-[#0b1228] border border-amber-400/35 p-6 shadow-2xl flex flex-col items-center gap-5"
          >
            <h2 id="pause-title" className="font-display text-3xl font-bold tracking-wider uppercase text-slate-50">
              Paused
            </h2>
            <div className="flex items-center gap-6 text-center tabular-nums">
              <div>
                <div className="text-[11px] uppercase tracking-wider text-slate-400">Score</div>
                <div className="font-display text-2xl font-bold text-amber-300">{formatInteger(hud.score)}</div>
              </div>
              <div className="w-px h-8 bg-slate-700" />
              <div>
                <div className="text-[11px] uppercase tracking-wider text-slate-400">Distance</div>
                <div className="font-display text-2xl font-bold text-slate-100">{formatInteger(hud.distance)} m</div>
              </div>
            </div>
            <div className="flex flex-col w-full gap-2.5">
              <button
                type="button"
                onClick={(e) => {
                  e.currentTarget.blur();
                  engineRef.current?.togglePause();
                }}
                className="w-full py-2.5 rounded-md font-display font-bold uppercase tracking-wider bg-amber-400 text-slate-950 hover:bg-amber-300 transition-colors cursor-pointer"
              >
                Resume
              </button>
              <button
                type="button"
                onClick={handleStartClick}
                className="w-full py-2.5 rounded-md font-display font-bold uppercase tracking-wider bg-slate-800 text-slate-100 border border-slate-600/60 hover:border-amber-400/70 transition-colors cursor-pointer"
              >
                Restart
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.currentTarget.blur();
                  engineRef.current?.goToTitle();
                }}
                className="w-full py-2 rounded-md text-sm font-semibold text-slate-300 hover:text-white transition-colors cursor-pointer"
              >
                Title Screen
              </button>
            </div>
          </div>
        </div>
      )}

      {/* GAME OVER MODAL */}
      {hud.phase === 'gameover' && (
        <div className="fixed inset-0 z-30 flex items-center justify-center bg-slate-950/72 p-4">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="gameover-title"
            className="w-full max-w-md rounded-lg bg-[#0b1228] border border-amber-400/40 p-7 shadow-2xl flex flex-col items-center gap-5"
          >
            <div className="flex flex-col items-center gap-1 text-center">
              <h2 id="gameover-title" className="font-display text-3xl font-bold tracking-wider uppercase text-slate-50">
                Ride Over
              </h2>
              <p className="text-sm text-slate-300">
                {hud.crashReason ? `Hit a ${hud.crashReason}` : 'Monsoon run ended'}
                {hud.isNewBest ? ' · New Best Score!' : ''}
              </p>
            </div>

            <div className="grid grid-cols-3 w-full gap-3 text-center py-3 border-y border-slate-700/70 tabular-nums">
              <div>
                <div className="text-[11px] uppercase tracking-wider text-slate-400">Score</div>
                <div className="font-display text-2xl font-bold text-amber-300">{formatInteger(hud.score)}</div>
              </div>
              <div>
                <div className="text-[11px] uppercase tracking-wider text-slate-400">Distance</div>
                <div className="font-display text-2xl font-bold text-slate-100">{formatInteger(hud.distance)} m</div>
              </div>
              <div>
                <div className="text-[11px] uppercase tracking-wider text-slate-400">Chai</div>
                <div className="font-display text-2xl font-bold text-emerald-300">{formatInteger(hud.chaiCount)}</div>
              </div>
            </div>

            <div className="text-xs font-semibold text-slate-400 tabular-nums">
              All-Time Best · <span className="text-amber-300">{formatInteger(hud.bestScore)}</span>
            </div>

            <div className="flex flex-col w-full gap-2.5">
              <button
                type="button"
                data-start="true"
                onClick={handleStartClick}
                className="w-full py-3 rounded-md font-display font-bold text-lg uppercase tracking-wider bg-amber-400 text-slate-950 hover:bg-amber-300 transition-colors cursor-pointer"
              >
                Try Again
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.currentTarget.blur();
                  engineRef.current?.goToTitle();
                }}
                className="w-full py-2 rounded-md text-sm font-semibold text-slate-300 hover:text-white transition-colors cursor-pointer"
              >
                Title Screen
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
