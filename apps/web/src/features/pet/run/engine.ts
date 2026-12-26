import { PET_ART } from "../art";
import { fruitSvg } from "../art/crops";
import { emptyBed, shellHalves } from "../art/newborn";
import { skyOf, type PetId, type Stage } from "../garden";
import type { Actor, Ground, PetLines, Pose } from "./actor";
import { Effects } from "./effects";
import { Terrain } from "./ground";
import { IDLE_ACTS, type Gesture, type IdleAct, type IdleName } from "./idle";
import { between, clamp, easeInOut, pickOne } from "./math";
import { Rig } from "./rig";
import { SKILLS, type Performance } from "./skills";

// Con linh thú chạy quanh trang: vật lý nhỏ (trọng lực, nhảy, bay, bị ném), đứng trên sàn hoặc mép thẻ.
// Trang để yên 45 giây thì nó ngủ, tới 52 giây vòng lặp dừng hẳn; tab ẩn hay màn đang tập trung (đọc câu hỏi, làm bài) cũng dừng.
// Người xem chọn giảm chuyển động: đứng yên một chỗ, không có vòng lặp nào.
const GRAVITY = 1700;
const SLEEP_AFTER = 45_000;
const STOP_AFTER = 52_000;
const BUSY_SCREENS = "[data-workspace], [data-focus-reader], [data-board]";
const YAWN_AFTER = 28_000;
const FIDGET_CHANCE = 0.3;
const FIDGETS = Object.keys(IDLE_ACTS) as IdleName[];
// Con sơ sinh trong giỏ: chạm vào thì mở mắt nhìn ngần này giây rồi ngủ lại.
const PEEK_SECONDS = 5;
const SKILL_CHANCE = { newborn: 0, baby: 0.05, adult: 0.1 };

type State = "idle" | "fidget" | "happy" | "walk" | "crouch" | "jump" | "fall" | "shell" | "fly" | "drag" | "eat" | "skill" | "sleep";
type Goal = Ground & { x: number; isRunning: boolean; toEat?: boolean };
type Food = { node: HTMLElement; x: number; y: number; vx: number; vy: number; el: Element | null; isLanded: boolean };

const AIRBORNE: readonly State[] = ["jump", "fall", "shell", "fly", "drag"];
const INTERRUPTIBLE: readonly State[] = ["idle", "fidget", "walk", "happy", "sleep"];

export type EngineOptions = {
  layer: HTMLElement;
  menu: HTMLElement | null;
  id: PetId;
  stage: Stage;
  lines: PetLines;
  // Bấm một cái vào con vật: mở bảng nhỏ (Vườn, Ẩn).
  onTap: () => void;
};

export class PetEngine implements Actor {
  readonly id: PetId;
  readonly fx: Effects;
  readonly lines: PetLines;
  readonly dust: string;
  x = 0;
  y = 0;
  dir = 1;
  squash = 1;
  hop = 0;
  spin = 0;
  zoom = 1;
  stride = 0;
  phase = 0;
  tail = 1;
  inShell = false;
  isHungry = false;
  // Bảng nhỏ đang mở: đứng yên cho người xem bấm.
  isHeld = false;

  private readonly art;
  private readonly rig: Rig;
  private readonly terrain = new Terrain();
  private readonly events = new AbortController();
  private readonly motionQuery = matchMedia("(prefers-reduced-motion: reduce)");
  private stage: Stage;
  private nextStage: Stage | null = null;
  private state: State = "idle";
  private clock = 0;
  private wait = 1;
  private vx = 0;
  private vy = 0;
  private bounceSpeed = 0;
  private tilt = 0;
  private wobble = 0;
  private face: [number, number] = [0, 0];
  private blinkIn = 2;
  private el: Element | null = null;
  private goal: Goal | null = null;
  private leapTo: [number, number] = [0, 0];
  private aim: number | null = null;
  private flight = { fromX: 0, fromY: 0, toX: 0, duration: 1 };
  private hand = { x: 0, y: 0 };
  private act: Performance | null = null;
  private fidget: IdleAct | null = null;
  private gesture: Gesture | null = null;
  private peek = 0;
  private munch = 0;
  // Vừa ra khỏi trứng hay giỏ: chạm đất thì chào.
  private isNewcomer = false;
  private food: Food | null = null;
  private mouse = { x: 0, y: 0, at: -Infinity };
  private lastTap = 0;
  private lastTouch = performance.now();
  private lastCheck = 0;
  private lastFrame = 0;
  private raf = 0;
  private evolveTimer = 0;

