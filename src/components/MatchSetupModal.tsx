import React from 'react';
import { Play, SlidersHorizontal, X } from 'lucide-react';
import { TEAMS } from '../data/teamsAndPlayers';
import type {
  CameraMode,
  DifficultyLevel,
  FormationId,
  MatchSettings,
  StadiumId,
  TeamProfile,
  WeatherType,
} from '../types/game';

interface MatchSetupModalProps {
  settings: MatchSettings;
  customTeams: Record<string, TeamProfile>;
  onChange: (next: MatchSettings) => void;
  onStartMatch: () => void;
  onClose: () => void;
}

export const MatchSetupModal: React.FC<MatchSetupModalProps> = ({
  settings,
  customTeams,
  onChange,
  onStartMatch,
  onClose,
}) => {
  const homeTeam = customTeams[settings.homeTeamId] ?? TEAMS.find((t) => t.id === settings.homeTeamId) ?? TEAMS[0];
  const awayTeam = customTeams[settings.awayTeamId] ?? TEAMS.find((t) => t.id === settings.awayTeamId) ?? TEAMS[1];

  return (
    <div className="fixed inset-0 z-40 bg-black/85 flex items-center justify-center p-3 sm:p-6">
      <div className="w-full max-w-4xl max-h-[90vh] bg-[#0c0a14] border border-purple-500/35 rounded-xl flex flex-col overflow-hidden shadow-2xl">
        <div className="flex items-center justify-between px-5 py-4 border-b border-white/10 bg-[#110e1d]">
          <div className="flex items-center gap-3">
            <SlidersHorizontal className="w-5 h-5 text-purple-400" />
            <div>
              <h2 className="font-display font-bold text-2xl text-white">
                MATCH CONFIGURATION
              </h2>
              <p className="text-xs text-slate-400">
                Customize clubs, tactics, match duration, AI difficulty, weather, and broadcast camera.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 text-slate-400 hover:text-white cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto usha-scroll p-5 space-y-5">
          {/* Team Selection */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {[
              { label: 'HOME CLUB (YOU)', key: 'homeTeamId' as const, formKey: 'homeFormation' as const, team: homeTeam },
              { label: 'AWAY CLUB (OPPONENT)', key: 'awayTeamId' as const, formKey: 'awayFormation' as const, team: awayTeam },
            ].map((side) => (
              <div
                key={side.key}
                className="p-4 rounded-xl bg-[#13101e] border border-white/10 space-y-3"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold tracking-wider text-purple-300">
                    {side.label}
                  </span>
                  <span className="font-mono-num text-sm font-bold text-white">
                    {side.team.rating} OVR
                  </span>
                </div>

                <div className="flex items-center gap-3">
                  <span
                    className="w-4 h-10 rounded border border-white/20 shrink-0"
                    style={{ backgroundColor: side.team.primaryColor }}
                  />
                  <select
                    value={settings[side.key]}
                    onChange={(e) => {
                      const nextTeam =
                        customTeams[e.target.value] ??
                        TEAMS.find((t) => t.id === e.target.value) ??
                        TEAMS[0];
                      onChange({
                        ...settings,
                        [side.key]: e.target.value,
                        [side.formKey]: nextTeam.formation,
                      });
                    }}
                    className="flex-1 px-3 py-2.5 bg-[#0b0912] border border-white/15 rounded-lg text-sm font-semibold text-white outline-none focus:border-purple-400"
                  >
                    {TEAMS.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name} ({t.shortCode})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs text-slate-400 truncate">{side.team.tagline}</span>
                  <select
                    value={settings[side.formKey]}
                    onChange={(e) =>
                      onChange({
                        ...settings,
                        [side.formKey]: e.target.value as FormationId,
                      })
                    }
                    className="px-2.5 py-1 bg-[#0b0912] border border-white/15 rounded text-xs font-mono-num text-purple-200"
                  >
                    {(['4-3-3', '4-2-3-1', '4-4-2', '3-5-2'] as FormationId[]).map((f) => (
                      <option key={f} value={f}>
                        {f}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            ))}
          </div>

          {/* Match Rules & Environment */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <div className="p-4 rounded-xl bg-[#13101e] border border-white/10">
              <label className="block text-xs font-semibold text-purple-300 uppercase tracking-wider mb-2">
                Match Duration
              </label>
              <div className="grid grid-cols-5 gap-1.5">
                {([2, 4, 6, 10, 15] as const).map((min) => (
                  <button
                    key={min}
                    type="button"
                    onClick={() => onChange({ ...settings, durationMinutes: min })}
                    className={`py-2 rounded-lg text-xs font-mono-num font-bold transition-colors cursor-pointer ${
                      settings.durationMinutes === min
                        ? 'bg-purple-600 text-white'
                        : 'bg-[#0b0912] text-slate-300 hover:text-white border border-white/10'
                    }`}
                  >
                    {min}m
                  </button>
                ))}
              </div>
            </div>

            <div className="p-4 rounded-xl bg-[#13101e] border border-white/10">
              <label className="block text-xs font-semibold text-purple-300 uppercase tracking-wider mb-2">
                AI Difficulty
              </label>
              <select
                value={settings.difficulty}
                onChange={(e) =>
                  onChange({ ...settings, difficulty: e.target.value as DifficultyLevel })
                }
                className="w-full px-3 py-2 bg-[#0b0912] border border-white/15 rounded-lg text-sm text-white outline-none focus:border-purple-400"
              >
                <option value="amateur">Amateur</option>
                <option value="regular">Regular</option>
                <option value="professional">Professional</option>
                <option value="top-player">Top Player</option>
                <option value="superstar">Superstar</option>
              </select>
            </div>

            <div className="p-4 rounded-xl bg-[#13101e] border border-white/10">
              <label className="block text-xs font-semibold text-purple-300 uppercase tracking-wider mb-2">
                Weather Conditions
              </label>
              <select
                value={settings.weather}
                onChange={(e) =>
                  onChange({ ...settings, weather: e.target.value as WeatherType })
                }
                className="w-full px-3 py-2 bg-[#0b0912] border border-white/15 rounded-lg text-sm text-white outline-none focus:border-purple-400"
              >
                <option value="clear-night">Clear Floodlit Night</option>
                <option value="sunset-dusk">Golden Sunset Dusk</option>
                <option value="rainy-night">Rainy Night (Fast Turf)</option>
                <option value="snowfall">Winter Snowfall</option>
              </select>
            </div>

            <div className="p-4 rounded-xl bg-[#13101e] border border-white/10">
              <label className="block text-xs font-semibold text-purple-300 uppercase tracking-wider mb-2">
                Camera Angle
              </label>
              <select
                value={settings.cameraMode}
                onChange={(e) =>
                  onChange({ ...settings, cameraMode: e.target.value as CameraMode })
                }
                className="w-full px-3 py-2 bg-[#0b0912] border border-white/15 rounded-lg text-sm text-white outline-none focus:border-purple-400"
              >
                <option value="broadcast">TV Broadcast Wide</option>
                <option value="dynamic">Dynamic Close-Up</option>
                <option value="pro-vertical">Pro Vertical Pitch</option>
              </select>
            </div>

            <div className="p-4 rounded-xl bg-[#13101e] border border-white/10 sm:col-span-2">
              <label className="block text-xs font-semibold text-purple-300 uppercase tracking-wider mb-2">
                Stadium Venue
              </label>
              <div className="grid grid-cols-3 gap-2">
                {(
                  [
                    ['usha-arena', 'USHA Arena'],
                    ['vanguard-dome', 'Vanguard Dome'],
                    ['metro-night-park', 'Metro Night Park'],
                  ] as Array<[StadiumId, string]>
                ).map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => onChange({ ...settings, stadium: id })}
                    className={`py-2 px-3 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                      settings.stadium === id
                        ? 'bg-purple-600 text-white'
                        : 'bg-[#0b0912] text-slate-300 hover:text-white border border-white/10'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>

        <div className="px-5 py-4 border-t border-white/10 bg-[#110e1d] flex items-center justify-end gap-3">
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2.5 bg-white/5 hover:bg-white/10 text-slate-300 font-medium rounded-lg text-sm cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onStartMatch}
            className="px-6 py-2.5 bg-purple-600 hover:bg-purple-500 text-white font-semibold rounded-lg text-sm flex items-center gap-2 cursor-pointer"
          >
            <Play className="w-4 h-4" />
            Kick Off Match
          </button>
        </div>
      </div>
    </div>
  );
};
