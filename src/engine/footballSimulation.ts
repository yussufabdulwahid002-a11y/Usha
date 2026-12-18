import { FORMATIONS, getTeamById } from '../data/teamsAndPlayers';
import type {
  CameraMode,
  ControlInput,
  DifficultyLevel,
  MatchHudSnapshot,
  MatchPhase,
  MatchSettings,
  MatchStats,
  PlayerAnimState,
  PlayerProfile,
  RemoteMatchSnapshot,
  TeamProfile,
} from '../types/game';
import { GOAL_HALF_W, GOAL_HEIGHT, HALF_L, HALF_W } from './textures';

export interface SimPlayer {
  index: number; // 0..10 home, 11..21 away
  team: 'home' | 'away';
  profile: PlayerProfile;
  anchorX: number;
  anchorZ: number;
  x: number;
  z: number;
  vx: number;
  vz: number;
  rotY: number;
  speed: number;
  stamina: number;
  anim: PlayerAnimState;
  actionTimer: number;
  stunTimer: number;
  hasBall: boolean;
}

export interface SimBall {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  spinY: number;
  ownerIndex: number | null;
  lastTouchTeam: 'home' | 'away';
  lastTouchPlayerIndex: number | null;
  pickupLockTimer: number;
}

export interface SimEvents {
  cue?: 'kick' | 'shoot' | 'whistle' | 'goal' | 'post' | 'save';
  power?: number;
  shake?: number;
  goalNetSide?: 'left' | 'right';
}

const DIFFICULTY_PARAMS: Record<
  DifficultyLevel,
  { aiSpeed: number; aiSkill: number; gkReaction: number; pressDist: number }
> = {
  amateur: { aiSpeed: 0.78, aiSkill: 0.52, gkReaction: 0.55, pressDist: 9 },
  regular: { aiSpeed: 0.87, aiSkill: 0.68, gkReaction: 0.7, pressDist: 12 },
  professional: { aiSpeed: 0.94, aiSkill: 0.8, gkReaction: 0.82, pressDist: 15 },
  'top-player': { aiSpeed: 1.0, aiSkill: 0.9, gkReaction: 0.9, pressDist: 18 },
  superstar: { aiSpeed: 1.06, aiSkill: 0.97, gkReaction: 0.96, pressDist: 22 },
};

export class FootballSimulation {
  public homeTeam: TeamProfile;
  public awayTeam: TeamProfile;
  public settings: MatchSettings;
  public players: SimPlayer[] = [];
  public ball: SimBall;

  public phase: MatchPhase = 'kickoff';
  public half: 1 | 2 = 1;
  public clockSec = 0; // real elapsed match seconds
  public phaseTimer = 1.2;
  public activeHomeIndex = 9;
  public activeAwayIndex = 20;
  public crowdExcitement = 0;

  public stats: MatchStats = {
    homeGoals: 0,
    awayGoals: 0,
    homeShots: 0,
    awayShots: 0,
    homeShotsOnTarget: 0,
    awayShotsOnTarget: 0,
    homePossessionSeconds: 0,
    awayPossessionSeconds: 0,
    homePasses: 0,
    awayPasses: 0,
    homeTackles: 0,
    awayTackles: 0,
  };

  public bannerText: string | null = 'KICK OFF';
  public bannerSubtext: string | null = null;
  public scorerText: string | null = null;
  public setPieceLabel: string | null = null;

  private aiDecisionTimer = 0;
  private homeShootCharge = 0;
  private awayShootCharge = 0;
  private pendingRestartPos: { x: number; z: number; team: 'home' | 'away'; label: string } | null = null;

  constructor(
    settings: MatchSettings,
    customTeams?: Record<string, TeamProfile>,
  ) {
    this.settings = settings;
    this.homeTeam = customTeams?.[settings.homeTeamId] ?? getTeamById(settings.homeTeamId);
    this.awayTeam = customTeams?.[settings.awayTeamId] ?? getTeamById(settings.awayTeamId);

    this.ball = {
      x: 0,
      y: 0.11,
      z: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      spinY: 0,
      ownerIndex: null,
      lastTouchTeam: 'home',
      lastTouchPlayerIndex: null,
      pickupLockTimer: 0,
    };

    this.initPlayers();
    this.resetPositionsForKickoff('home');
  }

  private initPlayers() {
    this.players = [];
    const homeSlots = FORMATIONS[this.settings.homeFormation] ?? FORMATIONS['4-3-3'];
    const awaySlots = FORMATIONS[this.settings.awayFormation] ?? FORMATIONS['4-3-3'];

    for (let i = 0; i < 11; i++) {
      const slot = homeSlots[i];
      const profile = this.homeTeam.players[i] ?? this.homeTeam.players[0];
      const ax = slot.nx * (HALF_L - 4);
      const az = slot.nz * (HALF_W - 4);
      this.players.push({
        index: i,
        team: 'home',
        profile,
        anchorX: ax,
        anchorZ: az,
        x: ax,
        z: az,
        vx: 0,
        vz: 0,
        rotY: Math.PI / 2,
        speed: 0,
        stamina: 100,
        anim: profile.role === 'GK' ? 'gk-ready' : 'idle',
        actionTimer: 0,
        stunTimer: 0,
        hasBall: false,
      });
    }

    for (let i = 0; i < 11; i++) {
      const slot = awaySlots[i];
      const profile = this.awayTeam.players[i] ?? this.awayTeam.players[0];
      const ax = -slot.nx * (HALF_L - 4);
      const az = -slot.nz * (HALF_W - 4);
      this.players.push({
        index: 11 + i,
        team: 'away',
        profile,
        anchorX: ax,
        anchorZ: az,
        x: ax,
        z: az,
        vx: 0,
        vz: 0,
        rotY: -Math.PI / 2,
        speed: 0,
        stamina: 100,
        anim: profile.role === 'GK' ? 'gk-ready' : 'idle',
        actionTimer: 0,
        stunTimer: 0,
        hasBall: false,
      });
    }
  }