  constructor(private readonly options: EngineOptions) {
    this.id = options.id;
    this.art = PET_ART[options.id];
    this.dust = this.art.dust;
    this.lines = options.lines;
    this.fx = new Effects(options.layer, () => this.isStill);
    this.rig = new Rig(options.layer, options.menu);
    this.stage = options.stage;
    this.dress(options.stage);
    const { left, right, floor } = this.terrain.room();
    this.x = left + (right - left) * between(0.45, 0.8);
    this.y = floor;
    this.listen();
    this.refresh();
  }

  get isStill() {
    return this.motionQuery.matches;
  }
  get isAdult() {
    return this.stage === "adult";
  }
  get width() {
    return this.rig.width;
  }
  get unit() {
    return this.rig.width / 190;
  }
  get pose() {
    return this.rig.pose;
  }

  // --- Phần tài riêng (skills.ts) dùng ---
  setPose(pose: Pose) {
    if (this.stage !== "newborn" && this.rig.pose !== pose) this.rig.setPose(pose);
  }
  show(part: string, visible: boolean) {
    this.rig.show(part, visible);
  }
  eyes(shut: boolean, happy?: boolean) {
    this.rig.eyes(shut, happy);
  }
  yum(open: boolean) {
    this.rig.yum(open);
  }
  talk(text: string, ms?: number) {
    this.rig.talk(text, ms);
  }
  lookAt(x: number, y: number) {
    this.mouse = { x, y, at: performance.now() };
  }
  standing(): Ground {
    return this.terrain.measure(this.el?.isConnected ? this.el : null);
  }

  // --- Điều khiển từ React (pet-layer.tsx) ---

  // Vỏ trứng đã nứt tới đâu (0–1); con trong giỏ thì không có vỏ.
  setWarmth(share: number) {
    if (this.stage === "newborn") this.rig.crack(share);
  }

  private get isEgg() {
    return this.stage === "newborn" && "egg" in this.art.newborn;
  }

  // Cho ăn. Trứng thì cựa mình, con trong giỏ thì tỉnh dậy nhai; con đã ra ngoài thì quả rơi xuống cạnh nó.
  feed() {
    if (this.stage === "newborn") {
      this.wobble = 1.3;
      if (!this.isEgg) {
        this.stir(2.6);
        this.munch = this.isStill ? 0 : 1.6;
        this.talk(pickOne(this.lines.yummy));
      }
      this.wake();
      return;
    }
    if (this.isStill) return this.talk(pickOne(this.lines.yummy));
    this.food?.node.remove();
    const { left, right } = this.terrain.room();
    const x = clamp(this.x + (this.x > (left + right) / 2 ? -1 : 1) * between(70, 130), left, right);
    this.food = { node: this.fx.sprite(fruitSvg(this.art.crop), 0, 0, 26), x, y: Math.max(90, this.y - 190), vx: 0, vy: -160, el: null, isLanded: false };
    if (this.state === "sleep") this.rest(0.2);
    if (this.state === "idle") this.wait = Math.min(this.wait, 0.5);
    this.touch();
  }

  // Lớn lên: đợi ăn xong (hoặc vỏ trứng nứt xong) rồi mới đổi hình.
  setStage(stage: Stage) {
    if (stage === (this.nextStage ?? this.stage)) return;
    this.nextStage = stage;
    if (this.isStill) return this.evolve();
    if (!this.food && this.state !== "eat") {
      window.clearTimeout(this.evolveTimer);
      this.evolveTimer = window.setTimeout(() => this.evolve(), this.stage === "newborn" ? 900 : 300);
    }
  }

  perform() {
    this.lastTouch = performance.now();
    this.showOff();
  }

  // Con vật tự trổ tài thì không tính là có người chạm vào, nếu không nó chẳng bao giờ ngủ.
  private showOff() {
    if (this.stage === "newborn" || !INTERRUPTIBLE.includes(this.state)) return;
    if (this.isStill) return this.talk(this.lines.hello);
    this.goal = null;
    this.vx = 0;
    this.enter("skill");
    this.setPose("front");
    this.act = SKILLS[this.id](this);
    this.wake();
  }

  // Trang đổi (chuyển route, đổi cỡ cửa sổ): đo lại mọi thứ.
  refresh = () => {
    this.terrain.reset();
    this.applyBusy();
    if (!this.isStill) return this.wake();
    cancelAnimationFrame(this.raf);
    this.raf = 0;
    const { left, right, floor } = this.terrain.room();
    this.el = null;
    this.x = clamp(this.x, left, right);
    this.y = floor;
    this.settle();
    this.place(0, 0);
  };

