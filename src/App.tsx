import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Globe,
  Play,
  SlidersHorizontal,
  Trophy,
  Users,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { soundEngine } from './audio/soundEngine';
import { MatchHud } from './components/MatchHud';
import { MatchSetupModal } from './components/MatchSetupModal';
import { OnlineLobbyModal } from './components/OnlineLobbyModal';
import { SquadBuilderModal } from './components/SquadBuilderModal';
import { TournamentModal } from './components/TournamentModal';
import { UshaLogo } from './components/UshaLogo';
import { getTeamById, TEAMS } from './data/teamsAndPlayers';
import { MatchViewportController, type ViewportRole } from './engine/matchViewport';
import type {
  CameraMode,
  ControlInput,
  DifficultyLevel,
  FormationId,
  MatchHudSnapshot,
  MatchSettings,
  OnlineRoomState,
  RemoteMatchSnapshot,
  StadiumId,
  TeamProfile,
  TournamentMatch,
  TournamentState,
  WeatherType,
} from './types/game';

const STORAGE_SQUADS_KEY = 'usha_football_custom_squads_v1';
const STORAGE_CUP_KEY = 'usha_football_tournament_v1';

const DEFAULT_SETTINGS: MatchSettings = {
  homeTeamId: 'usha-united',
  awayTeamId: 'madrid-royal',
  homeFormation: '4-3-3',
  awayFormation: '4-3-3',
  durationMinutes: 4,
  difficulty: 'professional',
  weather: 'clear-night',
  cameraMode: 'broadcast',
  stadium: 'usha-arena',
};

function loadSavedSquads(): Record<string, TeamProfile> {
  try {
    const raw = localStorage.getItem(STORAGE_SQUADS_KEY);
    return raw ? (JSON.parse(raw) as Record<string, TeamProfile>) : {};
  } catch {
    return {};
  }
}

function loadSavedTournament(): TournamentState {
  try {
    const raw = localStorage.getItem(STORAGE_CUP_KEY);
    if (raw) return JSON.parse(raw) as TournamentState;
  } catch {
    // ignore
  }
  return {
    active: false,
    userTeamId: 'usha-united',
    matches: [],
    championId: null,
  };
}

function createInitialTournament(userTeamId: string): TournamentState {
  const pool = TEAMS.map((t) => t.id).filter((id) => id !== userTeamId);
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  const ordered = [userTeamId, ...pool].slice(0, 8);
  const matches: TournamentMatch[] = [
    { id: 'QF-1', round: 'QF', homeTeamId: ordered[0], awayTeamId: ordered[1], homeScore: null, awayScore: null, winnerId: null },
    { id: 'QF-2', round: 'QF', homeTeamId: ordered[2], awayTeamId: ordered[3], homeScore: null, awayScore: null, winnerId: null },
    { id: 'QF-3', round: 'QF', homeTeamId: ordered[4], awayTeamId: ordered[5], homeScore: null, awayScore: null, winnerId: null },
    { id: 'QF-4', round: 'QF', homeTeamId: ordered[6], awayTeamId: ordered[7], homeScore: null, awayScore: null, winnerId: null },
    { id: 'SF-1', round: 'SF', homeTeamId: null, awayTeamId: null, homeScore: null, awayScore: null, winnerId: null },
    { id: 'SF-2', round: 'SF', homeTeamId: null, awayTeamId: null, homeScore: null, awayScore: null, winnerId: null },
    { id: 'FINAL', round: 'FINAL', homeTeamId: null, awayTeamId: null, homeScore: null, awayScore: null, winnerId: null },
  ];
  return { active: true, userTeamId, matches, championId: null };
}

