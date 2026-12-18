import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { soundEngine } from '../audio/soundEngine';
import type {
  CameraMode,
  ControlInput,
  MatchHudSnapshot,
  MatchSettings,
  RemoteMatchSnapshot,
  TeamProfile,
} from '../types/game';
import { FootballSimulation, type SimEvents } from './footballSimulation';
import { buildPlayerRig, updatePlayerRigAnimation, type PlayerRig } from './playerBuilder';
import { buildStadium, type StadiumRig } from './stadiumBuilder';
import { createMatchBallTexture, HALF_L } from './textures';

export interface ViewportCallbacks {
  onHudUpdate: (hud: MatchHudSnapshot) => void;
  onRemoteSnapshotEmit?: (snap: RemoteMatchSnapshot) => void;
  onGuestInputEmit?: (input: ControlInput) => void;
  onMatchEnd?: (hud: MatchHudSnapshot) => void;
}

export type ViewportRole = 'title-demo' | 'local' | 'online-host' | 'online-guest';

const _camTarget = new THREE.Vector3();
const _camDesired = new THREE.Vector3();
const _camLook = new THREE.Vector3();

export class MatchViewportController {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private isSoftwareGl: boolean;
  private envRT: THREE.WebGLRenderTarget;

  private stadium: StadiumRig | null = null;
  private playerRigs: PlayerRig[] = [];
  private ballGroup: THREE.Group;
  private ballMesh: THREE.Mesh;
  private ballShadow: THREE.Mesh;
  private ballTexture: THREE.CanvasTexture;

  private sim: FootballSimulation | null = null;
  private role: ViewportRole = 'title-demo';
  private cameraMode: CameraMode = 'broadcast';
  private paused = false;
  private callbacks: ViewportCallbacks;

  private frameId = 0;
  private lastTime = performance.now();
  private elapsed = 0;
  private hudTimer = 0;
  private netSyncTimer = 0;
  private shakeIntensity = 0;
  private netRippleTimer = 0;
  private netRippleSide: 'left' | 'right' | null = null;
  private matchEndedSent = false;

  // Input state
  private heldKeys = new Set<string>();
  private justPressed = new Set<string>();
  private touchMove = { x: 0, z: 0 };
  private touchButtons = {
    sprint: false,
    shootHeld: false,
    shootReleased: false,
    passPressed: false,
    throughPressed: false,
    loftPressed: false,
    skillPressed: false,
    switchPressed: false,
  };
  private remoteGuestInput: ControlInput = emptyInput();

  constructor(container: HTMLElement, callbacks: ViewportCallbacks) {
    this.container = container;
    this.callbacks = callbacks;

    this.isSoftwareGl = (() => {
      const gl = document.createElement('canvas').getContext('webgl2');
      if (!gl) return true;
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
      const gpu = String(gl.getParameter(param));
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    })();

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.renderer.setPixelRatio(
      this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2),
    );
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.setSize(container.clientWidth || window.innerWidth, container.clientHeight || window.innerHeight);

    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(
      46,
      (container.clientWidth || window.innerWidth) / (container.clientHeight || window.innerHeight),
      0.5,
      420,
    );
    this.camera.position.set(0, 34, 48);

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.envRT = pmrem.fromScene(new RoomEnvironment(), 0.04);
    this.scene.environment = this.envRT.texture;
    pmrem.dispose();

    // Build 3D Match Ball + Contact Shadow
    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    this.ballTexture = createMatchBallTexture(maxAniso);
    this.ballGroup = new THREE.Group();

    const ballGeo = new THREE.SphereGeometry(0.22, 20, 16);
    const ballMat = new THREE.MeshPhysicalMaterial({
      map: this.ballTexture,
      roughness: 0.34,
      metalness: 0.04,
      clearcoat: 0.42,
      clearcoatRoughness: 0.2,
    });
    this.ballMesh = new THREE.Mesh(ballGeo, ballMat);
    this.ballMesh.castShadow = true;
    this.ballGroup.add(this.ballMesh);