  destroy() {
    this.events.abort();
    cancelAnimationFrame(this.raf);
    window.clearTimeout(this.evolveTimer);
    this.act?.end?.();
    this.rig.remove();
  }

  // --- Sự kiện ---

  private listen() {
    const { signal } = this.events;
    const passive = { passive: true, signal };
    window.addEventListener("pointermove", (event) => {
      this.mouse = { x: event.clientX, y: event.clientY, at: performance.now() };
      this.touch();
    }, passive);
    for (const type of ["scroll", "keydown", "pointerdown"]) addEventListener(type, () => this.touch(), passive);
    addEventListener("resize", this.refresh, { signal });
    document.addEventListener("visibilitychange", () => this.wake(), { signal });
    this.motionQuery.addEventListener("change", this.refresh, { signal });
    this.rig.box.addEventListener("pointerdown", (event) => this.grab(event), { signal });
  }

  // Con sơ sinh mở mắt một lúc. Đứng yên (giảm chuyển động) thì không có vòng lặp để nhắm lại, nên để nó ngủ.
  private stir(seconds: number) {
    if (this.isStill) return;
    this.peek = seconds;
    this.eyes(false);
  }

  private touch() {
    const now = performance.now();
    const wasIdle = now - this.lastTouch > SLEEP_AFTER;
    this.lastTouch = now;
    if (wasIdle && this.state === "sleep") this.rest(between(0.3, 1.5));
    this.wake();
  }

  private grab(event: PointerEvent) {
    if (event.button !== 0) return;
    event.preventDefault();
    const { box } = this.rig;
    const { signal } = this.events;
    const start = { x: event.clientX, y: event.clientY };
    const trail: [number, number, number][] = [];
    let isDragging = false;
    box.setPointerCapture(event.pointerId);
    const move = (at: PointerEvent) => {
      if (this.isStill || (!isDragging && Math.hypot(at.clientX - start.x, at.clientY - start.y) < 6)) return;
      if (!isDragging) {
        isDragging = true;
        this.goal = null;
        this.enter("drag");
        this.setPose("side");
      }
      trail.push([performance.now(), at.clientX, at.clientY]);
      if (trail.length > 6) trail.shift();
      this.hand = { x: at.clientX, y: at.clientY };
      this.wake();
    };
    const drop = () => {
      box.removeEventListener("pointermove", move);
      box.removeEventListener("pointerup", drop);
      box.removeEventListener("pointercancel", drop);
      if (!isDragging) return this.tap();
      const [first, last] = [trail[0], trail[trail.length - 1]];
      const seconds = Math.max(16, performance.now() - first[0]) / 1000;
      this.vx = clamp((last[1] - first[1]) / seconds, -1300, 1300);
      this.vy = clamp((last[2] - first[2]) / seconds, -1300, 1100);
      this.el = null;
      this.aim = null;
      this.enter(this.art.shell && this.stage !== "newborn" && Math.hypot(this.vx, this.vy) > 420 ? "shell" : "fall");
    };
    box.addEventListener("pointermove", move, { signal });
    box.addEventListener("pointerup", drop, { signal });
    box.addEventListener("pointercancel", drop, { signal });
  }

  private tap() {
    const now = performance.now();
    const isDouble = now - this.lastTap < 420;
    this.lastTap = now;
    this.options.onTap();
    if (this.stage === "newborn") {
      this.bounceSpeed = -5;
      this.wobble = 1;
      this.talk(pickOne(this.isEgg ? this.lines.knock : this.lines.stir));
      if (!this.isEgg) this.stir(PEEK_SECONDS);
      return this.wake();
    }
    if (isDouble) return this.perform();
    if (this.isStill || !INTERRUPTIBLE.includes(this.state)) return;
    this.goal = null;
    this.vx = 0;
    this.beHappy();
    this.fx.puff(this.x, this.y - this.width * 0.55, "#f6a9b0", 4, 40);
    this.wake();
  }

  // --- Trạng thái ---

  private dress(stage: Stage) {
    this.stage = stage;
    this.rig.draw(this.id, stage);
    this.terrain.margin = this.width / 2;
    this.terrain.headroom = this.width + 60;
    this.terrain.reset();
  }

