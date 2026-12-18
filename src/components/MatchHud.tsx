import React, { useRef, useState } from 'react';
import {
  Camera,
  Pause,
  Play,
  RotateCcw,
  Smartphone,
  Volume2,
  VolumeX,
  Home,
} from 'lucide-react';
import type { CameraMode, MatchHudSnapshot, TeamProfile } from '../types/game';
import { UshaLogo } from './UshaLogo';

interface MatchHudProps {
  hud: MatchHudSnapshot;
  homeTeam: TeamProfile;
  awayTeam: TeamProfile;
  paused: boolean;
  muted: boolean;
  isOnline: boolean;
  onlineSide?: 'home' | 'away';
  touchMode: boolean;
  onToggleTouchMode: () => void;
  onToggleMute: () => void;
  onCycleCamera: (mode: CameraMode) => void;
  onTogglePause: () => void;
  onRestart: () => void;
  onExitMatch: (hud: MatchHudSnapshot) => void;
  onTouchMove: (x: number, z: number) => void;
  onTouchAction: (
    action: 'pass' | 'through' | 'shootDown' | 'shootUp' | 'loft' | 'skill' | 'switch',
  ) => void;
  onTouchSprint: (sprint: boolean) => void;
}

export const MatchHud: React.FC<MatchHudProps> = ({
  hud,
  homeTeam,
  awayTeam,
  paused,
  muted,
  isOnline,
  onlineSide,
  touchMode,
  onToggleTouchMode,
  onToggleMute,
  onCycleCamera,
  onTogglePause,
  onRestart,
  onExitMatch,
  onTouchMove,
  onTouchAction,
  onTouchSprint,
}) => {
  const [stickKnob, setStickKnob] = useState({ x: 0, y: 0 });
  const stickBaseRef = useRef<HTMLDivElement | null>(null);
  const activePointerId = useRef<number | null>(null);

  const totalPoss = hud.stats.homePossessionSeconds + hud.stats.awayPossessionSeconds;
  const homePossPct =
    totalPoss > 0 ? Math.round((hud.stats.homePossessionSeconds / totalPoss) * 100) : 50;
  const awayPossPct = 100 - homePossPct;

  const updateStick = (clientX: number, clientY: number) => {
    const el = stickBaseRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const maxR = rect.width * 0.38;
    let dx = clientX - cx;
    let dy = clientY - cy;
    const dist = Math.hypot(dx, dy);
    if (dist > maxR) {
      dx = (dx / dist) * maxR;
      dy = (dy / dist) * maxR;
    }
    setStickKnob({ x: dx, y: dy });
    onTouchMove(dx / maxR, dy / maxR);
  };

  const resetStick = () => {
    activePointerId.current = null;
    setStickKnob({ x: 0, y: 0 });
    onTouchMove(0, 0);
  };

  const cameraModes: Array<{ id: CameraMode; label: string }> = [
    { id: 'broadcast', label: 'Broadcast' },
    { id: 'dynamic', label: 'Close-Up' },
    { id: 'pro-vertical', label: 'Vertical' },
  ];

  return (
    <div className="fixed inset-0 z-20 pointer-events-none select-none flex flex-col justify-between p-3 sm:p-5">
      {/* Top Broadcast Scorebug & Quick Actions */}
      <div className="flex items-start justify-between gap-3">
        {/* Top-Left: TV Broadcast Scorebug */}
        <div className="pointer-events-auto flex items-center bg-[#090810]/92 border border-purple-500/35 rounded-lg overflow-hidden shadow-lg">
          <div className="px-2.5 py-2 bg-purple-950/70 border-r border-purple-500/25 flex items-center">
            <UshaLogo size="sm" showWordmark={false} />
          </div>

          <div className="flex items-center px-3 py-1.5 gap-3">
            {/* Home */}
            <div className="flex items-center gap-2">
              <span
                className="w-2.5 h-5 rounded-xs shrink-0 border border-white/20"
                style={{ backgroundColor: homeTeam.primaryColor }}
              />
              <span className="font-display font-bold text-base sm:text-lg tracking-wide text-white">
                {homeTeam.shortCode}
              </span>
            </div>

            {/* Score */}
            <div className="flex items-center gap-1.5 px-2.5 py-0.5 bg-[#151125] border border-purple-500/30 rounded font-mono-num font-bold text-lg sm:text-xl text-white">
              <span>{hud.scoreHome}</span>
              <span className="text-purple-400 text-sm">-</span>
              <span>{hud.scoreAway}</span>
            </div>

            {/* Away */}
            <div className="flex items-center gap-2">
              <span className="font-display font-bold text-base sm:text-lg tracking-wide text-white">
                {awayTeam.shortCode}
              </span>
              <span
                className="w-2.5 h-5 rounded-xs shrink-0 border border-white/20"
                style={{ backgroundColor: awayTeam.primaryColor }}
              />
            </div>
          </div>

          {/* Clock */}
          <div className="px-3 py-1.5 bg-purple-700/90 text-white font-mono-num font-bold text-sm sm:text-base border-l border-purple-400/30 flex items-center gap-2">
            <span>{String(hud.matchMinute).padStart(2, '0')}&apos;</span>
            <span className="text-[11px] font-sans font-semibold text-purple-100 opacity-85">
              {hud.half === 1 ? '1ST' : '2ND'}
            </span>
          </div>
        </div>

        {/* Top-Right: Camera, Touch Toggle, Mute, Pause */}
        <div className="pointer-events-auto flex items-center gap-1.5">
          <div className="hidden md:flex items-center bg-[#090810]/90 border border-white/10 rounded-lg p-1 gap-0.5">
            <Camera className="w-3.5 h-3.5 text-purple-400 ml-1.5 mr-1" />
            {cameraModes.map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => onCycleCamera(m.id)}
                className={`px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  hud.cameraMode === m.id
                    ? 'bg-purple-600 text-white'
                    : 'text-slate-300 hover:text-white hover:bg-white/5'
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => {
              const idx = cameraModes.findIndex((m) => m.id === hud.cameraMode);
              onCycleCamera(cameraModes[(idx + 1) % cameraModes.length].id);
            }}
            title="Switch Camera (V)"
            className="md:hidden h-10 px-2.5 bg-[#090810]/90 border border-white/10 rounded-lg text-slate-200 hover:text-white flex items-center gap-1.5 text-xs font-medium cursor-pointer"
          >
            <Camera className="w-4 h-4 text-purple-400" />
          </button>

          <button
            type="button"
            onClick={onToggleTouchMode}
            title="Toggle On-Screen Mobile Controls"
            className={`h-10 px-2.5 border rounded-lg flex items-center gap-1.5 text-xs font-medium transition-colors cursor-pointer ${
              touchMode
                ? 'bg-purple-600/90 border-purple-400 text-white'
                : 'bg-[#090810]/90 border-white/10 text-slate-300 hover:text-white'
            }`}
          >
            <Smartphone className="w-4 h-4" />
            <span className="hidden sm:inline whitespace-nowrap">Pad</span>
          </button>

          <button
            type="button"
            onClick={onToggleMute}
            title={muted ? 'Unmute Audio' : 'Mute Audio'}
            className="h-10 w-10 bg-[#090810]/90 border border-white/10 rounded-lg text-slate-200 hover:text-white flex items-center justify-center cursor-pointer"
          >
            {muted ? <VolumeX className="w-4 h-4 text-rose-400" /> : <Volume2 className="w-4 h-4 text-purple-300" />}
          </button>

          <button
            type="button"
            onClick={onTogglePause}
            title="Pause Match (Esc)"
            className="h-10 w-10 bg-[#090810]/90 border border-white/10 rounded-lg text-slate-200 hover:text-white flex items-center justify-center cursor-pointer"
          >
            <Pause className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Center Broadcast Banners (GOAL / KICK OFF / HALFTIME / SET PIECE) */}
      <div className="flex flex-col items-center justify-center my-auto">
        {hud.bannerText && (
          <div className="px-8 py-4 bg-[#080610]/95 border border-purple-500/50 rounded-xl text-center shadow-2xl">
            <div className="font-display font-extrabold text-4xl sm:text-6xl tracking-tight text-white">
              {hud.bannerText}
            </div>
            {hud.bannerSubtext && (
              <div className="text-sm sm:text-base font-semibold text-purple-300 mt-1">
                {hud.bannerSubtext}
              </div>
            )}
            {hud.scorerText && (
              <div className="text-xs sm:text-sm font-mono-num text-slate-300 mt-1">
                {hud.scorerText}
              </div>
            )}
          </div>
        )}

        {!hud.bannerText && hud.setPieceLabel && (
          <div className="px-5 py-1.5 bg-[#090810]/90 border border-purple-500/40 rounded-md font-display font-bold text-lg tracking-wide text-purple-200">
            {hud.setPieceLabel}
          </div>
        )}
      </div>

      {/* Bottom Area: Active Player Stamina + Shot Power Bar + Optional Touch Controls */}
      <div className="flex items-end justify-between gap-4">
        {/* Left: Touch Analog Stick OR Controlled Player Nameplate */}
        <div className="flex flex-col gap-2.5">
          {touchMode && (
            <div
              ref={stickBaseRef}
              onPointerDown={(e) => {
                activePointerId.current = e.pointerId;
                e.currentTarget.setPointerCapture(e.pointerId);
                updateStick(e.clientX, e.clientY);
              }}
              onPointerMove={(e) => {
                if (activePointerId.current === e.pointerId) {
                  updateStick(e.clientX, e.clientY);
                }
              }}
              onPointerUp={resetStick}
              onPointerCancel={resetStick}
              className="pointer-events-auto relative w-28 h-28 rounded-full bg-[#0a0814]/80 border-2 border-purple-500/45 flex items-center justify-center touch-none"
            >
              <div
                className="w-11 h-11 rounded-full bg-purple-600/90 border border-purple-200/70 shadow-md"
                style={{
                  transform: `translate(${stickKnob.x}px, ${stickKnob.y}px)`,
                }}
              />
            </div>
          )}

          {/* Active Player Nameplate + Power Bar */}
          <div className="bg-[#090810]/90 border border-white/10 rounded-lg px-3.5 py-2 min-w-[205px]">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <span className="font-mono-num text-xs font-bold text-purple-400">
                  #{isOnline && onlineSide === 'away' ? hud.activeAwayNumber : hud.activeHomeNumber}
                </span>
                <span className="text-sm font-semibold text-white truncate max-w-[130px]">
                  {isOnline && onlineSide === 'away' ? hud.activeAwayName : hud.activeHomeName}
                </span>
              </div>
              <span className="font-mono-num text-[11px] text-slate-400">
                {Math.round(isOnline && onlineSide === 'away' ? hud.activeAwayStamina : hud.activeHomeStamina)}%
              </span>
            </div>

            {/* Stamina Bar */}
            <div className="h-1.5 w-full bg-white/10 rounded-full overflow-hidden mt-1.5">
              <div
                className="h-full bg-purple-500 transition-[width] duration-100"
                style={{
                  width: `${Math.max(
                    0,
                    Math.min(
                      100,
                      isOnline && onlineSide === 'away'
                        ? hud.activeAwayStamina
                        : hud.activeHomeStamina,
                    ),
                  )}%`,
                }}
              />
            </div>

            {/* Shot Charge Gauge */}
            {hud.shotPower > 0.02 && (
              <div className="mt-1.5">
                <div className="flex justify-between text-[10px] font-semibold text-amber-300 mb-0.5">
                  <span>SHOT POWER</span>
                  <span className="font-mono-num">{Math.round(hud.shotPower * 100)}%</span>
                </div>
                <div className="h-1.5 w-full bg-white/10 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-gradient-to-r from-purple-400 via-amber-400 to-rose-500"
                    style={{ width: `${Math.round(hud.shotPower * 100)}%` }}
                  />
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Center Desktop Control Hint */}
        {!touchMode && (
          <div className="hidden lg:flex items-center gap-3 px-4 py-1.5 bg-[#090810]/85 border border-white/10 rounded-lg text-xs text-slate-300">
            <span>WASD Move</span>
            <span className="text-purple-500">·</span>
            <span>Shift Sprint</span>
            <span className="text-purple-500">·</span>
            <span>J / Space Pass</span>
            <span className="text-purple-500">·</span>
            <span>K Through</span>
            <span className="text-purple-500">·</span>
            <span>L Shoot / Slide</span>
            <span className="text-purple-500">·</span>
            <span>U Loft / Tackle</span>
            <span className="text-purple-500">·</span>
            <span>C Skill</span>
            <span className="text-purple-500">·</span>
            <span>Tab Switch</span>
          </div>
        )}

        {/* Right: Mobile/Touch Action Pad */}
        {touchMode && (
          <div className="pointer-events-auto grid grid-cols-3 gap-2">
            <button
              type="button"
              onPointerDown={() => onTouchAction('switch')}
              className="h-12 w-14 rounded-lg bg-[#120e20]/90 border border-purple-500/40 text-xs font-bold text-slate-100 active:bg-purple-700"
            >
              SWITCH
            </button>
            <button
              type="button"
              onPointerDown={() => onTouchAction('through')}
              className="h-12 w-14 rounded-lg bg-[#120e20]/90 border border-purple-500/40 text-xs font-bold text-slate-100 active:bg-purple-700"
            >
              THRU
            </button>
            <button
              type="button"
              onPointerDown={() => onTouchSprint(true)}
              onPointerUp={() => onTouchSprint(false)}
              onPointerCancel={() => onTouchSprint(false)}
              className="h-12 w-14 rounded-lg bg-purple-900/80 border border-purple-400/50 text-xs font-bold text-white active:bg-purple-600"
            >
              SPRINT
            </button>

            <button
              type="button"
              onPointerDown={() => onTouchAction('loft')}
              className="h-12 w-14 rounded-lg bg-[#120e20]/90 border border-purple-500/40 text-xs font-bold text-slate-100 active:bg-purple-700"
            >
              LOFT
            </button>
            <button
              type="button"
              onPointerDown={() => onTouchAction('pass')}
              className="h-12 w-14 rounded-lg bg-purple-700/90 border border-purple-300/60 text-xs font-bold text-white active:bg-purple-500"
            >
              PASS
            </button>
            <button
              type="button"
              onPointerDown={() => onTouchAction('shootDown')}
              onPointerUp={() => onTouchAction('shootUp')}
              onPointerCancel={() => onTouchAction('shootUp')}
              className="h-12 w-14 rounded-lg bg-rose-600/90 border border-rose-300/60 text-xs font-bold text-white active:bg-rose-500"
            >
              SHOOT
            </button>
          </div>
        )}
      </div>

      {/* Pause Modal */}
      {paused && hud.phase !== 'fulltime' && (
        <div className="pointer-events-auto fixed inset-0 z-30 bg-black/75 flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-[#0e0c16] border border-purple-500/40 rounded-xl p-6 shadow-2xl">
            <div className="flex items-center justify-between border-b border-white/10 pb-4 mb-5">
              <UshaLogo size="sm" />
              <span className="font-mono-num text-sm text-purple-300">
                {hud.matchMinute}&apos; · PAUSED
              </span>
            </div>

            <div className="flex items-center justify-between bg-[#151224] rounded-lg px-4 py-3 mb-5">
              <span className="font-display font-bold text-xl text-white">
                {homeTeam.name}
              </span>
              <span className="font-mono-num font-bold text-2xl text-purple-300">
                {hud.scoreHome} - {hud.scoreAway}
              </span>
              <span className="font-display font-bold text-xl text-white">
                {awayTeam.name}
              </span>
            </div>

            <div className="space-y-2.5">
              <button
                type="button"
                onClick={onTogglePause}
                className="w-full py-3 px-4 bg-purple-600 hover:bg-purple-500 text-white font-semibold rounded-lg flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <Play className="w-4 h-4" />
                Resume Match
              </button>
              {!isOnline && (
                <button
                  type="button"
                  onClick={onRestart}
                  className="w-full py-2.5 px-4 bg-[#181428] hover:bg-[#221c38] border border-white/10 text-slate-200 font-medium rounded-lg flex items-center justify-center gap-2 transition-colors cursor-pointer"
                >
                  <RotateCcw className="w-4 h-4" />
                  Restart Match
                </button>
              )}
              <button
                type="button"
                onClick={() => onExitMatch(hud)}
                className="w-full py-2.5 px-4 bg-transparent hover:bg-white/5 border border-white/10 text-slate-300 font-medium rounded-lg flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <Home className="w-4 h-4" />
                Exit to Hub
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Full-Time Match Report Modal */}
      {hud.phase === 'fulltime' && (
        <div className="pointer-events-auto fixed inset-0 z-30 bg-black/80 flex items-center justify-center p-4">
          <div className="w-full max-w-lg bg-[#0e0c16] border border-purple-500/45 rounded-xl p-6 shadow-2xl">
            <div className="text-center border-b border-white/10 pb-4 mb-5">
              <div className="text-xs font-semibold tracking-[0.2em] text-purple-400 uppercase mb-1">
                Full Time Result
              </div>
              <div className="flex items-center justify-center gap-5 mt-2">
                <div className="text-right flex-1">
                  <div className="font-display font-bold text-2xl text-white">
                    {homeTeam.name}
                  </div>
                </div>
                <div className="px-4 py-1.5 bg-purple-700/30 border border-purple-500/50 rounded-lg font-mono-num font-bold text-3xl text-white">
                  {hud.scoreHome} - {hud.scoreAway}
                </div>
                <div className="text-left flex-1">
                  <div className="font-display font-bold text-2xl text-white">
                    {awayTeam.name}
                  </div>
                </div>
              </div>
            </div>

            <div className="space-y-3 text-sm mb-6">
              {[
                { label: 'Possession', h: `${homePossPct}%`, a: `${awayPossPct}%` },
                { label: 'Shots', h: hud.stats.homeShots, a: hud.stats.awayShots },
                {
                  label: 'Shots on Target',
                  h: hud.stats.homeShotsOnTarget,
                  a: hud.stats.awayShotsOnTarget,
                },
                { label: 'Passes Completed', h: hud.stats.homePasses, a: hud.stats.awayPasses },
                { label: 'Tackles Won', h: hud.stats.homeTackles, a: hud.stats.awayTackles },
              ].map((row) => (
                <div
                  key={row.label}
                  className="flex items-center justify-between py-1.5 border-b border-white/5"
                >
                  <span className="font-mono-num font-semibold text-purple-300 w-16 text-left">
                    {row.h}
                  </span>
                  <span className="text-slate-400 text-xs uppercase tracking-wider">
                    {row.label}
                  </span>
                  <span className="font-mono-num font-semibold text-slate-200 w-16 text-right">
                    {row.a}
                  </span>
                </div>
              ))}
            </div>

            <div className="flex gap-3">
              {!isOnline && (
                <button
                  type="button"
                  onClick={onRestart}
                  className="flex-1 py-3 px-4 bg-[#181428] hover:bg-[#221c38] border border-purple-500/30 text-white font-semibold rounded-lg transition-colors cursor-pointer"
                >
                  Rematch
                </button>
              )}
              <button
                type="button"
                onClick={() => onExitMatch(hud)}
                className="flex-1 py-3 px-4 bg-purple-600 hover:bg-purple-500 text-white font-semibold rounded-lg transition-colors cursor-pointer"
              >
                Continue
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