  public resetPositionsForKickoff(kickoffTeam: 'home' | 'away') {
    this.ball.x = 0;
    this.ball.y = 0.11;
    this.ball.z = 0;
    this.ball.vx = 0;
    this.ball.vy = 0;
    this.ball.vz = 0;
    this.ball.spinY = 0;
    this.ball.ownerIndex = null;
    this.ball.pickupLockTimer = 0.25;

    for (const p of this.players) {
      // Keep players in their own half at kickoff
      const startX = p.team === 'home' ? Math.min(-1.5, p.anchorX * 0.72) : Math.max(1.5, p.anchorX * 0.72);
      p.x = startX;
      p.z = p.anchorZ * 0.85;
      p.vx = 0;
      p.vz = 0;
      p.speed = 0;
      p.hasBall = false;
      p.actionTimer = 0;
      p.stunTimer = 0;
      p.rotY = p.team === 'home' ? Math.PI / 2 : -Math.PI / 2;
      p.anim = p.profile.role === 'GK' ? 'gk-ready' : 'idle';
    }

    // Place striker at center spot for kickoff team
    const kicker = kickoffTeam === 'home' ? this.players[9] : this.players[20];
    kicker.x = kickoffTeam === 'home' ? -0.65 : 0.65;
    kicker.z = 0;
    this.activeHomeIndex = 9;
    this.activeAwayIndex = 20;
    this.phase = 'kickoff';
    this.phaseTimer = 1.15;
    this.bannerText = this.half === 1 ? 'KICK OFF' : 'SECOND HALF';
    this.bannerSubtext = `${this.homeTeam.shortCode} vs ${this.awayTeam.shortCode}`;
    this.scorerText = null;
    this.setPieceLabel = null;
  }

  public step(
    dt: number,
    homeInput: ControlInput,
    awayInput: ControlInput | null, // null = AI controls away team
  ): SimEvents {
    const events: SimEvents = {};
    this.crowdExcitement = Math.max(0, this.crowdExcitement - dt * 0.38);

    const totalDurationSec = this.settings.durationMinutes * 60;
    const halfDurationSec = totalDurationSec / 2;

    if (this.phase === 'fulltime') {
      return events;
    }

    if (this.phase === 'halftime') {
      this.phaseTimer -= dt;
      if (this.phaseTimer <= 0) {
        this.half = 2;
        this.resetPositionsForKickoff('away');
        events.cue = 'whistle';
      }
      return events;
    }

    if (this.phase === 'goal') {
      this.phaseTimer -= dt;
      this.updateBallPhysics(dt, events);
      for (const p of this.players) {
        if (p.anim === 'celebrate') {
          p.x += Math.sin(p.rotY) * 2.2 * dt;
          p.z += Math.cos(p.rotY) * 2.2 * dt;
        }
      }
      if (this.phaseTimer <= 0) {
        const concededBy = this.ball.x > 0 ? 'away' : 'home';
        this.resetPositionsForKickoff(concededBy);
        events.cue = 'whistle';
      }
      return events;
    }

    if (this.phase === 'kickoff') {
      this.phaseTimer -= dt;
      if (this.phaseTimer <= 0) {
        this.phase = 'live';
        this.bannerText = null;
        this.bannerSubtext = null;
        events.cue = 'whistle';
      }
      return events;
    }

    if (this.phase === 'set-piece' && this.pendingRestartPos) {
      this.phaseTimer -= dt;
      if (this.phaseTimer <= 0) {
        const r = this.pendingRestartPos;
        this.ball.x = r.x;
        this.ball.z = r.z;
        this.ball.y = 0.11;
        this.ball.vx = 0;
        this.ball.vy = 0;
        this.ball.vz = 0;
        this.ball.ownerIndex = null;
        this.ball.pickupLockTimer = 0.12;

        // Move nearest player of restart team to take it
        const taker = this.findNearestTeammateToPoint(r.team, r.x, r.z, false);
        taker.x = r.x + (r.team === 'home' ? -0.55 : 0.55);
        taker.z = r.z;
        taker.rotY = Math.atan2(-r.x, -r.z);
        if (r.team === 'home') this.activeHomeIndex = taker.index;
        else this.activeAwayIndex = taker.index;

        this.phase = 'live';
        this.setPieceLabel = null;
        this.pendingRestartPos = null;
        events.cue = 'whistle';
      }
      return events;
    }

    // LIVE MATCH CLOCK
    this.clockSec += dt;
    if (this.half === 1 && this.clockSec >= halfDurationSec) {
      this.phase = 'halftime';
      this.phaseTimer = 2.6;
      this.bannerText = 'HALF TIME';
      this.bannerSubtext = `${this.homeTeam.shortCode} ${this.stats.homeGoals} - ${this.stats.awayGoals} ${this.awayTeam.shortCode}`;
      events.cue = 'whistle';
      return events;
    }
    if (this.half === 2 && this.clockSec >= totalDurationSec) {
      this.phase = 'fulltime';
      this.bannerText = 'FULL TIME';
      this.bannerSubtext = `${this.homeTeam.shortCode} ${this.stats.homeGoals} - ${this.stats.awayGoals} ${this.awayTeam.shortCode}`;
      events.cue = 'whistle';
      return events;
    }

    // Possession time accounting
    if (this.ball.ownerIndex !== null) {
      const owner = this.players[this.ball.ownerIndex];
      if (owner.team === 'home') this.stats.homePossessionSeconds += dt;
      else this.stats.awayPossessionSeconds += dt;
    }

    // Handle player switching & shot charging
    this.handleUserMetaActions('home', homeInput);
    if (awayInput) {
      this.handleUserMetaActions('away', awayInput);
    }

    // Update AI decisions periodically
    this.aiDecisionTimer -= dt;
    const shouldRunAiPassShoot = this.aiDecisionTimer <= 0;
    if (shouldRunAiPassShoot) {
      this.aiDecisionTimer = 0.22;
    }

    // Update all 22 players
    for (const p of this.players) {
      if (p.actionTimer > 0) p.actionTimer = Math.max(0, p.actionTimer - dt);
      if (p.stunTimer > 0) p.stunTimer = Math.max(0, p.stunTimer - dt);

      const isHomeControlled = p.index === this.activeHomeIndex;
      const isAwayControlled = awayInput !== null && p.index === this.activeAwayIndex;

      if (isHomeControlled) {
        this.updateHumanPlayer(p, homeInput, dt, events);
      } else if (isAwayControlled && awayInput) {
        this.updateHumanPlayer(p, awayInput, dt, events);
      } else if (p.profile.role === 'GK') {
        this.updateGoalkeeper(p, dt, events);
      } else {
        this.updateOutfieldAi(p, dt, shouldRunAiPassShoot, events);
      }
    }

    // Ball physics & ownership checks
    this.updateBallPhysics(dt, events);
    this.resolvePlayerBallPickup(events);
    this.resolvePlayerCollisions();

    // Auto-switch active player toward ball when team doesn't have possession
    this.autoSwitchWhenOffBall('home');
    if (awayInput) {
      this.autoSwitchWhenOffBall('away');
    }

    return events;
  }