  private evolve() {
    const stage = this.nextStage;
    if (!stage) return;
    this.nextStage = null;
    const wasNewborn = this.stage === "newborn";
    const bed = { width: this.width, x: this.x, y: this.y };
    if (this.state === "skill") this.enter("idle");
    this.dress(stage);
    if (this.isStill) return this.refresh();
    this.fx.stars(this.x, this.y - this.width * 0.4);
    if (stage === "newborn") return this.rest(2);
    if (wasNewborn) return this.comeOut(bed);
    this.bounceSpeed = 9;
    if (!AIRBORNE.includes(this.state)) this.beHappy();
    this.talk(this.lines.grown, 2200);
    this.wake();
  }

  // Trứng nứt đôi hoặc con non nhảy ra khỏi giỏ; ổ trống ở lại một lúc.
  private comeOut(bed: { width: number; x: number; y: number }) {
    const { newborn } = this.art;
    const top = bed.y - (184 / 240) * bed.width;
    this.fx.leave(emptyBed(newborn), bed.x - bed.width / 2, top, bed.width);
    if ("egg" in newborn) shellHalves(newborn).forEach((half, index) => this.fx.shard(half, bed.x, top + bed.width * (index ? 0.52 : 0.3), bed.width * 0.38, index ? 1 : -1));
    const { left, right } = this.terrain.room();
    this.dir = bed.x > (left + right) / 2 ? -1 : 1;
    this.y = bed.y - 12;
    this.vx = this.dir * 130;
    this.vy = -640;
    this.el = null;
    this.goal = null;
    this.aim = null;
    this.isNewcomer = true;
    this.enter("jump");
    this.setPose("front");
    this.wake();
  }

  private enter(state: State) {
    if (this.state === "skill" && state !== "skill") {
      this.act?.end?.();
      this.act = null;
      this.settle();
    }
    if (this.state === "fidget" && state !== "fidget") {
      this.gesture = null;
      this.squash = 1;
    }
    this.state = state;
    this.clock = 0;
    if (state !== "sleep" && this.stage !== "newborn" && this.rig.isShut) this.eyes(false);
    if (state !== "eat" && state !== "skill") this.yum(false);
    if (state !== "fly") this.show("cloud", false);
  }

  // Bỏ mọi thứ mà tài riêng đã chỉnh.
  private settle() {
    this.hop = 0;
    this.spin = 0;
    this.zoom = 1;
    this.squash = 1;
    this.stride = 0;
    this.tail = 1;
    this.inShell = false;
  }

  private rest(seconds: number) {
    this.enter("idle");
    this.wait = seconds;
    this.setPose("front");
    this.vx = 0;
    this.goal = null;
  }

  private beHappy() {
    this.enter("happy");
    this.setPose("front");
    this.eyes(true, true);
  }

  private start(name: IdleName) {
    this.enter("fidget");
    this.setPose("front");
    this.fidget = IDLE_ACTS[name];
  }

  // Một nhịp của cử chỉ lúc rảnh.
  private gesturing(dt: number) {
    const act = this.fidget;
    if (!act || this.clock > act.duration) return this.rest(between(0.6, 1.8));
    const next = act.at(this.clock);
    if (Boolean(next.isShut) !== this.rig.isShut) this.eyes(Boolean(next.isShut));
    if (Boolean(next.isOpen) !== Boolean(this.gesture?.isOpen)) this.yum(Boolean(next.isOpen));
    if (act.burst && this.clock >= act.burst && this.clock - dt < act.burst) this.fx.puff(this.x, this.y - this.width * 0.36, this.dust, 6, 14);
    this.squash = next.squash ?? 1;
    this.gesture = next;
  }

  private doze() {
    if (this.stage === "newborn" || !["idle", "fidget", "walk", "happy"].includes(this.state)) return;
    this.goal = null;
    this.vx = 0;
    this.enter("sleep");
    this.setPose("front");
    this.eyes(true);
  }

