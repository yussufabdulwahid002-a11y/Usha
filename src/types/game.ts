export type FormationId = '4-3-3' | '4-2-3-1' | '4-4-2' | '3-5-2';

export type WeatherType = 'clear-night' | 'sunset-dusk' | 'rainy-night' | 'snowfall';

export type DifficultyLevel =
  | 'amateur'
  | 'regular'
  | 'professional'
  | 'top-player'
  | 'superstar';

export type CameraMode = 'broadcast' | 'dynamic' | 'pro-vertical';

export type StadiumId = 'usha-arena' | 'vanguard-dome' | 'metro-night-park';

export type PlayerRole = 'GK' | 'DEF' | 'MID' | 'FWD';

export interface PlayerProfile {
  id: string;
  name: string;
  shortName: string;
  number: number;
  position: string;
  role: PlayerRole;
  ovr: number;
  pac: number;
  sho: number;
  pas: number;
  dri: number;
  def: number;
  phy: number;
  skinTone: string;
  hairColor: string;
  hairStyle: 'short' | 'fade' | 'curly' | 'long' | 'bald';
  bootColor: string;
  isUshaOriginal?: boolean;
  preferredFoot: 'R' | 'L';
}

export interface TeamProfile {
  id: string;
  name: string;
  shortCode: string;
  tagline: string;
  primaryColor: string;
  secondaryColor: string;
  accentColor: string;
  gkColor: string;
  rating: number;
  formation: FormationId;
  players: PlayerProfile[]; // 11 starters + subs
}

export interface MatchSettings {
  homeTeamId: string;
  awayTeamId: string;
  homeFormation: FormationId;
  awayFormation: FormationId;
  durationMinutes: 2 | 4 | 6 | 10 | 15;
  difficulty: DifficultyLevel;
  weather: WeatherType;
  cameraMode: CameraMode;
  stadium: StadiumId;
}

export type MatchPhase =
  | 'kickoff'
  | 'live'
  | 'goal'
  | 'set-piece'
  | 'halftime'
  | 'fulltime';

export type PlayerAnimState =
  | 'idle'
  | 'run'
  | 'sprint'
  | 'kick'
  | 'tackle'
  | 'gk-ready'
  | 'gk-dive-left'
  | 'gk-dive-right'
  | 'celebrate';

export interface MatchStats {
  homeGoals: number;
  awayGoals: number;
  homeShots: number;
  awayShots: number;
  homeShotsOnTarget: number;
  awayShotsOnTarget: number;
  homePossessionSeconds: number;
  awayPossessionSeconds: number;
  homePasses: number;
  awayPasses: number;
  homeTackles: number;
  awayTackles: number;
}

export interface MatchHudSnapshot {
  phase: MatchPhase;
  half: 1 | 2;
  matchMinute: number;
  stoppageMinute: number;
  scoreHome: number;
  scoreAway: number;
  activeHomeName: string;
  activeHomeNumber: number;
  activeHomeStamina: number;
  activeAwayName: string;
  activeAwayNumber: number;
  activeAwayStamina: number;
  shotPower: number; // 0..1 while charging
  bannerText: string | null;
  bannerSubtext: string | null;
  scorerText: string | null;
  stats: MatchStats;
  cameraMode: CameraMode;
  setPieceLabel: string | null;
}

export interface ControlInput {
  moveX: number;
  moveZ: number;
  sprint: boolean;
  passPressed: boolean;
  throughPressed: boolean;
  shootHeld: boolean;
  shootReleased: boolean;
  shootCharge: number;
  loftPressed: boolean;
  skillPressed: boolean;
  switchPressed: boolean;
}

export interface OnlinePlayerSummary {
  id: string;
  name: string;
  side: 'home' | 'away';
  teamId: string;
  formation: FormationId;
  ready: boolean;
}

export interface OnlineRoomState {
  code: string;
  isPublic: boolean;
  status: 'waiting' | 'playing';
  settings: {
    durationMinutes: number;
    weather: WeatherType;
    stadium: StadiumId;
    difficulty: DifficultyLevel;
  };
  home: OnlinePlayerSummary | null;
  away: OnlinePlayerSummary | null;
}

export interface RemoteMatchSnapshot {
  t: number;
  phase: MatchPhase;
  half: 1 | 2;
  clockSec: number;
  sh: number;
  sa: number;
  bx: number;
  by: number;
  bz: number;
  bvx: number;
  bvy: number;
  bvz: number;
  ah: number;
  aa: number;
  charge: number;
  banner: string | null;
  bannerSub: string | null;
  scorer: string | null;
  cue?: 'kick' | 'shoot' | 'whistle' | 'goal' | 'post' | 'save';
  players: Array<{
    x: number;
    z: number;
    ry: number;
    sp: number;
    st: number;
    an: PlayerAnimState;
  }>;
  stats: MatchStats;
}

export interface TournamentMatch {
  id: string;
  round: 'QF' | 'SF' | 'FINAL';
  homeTeamId: string | null;
  awayTeamId: string | null;
  homeScore: number | null;
  awayScore: number | null;
  winnerId: string | null;
}

export interface TournamentState {
  active: boolean;
  userTeamId: string;
  matches: TournamentMatch[];
  championId: string | null;
}