  private handleUserMetaActions(team: 'home' | 'away', input: ControlInput) {
    if (input.switchPressed) {
      const owner = this.ball.ownerIndex !== null ? this.players[this.ball.ownerIndex] : null;
      if (!owner || owner.team !== team) {
        const currentIdx = team === 'home' ? this.activeHomeIndex : this.activeAwayIndex;
        const candidate = this.findNearestTeammateToPoint(
          team,
          this.ball.x,
          this.ball.z,
          true,
          currentIdx,
        );
        if (team === 'home') this.activeHomeIndex = candidate.index;
        else this.activeAwayIndex = candidate.index;
      }
    }
  }

  private autoSwitchWhenOffBall(team: 'home' | 'away') {
    const owner = this.ball.ownerIndex !== null ? this.players[this.ball.ownerIndex] : null;
    if (owner && owner.team === team) {
      if (team === 'home') this.activeHomeIndex = owner.index;
      else this.activeAwayIndex = owner.index;
      return;
    }

    const activeIdx = team === 'home' ? this.activeHomeIndex : this.activeAwayIndex;
    const activePlayer = this.players[activeIdx];
    const nearest = this.findNearestTeammateToPoint(team, this.ball.x, this.ball.z, true);
    const activeDist = Math.hypot(activePlayer.x - this.ball.x, activePlayer.z - this.ball.z);
    const nearestDist = Math.hypot(nearest.x - this.ball.x, nearest.z - this.ball.z);

    if (nearest.index !== activeIdx && nearestDist + 2.4 < activeDist) {
      if (team === 'home') this.activeHomeIndex = nearest.index;
      else this.activeAwayIndex = nearest.index;
    }
  }

  private updateHumanPlayer(
    p: SimPlayer,
    input: ControlInput,
    dt: number,
    events: SimEvents,
  ) {
    if (p.stunTimer > 0) {
      p.vx *= 0.85;
      p.vz *= 0.85;
      p.x += p.vx * dt;
      p.z += p.vz * dt;
      return;
    }

    const len = Math.hypot(input.moveX, input.moveZ);
    const nx = len > 0.08 ? input.moveX / len : 0;
    const nz = len > 0.08 ? input.moveZ / len : 0;

    const pacFactor = 0.82 + (p.profile.pac / 100) * 0.28;
    const canSprint = input.sprint && p.stamina > 8 && len > 0.1;
    const baseMax = p.hasBall ? 7.6 : 8.2;
    const sprintBonus = p.hasBall ? 1.8 : 2.35;
    const targetSpeed = len > 0.08 ? (baseMax + (canSprint ? sprintBonus : 0)) * pacFactor : 0;

    if (canSprint) {
      p.stamina = Math.max(0, p.stamina - dt * 16);
    } else {
      p.stamina = Math.min(100, p.stamina + dt * 10);
    }

    const targetVx = nx * targetSpeed;
    const targetVz = nz * targetSpeed;
    const accel = 11.5;
    p.vx += (targetVx - p.vx) * Math.min(1, dt * accel);
    p.vz += (targetVz - p.vz) * Math.min(1, dt * accel);

    p.x = Math.max(-HALF_L - 1.8, Math.min(HALF_L + 1.8, p.x + p.vx * dt));
    p.z = Math.max(-HALF_W - 1.8, Math.min(HALF_W + 1.8, p.z + p.vz * dt));
    p.speed = Math.hypot(p.vx, p.vz);

    if (p.speed > 0.45) {
      const targetRot = Math.atan2(p.vx, p.vz);
      p.rotY = lerpAngle(p.rotY, targetRot, Math.min(1, dt * 12));
    }

    // Skill move dribble burst
    if (input.skillPressed && p.hasBall && p.actionTimer <= 0) {
      const dirX = Math.sin(p.rotY);
      const dirZ = Math.cos(p.rotY);
      p.vx += dirX * 4.5;
      p.vz += dirZ * 4.5;
      p.actionTimer = 0.35;
      events.cue = 'kick';
      events.power = 0.3;
    }

    if (p.hasBall) {
      if (input.shootHeld) {
        const cur = p.team === 'home' ? this.homeShootCharge : this.awayShootCharge;
        const next = Math.min(1, cur + dt * 1.45);
        if (p.team === 'home') this.homeShootCharge = next;
        else this.awayShootCharge = next;
      }

      if (input.shootReleased) {
        const power = Math.max(
          0.32,
          p.team === 'home' ? this.homeShootCharge : this.awayShootCharge,
        );
        if (p.team === 'home') this.homeShootCharge = 0;
        else this.awayShootCharge = 0;
        this.performShot(p, power, nx, nz, events);
      } else if (input.passPressed) {
        this.performPass(p, nx, nz, false, false, events);
      } else if (input.throughPressed) {
        this.performPass(p, nx, nz, true, false, events);
      } else if (input.loftPressed) {
        this.performPass(p, nx, nz, false, true, events);
      }
    } else {
      if (p.team === 'home') this.homeShootCharge = 0;
      else this.awayShootCharge = 0;

      // Defensive Tackle / Slide Tackle when off ball
      if (input.shootReleased && p.actionTimer <= 0) {
        this.performSlideTackle(p, events);
      } else if ((input.loftPressed || input.throughPressed) && p.actionTimer <= 0) {
        // Quick standing tackle / jockey poke
        this.performStandingTackle(p, events);
      }
    }

    if (p.actionTimer > 0 && p.anim === 'tackle') {
      return;
    }
    if (p.actionTimer > 0.14 && p.anim === 'kick') {
      return;
    }
    p.anim = p.speed > 7.8 ? 'sprint' : p.speed > 0.45 ? 'run' : 'idle';
  }