  // Đứng yên xong thì làm gì tiếp.
  private decide(now: number) {
    if (this.stage === "newborn") return void (this.wait = 2);
    if (this.food?.isLanded) {
      const ground = this.terrain.measure(this.food.el);
      const x = clamp(this.food.x - 12 * Math.sign(this.food.x - this.x), ground.left, ground.right);
      return this.go({ ...ground, x, isRunning: true, toEat: true });
    }
    const here = this.standing();
    const others = this.terrain.all(now).filter((ground) => ground.el !== this.el);
    const roll = Math.random();
    if (this.isHungry && roll < 0.1) return this.say(this.lines.hungry);
    if (roll > 0.96 && skyOf(new Date().getHours()) === "night") return this.say(this.lines.night);
    if (Math.random() < SKILL_CHANCE[this.stage]) return this.showOff();
    if (Math.random() < FIDGET_CHANCE) return this.start(now - this.lastTouch > YAWN_AFTER ? "yawn" : pickOne(FIDGETS));
    if (this.mouse.at > now - 4000 && roll < 0.3) {
      const near = others.filter((ground) => ground.y > this.mouse.y && this.mouse.x > ground.left && this.mouse.x < ground.right).sort((a, b) => a.y - b.y)[0];
      if (near) return this.go({ ...near, x: this.mouse.x, isRunning: true });
    }
    if (roll < 0.62 || others.length === 0) {
      let x = between(here.left, here.right);
      if (Math.abs(x - this.x) < 60) x = this.x < (here.left + here.right) / 2 ? here.right : here.left;
      return this.go({ ...here, x, isRunning: Math.random() < 0.45 });
    }
    if (roll < 0.92) {
      const ground = pickOne(others);
      return this.go({ ...ground, x: between(ground.left, ground.right), isRunning: false });
    }
    this.beHappy();
  }

  private say(lines: string[]) {
    this.wait = 2.5;
    this.talk(pickOne(lines));
  }

  private go(goal: Goal) {
    this.goal = goal;
    this.setPose("side");
    if (goal.el === this.el) return this.enter("walk");
    if (this.art.fly) {
      const distance = Math.hypot(goal.x - this.x, goal.y - this.y);
      this.flight = { fromX: this.x, fromY: this.y, toX: goal.x, duration: clamp(distance / 330, 0.9, 3) };
      this.enter("fly");
      if (this.art.fly === "cloud") this.show("cloud", true);
      return;
    }
    if (this.art.shell && goal.y < this.y - 20) return this.leap(goal.x, goal.y, "shell");
    this.leapTo = [goal.x, goal.y];
    this.enter("crouch");
  }

  private leap(x: number, y: number, state: "jump" | "shell") {
    const up = Math.max(0, this.y - y) + between(40, 64) * (this.art.hop ?? 1);
    const rise = Math.sqrt((2 * up) / GRAVITY);
    const fall = Math.sqrt((2 * Math.max(4, up - (this.y - y))) / GRAVITY);
    this.vy = -Math.sqrt(2 * GRAVITY * up);
    this.vx = (x - this.x) / (rise + fall);
    this.dir = this.vx < 0 ? -1 : 1;
    this.aim = y;
    this.el = null;
    this.fx.puff(this.x, this.y, this.dust, 4, 12);
    this.enter(state);
    this.setPose("side");
    this.bounceSpeed = 5;
  }

  private land(ground: Ground) {
    this.y = ground.y;
    this.el = ground.el;
    this.bounceSpeed = -Math.min(9, 3 + Math.abs(this.vy) / 220);
    this.fx.puff(this.x, this.y, this.dust, 6, 16);
    this.vy = 0;
    this.aim = null;
    if (this.isNewcomer) {
      this.isNewcomer = false;
      this.vx = 0;
      this.beHappy();
      this.talk(this.lines.hello, 2200);
    } else if (this.goal && this.goal.el === ground.el) this.enter("walk");
    else this.rest(between(0.4, 1.2));
  }

  // Mặt đất vừa chạm khi rơi từ fromY xuống y hiện tại.
  private landing(fromY: number, now: number) {
    if (this.vy < 0) return undefined;
    return this.terrain.all(now).find((ground) => fromY <= ground.y + 2 && this.y >= ground.y && (ground.el === null || (this.x > ground.left - 6 && this.x < ground.right + 6)) && (this.aim === null || ground.y >= this.aim - 6));
  }

  private lostGround() {
    this.el = null;
    this.y = clamp(this.y, this.terrain.headroom, this.terrain.room().floor - 10);
    this.vx = 0;
    this.vy = 0;
    this.goal = null;
    this.aim = null;
    this.enter("fall");
    this.setPose("side");
  }

  private keepInside(bounce: number) {
    const { left, right } = this.terrain.room();
    if (this.x >= left && this.x <= right) return false;
    this.x = clamp(this.x, left, right);
    this.vx *= -bounce;
    return true;
  }

  // --- Từng khung hình ---