export default function App() {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const viewportRef = useRef<MatchViewportController | null>(null);
  const wsRef = useRef<WebSocket | null>(null);

  const [screen, setScreen] = useState<'title' | 'playing'>('title');
  const [activeModal, setActiveModal] = useState<
    null | 'setup' | 'squad' | 'tournament' | 'online'
  >(null);

  const [settings, setSettings] = useState<MatchSettings>(DEFAULT_SETTINGS);
  const [customTeams, setCustomTeams] = useState<Record<string, TeamProfile>>(loadSavedSquads);
  const [squadTeamId, setSquadTeamId] = useState('usha-united');
  const [tournament, setTournament] = useState<TournamentState>(loadSavedTournament);
  const [activeCupMatchId, setActiveCupMatchId] = useState<string | null>(null);

  const [hud, setHud] = useState<MatchHudSnapshot | null>(null);
  const [paused, setPaused] = useState(false);
  const [muted, setMuted] = useState(false);
  const [touchMode, setTouchMode] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.matchMedia('(pointer: coarse)').matches : false,
  );

  // Online Multiplayer State
  const [wsConnected, setWsConnected] = useState(false);
  const [onlineRoom, setOnlineRoom] = useState<OnlineRoomState | null>(null);
  const [onlineSide, setOnlineSide] = useState<'home' | 'away' | null>(null);
  const [onlineError, setOnlineError] = useState<string | null>(null);
  const [isOnlineMatch, setIsOnlineMatch] = useState(false);

  const customTeamsRef = useRef(customTeams);
  customTeamsRef.current = customTeams;
  const settingsRef = useRef(settings);
  settingsRef.current = settings;
  const screenRef = useRef(screen);
  screenRef.current = screen;
  const activeModalRef = useRef(activeModal);
  activeModalRef.current = activeModal;
  const pausedRef = useRef(paused);
  pausedRef.current = paused;
  const onlineSideRef = useRef(onlineSide);
  onlineSideRef.current = onlineSide;

  const sendWs = useCallback((payload: unknown) => {
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify(payload));
    }
  }, []);

  // Initialize Three.js Viewport once in isolated ref container
  useEffect(() => {
    const container = canvasMountRef.current;
    if (!container) return;

    const controller = new MatchViewportController(container, {
      onHudUpdate: (nextHud) => setHud(nextHud),
      onRemoteSnapshotEmit: (snap: RemoteMatchSnapshot) => {
        sendWs({ type: 'match_snapshot', snapshot: snap });
      },
      onGuestInputEmit: (input: ControlInput) => {
        sendWs({ type: 'match_input', input });
      },
    });

    viewportRef.current = controller;
    controller.loadMatch(DEFAULT_SETTINGS, 'title-demo', customTeamsRef.current);

    return () => {
      controller.dispose();
      viewportRef.current = null;
    };
  }, [sendWs]);

  // Real WebSocket Connection for Online Multiplayer
  useEffect(() => {
    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsUrl = `${proto}//${window.location.host}/ws`;
    let socket: WebSocket | null = null;
    let reconnectTimer = 0;
    let disposed = false;

    const connect = () => {
      if (disposed) return;
      socket = new WebSocket(wsUrl);
      wsRef.current = socket;

      socket.onopen = () => {
        setWsConnected(true);
        setOnlineError(null);
      };

      socket.onmessage = (ev) => {
        let msg: Record<string, unknown>;
        try {
          msg = JSON.parse(ev.data as string) as Record<string, unknown>;
        } catch {
          return;
        }
        const type = String(msg.type || '');
        if (type === 'room_joined') {
          const side = msg.side as 'home' | 'away';
          onlineSideRef.current = side;
          setOnlineSide(side);
          setOnlineRoom(msg.room as OnlineRoomState);
          setOnlineError(null);
        } else if (type === 'room_state') {
          setOnlineRoom(msg.room as OnlineRoomState);
        } else if (type === 'side_assigned') {
          const side = msg.side as 'home' | 'away';
          onlineSideRef.current = side;
          setOnlineSide(side);
        } else if (type === 'room_error') {
          setOnlineError(String(msg.message || 'Room error'));
        } else if (type === 'opponent_left') {
          setOnlineError(String(msg.message || 'Opponent left the match.'));
          if (screenRef.current === 'playing') {
            setPaused(true);
            viewportRef.current?.setPaused(true);
          }
        } else if (type === 'match_started') {
          const room = msg.room as OnlineRoomState;
          setOnlineRoom(room);
          if (room.home && room.away) {
            const onlineSettings: MatchSettings = {
              homeTeamId: room.home.teamId,
              awayTeamId: room.away.teamId,
              homeFormation: room.home.formation,
              awayFormation: room.away.formation,
              durationMinutes: (room.settings.durationMinutes as MatchSettings['durationMinutes']) || 4,
              difficulty: (room.settings.difficulty as DifficultyLevel) || 'professional',
              weather: (room.settings.weather as WeatherType) || 'clear-night',
              cameraMode: settingsRef.current.cameraMode,
              stadium: (room.settings.stadium as StadiumId) || 'usha-arena',
            };
            const roleToUse: ViewportRole =
              onlineSideRef.current === 'away' ? 'online-guest' : 'online-host';

            setSettings(onlineSettings);
            setActiveModal(null);
            setIsOnlineMatch(true);
            setScreen('playing');
            setPaused(false);
            soundEngine.unlock();
            viewportRef.current?.loadMatch(
              onlineSettings,
              roleToUse,
              customTeamsRef.current,
            );
          }
        } else if (type === 'remote_input') {
          viewportRef.current?.receiveRemoteGuestInput(msg.input as ControlInput);
        } else if (type === 'remote_snapshot') {
          viewportRef.current?.receiveRemoteSnapshot(msg.snapshot as RemoteMatchSnapshot);
        }
      };

      socket.onclose = () => {
        setWsConnected(false);
        if (!disposed) {
          reconnectTimer = window.setTimeout(connect, 2500);
        }
      };
    };

    connect();
    return () => {
      disposed = true;
      window.clearTimeout(reconnectTimer);
      socket?.close();
    };
  }, []);

  // Persist custom squads & tournament state
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_SQUADS_KEY, JSON.stringify(customTeams));
    } catch {
      // ignore
    }
  }, [customTeams]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_CUP_KEY, JSON.stringify(tournament));
    } catch {
      // ignore
    }
  }, [tournament]);

  const startLocalMatch = useCallback(
    (matchCfg: MatchSettings, cupMatchId: string | null = null) => {
      soundEngine.unlock();
      setSettings(matchCfg);
      setActiveCupMatchId(cupMatchId);
      setIsOnlineMatch(false);
      setActiveModal(null);
      setPaused(false);
      setScreen('playing');
      viewportRef.current?.loadMatch(matchCfg, 'local', customTeamsRef.current);
    },
    [],
  );

  // Global keyboard shortcuts (Enter/Space on Title, V camera, Esc pause)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (screenRef.current === 'title' && activeModalRef.current === null) {
        if (e.code === 'Enter' || e.code === 'Space') {
          e.preventDefault();
          startLocalMatch(settingsRef.current);
        }
        return;
      }

      if (screenRef.current === 'playing') {
        if (e.code === 'Escape' || e.code === 'KeyP') {
          e.preventDefault();
          const next = !pausedRef.current;
          setPaused(next);
          viewportRef.current?.setPaused(next);
        } else if (e.code === 'KeyV') {
          const order: CameraMode[] = ['broadcast', 'dynamic', 'pro-vertical'];
          const nextCam = order[(order.indexOf(settingsRef.current.cameraMode) + 1) % order.length];
          setSettings((prev) => ({ ...prev, cameraMode: nextCam }));
          viewportRef.current?.setCameraMode(nextCam);
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [startLocalMatch]);

  const resolveTournamentAfterMatch = (finalHud: MatchHudSnapshot) => {
    if (!activeCupMatchId) return;
    setTournament((prev) => {
      const nextMatches = prev.matches.map((m) => ({ ...m }));
      const played = nextMatches.find((m) => m.id === activeCupMatchId);
      if (!played || !played.homeTeamId || !played.awayTeamId) return prev;

      let hs = finalHud.scoreHome;
      let as = finalHud.scoreAway;
      if (hs === as) {
        // Penalty shootout tie-breaker in knockout cup
        if (Math.random() > 0.45) hs += 1;
        else as += 1;
      }
      played.homeScore = hs;
      played.awayScore = as;
      played.winnerId = hs > as ? played.homeTeamId : played.awayTeamId;

      // Simulate remaining matches in the same round
      nextMatches
        .filter((m) => m.round === played.round && m.winnerId === null && m.homeTeamId && m.awayTeamId)
        .forEach((m) => {
          const hTeam = getTeamById(m.homeTeamId!);
          const aTeam = getTeamById(m.awayTeamId!);
          let s1 = Math.floor(Math.random() * 3) + (hTeam.rating >= aTeam.rating ? 1 : 0);
          let s2 = Math.floor(Math.random() * 3);
          if (s1 === s2) s1 += 1;
          m.homeScore = s1;
          m.awayScore = s2;
          m.winnerId = s1 > s2 ? m.homeTeamId : m.awayTeamId;
        });

      // Populate next round slots
      const qf = nextMatches.filter((m) => m.round === 'QF');
      const sf = nextMatches.filter((m) => m.round === 'SF');
      const fin = nextMatches.find((m) => m.round === 'FINAL');
      if (qf[0]?.winnerId && qf[1]?.winnerId && sf[0]) {
        sf[0].homeTeamId = qf[0].winnerId;
        sf[0].awayTeamId = qf[1].winnerId;
      }
      if (qf[2]?.winnerId && qf[3]?.winnerId && sf[1]) {
        sf[1].homeTeamId = qf[2].winnerId;
        sf[1].awayTeamId = qf[3].winnerId;
      }
      if (sf[0]?.winnerId && sf[1]?.winnerId && fin) {
        fin.homeTeamId = sf[0].winnerId;
        fin.awayTeamId = sf[1].winnerId;
      }

      return {
        ...prev,
        matches: nextMatches,
        championId: fin?.winnerId ?? prev.championId,
      };
    });
  };

  const handleExitMatch = (finalHud: MatchHudSnapshot) => {
    if (finalHud.phase === 'fulltime' && activeCupMatchId) {
      resolveTournamentAfterMatch(finalHud);
    }
    if (isOnlineMatch) {
      sendWs({ type: 'leave_room' });
      setOnlineRoom(null);
      setOnlineSide(null);
      setIsOnlineMatch(false);
    }
    setPaused(false);
    setScreen('title');
    if (activeCupMatchId) {
      setActiveCupMatchId(null);
      setActiveModal('tournament');
    }
    viewportRef.current?.loadMatch(settings, 'title-demo', customTeamsRef.current);
  };

  const homeTeam = customTeams[settings.homeTeamId] ?? getTeamById(settings.homeTeamId);
  const awayTeam = customTeams[settings.awayTeamId] ?? getTeamById(settings.awayTeamId);

  return (
    <div className="relative w-full h-full overflow-hidden bg-[#060609]">
      {/* Isolated 3D WebGL Canvas Mount */}
      <div ref={canvasMountRef} className="fixed inset-0 z-0" />

      {/* Title Screen Shell */}
      {screen === 'title' && (
        <div className="fixed inset-0 z-10 flex flex-col justify-between pointer-events-none">
          {/* Calm left-to-right gradient scrim leaving right stadium view visible */}
          <div className="absolute inset-0 bg-gradient-to-r from-[#060609]/92 via-[#090612]/68 to-transparent pointer-events-none" />

          {/* Top-right Audio Toggle */}
          <div className="relative z-10 flex items-center justify-between px-6 sm:px-10 pt-6">
            <div className="text-xs font-medium tracking-[0.18em] text-purple-300/80 uppercase">
              3D Stadium Simulation · Cross-Platform
            </div>
            <button
              type="button"
              onClick={() => {
                soundEngine.unlock();
                const next = !muted;
                setMuted(next);
                soundEngine.setMuted(next);
              }}
              className="pointer-events-auto h-10 px-3.5 bg-[#0e0b18]/90 border border-purple-500/35 rounded-lg text-xs font-medium text-slate-200 hover:text-white flex items-center gap-2 cursor-pointer"
            >
              {muted ? <VolumeX className="w-4 h-4 text-rose-400" /> : <Volume2 className="w-4 h-4 text-purple-400" />}
              <span>{muted ? 'Muted' : 'Sound On'}</span>
            </button>
          </div>

          {/* Main Left-Aligned Hero Title Lockup */}
          <div className="relative z-10 px-6 sm:px-12 max-w-2xl pointer-events-auto">
            <UshaLogo size="xl" />

            <h1 className="font-display font-extrabold text-4xl sm:text-6xl text-white tracking-tight mt-6 leading-[0.98] text-balance">
              BUILT FOR PURE FOOTBALL INTENSITY.
            </h1>
            <p className="text-sm sm:text-base text-slate-300 mt-3 max-w-xl leading-relaxed">
              Command original USHA icons and global football superstars under floodlit stadiums with realistic passing, clinical shooting, intelligent goalkeepers, dynamic cameras, and live online multiplayer.
            </p>

            {/* Primary CTA + Secondary Modes */}
            <div className="mt-7 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => startLocalMatch(settings)}
                className="px-7 py-3.5 bg-purple-600 hover:bg-purple-500 text-white font-semibold rounded-xl shadow-[0_8px_28px_rgba(124,58,237,0.45)] flex items-center gap-2.5 text-base transition-colors cursor-pointer"
              >
                <Play className="w-5 h-5 fill-current" />
                Kick Off Match
              </button>

              <button
                type="button"
                onClick={() => {
                  soundEngine.unlock();
                  soundEngine.playUiClick();
                  setActiveModal('setup');
                }}
                className="px-5 py-3.5 bg-[#120e1e]/95 hover:bg-[#1b152d] border border-purple-500/40 text-white font-medium rounded-xl flex items-center gap-2 text-sm transition-colors cursor-pointer"
              >
                <SlidersHorizontal className="w-4 h-4 text-purple-400" />
                Match Setup
              </button>
            </div>

            {/* Mode Cards Strip */}
            <div className="mt-5 grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <button
                type="button"
                onClick={() => {
                  soundEngine.unlock();
                  soundEngine.playUiClick();
                  setActiveModal('squad');
                }}
                className="p-3.5 rounded-xl bg-[#0e0b18]/90 hover:bg-[#171228] border border-white/10 hover:border-purple-500/50 text-left transition-colors cursor-pointer"
              >
                <Users className="w-4 h-4 text-purple-400 mb-1.5" />
                <div className="font-semibold text-sm text-white">Squad Builder</div>
                <div className="text-xs text-slate-400 mt-0.5">Tactics &amp; Star Transfers</div>
              </button>

              <button
                type="button"
                onClick={() => {
                  soundEngine.unlock();
                  soundEngine.playUiClick();
                  setActiveModal('tournament');
                }}
                className="p-3.5 rounded-xl bg-[#0e0b18]/90 hover:bg-[#171228] border border-white/10 hover:border-purple-500/50 text-left transition-colors cursor-pointer"
              >
                <Trophy className="w-4 h-4 text-purple-400 mb-1.5" />
                <div className="font-semibold text-sm text-white">Champions Cup</div>
                <div className="text-xs text-slate-400 mt-0.5">8-Club Knockout Bracket</div>
              </button>

              <button
                type="button"
                onClick={() => {
                  soundEngine.unlock();
                  soundEngine.playUiClick();
                  setActiveModal('online');
                }}
                className="p-3.5 rounded-xl bg-[#0e0b18]/90 hover:bg-[#171228] border border-white/10 hover:border-purple-500/50 text-left transition-colors cursor-pointer"
              >
                <Globe className="w-4 h-4 text-purple-400 mb-1.5" />
                <div className="font-semibold text-sm text-white">Online Arena</div>
                <div className="text-xs text-slate-400 mt-0.5">
                  {wsConnected ? 'Live 1v1 Matchmaking' : 'Connecting...'}
                </div>
              </button>
            </div>
          </div>

          {/* Single Flat Control-Hint Line */}
          <div className="relative z-10 px-6 sm:px-12 pb-6 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-400">
            <div>
              WASD Move · Shift Sprint · J Pass · K Through · L Shoot / Slide · U Loft / Tackle · C Skill · V Camera · Esc Pause
            </div>
            <div className="font-mono-num text-purple-300/90">
              {homeTeam.shortCode} vs {awayTeam.shortCode} · {settings.durationMinutes}m · {settings.weather}
            </div>
          </div>
        </div>
      )}

      {/* Active Match HUD */}
      {screen === 'playing' && hud && (
        <MatchHud
          hud={hud}
          homeTeam={homeTeam}
          awayTeam={awayTeam}
          paused={paused}
          muted={muted}
          isOnline={isOnlineMatch}
          onlineSide={onlineSide ?? undefined}
          touchMode={touchMode}
          onToggleTouchMode={() => setTouchMode((v) => !v)}
          onToggleMute={() => {
            const next = !muted;
            setMuted(next);
            soundEngine.setMuted(next);
          }}
          onCycleCamera={(mode) => {
            setSettings((prev) => ({ ...prev, cameraMode: mode }));
            viewportRef.current?.setCameraMode(mode);
          }}
          onTogglePause={() => {
            const next = !paused;
            setPaused(next);
            viewportRef.current?.setPaused(next);
          }}
          onRestart={() => startLocalMatch(settings, activeCupMatchId)}
          onExitMatch={handleExitMatch}
          onTouchMove={(x, z) => viewportRef.current?.setTouchMove(x, z)}
          onTouchAction={(act) => viewportRef.current?.triggerTouchAction(act)}
          onTouchSprint={(s) => viewportRef.current?.setTouchSprint(s)}
        />
      )}

      {/* Modals */}
      {activeModal === 'setup' && (
        <MatchSetupModal
          settings={settings}
          customTeams={customTeams}
          onChange={setSettings}
          onStartMatch={() => startLocalMatch(settings)}
          onClose={() => setActiveModal(null)}
        />
      )}

      {activeModal === 'squad' && (
        <SquadBuilderModal
          customTeams={customTeams}
          selectedTeamId={squadTeamId}
          onSelectTeamId={setSquadTeamId}
          onSaveTeam={(updated) =>
            setCustomTeams((prev) => ({ ...prev, [updated.id]: updated }))
          }
          onResetTeam={(teamId) =>
            setCustomTeams((prev) => {
              const copy = { ...prev };
              delete copy[teamId];
              return copy;
            })
          }
          onClose={() => setActiveModal(null)}
        />
      )}

      {activeModal === 'tournament' && (
        <TournamentModal
          tournament={tournament}
          onStartNewTournament={(userTeamId) =>
            setTournament(createInitialTournament(userTeamId))
          }
          onPlayMatch={(match) => {
            if (!match.homeTeamId || !match.awayTeamId) return;
            const userIsHome = match.homeTeamId === tournament.userTeamId;
            const hId = userIsHome ? match.homeTeamId : match.awayTeamId;
            const aId = userIsHome ? match.awayTeamId : match.homeTeamId;
            const hTeam = customTeams[hId] ?? getTeamById(hId);
            const aTeam = customTeams[aId] ?? getTeamById(aId);
            startLocalMatch(
              {
                ...settings,
                homeTeamId: hId,
                awayTeamId: aId,
                homeFormation: hTeam.formation,
                awayFormation: aTeam.formation,
              },
              match.id,
            );
          }}
          onResetTournament={() =>
            setTournament({
              active: false,
              userTeamId: tournament.userTeamId,
              matches: [],
              championId: null,
            })
          }
          onClose={() => setActiveModal(null)}
        />
      )}

      {activeModal === 'online' && (
        <OnlineLobbyModal
          connected={wsConnected}
          room={onlineRoom}
          mySide={onlineSide}
          errorMsg={onlineError}
          defaultTeamId={settings.homeTeamId}
          defaultFormation={settings.homeFormation}
          onQuickMatch={(playerName, teamId, formation) =>
            sendWs({
              type: 'quick_match',
              playerName,
              teamId,
              formation,
              settings: {
                durationMinutes: settings.durationMinutes,
                weather: settings.weather,
                stadium: settings.stadium,
                difficulty: settings.difficulty,
              },
            })
          }
          onCreateRoom={(playerName, teamId, formation, isPublic) =>
            sendWs({
              type: 'create_room',
              playerName,
              teamId,
              formation,
              isPublic,
              settings: {
                durationMinutes: settings.durationMinutes,
                weather: settings.weather,
                stadium: settings.stadium,
                difficulty: settings.difficulty,
              },
            })
          }
          onJoinRoom={(code, playerName, teamId, formation) =>
            sendWs({ type: 'join_room', code, playerName, teamId, formation })
          }
          onUpdateLobby={(patch) => sendWs({ type: 'update_lobby', ...patch })}
          onStartOnlineMatch={() => sendWs({ type: 'start_match' })}
          onLeaveRoom={() => {
            sendWs({ type: 'leave_room' });
            setOnlineRoom(null);
            setOnlineSide(null);
          }}
          onClose={() => setActiveModal(null)}
        />
      )}
    </div>
  );
}