  private updateGoalkeeper(p: SimPlayer, dt: number, events: SimEvents) {
    const diff = DIFFICULTY_PARAMS[this.settings.difficulty];
    const homeSign = p.team === 'home' ? -1 : 1;
    const goalLineX = homeSign * (HALF_L - 1.45);

    if (p.hasBall) {
      // Distribute ball safely to an open teammate after catching
      p.actionTimer -= dt;
      if (p.actionTimer <= 0) {
        const dir = -homeSign;
        this.performPass(p, dir, (Math.random() - 0.5) * 0.6, false, true, events);
      }
      return;
    }

    // Track ball angle across the goal mouth
    const targetZ = Math.max(-GOAL_HALF_W + 0.45, Math.min(GOAL_HALF_W - 0.45, this.ball.z * 0.48));
    const ballThreatDist = Math.abs(this.ball.x - goalLineX);
    const stepOut = ballThreatDist < 22 ? Math.min(3.5, (22 - ballThreatDist) * 0.16) : 0;
    const targetX = goalLineX - homeSign * stepOut;

    const dx = targetX - p.x;
    const dz = targetZ - p.z;
    const dist = Math.hypot(dx, dz);
    const maxGkSpeed = 6.8 * diff.gkReaction;

    // Predict incoming shot toward own goal
    const ballMovingTowardGoal =
      homeSign < 0 ? this.ball.vx < -9.5 : this.ball.vx > 9.5;
    const closeToBox = Math.abs(this.ball.x - goalLineX) < 18;

    if (ballMovingTowardGoal && closeToBox && p.actionTimer <= 0) {
      const timeToLine = Math.abs((goalLineX - this.ball.x) / (this.ball.vx || 0.001));
      const predZ = this.ball.z + this.ball.vz * timeToLine;
      const predY = Math.max(0.11, this.ball.y + this.ball.vy * timeToLine - 9.25 * timeToLine * timeToLine);

      if (Math.abs(predZ) < GOAL_HALF_W + 1.2 && predY < GOAL_HEIGHT + 0.7 && timeToLine < 0.75) {
        const diveDeltaZ = predZ - p.z;
        const diveSpeed = Math.min(10.5 * diff.gkReaction, Math.abs(diveDeltaZ) / Math.max(0.15, timeToLine));
        p.vz = Math.sign(diveDeltaZ) * diveSpeed;
        p.vx = 0;
        p.anim = diveDeltaZ > 0 ? 'gk-dive-left' : 'gk-dive-right';
        p.actionTimer = 0.55;
      }
    }

    if (p.actionTimer > 0 && (p.anim === 'gk-dive-left' || p.anim === 'gk-dive-right')) {
      p.z += p.vz * dt;
      p.vz *= 0.94;
      // Check GK save reach
      const reach = 1.65 * diff.gkReaction;
      const dBall = Math.hypot(this.ball.x - p.x, this.ball.z - p.z);
      if (dBall < reach && this.ball.y < GOAL_HEIGHT + 0.25 && this.ball.pickupLockTimer <= 0) {
        // Parry or catch!
        if (Math.hypot(this.ball.vx, this.ball.vz) > 19) {
          this.ball.vx = -this.ball.vx * 0.45 - homeSign * 5;
          this.ball.vz += Math.sign(p.z || 1) * 5.5;
          this.ball.vy = 3.2;
          this.ball.pickupLockTimer = 0.25;
          events.cue = 'save';
          this.crowdExcitement = Math.min(1, this.crowdExcitement + 0.55);
        } else {
          this.giveBallToPlayer(p);
          p.actionTimer = 0.65;
          events.cue = 'save';
        }
      }
      return;
    }

    if (dist > 0.15) {
      p.vx = (dx / dist) * Math.min(maxGkSpeed, dist * 4);
      p.vz = (dz / dist) * Math.min(maxGkSpeed, dist * 4);
    } else {
      p.vx *= 0.7;
      p.vz *= 0.7;
    }
    p.x += p.vx * dt;
    p.z += p.vz * dt;
    p.speed = Math.hypot(p.vx, p.vz);
    p.rotY = Math.atan2(this.ball.x - p.x, this.ball.z - p.z);
    p.anim = 'gk-ready';
  }