  private step(dt: number, now: number) {
    this.clock += dt;
    if (!AIRBORNE.includes(this.state)) {
      if (this.el && !this.el.isConnected) this.lostGround();
      else {
        const ground = this.standing();
        if (this.terrain.isVisible(ground)) {
          this.y = ground.y;
          this.x = clamp(this.x, ground.left, ground.right);
        } else this.lostGround();
      }
    }
    const fromY = this.y;
    let stride = 0;
    let tilt = 0;
    switch (this.state) {
      case "idle":
        if (this.stage === "newborn") this.nap(dt);
        if (!this.isHeld) this.wait -= dt;
        if (this.wait <= 0) this.decide(now);
        break;
      case "fidget":
        this.gesturing(dt);
        break;
      case "happy":
        this.squash = 1 + Math.sin(this.clock * 16) * 0.05;
        this.hop = this.clock < 0.75 ? Math.abs(Math.sin(this.clock * 8.4)) * 26 * this.unit : 0;
        if (this.clock > 1.2) this.rest(between(0.6, 1.8));
        break;
      case "walk":
        [stride, tilt] = this.walk(dt);
        break;
      case "crouch":
        this.squash = 1 - Math.min(0.2, this.clock * 1.4);
        this.dir = this.leapTo[0] < this.x ? -1 : 1;
        if (this.clock > 0.16) {
          this.squash = 1;
          this.leap(...this.leapTo, "jump");
        }
        break;
      case "jump":
      case "fall": {
        this.fly(dt);
        stride = -26;
        tilt = this.pose === "front" ? 0 : clamp(this.vy / 42, -22, 18);
        const ground = this.landing(fromY, now);
        if (ground) this.land(ground);
        this.keepInside(0.5);
        break;
      }
      case "shell":
        this.roll(dt, fromY, now);
        break;
      case "fly":
        stride = -14;
        tilt = this.glide(dt, fromY);
        break;
      case "drag": {
        const dx = this.hand.x - this.x;
        this.x += dx * Math.min(1, dt * 22);
        this.y += (this.hand.y + this.width * 0.42 - this.y) * Math.min(1, dt * 22);
        tilt = clamp(dx * 0.7, -26, 26);
        this.phase += dt * 16;
        stride = 16;
        break;
      }
      case "eat":
        this.chew();
        break;
      case "skill":
        if (!this.act || this.clock > this.act.duration) {
          this.eyes(false);
          this.rest(between(0.8, 2));
          break;
        }
        this.act.run(this.clock, dt);
        stride = this.stride;
        break;
      case "sleep":
        if (this.clock > 1.5 && Math.random() < dt * 0.6) this.fx.snore(this.x + this.width * 0.18, this.y - this.width * 0.62);
        break;
    }
    // Lò xo co giãn khi tiếp đất.
    if (!["happy", "fidget", "crouch", "eat", "skill"].includes(this.state)) {
      this.hop = 0;
      this.bounceSpeed += (1 - this.squash) * 420 * dt - this.bounceSpeed * 11 * dt;
      this.squash = clamp(this.squash + this.bounceSpeed * dt, 0.68, 1.25);
    }
    this.tilt += ((this.stage === "newborn" ? 0 : tilt) - this.tilt) * Math.min(1, dt * 12);
    this.place(dt, stride);
  }

  // Con sơ sinh trong giỏ: ngủ, thỉnh thoảng thở ra chữ z; bị chạm thì nhìn quanh rồi ngủ lại.
  private nap(dt: number) {
    if (this.isEgg) return;
    if (this.munch > 0) {
      this.munch -= dt;
      this.yum(this.munch > 0 && Math.sin(this.munch * 20) > 0);
    }
    if (this.peek > 0) {
      this.peek -= dt;
      if (this.peek <= 0) this.eyes(true);
    } else if (Math.random() < dt * 0.35) this.fx.snore(this.x + this.width * 0.2, this.y - this.width * 0.6);
  }

  private fly(dt: number) {
    this.vy += GRAVITY * dt;
    this.x += this.vx * dt;
    this.y += this.vy * dt;
  }

