import React, { useEffect, useState } from 'react';
import { Globe, Play, Users, X, Copy, Check } from 'lucide-react';
import { TEAMS } from '../data/teamsAndPlayers';
import type {
  DifficultyLevel,
  FormationId,
  OnlineRoomState,
  StadiumId,
  WeatherType,
} from '../types/game';

interface OnlineLobbyModalProps {
  connected: boolean;
  room: OnlineRoomState | null;
  mySide: 'home' | 'away' | null;
  errorMsg: string | null;
  defaultTeamId: string;
  defaultFormation: FormationId;
  onQuickMatch: (name: string, teamId: string, formation: FormationId) => void;
  onCreateRoom: (name: string, teamId: string, formation: FormationId, isPublic: boolean) => void;
  onJoinRoom: (code: string, name: string, teamId: string, formation: FormationId) => void;
  onUpdateLobby: (patch: {
    teamId?: string;
    formation?: FormationId;
    ready?: boolean;
    playerName?: string;
    settings?: {
      durationMinutes: number;
      weather: WeatherType;
      stadium: StadiumId;
      difficulty: DifficultyLevel;
    };
  }) => void;
  onStartOnlineMatch: () => void;
  onLeaveRoom: () => void;
  onClose: () => void;
}

interface PublicRoomItem {
  code: string;
  hostName: string;
  teamId: string;
  durationMinutes: number;
  weather: string;
}