  private updateOutfieldAi(
    p: SimPlayer,
    dt: number,
    allowDecision: boolean,
    events: SimEvents,
  ) {
    const diff = DIFFICULTY_PARAMS[this.settings.difficulty];
    if (p.stunTimer > 0) {
      p.vx *= 0.85;
      p.vz *= 0.85;
      p.x += p.vx * dt;
      p.z += p.vz * dt;
      return;
    }

    const attackDir = p.team === 'home' ? 1 : -1;
    const owner = this.ball.ownerIndex !== null ? this.players[this.ball.ownerIndex] : null;
    const teamHasBall = owner?.team === p.team;

    if (p.hasBall) {
      // AI Ball Carrier: dribble toward goal, pass if pressured, shoot in range!
      const oppGoalX = attackDir * HALF_L;
      const distToGoal = Math.hypot(oppGoalX - p.x, -p.z);

      if (allowDecision) {
        // Shoot if in range
        if (distToGoal < 24 && Math.random() < 0.42 * diff.aiSkill) {
          const aimZ = (Math.random() - 0.5) * 1.4;
          this.performShot(p, 0.58 + Math.random() * 0.34, attackDir, aimZ, events);
          return;
        }

        // Check nearest opponent pressure
        const nearestOpp = this.findNearestTeammateToPoint(
          p.team === 'home' ? 'away' : 'home',
          p.x,
          p.z,
          true,
        );
        const oppDist = Math.hypot(nearestOpp.x - p.x, nearestOpp.z - p.z);
        if ((oppDist < 4.5 && Math.random() < 0.65 * diff.aiSkill) || (p.profile.role === 'DEF' && Math.random() < 0.45)) {
          this.performPass(p, attackDir, (Math.random() - 0.5) * 0.8, Math.random() < 0.3, false, events);
          return;
        }
      }

      // Dribble forward with slight weave away from defenders
      let tx = oppGoalX;
      let tz = Math.max(-14, Math.min(14, p.anchorZ * 0.4));
      if (Math.abs(p.x - oppGoalX) < 18) tz = 0;
      const dx = tx - p.x;
      const dz = tz - p.z;
      const d = Math.hypot(dx, dz) || 1;
      const speed = 7.4 * diff.aiSpeed;
      p.vx += ((dx / d) * speed - p.vx) * Math.min(1, dt * 8);
      p.vz += ((dz / d) * speed - p.vz) * Math.min(1, dt * 8);
    } else {
      // Off-ball positioning: tactical shift + pressing
      const shiftX = (this.ball.x * 0.48) + (teamHasBall ? attackDir * 7 : -attackDir * 5);
      let targetX = Math.max(-HALF_L + 6, Math.min(HALF_L - 6, p.anchorX + shiftX * 0.65));
      let targetZ = p.anchorZ + this.ball.z * 0.25;

      // Forward channel runs when team has ball
      if (teamHasBall && p.profile.role === 'FWD') {
        targetX = Math.max(-HALF_L + 8, Math.min(HALF_L - 5, targetX + attackDir * 10));
      }

      // Pressing / chasing loose ball: closest outfielder on team presses
      const nearestTeammate = this.findNearestTeammateToPoint(p.team, this.ball.x, this.ball.z, false);
      const isPresser = nearestTeammate.index === p.index;

      if (isPresser && (!teamHasBall || this.ball.ownerIndex === null)) {
        targetX = this.ball.x;
        targetZ = this.ball.z;

        // AI Attempt clean tackle when very close to opponent carrier
        if (owner && owner.team !== p.team && allowDecision) {
          const dist = Math.hypot(owner.x - p.x, owner.z - p.z);
          if (dist < 1.65 && Math.random() < 0.42 * diff.aiSkill) {
            this.performStandingTackle(p, events);
          }
        }
      }

      const dx = targetX - p.x;
      const dz = targetZ - p.z;
      const dist = Math.hypot(dx, dz);
      const maxAiSpd = (isPresser ? 8.8 : 7.5) * diff.aiSpeed * (0.85 + (p.profile.pac / 100) * 0.2);

      if (dist > 0.6) {
        const sp = Math.min(maxAiSpd, dist * 2.5);
        p.vx += ((dx / dist) * sp - p.vx) * Math.min(1, dt * 8.5);
        p.vz += ((dz / dist) * sp - p.vz) * Math.min(1, dt * 8.5);
      } else {
        p.vx *= 0.85;
        p.vz *= 0.85;
      }
    }

    p.x = Math.max(-HALF_L - 1.5, Math.min(HALF_L + 1.5, p.x + p.vx * dt));
    p.z = Math.max(-HALF_W - 1.5, Math.min(HALF_W + 1.5, p.z + p.vz * dt));
    p.speed = Math.hypot(p.vx, p.vz);

    if (p.speed > 0.45) {
      p.rotY = lerpAngle(p.rotY, Math.atan2(p.vx, p.vz), Math.min(1, dt * 10));
    } else {
      p.rotY = lerpAngle(p.rotY, Math.atan2(this.ball.x - p.x, this.ball.z - p.z), Math.min(1, dt * 6));
    }

    if (p.actionTimer > 0.14 && p.anim === 'kick') return;
    p.anim = p.speed > 7.6 ? 'sprint' : p.speed > 0.45 ? 'run' : 'idle';
  }

  private performPass(
    p: SimPlayer,
    dirX: number,
    dirZ: number,
    isThrough: boolean,
    isLofted: boolean,
    events: SimEvents,
  ) {
    const faceX = Math.abs(dirX) + Math.abs(dirZ) > 0.1 ? dirX : Math.sin(p.rotY);
    const faceZ = Math.abs(dirX) + Math.abs(dirZ) > 0.1 ? dirZ : Math.cos(p.rotY);
    const flen = Math.hypot(faceX, faceZ) || 1;
    const ax = faceX / flen;
    const az = faceZ / flen;

    // Find best teammate in directional cone
    const startIdx = p.team === 'home' ? 0 : 11;
    let bestMate: SimPlayer | null = null;
    let bestScore = -Infinity;

    for (let i = startIdx; i < startIdx + 11; i++) {
      const mate = this.players[i];
      if (mate.index === p.index) continue;
      const dx = mate.x - p.x;
      const dz = mate.z - p.z;
      const dist = Math.hypot(dx, dz);
      if (dist < 2 || dist > 56) continue;
      const dot = (dx / dist) * ax + (dz / dist) * az;
      if (dot < 0.25) continue;
      const score = dot * 32 - dist * 0.28 + (isThrough && mate.profile.role === 'FWD' ? 6 : 0);
      if (score > bestScore) {
        bestScore = score;
        bestMate = mate;
      }
    }

    let targetX = p.x + ax * 18;
    let targetZ = p.z + az * 18;
    if (bestMate) {
      const lead = isThrough ? 1.05 : 0.35;
      targetX = bestMate.x + bestMate.vx * lead + (isThrough ? (p.team === 'home' ? 5.5 : -5.5) : 0);
      targetZ = bestMate.z + bestMate.vz * lead;
    }

    const dx = targetX - this.ball.x;
    const dz = targetZ - this.ball.z;
    const dist = Math.hypot(dx, dz) || 1;
    const speed = isLofted
      ? Math.min(24, 12 + dist * 0.32)
      : isThrough
      ? Math.min(26, 13 + dist * 0.42)
      : Math.min(25, 11 + dist * 0.45);

    this.ball.vx = (dx / dist) * speed;
    this.ball.vz = (dz / dist) * speed;
    this.ball.vy = isLofted ? 8.2 + dist * 0.1 : isThrough ? 1.4 : 0.6;
    this.ball.spinY = 0;
    this.releaseBall(p);

    if (p.team === 'home') this.stats.homePasses += 1;
    else this.stats.awayPasses += 1;

    p.anim = 'kick';
    p.actionTimer = 0.28;
    p.rotY = Math.atan2(dx, dz);
    events.cue = 'kick';
    events.power = isLofted ? 0.72 : 0.48;
  }