  private walk(dt: number): [number, number] {
    const { goal } = this;
    if (!goal) {
      this.rest(1);
      return [0, 0];
    }
    const slow = this.art.slow ?? 1;
    const speed = (goal.isRunning ? 190 : 72) * slow * (this.art.quick ?? 1) * (this.isAdult ? 1.15 : 1);
    const distance = goal.x - this.x;
    this.dir = distance < 0 ? -1 : 1;
    this.vx += (this.dir * speed - this.vx) * Math.min(1, dt * 9);
    if (Math.abs(distance) < Math.abs(this.vx) * dt + 3) {
      this.vx = 0;
      if (goal.toEat && this.food) {
        this.goal = null;
        this.enter("eat");
        this.yum(true);
      } else this.rest(between(0.8, 3.2));
      return [0, 0];
    }
    this.x += this.vx * dt;
    this.phase += dt * Math.abs(this.vx) * (goal.isRunning ? 0.08 : 0.12) * (slow < 1 ? 1.5 : 1);
    if (!goal.isRunning) return [22, 0];
    if (Math.random() < dt * 7) this.fx.puff(this.x - this.dir * 20, this.y, this.dust, 1, 10);
    return [34, 4];
  }

  // Rùa rụt vào mai: lăn, nảy, chạm tường thì bật lại.
  private roll(dt: number, fromY: number, now: number) {
    this.fly(dt);
    this.spin += this.vx * dt * 1.6;
    if (this.keepInside(0.7)) this.fx.puff(this.x, this.y - 14, this.dust, 3);
    const ground = this.landing(fromY, now);
    if (!ground) return;
    this.y = ground.y;
    if (this.vy > 260 && this.aim === null) {
      this.vy *= -0.42;
      this.fx.puff(this.x, this.y, this.dust, 4, 14);
      return;
    }
    this.vy = 0;
    this.vx *= 1 - Math.min(1, dt * 2.2);
    if (this.aim !== null || Math.abs(this.vx) < 40) {
      this.spin = 0;
      this.land(ground);
    }
  }

  // Bay theo đường cong tới chỗ đậu.
  private glide(dt: number, fromY: number) {
    const target = this.goal ? this.terrain.measure(this.goal.el) : null;
    if (!target || (target.el && (!target.el.isConnected || !this.terrain.isVisible(target)))) {
      this.lostGround();
      return 0;
    }
    const { fromX, fromY: startY, toX, duration } = this.flight;
    const progress = Math.min(1, this.clock / duration);
    const e = easeInOut(progress);
    const x = clamp(fromX + (toX - fromX) * e, target.el ? 0 : target.left, innerWidth);
    if (Math.abs(x - this.x) > 0.2) this.dir = x < this.x ? -1 : 1;
    this.x = x;
    const peak = Math.max(this.terrain.headroom - 40, Math.min(startY, target.y) - 70);
    this.y = (1 - e) ** 2 * startY + 2 * e * (1 - e) * peak + e * e * target.y + Math.sin(this.clock * 5) * 5 * Math.sin(progress * Math.PI);
    const isWing = this.art.fly === "wing";
    if (Math.random() < dt * 9) this.fx.puff(this.x - this.dir * 26, this.y - (isWing ? 24 : 4), isWing ? pickOne(["#fbcb55", "#f68f42"]) : "#dbe7f7", 1, 16);
    if (progress === 1) {
      this.vy = 120;
      this.land(target);
      return 0;
    }
    return clamp((this.y - fromY) / dt / 26, -16, 14);
  }

  private chew() {
    this.squash = 1 + Math.sin(this.clock * 22) * 0.035;
    if (this.food && this.clock > 0.35) this.food.node.style.scale = String(Math.max(0, 1 - (this.clock - 0.35) / 1.1));
    if (this.clock <= 1.5) return;
    this.food?.node.remove();
    this.food = null;
    this.fx.stars(this.x, this.y - this.width * 0.4);
    this.talk(pickOne(this.lines.yummy));
    this.beHappy();
    if (this.nextStage) this.evolveTimer = window.setTimeout(() => this.evolve(), 700);
  }

  private dropFood(dt: number, now: number) {
    const { food } = this;
    if (!food) return;
    if (food.isLanded) {
      const ground = this.terrain.measure(food.el);
      // Chỗ quả nằm trôi khỏi màn hình hay biến mất: rơi lại từ trên.
      if (food.el && (!food.el.isConnected || !this.terrain.isVisible(ground))) Object.assign(food, { isLanded: false, el: null, vy: 0, y: this.terrain.headroom });
      else food.y = ground.y;
    } else {
      const fromY = food.y;
      food.vy += GRAVITY * dt;
      food.y += food.vy * dt;
      const ground = this.terrain.all(now).find((g) => food.vy > 0 && fromY <= g.y && food.y >= g.y && food.x > g.left - 1 && food.x < g.right + 1);
      if (ground) {
        food.y = ground.y;
        if (food.vy > 240) food.vy *= -0.38;
        else Object.assign(food, { isLanded: true, el: ground.el });
      }
    }
    food.node.style.transform = `translate3d(${food.x - 13}px, ${food.y - 24}px, 0)`;
  }