    const shadowGeo = new THREE.CircleGeometry(0.32, 16);
    const shadowMat = new THREE.MeshBasicMaterial({
      color: 0x000000,
      transparent: true,
      opacity: 0.48,
      depthWrite: false,
    });
    this.ballShadow = new THREE.Mesh(shadowGeo, shadowMat);
    this.ballShadow.rotation.x = -Math.PI / 2;
    this.ballShadow.position.y = 0.02;
    this.scene.add(this.ballGroup, this.ballShadow);

    this.bindEvents();
    this.startLoop();
  }

  public loadMatch(
    settings: MatchSettings,
    role: ViewportRole,
    customTeams?: Record<string, TeamProfile>,
  ) {
    this.disposeCurrentSceneEntities();

    this.role = role;
    this.cameraMode = settings.cameraMode;
    this.paused = false;
    this.matchEndedSent = false;
    this.sim = new FootballSimulation(settings, customTeams);

    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    this.stadium = buildStadium(
      this.scene,
      maxAniso,
      settings.weather,
      settings.stadium,
      this.sim.homeTeam.primaryColor,
      this.sim.awayTeam.primaryColor,
    );

    // Build 22 composite 3D footballer rigs
    for (const p of this.sim.players) {
      const team = p.team === 'home' ? this.sim.homeTeam : this.sim.awayTeam;
      const jerseyColor = p.profile.role === 'GK' ? team.gkColor : team.primaryColor;
      const rig = buildPlayerRig(
        p.profile,
        jerseyColor,
        team.secondaryColor,
        team.accentColor,
        p.team === 'home',
      );
      rig.root.position.set(p.x, 0, p.z);
      rig.root.rotation.y = p.rotY;
      this.scene.add(rig.root);
      this.playerRigs.push(rig);
    }

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    if (role !== 'title-demo') {
      soundEngine.startCrowdAmbience();
      this.callbacks.onHudUpdate(this.sim.getHudSnapshot(this.cameraMode));
    }
  }

  public setCameraMode(mode: CameraMode) {
    this.cameraMode = mode;
  }

  public setPaused(paused: boolean) {
    this.paused = paused;
  }

  public setTouchMove(x: number, z: number) {
    this.touchMove.x = x;
    this.touchMove.z = z;
  }

  public triggerTouchAction(action: 'pass' | 'through' | 'shootDown' | 'shootUp' | 'loft' | 'skill' | 'switch', active?: boolean) {
    if (action === 'pass') this.touchButtons.passPressed = true;
    else if (action === 'through') this.touchButtons.throughPressed = true;
    else if (action === 'loft') this.touchButtons.loftPressed = true;
    else if (action === 'skill') this.touchButtons.skillPressed = true;
    else if (action === 'switch') this.touchButtons.switchPressed = true;
    else if (action === 'shootDown') this.touchButtons.shootHeld = true;
    else if (action === 'shootUp') {
      this.touchButtons.shootHeld = false;
      this.touchButtons.shootReleased = true;
    }
    if (typeof active === 'boolean' && action === 'shootDown') {
      this.touchButtons.shootHeld = active;
    }
  }

  public setTouchSprint(sprint: boolean) {
    this.touchButtons.sprint = sprint;
  }

  public receiveRemoteGuestInput(input: ControlInput) {
    this.remoteGuestInput = input;
  }

  public receiveRemoteSnapshot(snap: RemoteMatchSnapshot) {
    if (this.sim && this.role === 'online-guest') {
      this.sim.applyRemoteSnapshot(snap);
      if (snap.cue) {
        this.playCueAudio(snap.cue, 0.7);
      }
    }
  }

  private disposeCurrentSceneEntities() {
    if (this.stadium) {
      this.stadium.dispose();
      this.stadium = null;
    }
    for (const rig of this.playerRigs) {
      this.scene.remove(rig.root);
      rig.dispose();
    }
    this.playerRigs = [];
  }

  private collectLocalInput(): ControlInput {
    let moveX = this.touchMove.x;
    let moveZ = this.touchMove.z;

    if (this.heldKeys.has('KeyW') || this.heldKeys.has('ArrowUp')) moveZ -= 1;
    if (this.heldKeys.has('KeyS') || this.heldKeys.has('ArrowDown')) moveZ += 1;
    if (this.heldKeys.has('KeyA') || this.heldKeys.has('ArrowLeft')) moveX -= 1;
    if (this.heldKeys.has('KeyD') || this.heldKeys.has('ArrowRight')) moveX += 1;

    // In Pro Vertical camera, rotate controls so Up attacks +X
    if (this.cameraMode === 'pro-vertical') {
      const forward = -moveZ;
      const strafe = moveX;
      const dirSign = this.role === 'online-guest' ? -1 : 1;
      moveX = forward * dirSign;
      moveZ = strafe * dirSign;
    }

    const sprint =
      this.heldKeys.has('ShiftLeft') ||
      this.heldKeys.has('ShiftRight') ||
      this.touchButtons.sprint;

    const passPressed =
      this.consumeJustPressed('KeyJ') ||
      this.consumeJustPressed('KeyX') ||
      this.consumeJustPressed('Space') ||
      this.touchButtons.passPressed;

    const throughPressed =
      this.consumeJustPressed('KeyK') ||
      this.consumeJustPressed('KeyE') ||
      this.touchButtons.throughPressed;

    const loftPressed =
      this.consumeJustPressed('KeyU') ||
      this.consumeJustPressed('KeyQ') ||
      this.touchButtons.loftPressed;

    const skillPressed =
      this.consumeJustPressed('KeyC') ||
      this.touchButtons.skillPressed;

    const switchPressed =
      this.consumeJustPressed('Tab') ||
      this.consumeJustPressed('KeyN') ||
      this.touchButtons.switchPressed;

    const shootHeld =
      this.heldKeys.has('KeyL') ||
      this.heldKeys.has('KeyF') ||
      this.heldKeys.has('Enter') ||
      this.touchButtons.shootHeld;

    const shootReleased =
      this.consumeJustPressed('__shoot_up__') ||
      this.touchButtons.shootReleased;

    this.touchButtons.passPressed = false;
    this.touchButtons.throughPressed = false;
    this.touchButtons.loftPressed = false;
    this.touchButtons.skillPressed = false;
    this.touchButtons.switchPressed = false;
    this.touchButtons.shootReleased = false;

    return {
      moveX: Math.max(-1, Math.min(1, moveX)),
      moveZ: Math.max(-1, Math.min(1, moveZ)),
      sprint,
      passPressed,
      throughPressed,
      shootHeld,
      shootReleased,
      shootCharge: 0,
      loftPressed,
      skillPressed,
      switchPressed,
    };
  }

  private consumeJustPressed(code: string): boolean {
    if (this.justPressed.has(code)) {
      this.justPressed.delete(code);
      return true;
    }
    return false;
  }

  private startLoop() {
    const tick = () => {
      const now = performance.now();
      const rawDt = (now - this.lastTime) / 1000;
      this.lastTime = now;
      const dt = Math.min(rawDt, 0.05);
      this.elapsed += dt;

      this.update(dt);
      this.renderer.render(this.scene, this.camera);

      if (this.isSoftwareGl) {
        this.afterDraw(tick);
      } else {
        this.frameId = requestAnimationFrame(tick);
      }
    };

    this.frameId = requestAnimationFrame(tick);
  }

  private afterDraw(cb: () => void) {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (!gl || typeof gl.fenceSync !== 'function') {
      this.frameId = window.setTimeout(cb, 80);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      const state = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private update(dt: number) {
    if (!this.sim) return;

    if (!this.paused) {
      if (this.role === 'title-demo') {
        // Live stadium demo AI vs AI match behind title screen
        const events = this.sim.step(dt, emptyInput(), emptyInput());
        if (this.sim.phase === 'fulltime') {
          this.sim.clockSec = 0;
          this.sim.half = 1;
          this.sim.resetPositionsForKickoff('home');
        }
        this.handleSimEvents(events);
      } else if (this.role === 'local') {
        const input = this.collectLocalInput();
        const events = this.sim.step(dt, input, null);
        this.handleSimEvents(events);
      } else if (this.role === 'online-host') {
        const hostInput = this.collectLocalInput();
        const events = this.sim.step(dt, hostInput, this.remoteGuestInput);
        // Clear edge flags after consuming guest input
        this.remoteGuestInput.passPressed = false;
        this.remoteGuestInput.throughPressed = false;
        this.remoteGuestInput.shootReleased = false;
        this.remoteGuestInput.loftPressed = false;
        this.remoteGuestInput.skillPressed = false;
        this.remoteGuestInput.switchPressed = false;
        this.handleSimEvents(events);

        this.netSyncTimer -= dt;
        if (this.netSyncTimer <= 0 && this.callbacks.onRemoteSnapshotEmit) {
          this.netSyncTimer = 0.038; // ~26Hz authoritative sync
          const snap = this.sim.exportRemoteSnapshot();
          if (events.cue) snap.cue = events.cue;
          this.callbacks.onRemoteSnapshotEmit(snap);
        }
      } else if (this.role === 'online-guest') {
        const guestInput = this.collectLocalInput();
        this.netSyncTimer -= dt;
        if (
          (this.netSyncTimer <= 0 ||
            guestInput.passPressed ||
            guestInput.shootReleased ||
            guestInput.throughPressed ||
            guestInput.loftPressed ||
            guestInput.switchPressed) &&
          this.callbacks.onGuestInputEmit
        ) {
          this.netSyncTimer = 0.04;
          this.callbacks.onGuestInputEmit(guestInput);
        }
      }
    }

    // Sync 3D Player Rigs
    for (let i = 0; i < this.sim.players.length; i++) {
      const sp = this.sim.players[i];
      const rig = this.playerRigs[i];
      if (!rig) continue;

      rig.root.position.x = THREE.MathUtils.lerp(rig.root.position.x, sp.x, Math.min(1, dt * 22));
      rig.root.position.z = THREE.MathUtils.lerp(rig.root.position.z, sp.z, Math.min(1, dt * 22));
      rig.root.rotation.y = sp.rotY;

      rig.activeRing.visible =
        this.role !== 'title-demo' &&
        (sp.index === this.sim.activeHomeIndex ||
          (this.role === 'online-guest' && sp.index === this.sim.activeAwayIndex));
      rig.targetRing.visible =
        this.role !== 'title-demo' &&
        this.role === 'online-guest' &&
        sp.index === this.sim.activeAwayIndex;

      updatePlayerRigAnimation(rig, dt, sp.speed, sp.anim);
    }

    // Sync 3D Match Ball + Rolling Spin + Shadow
    const b = this.sim.ball;
    this.ballGroup.position.set(b.x, b.y + 0.11, b.z);
    this.ballMesh.rotation.z -= b.vx * dt * 1.4;
    this.ballMesh.rotation.x += b.vz * dt * 1.4;

    this.ballShadow.position.set(b.x, 0.02, b.z);
    const heightScale = Math.max(0.45, 1 - b.y * 0.1);
    this.ballShadow.scale.setScalar(heightScale);
    (this.ballShadow.material as THREE.MeshBasicMaterial).opacity = 0.45 * heightScale;

    // Stadium crowd & weather particles & goal net ripple
    if (this.stadium) {
      this.stadium.update(dt, this.elapsed, this.sim.crowdExcitement);

      if (this.netRippleTimer > 0 && this.netRippleSide) {
        this.netRippleTimer -= dt;
        const net =
          this.netRippleSide === 'left'
            ? this.stadium.leftNetGroup
            : this.stadium.rightNetGroup;
        const s = 1 + Math.sin(this.netRippleTimer * 28) * 0.14 * (this.netRippleTimer / 0.8);
        net.scale.set(s, 1, 1);
      } else {
        this.stadium.leftNetGroup.scale.set(1, 1, 1);
        this.stadium.rightNetGroup.scale.set(1, 1, 1);
      }
    }

    // Update Camera Rig
    this.updateCamera(dt);

    // Emit React HUD snapshot throttled (~12Hz)
    if (this.role !== 'title-demo') {
      this.hudTimer -= dt;
      if (this.hudTimer <= 0) {
        this.hudTimer = 0.08;
        const hud = this.sim.getHudSnapshot(this.cameraMode);
        this.callbacks.onHudUpdate(hud);
        if (hud.phase === 'fulltime' && !this.matchEndedSent && this.callbacks.onMatchEnd) {
          this.matchEndedSent = true;
          this.callbacks.onMatchEnd(hud);
        }
      }
    }
  }

  private handleSimEvents(events: SimEvents) {
    if (events.shake) {
      this.shakeIntensity = Math.max(this.shakeIntensity, events.shake);
    }
    if (events.goalNetSide) {
      this.netRippleSide = events.goalNetSide;
      this.netRippleTimer = 0.85;
    }
    if (events.cue && this.role !== 'title-demo') {
      this.playCueAudio(events.cue, events.power ?? 0.6);
    }
  }

  private playCueAudio(cue: NonNullable<SimEvents['cue']>, power: number) {
    if (cue === 'kick' || cue === 'shoot') soundEngine.playKick(power);
    else if (cue === 'post') soundEngine.playPostClang();
    else if (cue === 'whistle') {
      soundEngine.playWhistle(
        this.sim?.phase === 'fulltime'
          ? 'fulltime'
          : this.sim?.phase === 'halftime'
          ? 'double'
          : 'short',
      );
    } else if (cue === 'goal') {
      soundEngine.playCrowdRoar(1.2);
      soundEngine.playWhistle('short');
    } else if (cue === 'save') {
      soundEngine.playKick(0.5);
      soundEngine.playCrowdRoar(0.75);
    }
  }

  private updateCamera(dt: number) {
    if (!this.sim) return;
    const b = this.sim.ball;

    if (this.role === 'title-demo') {
      // Sweeping atmospheric stadium pan for Title Screen
      const angle = this.elapsed * 0.14;
      const radius = 56;
      _camDesired.set(Math.cos(angle) * radius, 22 + Math.sin(angle * 0.7) * 4, Math.sin(angle) * 44);
      _camLook.set(b.x * 0.35, 2.2, b.z * 0.35);
      this.camera.position.lerp(_camDesired, Math.min(1, dt * 3));
      this.camera.lookAt(_camLook);
      return;
    }

    if (this.sim.phase === 'goal') {
      // Dramatic dynamic close-up camera on goalscorer/goal!
      const goalX = b.x > 0 ? HALF_L - 6 : -HALF_L + 6;
      _camDesired.set(goalX, 6.2, b.z + (b.z > 0 ? -12 : 12));
      _camLook.set(b.x, 1.4, b.z);
      this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, _camDesired.x, 3.5, dt);
      this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, _camDesired.y, 3.5, dt);
      this.camera.position.z = THREE.MathUtils.damp(this.camera.position.z, _camDesired.z, 3.5, dt);
      this.camera.lookAt(_camLook);
      return;
    }

    if (this.cameraMode === 'broadcast') {
      // Wide TV broadcast camera: tracks ball smoothly, zooms slightly near penalty boxes
      const boxZoom = Math.max(0, (Math.abs(b.x) - 24) / 28);
      const targetX = b.x * 0.74;
      const targetY = 27.5 - boxZoom * 4.5;
      const targetZ = b.z * 0.42 + 41.5 - boxZoom * 5.0;
      _camDesired.set(targetX, targetY, targetZ);
      _camTarget.set(b.x * 0.88, 0.8, b.z * 0.65);
    } else if (this.cameraMode === 'dynamic') {
      // eFootball-style Dynamic Close-Up camera: closer behind-angle sweep
      const boxZoom = Math.max(0, (Math.abs(b.x) - 20) / 30);
      const targetX = b.x * 0.86 - Math.sign(b.x || 1) * 4.5;
      const targetY = 14.5 - boxZoom * 3.2;
      const targetZ = b.z * 0.68 + 23.5 - boxZoom * 3.5;
      _camDesired.set(targetX, targetY, targetZ);
      _camTarget.set(b.x, 1.1, b.z * 0.82);
    } else {
      // Pro Vertical camera behind attacking direction
      const dir = this.role === 'online-guest' ? -1 : 1;
      _camDesired.set(b.x - dir * 24, 15.5, b.z * 0.65);
      _camTarget.set(b.x + dir * 12, 1.0, b.z * 0.75);
    }

    const dampFactor = this.cameraMode === 'dynamic' ? 5.5 : 4.2;
    this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, _camDesired.x, dampFactor, dt);
    this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, _camDesired.y, dampFactor, dt);
    this.camera.position.z = THREE.MathUtils.damp(this.camera.position.z, _camDesired.z, dampFactor, dt);

    // Subtle decaying impact shake on hard shots / post hits
    if (this.shakeIntensity > 0.005) {
      this.camera.position.x += (Math.random() - 0.5) * this.shakeIntensity;
      this.camera.position.y += (Math.random() - 0.5) * this.shakeIntensity * 0.8;
      this.shakeIntensity *= Math.exp(-9 * dt);
    }

    _camLook.x = THREE.MathUtils.damp(_camLook.x, _camTarget.x, 7.5, dt);
    _camLook.y = THREE.MathUtils.damp(_camLook.y, _camTarget.y, 7.5, dt);
    _camLook.z = THREE.MathUtils.damp(_camLook.z, _camTarget.z, 7.5, dt);
    this.camera.lookAt(_camLook);
  }

  private onKeyDown = (e: KeyboardEvent) => {
    if (e.repeat) return;
    if (
      ['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab'].includes(e.code)
    ) {
      if (this.role !== 'title-demo') {
        e.preventDefault();
      }
    }
    this.heldKeys.add(e.code);
    this.justPressed.add(e.code);
  };

  private onKeyUp = (e: KeyboardEvent) => {
    this.heldKeys.delete(e.code);
    if (e.code === 'KeyL' || e.code === 'KeyF' || e.code === 'Enter') {
      this.justPressed.add('__shoot_up__');
    }
  };

  private onBlur = () => {
    this.heldKeys.clear();
    this.justPressed.clear();
    this.touchMove = { x: 0, z: 0 };
    this.touchButtons.shootHeld = false;
  };

  private onResize = () => {
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
  };

  private bindEvents() {
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onBlur);
    window.addEventListener('resize', this.onResize);
  }

  public dispose() {
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.onBlur);
    window.removeEventListener('resize', this.onResize);

    this.disposeCurrentSceneEntities();
    this.ballTexture.dispose();
    this.ballMesh.geometry.dispose();
    (this.ballMesh.material as THREE.Material).dispose();
    this.ballShadow.geometry.dispose();
    (this.ballShadow.material as THREE.Material).dispose();
    this.envRT.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}

function emptyInput(): ControlInput {
  return {
    moveX: 0,
    moveZ: 0,
    sprint: false,
    passPressed: false,
    throughPressed: false,
    shootHeld: false,
    shootReleased: false,
    shootCharge: 0,
    loftPressed: false,
    skillPressed: false,
    switchPressed: false,
  };
}