  private performShot(
    p: SimPlayer,
    power: number,
    aimX: number,
    aimZ: number,
    events: SimEvents,
  ) {
    const oppGoalX = p.team === 'home' ? HALF_L : -HALF_L;
    const dx = oppGoalX - this.ball.x;
    // Directional corner aim
    const targetZ = Math.max(-GOAL_HALF_W + 0.35, Math.min(GOAL_HALF_W - 0.35, aimZ * 3.1));
    const dz = targetZ - this.ball.z;
    const dist = Math.hypot(dx, dz) || 1;

    const shoFactor = 0.84 + (p.profile.sho / 100) * 0.26;
    const shotSpeed = (22 + power * 17) * shoFactor;

    // Slight natural inaccuracy scaled inversely with player SHO rating
    const spread = (1 - p.profile.sho / 105) * (0.4 + power * 0.9);
    const errZ = (Math.random() - 0.5) * spread;

    this.ball.vx = (dx / dist) * shotSpeed;
    this.ball.vz = (dz / dist) * shotSpeed + errZ;
    this.ball.vy = 2.1 + power * 5.2;
    this.ball.spinY = (aimZ || 0) * 3.5;
    this.releaseBall(p);

    if (p.team === 'home') this.stats.homeShots += 1;
    else this.stats.awayShots += 1;
    if (Math.abs(targetZ + errZ) < GOAL_HALF_W) {
      if (p.team === 'home') this.stats.homeShotsOnTarget += 1;
      else this.stats.awayShotsOnTarget += 1;
    }

    p.anim = 'kick';
    p.actionTimer = 0.34;
    p.rotY = Math.atan2(dx, dz);
    events.cue = 'shoot';
    events.power = power;
    events.shake = power * 0.32;
    this.crowdExcitement = Math.min(1, this.crowdExcitement + 0.45);
  }

  private performStandingTackle(p: SimPlayer, events: SimEvents) {
    p.actionTimer = 0.32;
    p.anim = 'kick';
    const dBall = Math.hypot(this.ball.x - p.x, this.ball.z - p.z);
    if (dBall < 1.85 && this.ball.y < 1.2) {
      const prevOwner = this.ball.ownerIndex !== null ? this.players[this.ball.ownerIndex] : null;
      if (prevOwner && prevOwner.index !== p.index) {
        prevOwner.hasBall = false;
        prevOwner.stunTimer = 0.55;
      }
      this.giveBallToPlayer(p);
      if (p.team === 'home') this.stats.homeTackles += 1;
      else this.stats.awayTackles += 1;
      events.cue = 'kick';
      events.power = 0.4;
    }
  }

  private performSlideTackle(p: SimPlayer, events: SimEvents) {
    const dirX = Math.sin(p.rotY);
    const dirZ = Math.cos(p.rotY);
    p.vx = dirX * 12.2;
    p.vz = dirZ * 12.2;
    p.anim = 'tackle';
    p.actionTimer = 0.44;
    p.stunTimer = 0.42;

    const dBall = Math.hypot(this.ball.x - p.x, this.ball.z - p.z);
    if (dBall < 2.4 && this.ball.y < 1.1) {
      const prevOwner = this.ball.ownerIndex !== null ? this.players[this.ball.ownerIndex] : null;
      if (prevOwner && prevOwner.index !== p.index) {
        prevOwner.hasBall = false;
        prevOwner.stunTimer = 0.85;
      }
      this.releaseBall(p);
      this.ball.vx = dirX * 9.5;
      this.ball.vz = dirZ * 9.5;
      this.ball.pickupLockTimer = 0.14;
      if (p.team === 'home') this.stats.homeTackles += 1;
      else this.stats.awayTackles += 1;
      events.cue = 'kick';
      events.power = 0.65;
    }
  }

  private releaseBall(p: SimPlayer) {
    p.hasBall = false;
    this.ball.ownerIndex = null;
    this.ball.lastTouchTeam = p.team;
    this.ball.lastTouchPlayerIndex = p.index;
    this.ball.pickupLockTimer = 0.16;
  }

  private giveBallToPlayer(p: SimPlayer) {
    for (const pl of this.players) pl.hasBall = false;
    p.hasBall = true;
    this.ball.ownerIndex = p.index;
    this.ball.lastTouchTeam = p.team;
    this.ball.lastTouchPlayerIndex = p.index;
    this.ball.y = 0.11;
    this.ball.vy = 0;
  }