  private place(dt: number, stride: number) {
    const { state, pose } = this;
    const time = performance.now() / 1000;
    const isAirborne = AIRBORNE.includes(state);
    const flip = pose === "side" ? this.dir : 1;
    const turn = state === "shell" || state === "skill" ? this.spin : this.tilt * flip;
    this.wobble *= Math.max(0, 1 - dt * 1.2);
    const wobble = this.isStill || this.stage !== "newborn" ? 0 : Math.sin(time * 18) * 9 * this.wobble + Math.sin(time * 2) * 1.2;
    // Mặt quay theo con trỏ.
    const dx = this.mouse.x - this.x;
    const dy = this.mouse.y - (this.y - this.width * 0.55);
    const distance = Math.hypot(dx, dy) || 1;
    const isWatching = !this.isStill && this.mouse.at > performance.now() - 6000 && state !== "sleep" && !this.rig.isShut;
    const faceX = (pose === "side" ? 5 * this.dir : 0) + (isWatching ? (dx / distance) * Math.min(5, distance / 40) : 0);
    const faceY = (isWatching ? (dy / distance) * Math.min(4, distance / 60) : 0) + (state === "eat" ? 7 : 0);
    this.face[0] += (faceX - this.face[0]) * Math.min(1, dt * 9);
    this.face[1] += (faceY - this.face[1]) * Math.min(1, dt * 9);
    this.blinkIn -= dt;
    if (this.blinkIn < 0) this.blinkIn = between(1.8, 5);

    const below = isAirborne ? this.terrain.all(performance.now()).filter((ground) => ground.y >= this.y - 4 && this.x > ground.left - 8 && this.x < ground.right + 8).sort((a, b) => a.y - b.y)[0] : undefined;
    const groundY = below?.y ?? this.y;
    // Con sơ sinh sắp ngủ lại thì mí mắt sụp dần.
    const drowsy = this.stage === "newborn" && this.peek > 0 ? clamp(this.peek / 1.2, 0.1, 1) : 1;
    this.rig.place({
      dt: this.isStill ? 0 : dt,
      x: this.x,
      y: this.y,
      width: this.width,
      pose,
      dir: this.dir,
      state,
      hop: this.hop,
      squash: this.squash,
      zoom: this.zoom,
      turn: this.stage === "newborn" && !this.isEgg ? wobble * 0.3 : turn,
      pivot: state === "shell" || this.inShell ? "44% 66%" : state === "skill" && this.id === "lan" && this.hop > 0 ? "50% 58%" : "50% 92%",
      stride,
      phase: this.phase,
      tail: this.tail,
      isHidden: state === "shell" || this.inShell,
      isAirborne: isAirborne && state !== "fly",
      isFlying: state === "fly",
      speed: Math.abs(this.vx),
      face: this.face,
      gesture: this.gesture,
      lid: !this.isStill && this.blinkIn < 0.13 ? 0.1 : drowsy,
      wobble,
      shadow: { y: groundY, height: isAirborne && !below ? 999 : groundY - this.y + this.hop },
      time: this.isStill ? 0 : time,
    });
  }

  // Màn đang cần tập trung: ẩn hẳn con vật.
  private applyBusy() {
    const isBusy = document.querySelector(BUSY_SCREENS) !== null;
    this.options.layer.parentElement?.toggleAttribute("data-busy", isBusy);
    return isBusy;
  }

  private frame = (now: number) => {
    const dt = clamp((now - this.lastFrame) / 1000, 0.001, 0.034);
    this.lastFrame = now;
    if (now - this.lastCheck > 500) {
      this.lastCheck = now;
      if (this.applyBusy()) {
        this.raf = 0;
        return;
      }
    }
    this.dropFood(dt, now);
    this.step(dt, now);
    const idleFor = now - this.lastTouch;
    if (idleFor > SLEEP_AFTER) this.doze();
    const isAsleep = idleFor > STOP_AFTER && !this.food && (this.state === "sleep" || this.stage === "newborn");
    this.raf = document.hidden || this.isStill || isAsleep ? 0 : requestAnimationFrame(this.frame);
  };

  private wake() {
    if (this.raf || document.hidden || this.isStill) return;
    this.lastFrame = performance.now();
    this.lastCheck = 0;
    this.raf = requestAnimationFrame(this.frame);
  }
}