export const OnlineLobbyModal: React.FC<OnlineLobbyModalProps> = ({
  connected,
  room,
  mySide,
  errorMsg,
  defaultTeamId,
  defaultFormation,
  onQuickMatch,
  onCreateRoom,
  onJoinRoom,
  onUpdateLobby,
  onStartOnlineMatch,
  onLeaveRoom,
  onClose,
}) => {
  const [playerName, setPlayerName] = useState('USHA Striker');
  const [teamId, setTeamId] = useState(defaultTeamId);
  const [formation, setFormation] = useState<FormationId>(defaultFormation);
  const [joinCode, setJoinCode] = useState('');
  const [publicRooms, setPublicRooms] = useState<PublicRoomItem[]>([]);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (room) return;
    const loadRooms = () => {
      fetch('/api/rooms/public')
        .then((r) => r.json())
        .then((d) => {
          if (Array.isArray(d.rooms)) setPublicRooms(d.rooms);
        })
        .catch(() => {});
    };
    loadRooms();
    const id = window.setInterval(loadRooms, 4000);
    return () => window.clearInterval(id);
  }, [room]);

  const myPlayer = room ? (mySide === 'home' ? room.home : room.away) : null;
  const bothReady = Boolean(room?.home && room?.away && room.home.ready && room.away.ready);

  const copyCode = () => {
    if (!room) return;
    navigator.clipboard?.writeText(room.code).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div className="fixed inset-0 z-40 bg-black/85 flex items-center justify-center p-3 sm:p-6">
      <div className="w-full max-w-4xl max-h-[90vh] bg-[#0c0a14] border border-purple-500/35 rounded-xl flex flex-col overflow-hidden shadow-2xl">
        <div className="flex items-center justify-between px-5 py-4 border-b border-white/10 bg-[#110e1d]">
          <div className="flex items-center gap-3">
            <Globe className="w-6 h-6 text-purple-400" />
            <div>
              <h2 className="font-display font-bold text-2xl text-white">
                ONLINE MULTIPLAYER ARENA
              </h2>
              <p className="text-xs text-slate-400">
                {connected
                  ? 'Real-time WebSocket matchmaking · Challenge players worldwide'
                  : 'Connecting to match server...'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              if (room) onLeaveRoom();
              onClose();
            }}
            className="p-2 text-slate-400 hover:text-white cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto usha-scroll p-5 space-y-5">
          {errorMsg && (
            <div className="p-3 rounded-lg bg-rose-950/50 border border-rose-500/40 text-xs text-rose-200">
              {errorMsg}
            </div>
          )}

          {!room ? (
            <div className="grid grid-cols-1 md:grid-cols-12 gap-5">
              {/* Left: Manager Identity & Match Actions */}
              <div className="md:col-span-7 space-y-4">
                <div className="p-4 rounded-xl bg-[#13101e] border border-white/10 space-y-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-400 mb-1">
                      Manager Display Name
                    </label>
                    <input
                      type="text"
                      maxLength={18}
                      value={playerName}
                      onChange={(e) => setPlayerName(e.target.value)}
                      className="w-full px-3 py-2 bg-[#0b0912] border border-white/15 rounded-lg text-sm text-white outline-none focus:border-purple-400"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-400 mb-1">
                        Your Club
                      </label>
                      <select
                        value={teamId}
                        onChange={(e) => setTeamId(e.target.value)}
                        className="w-full px-3 py-2 bg-[#0b0912] border border-white/15 rounded-lg text-sm text-white outline-none focus:border-purple-400"
                      >
                        {TEAMS.map((t) => (
                          <option key={t.id} value={t.id}>
                            {t.name}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-400 mb-1">
                        Formation
                      </label>
                      <select
                        value={formation}
                        onChange={(e) => setFormation(e.target.value as FormationId)}
                        className="w-full px-3 py-2 bg-[#0b0912] border border-white/15 rounded-lg text-sm text-white outline-none focus:border-purple-400"
                      >
                        {(['4-3-3', '4-2-3-1', '4-4-2', '3-5-2'] as FormationId[]).map((f) => (
                          <option key={f} value={f}>
                            {f}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <button
                    type="button"
                    disabled={!connected}
                    onClick={() => onQuickMatch(playerName, teamId, formation)}
                    className="py-3 px-4 bg-purple-600 hover:bg-purple-500 disabled:opacity-50 text-white font-semibold rounded-xl transition-colors cursor-pointer"
                  >
                    Quick Matchmaking
                  </button>
                  <button
                    type="button"
                    disabled={!connected}
                    onClick={() => onCreateRoom(playerName, teamId, formation, false)}
                    className="py-3 px-4 bg-[#181428] hover:bg-[#221c38] border border-purple-500/40 text-white font-semibold rounded-xl transition-colors cursor-pointer"
                  >
                    Create Private Room
                  </button>
                </div>

                <div className="p-4 rounded-xl bg-[#13101e] border border-white/10">
                  <label className="block text-xs font-semibold text-slate-400 mb-2">
                    Join Friend by Room Code
                  </label>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      placeholder="Enter 6-character code"
                      maxLength={6}
                      value={joinCode}
                      onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                      className="flex-1 px-3 py-2 bg-[#0b0912] border border-white/15 rounded-lg text-sm font-mono-num uppercase text-white outline-none focus:border-purple-400"
                    />
                    <button
                      type="button"
                      disabled={!connected || joinCode.trim().length < 4}
                      onClick={() => onJoinRoom(joinCode, playerName, teamId, formation)}
                      className="px-4 py-2 bg-purple-600 hover:bg-purple-500 disabled:opacity-40 text-white text-sm font-semibold rounded-lg cursor-pointer"
                    >
                      Join
                    </button>
                  </div>
                </div>
              </div>

              {/* Right: Live Open Lobbies */}
              <div className="md:col-span-5 p-4 rounded-xl bg-[#13101e] border border-white/10 flex flex-col">
                <div className="flex items-center justify-between mb-3">
                  <span className="text-xs font-semibold uppercase tracking-wider text-purple-300 flex items-center gap-1.5">
                    <Users className="w-3.5 h-3.5" />
                    Open Public Lobbies
                  </span>
                  <span className="font-mono-num text-xs text-slate-400">
                    {publicRooms.length} open
                  </span>
                </div>

                {publicRooms.length === 0 ? (
                  <div className="flex-1 flex flex-col items-center justify-center text-center py-8 text-xs text-slate-400">
                    No open public rooms right now. Click Quick Matchmaking to host an instant public lobby!
                  </div>
                ) : (
                  <div className="space-y-2">
                    {publicRooms.map((r) => (
                      <div
                        key={r.code}
                        className="p-3 rounded-lg bg-[#1a1529] border border-white/10 flex items-center justify-between gap-2"
                      >
                        <div>
                          <div className="text-sm font-semibold text-white">{r.hostName}</div>
                          <div className="text-xs text-slate-400 font-mono-num">
                            {r.code} · {r.durationMinutes}m · {r.weather}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => onJoinRoom(r.code, playerName, teamId, formation)}
                          className="px-3 py-1.5 bg-purple-600 hover:bg-purple-500 text-white text-xs font-semibold rounded-md cursor-pointer"
                        >
                          Challenge
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          ) : (
            /* Inside Active Room Lobby */
            <div className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3 p-4 rounded-xl bg-[#141022] border border-purple-500/40">
                <div>
                  <div className="text-xs text-purple-300 font-semibold uppercase tracking-wider">
                    Match Room Code
                  </div>
                  <div className="flex items-center gap-2 mt-0.5">
                    <span className="font-mono-num font-bold text-2xl text-white tracking-widest">
                      {room.code}
                    </span>
                    <button
                      type="button"
                      onClick={copyCode}
                      className="px-2.5 py-1 bg-white/10 hover:bg-white/15 rounded text-xs text-slate-200 flex items-center gap-1 cursor-pointer"
                    >
                      {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                      {copied ? 'Copied' : 'Copy'}
                    </button>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={onLeaveRoom}
                  className="px-3 py-2 bg-white/5 hover:bg-white/10 border border-white/10 rounded-lg text-xs font-semibold text-slate-300 cursor-pointer"
                >
                  Leave Room
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {[
                  { label: 'HOME (HOST)', data: room.home, side: 'home' as const },
                  { label: 'AWAY (CHALLENGER)', data: room.away, side: 'away' as const },
                ].map((slot) => (
                  <div
                    key={slot.side}
                    className={`p-4 rounded-xl border ${
                      slot.side === mySide
                        ? 'bg-[#171226] border-purple-500/50'
                        : 'bg-[#120f1c] border-white/10'
                    }`}
                  >
                    <div className="flex items-center justify-between text-xs mb-2">
                      <span className="font-semibold text-purple-300">{slot.label}</span>
                      {slot.data && (
                        <span
                          className={`font-semibold ${
                            slot.data.ready ? 'text-emerald-400' : 'text-slate-400'
                          }`}
                        >
                          {slot.data.ready ? 'READY' : 'PREPARING'}
                        </span>
                      )}
                    </div>

                    {slot.data ? (
                      <div className="space-y-3">
                        <div className="font-display font-bold text-2xl text-white">
                          {slot.data.name}
                        </div>

                        {slot.side === mySide ? (
                          <div className="grid grid-cols-2 gap-2">
                            <select
                              value={slot.data.teamId}
                              onChange={(e) => onUpdateLobby({ teamId: e.target.value })}
                              className="px-2.5 py-2 bg-[#0b0912] border border-white/15 rounded-lg text-xs text-white"
                            >
                              {TEAMS.map((t) => (
                                <option key={t.id} value={t.id}>
                                  {t.name}
                                </option>
                              ))}
                            </select>
                            <select
                              value={slot.data.formation}
                              onChange={(e) =>
                                onUpdateLobby({ formation: e.target.value as FormationId })
                              }
                              className="px-2.5 py-2 bg-[#0b0912] border border-white/15 rounded-lg text-xs text-white"
                            >
                              {(['4-3-3', '4-2-3-1', '4-4-2', '3-5-2'] as FormationId[]).map((f) => (
                                <option key={f} value={f}>
                                  {f}
                                </option>
                              ))}
                            </select>
                          </div>
                        ) : (
                          <div className="text-sm text-slate-300">
                            {TEAMS.find((t) => t.id === slot.data?.teamId)?.name} ·{' '}
                            {slot.data.formation}
                          </div>
                        )}
                      </div>
                    ) : (
                      <div className="py-6 text-center text-xs text-slate-400">
                        Waiting for opponent to join room code {room.code}...
                      </div>
                    )}
                  </div>
                ))}
              </div>

              {mySide === 'home' && (
                <div className="grid grid-cols-3 gap-3 p-4 rounded-xl bg-[#13101e] border border-white/10">
                  <div>
                    <label className="block text-xs text-slate-400 mb-1">Duration</label>
                    <select
                      value={room.settings.durationMinutes}
                      onChange={(e) =>
                        onUpdateLobby({
                          settings: {
                            ...room.settings,
                            durationMinutes: Number(e.target.value),
                          },
                        })
                      }
                      className="w-full px-2.5 py-1.5 bg-[#0b0912] border border-white/15 rounded-lg text-xs text-white"
                    >
                      {[2, 4, 6, 10].map((m) => (
                        <option key={m} value={m}>
                          {m} min
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs text-slate-400 mb-1">Weather</label>
                    <select
                      value={room.settings.weather}
                      onChange={(e) =>
                        onUpdateLobby({
                          settings: {
                            ...room.settings,
                            weather: e.target.value as WeatherType,
                          },
                        })
                      }
                      className="w-full px-2.5 py-1.5 bg-[#0b0912] border border-white/15 rounded-lg text-xs text-white"
                    >
                      <option value="clear-night">Clear Night</option>
                      <option value="sunset-dusk">Sunset Dusk</option>
                      <option value="rainy-night">Rainy Night</option>
                      <option value="snowfall">Snowfall</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs text-slate-400 mb-1">Stadium</label>
                    <select
                      value={room.settings.stadium}
                      onChange={(e) =>
                        onUpdateLobby({
                          settings: {
                            ...room.settings,
                            stadium: e.target.value as StadiumId,
                          },
                        })
                      }
                      className="w-full px-2.5 py-1.5 bg-[#0b0912] border border-white/15 rounded-lg text-xs text-white"
                    >
                      <option value="usha-arena">USHA Arena</option>
                      <option value="vanguard-dome">Vanguard Dome</option>
                      <option value="metro-night-park">Metro Night Park</option>
                    </select>
                  </div>
                </div>
              )}

              <div className="flex flex-wrap gap-3">
                <button
                  type="button"
                  onClick={() => onUpdateLobby({ ready: !(myPlayer?.ready ?? false) })}
                  className={`flex-1 py-3 px-4 rounded-xl font-semibold transition-colors cursor-pointer ${
                    myPlayer?.ready
                      ? 'bg-emerald-600 hover:bg-emerald-500 text-white'
                      : 'bg-[#1b162c] hover:bg-[#251f3b] border border-purple-500/40 text-white'
                  }`}
                >
                  {myPlayer?.ready ? 'Ready (Click to Cancel)' : 'Mark Ready'}
                </button>

                {mySide === 'home' && (
                  <button
                    type="button"
                    disabled={!bothReady}
                    onClick={onStartOnlineMatch}
                    className="flex-1 py-3 px-4 bg-purple-600 hover:bg-purple-500 disabled:opacity-40 text-white font-semibold rounded-xl flex items-center justify-center gap-2 transition-colors cursor-pointer"
                  >
                    <Play className="w-4 h-4" />
                    Kick Off Online Match
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