  private updateBallPhysics(dt: number, events: SimEvents) {
    if (this.ball.pickupLockTimer > 0) {
      this.ball.pickupLockTimer = Math.max(0, this.ball.pickupLockTimer - dt);
    }

    if (this.ball.ownerIndex !== null) {
      const owner = this.players[this.ball.ownerIndex];
      const offset = 0.62;
      const targetX = owner.x + Math.sin(owner.rotY) * offset;
      const targetZ = owner.z + Math.cos(owner.rotY) * offset;
      this.ball.x += (targetX - this.ball.x) * Math.min(1, dt * 22);
      this.ball.z += (targetZ - this.ball.z) * Math.min(1, dt * 22);
      this.ball.y = 0.11;
      this.ball.vx = owner.vx;
      this.ball.vz = owner.vz;
      return;
    }

    // Free-flight physics
    const isRain = this.settings.weather === 'rainy-night';
    const isSnow = this.settings.weather === 'snowfall';

    // Magnus curve from spin
    this.ball.vz += this.ball.spinY * Math.abs(this.ball.vx) * 0.015 * dt;
    this.ball.spinY *= 1 - dt * 1.4;

    this.ball.vy -= 18.5 * dt;
    this.ball.x += this.ball.vx * dt;
    this.ball.y += this.ball.vy * dt;
    this.ball.z += this.ball.vz * dt;

    // Ground bounce & turf rolling friction
    if (this.ball.y <= 0.11) {
      this.ball.y = 0.11;
      if (this.ball.vy < -1.5) {
        this.ball.vy = -this.ball.vy * (isRain ? 0.48 : 0.58);
      } else {
        this.ball.vy = 0;
      }
      const turfDrag = isRain ? 0.985 : isSnow ? 0.955 : 0.972;
      const damp = Math.pow(turfDrag, dt * 60);
      this.ball.vx *= damp;
      this.ball.vz *= damp;
    } else {
      const airDamp = Math.pow(0.992, dt * 60);
      this.ball.vx *= airDamp;
      this.ball.vz *= airDamp;
    }

    // Goalpost & crossbar collisions
    if (Math.abs(this.ball.x) > HALF_L - 0.25 && Math.abs(this.ball.x) < HALF_L + 0.35) {
      // Posts at z = ±GOAL_HALF_W
      if (this.ball.y < GOAL_HEIGHT + 0.12) {
        for (const postZ of [-GOAL_HALF_W, GOAL_HALF_W]) {
          const dz = this.ball.z - postZ;
          const dx = this.ball.x - Math.sign(this.ball.x) * HALF_L;
          if (Math.hypot(dx, dz) < 0.22) {
            this.ball.vx = -this.ball.vx * 0.72;
            this.ball.vz = (this.ball.vz + Math.sign(dz) * 5) * 0.78;
            events.cue = 'post';
            events.shake = 0.28;
          }
        }
      }
      // Crossbar
      if (
        Math.abs(this.ball.z) < GOAL_HALF_W &&
        Math.abs(this.ball.y - GOAL_HEIGHT) < 0.18
      ) {
        this.ball.vx = -this.ball.vx * 0.72;
        this.ball.vy = -this.ball.vy * 0.65;
        events.cue = 'post';
        events.shake = 0.28;
      }
    }

    if (this.phase !== 'live') return;

    // Goal Scoring Check!
    if (
      Math.abs(this.ball.x) > HALF_L + 0.14 &&
      Math.abs(this.ball.z) < GOAL_HALF_W - 0.08 &&
      this.ball.y < GOAL_HEIGHT
    ) {
      const scoredByHome = this.ball.x > 0;
      if (scoredByHome) this.stats.homeGoals += 1;
      else this.stats.awayGoals += 1;

      const scorer =
        this.ball.lastTouchPlayerIndex !== null
          ? this.players[this.ball.lastTouchPlayerIndex]
          : null;

      this.phase = 'goal';
      this.phaseTimer = 3.1;
      this.crowdExcitement = 1;
      this.bannerText = 'GOAL!';
      this.bannerSubtext = scoredByHome ? this.homeTeam.name : this.awayTeam.name;
      this.scorerText = scorer
        ? `${scorer.profile.name} (${this.getMatchMinute()}')`
        : `${this.getMatchMinute()}'`;
      events.cue = 'goal';
      events.shake = 0.45;
      events.goalNetSide = scoredByHome ? 'right' : 'left';

      // Trigger celebration on scoring team
      for (const pl of this.players) {
        if ((scoredByHome && pl.team === 'home') || (!scoredByHome && pl.team === 'away')) {
          pl.anim = 'celebrate';
        }
      }

      // Keep ball inside net
      this.ball.vx *= 0.22;
      this.ball.vz *= 0.22;
      return;
    }

    // Out of bounds restarts (Sideline Throw-In / Endline Goal Kick or Corner)
    if (Math.abs(this.ball.z) > HALF_W + 0.35) {
      const restartTeam = this.ball.lastTouchTeam === 'home' ? 'away' : 'home';
      this.triggerSetPiece(
        Math.max(-HALF_L + 2, Math.min(HALF_L - 2, this.ball.x)),
        Math.sign(this.ball.z) * (HALF_W - 0.4),
        restartTeam,
        'THROW IN',
        events,
      );
    } else if (Math.abs(this.ball.x) > HALF_L + 0.35) {
      const exitedRight = this.ball.x > 0;
      const defendingTeam: 'home' | 'away' = exitedRight ? 'away' : 'home';
      const attackingTeam: 'home' | 'away' = exitedRight ? 'home' : 'away';

      if (this.ball.lastTouchTeam === defendingTeam) {
        // Corner Kick
        this.triggerSetPiece(
          (exitedRight ? 1 : -1) * (HALF_L - 0.8),
          Math.sign(this.ball.z || 1) * (HALF_W - 0.8),
          attackingTeam,
          'CORNER KICK',
          events,
        );
      } else {
        // Goal Kick
        this.triggerSetPiece(
          (exitedRight ? 1 : -1) * (HALF_L - 5.5),
          0,
          defendingTeam,
          'GOAL KICK',
          events,
        );
      }
    }
  }

