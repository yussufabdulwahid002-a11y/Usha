import React, { useState } from 'react';
import { ArrowLeftRight, Check, RotateCcw, X } from 'lucide-react';
import { FORMATIONS, TEAMS, TRANSFER_POOL } from '../data/teamsAndPlayers';
import type { FormationId, PlayerProfile, TeamProfile } from '../types/game';

interface SquadBuilderModalProps {
  customTeams: Record<string, TeamProfile>;
  selectedTeamId: string;
  onSelectTeamId: (id: string) => void;
  onSaveTeam: (team: TeamProfile) => void;
  onResetTeam: (teamId: string) => void;
  onClose: () => void;
}

export const SquadBuilderModal: React.FC<SquadBuilderModalProps> = ({
  customTeams,
  selectedTeamId,
  onSelectTeamId,
  onSaveTeam,
  onResetTeam,
  onClose,
}) => {
  const activeTeam = customTeams[selectedTeamId] ?? TEAMS.find((t) => t.id === selectedTeamId) ?? TEAMS[0];
  const [selectedSlotIdx, setSelectedSlotIdx] = useState<number | null>(null);
  const [poolTab, setPoolTab] = useState<'bench' | 'stars'>('bench');

  const slots = FORMATIONS[activeTeam.formation];
  const starters = activeTeam.players.slice(0, 11);
  const bench = activeTeam.players.slice(11);

  const handleFormationChange = (formation: FormationId) => {
    onSaveTeam({ ...activeTeam, formation });
  };

  const handleSwapWithPlayer = (incomingPlayer: PlayerProfile, benchIdx?: number) => {
    if (selectedSlotIdx === null) return;
    const updated = [...activeTeam.players];
    const outgoing = updated[selectedSlotIdx];

    if (typeof benchIdx === 'number') {
      const actualBenchIdx = 11 + benchIdx;
      updated[selectedSlotIdx] = updated[actualBenchIdx];
      updated[actualBenchIdx] = outgoing;
    } else {
      // Signed from Transfer Pool (prevent duplicate IDs)
      const existingIdx = updated.findIndex((p) => p.id === incomingPlayer.id);
      if (existingIdx >= 0) {
        updated[selectedSlotIdx] = updated[existingIdx];
        updated[existingIdx] = outgoing;
      } else {
        updated[selectedSlotIdx] = { ...incomingPlayer };
      }
    }

    const avgOvr = Math.round(
      updated.slice(0, 11).reduce((sum, p) => sum + p.ovr, 0) / 11,
    );
    onSaveTeam({ ...activeTeam, players: updated, rating: avgOvr });
    setSelectedSlotIdx(null);
  };

  const inspectedPlayer =
    selectedSlotIdx !== null ? starters[selectedSlotIdx] : starters[9];

  return (
    <div className="fixed inset-0 z-40 bg-black/85 flex items-center justify-center p-3 sm:p-6">
      <div className="w-full max-w-6xl h-[90vh] bg-[#0c0a14] border border-purple-500/35 rounded-xl flex flex-col overflow-hidden shadow-2xl">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-4 px-5 py-4 border-b border-white/10 bg-[#110e1d]">
          <div>
            <h2 className="font-display font-bold text-2xl text-white tracking-wide">
              SQUAD BUILDER & TACTICS
            </h2>
            <p className="text-xs text-slate-400">
              Select a club, choose your tactical formation, and swap starters with USHA &amp; World Stars.
            </p>
          </div>

          <div className="flex items-center gap-2.5">
            <select
              value={activeTeam.id}
              onChange={(e) => {
                setSelectedSlotIdx(null);
                onSelectTeamId(e.target.value);
              }}
              className="bg-[#181428] border border-purple-500/35 rounded-lg px-3 py-2 text-sm font-medium text-white outline-none focus:border-purple-400"
            >
              {TEAMS.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name} ({(customTeams[t.id] ?? t).rating} OVR)
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={() => {
                setSelectedSlotIdx(null);
                onResetTeam(activeTeam.id);
              }}
              className="px-3 py-2 bg-[#181428] hover:bg-[#221c38] border border-white/10 rounded-lg text-xs font-medium text-slate-300 flex items-center gap-1.5 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Reset
            </button>

            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 bg-purple-600 hover:bg-purple-500 text-white rounded-lg text-sm font-semibold flex items-center gap-1.5 cursor-pointer"
            >
              <Check className="w-4 h-4" />
              Done
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close Squad Builder"
              className="p-2 text-slate-400 hover:text-white cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 grid grid-cols-1 lg:grid-cols-12 overflow-hidden">
          {/* Left: Interactive Pitch Formation Board */}
          <div className="lg:col-span-7 p-4 sm:p-5 flex flex-col justify-between bg-[#090810] border-b lg:border-b-0 lg:border-r border-white/10 overflow-y-auto usha-scroll">
            <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
              <div className="flex items-center gap-2">
                <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider">
                  Formation
                </span>
                <div className="flex items-center gap-1 p-1 bg-[#161224] rounded-lg border border-white/10">
                  {(['4-3-3', '4-2-3-1', '4-4-2', '3-5-2'] as FormationId[]).map((f) => (
                    <button
                      key={f}
                      type="button"
                      onClick={() => handleFormationChange(f)}
                      className={`px-2.5 py-1 text-xs font-mono-num font-semibold rounded transition-colors cursor-pointer ${
                        activeTeam.formation === f
                          ? 'bg-purple-600 text-white'
                          : 'text-slate-300 hover:text-white'
                      }`}
                    >
                      {f}
                    </button>
                  ))}
                </div>
              </div>

              <div className="text-xs text-purple-300 font-medium">
                {selectedSlotIdx !== null
                  ? `Select replacement for ${starters[selectedSlotIdx].shortName}`
                  : 'Click any player on the pitch to swap'}
              </div>
            </div>

            {/* Tactical 2D Pitch Canvas */}
            <div className="relative w-full aspect-[16/10] rounded-xl overflow-hidden border border-purple-500/30 bg-gradient-to-b from-[#144727] via-[#18562f] to-[#134224] shadow-inner">
              {/* Pitch markings */}
              <div className="absolute inset-3 border border-white/25 rounded-sm pointer-events-none" />
              <div className="absolute top-3 bottom-3 left-1/2 w-px bg-white/25 pointer-events-none" />
              <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-24 h-24 rounded-full border border-white/25 pointer-events-none" />
              <div className="absolute left-3 top-1/4 bottom-1/4 w-14 border border-l-0 border-white/25 pointer-events-none" />
              <div className="absolute right-3 top-1/4 bottom-1/4 w-14 border border-r-0 border-white/25 pointer-events-none" />

              {slots.map((slot, idx) => {
                const p = starters[idx];
                // Map nx (-1..1) -> left% (10%..88%), nz (-1..1) -> top% (14%..86%)
                const leftPct = 50 + slot.nx * 42;
                const topPct = 50 + slot.nz * 38;
                const isSelected = selectedSlotIdx === idx;

                return (
                  <button
                    key={`${slot.label}-${idx}`}
                    type="button"
                    onClick={() => setSelectedSlotIdx(isSelected ? null : idx)}
                    style={{ left: `${leftPct}%`, top: `${topPct}%` }}
                    className={`absolute -translate-x-1/2 -translate-y-1/2 flex flex-col items-center group cursor-pointer transition-transform ${
                      isSelected ? 'scale-110 z-10' : 'hover:scale-105'
                    }`}
                  >
                    <div
                      className={`w-10 h-10 sm:w-11 sm:h-11 rounded-full flex flex-col items-center justify-center border-2 shadow-lg transition-colors ${
                        isSelected
                          ? 'bg-purple-600 border-white text-white'
                          : 'bg-[#0e0b18]/95 border-purple-400/70 text-white group-hover:border-white'
                      }`}
                    >
                      <span className="font-mono-num font-bold text-xs leading-none">
                        {p.ovr}
                      </span>
                      <span className="text-[9px] font-semibold text-purple-300 leading-none mt-0.5">
                        {slot.label}
                      </span>
                    </div>
                    <span className="mt-1 px-1.5 py-0.5 rounded bg-black/80 text-[10px] sm:text-[11px] font-semibold text-white whitespace-nowrap max-w-[84px] truncate">
                      {p.shortName}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Selected Player Attribute Card */}
            <div className="mt-4 p-3.5 bg-[#13101e] border border-white/10 rounded-lg flex flex-wrap items-center justify-between gap-4">
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-mono-num text-sm font-bold text-purple-400">
                    #{inspectedPlayer.number}
                  </span>
                  <span className="font-display font-bold text-xl text-white">
                    {inspectedPlayer.name}
                  </span>
                  {inspectedPlayer.isUshaOriginal && (
                    <span className="text-[11px] font-semibold text-purple-300">
                      · USHA Original
                    </span>
                  )}
                </div>
                <div className="text-xs text-slate-400 mt-0.5">
                  Position: {inspectedPlayer.position} · Preferred Foot: {inspectedPlayer.preferredFoot === 'L' ? 'Left' : 'Right'}
                </div>
              </div>

              <div className="flex items-center gap-3 sm:gap-4">
                {[
                  ['PAC', inspectedPlayer.pac],
                  ['SHO', inspectedPlayer.sho],
                  ['PAS', inspectedPlayer.pas],
                  ['DRI', inspectedPlayer.dri],
                  ['DEF', inspectedPlayer.def],
                  ['PHY', inspectedPlayer.phy],
                ].map(([label, val]) => (
                  <div key={label} className="text-center">
                    <div className="text-[10px] text-slate-400 font-semibold">{label}</div>
                    <div className="font-mono-num font-bold text-sm text-white">{val}</div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Right: Substitutes & Transfer Market Stars */}
          <div className="lg:col-span-5 flex flex-col bg-[#0e0c16] overflow-hidden">
            <div className="flex items-center gap-1 p-2 border-b border-white/10 bg-[#13101e]">
              <button
                type="button"
                onClick={() => setPoolTab('bench')}
                className={`flex-1 py-2 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                  poolTab === 'bench'
                    ? 'bg-purple-600 text-white'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                Club Bench ({bench.length})
              </button>
              <button
                type="button"
                onClick={() => setPoolTab('stars')}
                className={`flex-1 py-2 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                  poolTab === 'stars'
                    ? 'bg-purple-600 text-white'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                USHA &amp; World Stars ({TRANSFER_POOL.length})
              </button>
            </div>

            <div className="flex-1 overflow-y-auto usha-scroll p-3 space-y-2">
              {(poolTab === 'bench' ? bench : TRANSFER_POOL).map((player, idx) => (
                <div
                  key={player.id}
                  className="flex items-center justify-between gap-3 p-3 rounded-lg bg-[#151223] border border-white/8 hover:border-purple-500/40 transition-colors"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-10 h-10 rounded-lg bg-purple-950/80 border border-purple-500/30 flex flex-col items-center justify-center shrink-0">
                      <span className="font-mono-num font-bold text-sm text-white leading-none">
                        {player.ovr}
                      </span>
                      <span className="text-[9px] text-purple-300 font-semibold mt-0.5">
                        {player.position}
                      </span>
                    </div>
                    <div className="min-w-0">
                      <div className="font-semibold text-sm text-white truncate">
                        {player.name}
                      </div>
                      <div className="text-xs text-slate-400 font-mono-num">
                        PAC {player.pac} · SHO {player.sho} · PAS {player.pas} · DRI {player.dri}
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    disabled={selectedSlotIdx === null}
                    onClick={() =>
                      handleSwapWithPlayer(player, poolTab === 'bench' ? idx : undefined)
                    }
                    className={`px-3 py-1.5 rounded-md text-xs font-semibold flex items-center gap-1.5 shrink-0 transition-colors ${
                      selectedSlotIdx !== null
                        ? 'bg-purple-600 hover:bg-purple-500 text-white cursor-pointer'
                        : 'bg-white/5 text-slate-500 cursor-not-allowed'
                    }`}
                  >
                    <ArrowLeftRight className="w-3.5 h-3.5" />
                    Swap
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