  private triggerSetPiece(
    x: number,
    z: number,
    team: 'home' | 'away',
    label: string,
    events: SimEvents,
  ) {
    this.phase = 'set-piece';
    this.phaseTimer = 0.85;
    this.setPieceLabel = `${team === 'home' ? this.homeTeam.shortCode : this.awayTeam.shortCode} · ${label}`;
    this.pendingRestartPos = { x, z, team, label };
    this.ball.vx *= 0.2;
    this.ball.vz *= 0.2;
    events.cue = 'whistle';
  }

  private resolvePlayerBallPickup(events: SimEvents) {
    if (this.ball.ownerIndex !== null || this.ball.pickupLockTimer > 0) return;
    if (this.ball.y > 1.35) return;

    for (const p of this.players) {
      if (p.stunTimer > 0) continue;
      const dist = Math.hypot(p.x - this.ball.x, p.z - this.ball.z);
      const pickupRadius = p.profile.role === 'GK' ? 1.15 : 0.92;
      if (dist < pickupRadius) {
        this.giveBallToPlayer(p);
        if (p.profile.role === 'GK') {
          p.actionTimer = 0.65;
        }
        events.cue = 'kick';
        events.power = 0.25;
        break;
      }
    }
  }

  private resolvePlayerCollisions() {
    for (let i = 0; i < this.players.length; i++) {
      for (let j = i + 1; j < this.players.length; j++) {
        const a = this.players[i];
        const b = this.players[j];
        const dx = b.x - a.x;
        const dz = b.z - a.z;
        const dist = Math.hypot(dx, dz);
        const minDist = 0.82;
        if (dist > 0.001 && dist < minDist) {
          const push = (minDist - dist) * 0.5;
          const nx = dx / dist;
          const nz = dz / dist;
          a.x -= nx * push;
          a.z -= nz * push;
          b.x += nx * push;
          b.z += nz * push;
        }
      }
    }
  }

  private findNearestTeammateToPoint(
    team: 'home' | 'away',
    x: number,
    z: number,
    outfieldOnly: boolean,
    excludeIndex = -1,
  ): SimPlayer {
    const start = team === 'home' ? 0 : 11;
    let best = this.players[start + (outfieldOnly ? 1 : 0)];
    let bestDist = Infinity;
    for (let i = start; i < start + 11; i++) {
      const p = this.players[i];
      if (outfieldOnly && p.profile.role === 'GK') continue;
      if (p.index === excludeIndex) continue;
      const d = Math.hypot(p.x - x, p.z - z);
      if (d < bestDist) {
        bestDist = d;
        best = p;
      }
    }
    return best;
  }

  public getMatchMinute(): number {
    const totalSec = this.settings.durationMinutes * 60;
    return Math.min(90, Math.floor((this.clockSec / totalSec) * 90));
  }

  public getHudSnapshot(cameraMode: CameraMode): MatchHudSnapshot {
    const ah = this.players[this.activeHomeIndex];
    const aa = this.players[this.activeAwayIndex];
    return {
      phase: this.phase,
      half: this.half,
      matchMinute: this.getMatchMinute(),
      stoppageMinute: 0,
      scoreHome: this.stats.homeGoals,
      scoreAway: this.stats.awayGoals,
      activeHomeName: ah?.profile.shortName ?? '',
      activeHomeNumber: ah?.profile.number ?? 9,
      activeHomeStamina: ah?.stamina ?? 100,
      activeAwayName: aa?.profile.shortName ?? '',
      activeAwayNumber: aa?.profile.number ?? 9,
      activeAwayStamina: aa?.stamina ?? 100,
      shotPower: this.homeShootCharge,
      bannerText: this.bannerText,
      bannerSubtext: this.bannerSubtext,
      scorerText: this.scorerText,
      stats: { ...this.stats },
      cameraMode,
      setPieceLabel: this.setPieceLabel,
    };
  }

  public exportRemoteSnapshot(): RemoteMatchSnapshot {
    return {
      t: Date.now(),
      phase: this.phase,
      half: this.half,
      clockSec: this.clockSec,
      sh: this.stats.homeGoals,
      sa: this.stats.awayGoals,
      bx: Number(this.ball.x.toFixed(2)),
      by: Number(this.ball.y.toFixed(2)),
      bz: Number(this.ball.z.toFixed(2)),
      bvx: Number(this.ball.vx.toFixed(2)),
      bvy: Number(this.ball.vy.toFixed(2)),
      bvz: Number(this.ball.vz.toFixed(2)),
      ah: this.activeHomeIndex,
      aa: this.activeAwayIndex,
      charge: this.awayShootCharge,
      banner: this.bannerText,
      bannerSub: this.bannerSubtext,
      scorer: this.scorerText,
      players: this.players.map((p) => ({
        x: Number(p.x.toFixed(2)),
        z: Number(p.z.toFixed(2)),
        ry: Number(p.rotY.toFixed(2)),
        sp: Number(p.speed.toFixed(1)),
        st: Math.round(p.stamina),
        an: p.anim,
      })),
      stats: { ...this.stats },
    };
  }

  public applyRemoteSnapshot(snap: RemoteMatchSnapshot) {
    this.phase = snap.phase;
    this.half = snap.half;
    this.clockSec = snap.clockSec;
    this.stats = { ...snap.stats };
    this.stats.homeGoals = snap.sh;
    this.stats.awayGoals = snap.sa;
    this.ball.x = snap.bx;
    this.ball.y = snap.by;
    this.ball.z = snap.bz;
    this.ball.vx = snap.bvx;
    this.ball.vy = snap.bvy;
    this.ball.vz = snap.bvz;
    this.activeHomeIndex = snap.ah;
    this.activeAwayIndex = snap.aa;
    this.bannerText = snap.banner;
    this.bannerSubtext = snap.bannerSub;
    this.scorerText = snap.scorer;

    snap.players.forEach((sp, i) => {
      const p = this.players[i];
      if (!p) return;
      p.x = sp.x;
      p.z = sp.z;
      p.rotY = sp.ry;
      p.speed = sp.sp;
      p.stamina = sp.st;
      p.anim = sp.an;
    });
  }
}

function lerpAngle(a: number, b: number, t: number): number {
  let diff = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return a + diff * t;
}
