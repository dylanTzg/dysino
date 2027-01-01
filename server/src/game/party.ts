import {
  modes,
  partyCapacity,
  series,
  seats,
  gates,
  stools,
  spills,
  peels,
  stationsBar,
  type PartyState,
  type Runner,
  type Visitor,
  type Point,
  type Mode,
} from "@blackjack/shared";

const dt = 1 / 30;
const pick = <T>(a: T[]) => a[Math.floor(Math.random() * a.length)]!;
const dist = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.z - b.z);
const origin = { x: 0, z: 0 };
type Input = Point & { action: boolean; jump: boolean; grab: boolean };
const idle = (): Input => ({ x: 0, z: 0, action: false, jump: false, grab: false });
function makePlayer(v: Pick<Visitor, "id" | "name" | "seat" | "extra" | "skin">, bot = false): Runner {
  return {
    id: v.id,
    name: v.name,
    seat: v.seat,
    skin: v.skin,
    extra: v.extra,
    bot,
    x: 0,
    z: 0,
    y: 0,
    vx: 0,
    vz: 0,
    vy: 0,
    score: 0,
    points: 0,
    out: false,
    cool: 0,
    stun: 0,
    carry: -1,
    heldBy: "",
    hold: 0,
    award: 0,
    line: "",
  };
}
// Disques de même masse : séparation puis impulsion sur la normale du choc.
export function collide(a: Runner, b: Runner) {
  const d = dist(a, b);
  if (d >= 0.96 || Math.abs(a.y - b.y) > 1) return;
  const x = d ? (a.x - b.x) / d : 1,
    z = d ? (a.z - b.z) / d : 0;
  const overlap = (0.96 - d) / 2;
  a.x += x * overlap;
  a.z += z * overlap;
  b.x -= x * overlap;
  b.z -= z * overlap;
  const impulse = Math.max(0, ((b.vx - a.vx) * x + (b.vz - a.vz) * z) * 0.84);
  a.vx += x * impulse;
  a.vz += z * impulse;
  b.vx -= x * impulse;
  b.vz -= z * impulse;
}
export class Party {
  s: PartyState = {
    phase: "lobby",
    game: "bomb",
    mode: "party",
    round: 0,
    players: [],
    remaining: 0,
    elapsed: 0,
    carrier: "",
    bird: { ...origin },
    signal: "",
    label: "",
    radius: 5,
    objects: [],
    order: 0,
    served: 0,
    goal: 0,
  };
  private input = new Map<string, Input>();
  private votes = new Map<string, string>();
  private secret = "";
  private culprit = "";
  private timer = 0;
  private lock = 0;
  private effect = "";
  private lastInput = new Map<string, number>();
  private next = 0;
  private jumps=new Map<string,number>();
  private startCount = 0;
  private roles = new Map<string, string>();
  constructor(private pay: (id: string, n: number) => boolean = () => false) {}
  get humans() {
    return this.s.players.filter((p) => !p.bot);
  }
  get active() {
    return this.s.players.filter((p) => !p.out);
  }
  get social() {
    return this.s.game === "spy" || this.s.game === "court";
  }
  join(v: Visitor) {
    if (this.s.phase !== "lobby" || this.s.players.length>=partyCapacity || this.s.players.some((p) => p.id === v.id)) return false;
    // Le numéro de place du salon peut dépasser le nombre de couleurs de l’arène.
    let seat=v.seat%partyCapacity;
    while(this.s.players.some(p=>p.seat===seat)) seat=(seat+1)%partyCapacity;
    this.s.players.push(makePlayer({...v,seat}));
    return true;
  }
  leave(id: string) {
    const s = this.s;
    this.input.delete(id);
    this.lastInput.delete(id);
    this.jumps.delete(id);
    const leaver = s.players.find((p) => p.id === id);
    if (!leaver)return;
    this.release(leaver);
    s.players = s.players.filter((p) => p.id !== id);
    if (!this.humans.length) {
      s.players = [];
      s.phase = "lobby";
      this.roles.clear();
      this.votes.clear();
      return;
    }
    if (s.phase === "lobby" || s.phase === "done") return;
    if(s.game==="bar"){s.goal=Math.max(s.served,4+s.players.length*2);return}
    if (this.social || s.players.length < 2) {
      s.phase = "done";
      s.label = "Partie interrompue · un joueur est parti";
      return;
    }
    if (s.carrier === id) s.carrier = s.game === "bomb" ? (this.active[0]?.id ?? "") : "";
    if (s.game === "chairs" && (s.phase === "play" || s.phase==="ready") && !leaver.out) this.resetChairs();
  }
  view(id: string) {
    return { ...this.s, role: this.roles.get(id) ?? "", voted: this.votes.has(id) };
  }
  command(id: string, d: any) {
    const s = this.s,
      p = s.players.find((p) => p.id === id);
    if (!p || !d || typeof d !== "object") return;
    if (s.players[0] === p) {
      if (d.type === "reset" && s.phase === "done") {
        s.players = this.humans;
        s.phase = "lobby";
        s.label = "";
        this.roles.clear();
        return;
      }
      if (s.phase === "lobby") {
        if (d.type === "mode" && typeof d.mode === "string" && Object.hasOwn(modes, d.mode))
          s.mode = d.mode as Mode;
        if (d.type === "start") {
          if ((s.mode === "spy" || s.mode === "court") && s.players.length < 3) return;
          this.startCount = s.players.length;
          if (s.players.length === 1 && s.mode !== "bar") {
            for (let i = 1; i <= 2; i++)
              s.players.push(
                makePlayer(
                  {
                    id: "bot" + i,
                    name: i === 1 ? "Gérard" : "La Frite",
                    seat: (p.seat + i) % partyCapacity,
                    skin: i === 1 ? "jade" : "goldtn",
                    extra: "",
                  },
                  true,
                ),
              );
          }
          s.round = 0;
          s.players.forEach((p) => {
            p.points = 0;
            p.award = 0;
          });
          this.round();
        }
        return;
      }
    }
    if (s.phase === "vote" && d.type === "vote" && !this.votes.has(id)) {
      if (
        s.game === "spy"
          ? s.players.some((q) => q.id === d.value && q !== p)
          : ["Coupable", "Innocent"].includes(d.value)
      )
        this.votes.set(id, d.value);
      return;
    }
    if(s.phase==="ready" && !this.social && d.type==="input"){
      if([d.x,d.z].every(v=>Number.isFinite(v)&&Math.abs(v)<=1)){
        this.input.set(id,{...idle(),x:d.x,z:d.z});
        this.lastInput.set(id,0);
      }
      return;
    }
    if (s.phase !== "play" || p.out || (s.game==="chairs"&&p.carry>=0)) return;
    if (this.social) {
      if (d.type === "line" && typeof d.text === "string" && !p.line)
        p.line = d.text.trim().slice(0, 150);
      return;
    }
    if (d.type !== "input" || ![d.x, d.z].every((v) => Number.isFinite(v) && Math.abs(v) <= 1)) return;
    this.lastInput.set(id, s.elapsed);
    const old = this.input.get(id);
    this.input.set(id, {
      x: d.x,
      z: d.z,
      action: !!old?.action || d.action === true,
      grab: !!old?.grab || d.grab === true,
      jump: !!old?.jump || d.jump === true,
    });
  }
  private resetChairs() {
    const s = this.s;
    s.signal = "Danse";
    s.countdown=undefined;
    this.timer = 3 + Math.random() * 3;
    s.objects = seats(Math.max(0, this.active.length - 1)).map(() => -1);
    this.active.forEach((p,i) => {
      const a=i*Math.PI*2/this.active.length;
      Object.assign(p,{x:3.3*Math.cos(a),z:3.3*Math.sin(a),y:0,vx:0,vy:0,vz:0,cool:0,stun:0});
      this.input.delete(p.id);this.jumps.delete(p.id);
      p.carry = -1;
    });
  }
  private round() {
    const s = this.s;
    s.game = s.mode === "party" ? series[s.round] : s.mode;
    this.roles.clear();
    this.votes.clear();
    this.input.clear();
    this.lastInput.clear();
    this.jumps.clear();
    Object.assign(s, {
      phase: "ready",
      remaining: 3,
      elapsed: 0,
      countdown:undefined,
      label: "",
      signal: "",
      carrier: "",
      radius: 5,
      order: Math.floor(Math.random() * 3),
      goal: 4 + s.players.length * 2,
      served: 0,
      objects: [],
      bird: { ...origin },
    });
    this.lock = 0;
    this.next = 8;
    this.timer = 5 + Math.random() * 5;
    s.players.forEach((p, i) => {
      const a = (2 * Math.PI * i) / s.players.length;
      Object.assign(p, {
        ...makePlayer(p, p.bot),
        points: p.points,
        x: 3.3 * Math.cos(a),
        z: 3 * Math.sin(a),
      });
      if (s.game === "sun") {
        p.x = (i - (s.players.length - 1) / 2) * 1.7;
        p.z = 4;
      }
      if (s.game === "race") {
        p.x = -3.4 + Math.floor(i / 3) * 1.03;
        p.z = 2 + (i % 3) * 1.04;
      }
    });
    const chosen = pick(s.players);
    if (s.game === "bomb") s.carrier = chosen.id;
    if (s.game === "chairs") this.resetChairs();
    if (s.game === "lava") {
      s.objects = stools.map((_, i) => i);
      for(let i=s.objects.length-1;i>0;i--){
        const j=Math.floor(Math.random()*(i+1));
        [s.objects[i],s.objects[j]]=[s.objects[j],s.objects[i]];
      }
    }
    if (s.game === "sun") {
      s.signal = "Vert";
      this.timer = 1.5;
    }
    if (this.social) {
      this.culprit = chosen.id;
      this.secret = pick([
        "Raclette",
        "Claquettes",
        "Karaoké",
        "Ascenseur",
        "Dentiste",
        "Camping",
        "Croissant",
        "Pigeon",
        "Jacuzzi",
        "Trampoline",
      ]);
      s.label =
        s.game === "court"
          ? chosen.name +
            " " +
            pick([
              "a vendu le canapé du casino sur Internet.",
              "a mis un turbo sur les toilettes.",
              "a remplacé le croupier par un poulet.",
              "a parié le loyer sur un grille-pain.",
            ])
          : "Un indice par personne. Garde ton mot secret !";
      s.players.forEach((p, i) =>
        this.roles.set(
          p.id,
          s.game === "spy"
            ? p === chosen
              ? "Imposteur"
              : this.secret
            : p === chosen
              ? "Accusé"
              : ((i + s.players.length - s.players.indexOf(chosen)) % s.players.length) % 2
                ? "Procureur"
                : "Défense",
        ),
      );
    }
  }
  private finish(label: string) {
    const s = this.s;
    if (!this.social && s.phase === "play") {
      this.effect = label;
      s.phase = "finish";
      s.remaining = 1.35;
      s.signal = s.game === "bomb" ? "BOUM !" : "Terminé !";
      return;
    }
    s.label = label;
    const coop = s.game === "bar";
    if (!this.social && !coop) {
      const ranked = [...s.players].sort((a, b) => b.score - a.score);
      ranked.forEach((p) => (p.points += ranked.length - ranked.findIndex((q) => q.score === p.score)));
      const best = ranked.filter((p) => p.score === ranked[0].score);
      s.label =
        label +
        " · " +
        (best.length === ranked.length ? "Égalité" : best.map((p) => p.name).join(" & ") + " en tête");
    }
    if (s.mode === "party" && s.round < series.length - 1) {
      s.phase = "break";
      s.remaining = 5;
      return;
    }
    s.phase = "done";
    s.remaining = 0;
    if (s.mode === "party" && this.startCount >= 2 && this.humans.length === this.startCount) {
      const ranked = [...this.humans].sort((a, b) => b.points - a.points);
      ranked.forEach((p) => {
        const tied = ranked.filter((q) => q.points === p.points);
        const first = ranked.indexOf(tied[0]);
        const n = Math.floor(
          [200, 100, 50].slice(first, first + tied.length).reduce((a, b) => a + b, 0) / tied.length,
        );
        if (n && this.pay(p.id, n)) p.award = n;
      });
    }
  }
  private verdict() {
    const s = this.s;
    const count = (id: string) => [...this.votes.values()].filter((v) => v === id).length;
    const top = Math.max(...s.players.map((p) => count(p.id)));
    const found =
      s.game === "spy"
        ? top > 0 &&
          count(this.culprit) === top &&
          s.players.filter((p) => count(p.id) === top).length === 1
        : count("Coupable") > count("Innocent");
    const name = s.players.find((p) => p.id === this.culprit)!.name;
    if (s.game === "spy")
      s.players.forEach((p) => (p.points = Number((p.id === this.culprit) !== found)));
    this.finish(
      s.game === "spy"
        ? (found ? "Démasqué ! " : "Bien bluffé ! ") + name + " était l’imposteur · " + this.secret
        : name +
            (found ? " condamné à nettoyer les WC !" : " acquitté !") +
            " (" +
            count("Coupable") +
            " contre " +
            count("Innocent") +
            ")",
    );
  }
  private bot(p: Runner): Input {
    const s = this.s;
    const rival =
      this.active.filter((q) => q !== p).sort((a, b) => dist(p, a) - dist(p, b))[0] ?? origin;
    let target: Point = rival;
    if (s.game === "bomb" && s.carrier !== p.id){
      const danger=s.players.find(q=>q.id===s.carrier)??rival;
      target={x:-danger.x+Math.sin(s.elapsed+p.seat),z:-danger.z+Math.cos(s.elapsed+p.seat)};
    }
    if (s.game === "race") target = gates[p.score % 4];
    if (s.game === "bird")
      target =
        p.id === s.carrier
          ? { x: 4 * Math.cos(s.elapsed), z: 3 * Math.sin(s.elapsed) }
          : (s.players.find((q) => q.id === s.carrier) ?? s.bird);
    if (s.game === "sun") target = s.signal === "Vert" ? { x: p.x, z: -5 } : p;
    if (s.game === "lava")
      target = s.objects.slice(s.objects.length>1&&this.next-s.elapsed<1.6?1:0).map((i) => stools[i]).sort((a, b) => dist(a, p) - dist(b, p))[0] ?? origin;
    if (s.game === "chairs")
      target =
        s.signal === "STOP"
          ? (seats(s.objects.length).filter((_, i) => s.objects[i] < 0).sort((a,b)=>dist(p,a)-dist(p,b))[0] ?? origin)
          : { x: 3 * Math.cos(s.elapsed + p.seat), z: 3 * Math.sin(s.elapsed + p.seat) };
    const d = Math.max(1, dist(p, target));
    return {
      x: (0.74 * (target.x - p.x)) / d,
      z: (0.74 * (target.z - p.z)) / d,
      grab: false,
      jump: (s.game === "lava" && (p.y < 0.3 || dist(target,p)>1.1)) || (s.game==="race"&&peels.some(b=>dist(p,b)<1.55)) || (!!p.heldBy && p.hold < 0.68),
      action: s.game === "fight" && d < 1.6,
    };
  }

  private release(p: Runner) {
    if (this.s.game !== "fight") return;
    for (const q of this.s.players) {
      if (q.heldBy === p.id) {
        q.heldBy = "";
        q.hold = 0;
        q.vy = 1;
      }
      if (q.id === p.heldBy) {
        q.carry = -1;
        q.cool = 0.7;
      }
    }
    p.carry = -1;
    p.heldBy = "";
    p.hold = 0;
  }
  private move(p: Runner, live: Runner[]) {
    const s = this.s,
      g = s.game;
    const u = p.bot
      ? this.bot(p)
      : s.elapsed - (this.lastInput.get(p.id) ?? 0) > 0.55
        ? idle()
        : (this.input.get(p.id) ?? idle());
    const mag = Math.hypot(u.x, u.z),
      x = u.x / Math.max(1, mag),
      z = u.z / Math.max(1, mag);
    p.cool = Math.max(0, p.cool - dt);
    p.stun = Math.max(0, p.stun - dt);
    const platform = () => g === "lava" && s.objects.some((i) => dist(p, stools[i]) < 1.09);
    if (g === "fight" && p.heldBy) {
      const holder = live.find((q) => q.id === p.heldBy);
      p.hold -= dt;
      if (!holder || holder.out || holder.stun || p.hold <= 0 || (u.jump && p.hold < 1.38)) {
        this.release(p);
        p.vy = 3;
        p.vx = 4 * (x || 1);
        p.vz = 4 * z;
      }
      u.jump = u.action = u.grab = false;
      return;
    }
    if(u.jump)this.jumps.set(p.id,s.elapsed+.15);
    if (!p.stun) {
      const grip = g === "race" ? 3.2 : p.y > 0.1 && !platform() ? 3 : 10;
      const speed = g === "fight" && p.carry >= 0 ? 2.45 : g === "race" ? 6.8 : g === "sun" ? 3.4 : 5;
      p.vx += (x * speed - p.vx) * grip * dt;
      p.vz += (z * speed - p.vz) * grip * dt;
      if (g === "sun" && s.signal === "Rouge" && (mag > 0.1 || u.jump || u.action)) {
        p.vz = 9;
        p.vy = 5;
        p.stun = 0.48;
      } else {
        if ((this.jumps.get(p.id)??-1)>=s.elapsed && p.vy === 0 && (p.y === 0 || platform())) {
          p.vy=7.6;
          this.jumps.delete(p.id);
        }
        if (g === "fight" && u.grab && !p.cool) {
          const lifted = live.find((q) => q.heldBy === p.id);
          if (lifted) {
            const angle = mag > 0.1 ? Math.atan2(x, z) : Math.atan2(p.x, p.z);
            this.release(p);
            p.cool = 1.2;
            lifted.vx = 10 * Math.sin(angle);
            lifted.vz = 10 * Math.cos(angle);
            lifted.vy = 3;
            lifted.stun = 0.38;
            p.vx -= lifted.vx * 0.22;
            p.vz -= lifted.vz * 0.22;
          } else {
            const q = live
              .filter(
                (q) =>
                  q !== p && !q.heldBy && q.carry < 0 && Math.abs(q.y - p.y) < 0.8 && dist(q, p) < 1.44,
              )
              .sort((a, b) => dist(p, a) - dist(p, b))[0];
            if (q) {
              p.carry = q.seat;
              p.cool = 0.25;
              q.heldBy = p.id;
              q.hold = 1.75;
              q.stun = 0;
            } else p.cool = 0.35;
          }
        } else if (u.action && p.cool === 0 && (g !== "fight" || p.carry < 0)) {
          p.cool = g === "race" ? 2.2 : 0.88;
          const q = live
            .filter((q) => q !== p && !q.heldBy && (g!=="chairs" || q.carry<0) && dist(p, q) < 1.76 && Math.abs(q.y - p.y) < 1.2)
            .sort((a, b) => dist(p, a) - dist(p, b))[0];
          if (g === "bar") {
            const i = stationsBar.findIndex((b) => dist(p, b) < 1.42);
            p.cool=i<0||i===3&&p.carry<0?0:.24;
            if (i >= 0 && i < 3) p.carry = i;
            if (i === 3 && p.carry >= 0) {
              if (p.carry === s.order) {
                s.served++;
                p.score++;
                s.order = (s.order + 1 + Math.floor(Math.random() * 2)) % 3;
              } else p.stun = 0.65;
              p.carry = -1;
            }
          } else if (q && g !== "race" && g !== "sun" && (q.carry < 0 || g==="fight")) {
            if(g==="fight"&&q.carry>=0)this.release(q);
            const force = (g === "fight" ? 12 : 7) / Math.max(0.15, dist(p, q));
            q.vx = (q.x - p.x) * force;
            q.vz = (q.z - p.z) * force;
            q.vy = 4.2;
            q.stun = 0.33;
            p.vx -= q.vx * 0.12;
            p.vz -= q.vz * 0.12;
          } else if (mag > 0.1) {
            p.vx += x * 8;
            p.vz += z * 8;
          } else p.cool=0;
        }
      }
    }
    if(g==="sun"&&s.signal==="Rouge"&&!p.stun){p.vx=0;p.vz=0}
    u.jump = u.action = u.grab = false;
    p.x += p.vx * dt;
    p.z += p.vz * dt;
    const prev = p.y;
    p.vy -= 19 * dt;
    p.y += p.vy * dt;
    const ground = platform() && prev >= 0.7 ? 0.7 : 0;
    if (p.y <= ground) {
      p.y = ground;
      p.vy = 0;
    }
    if (g === "race" || g === "bar") {
      if (
        p.y < 0.2 &&
        !p.stun &&
        Math.hypot(p.vx, p.vz) > 0.8 &&
        (g === "bar" ? spills : peels).some((b) => dist(b, p) < 0.48)
      ) {
        p.stun = 0.46;
        const v = p.vx;
        p.vx = -p.vz;
        p.vz = v;
      }
      if (g === "race" && Math.abs(p.x) < 2.57 && Math.abs(p.z) < 1.58) {
        if (2.57 - Math.abs(p.x) < 1.58 - Math.abs(p.z)) {
          p.x = Math.sign(p.x || 1) * 2.57;
          p.vx *= -0.5;
        } else {
          p.z = Math.sign(p.z || 1) * 1.58;
          p.vz *= -0.5;
        }
      }
    }
  }
  private eliminate(p: Runner) {
    this.release(p);
    p.out = true;
    p.score = this.s.elapsed;
    p.vy = 8;
    p.vx = p.x * 1.6;
    p.vz = p.z * 1.6;
  }
  private fall() {
    for (const p of this.s.players)
      if (p.out && p.y > -4) {
        p.vy -= 18 * dt;
        p.y += p.vy * dt;
        p.x += p.vx * dt;
        p.z += p.vz * dt;
      }
  }
  tick() {
    const s = this.s,
      g = s.game;
    if (s.phase === "done" || s.phase === "lobby") return;
    s.remaining -= dt;
    if (s.phase === "finish") {
      this.fall();
      if (s.remaining <= 0) this.finish(this.effect);
      return;
    }
    if (s.phase === "break") {
      if (s.remaining <= 0) {
        s.round++;
        this.round();
      }
      return;
    }
    if (s.phase === "ready") {
      if (s.remaining <= 0) {
        s.phase = "play";
        s.remaining =
          g === "bird" || g === "bar"
            ? 75
            : g === "court"
              ? 65
              : g === "lava" || g === "fight"
                ? 35
                : 55;
      }
      return;
    }
    if (s.phase === "vote") {
      if (s.remaining <= 0 || this.votes.size === s.players.length) this.verdict();
      return;
    }
    if (this.social) {
      if (s.remaining <= 0 || s.players.every((p) => p.line)) {
        s.phase = "vote";
        s.remaining = 22;
      }
      return;
    }
    s.elapsed += dt;
    this.timer -= dt;
    s.countdown=g==="bomb" || (g==="chairs"&&s.signal==="STOP")?Math.max(0,this.timer):
      g==="lava"&&s.objects.length>1?Math.max(0,(s.elapsed<5?5:this.next)-s.elapsed):undefined;
    this.lock -= dt;
    this.fall();
    const live = this.active;
    if (g === "sun" && this.timer <= 0) {
      s.signal = s.signal === "Vert" ? "Orange" : s.signal === "Orange" ? "Rouge" : "Vert";
      this.timer = s.signal === "Orange" ? 0.68 : 1 + Math.random() * 1.25;
    }
    if (g === "fight") s.radius = Math.max(1.35, 5.1 - s.elapsed * 0.115);
    if (g === "lava") {
      s.signal = s.elapsed < 5 ? "Grimpe !" : "Lave";
      if (s.elapsed >= this.next && s.objects.length > 1) {
        s.objects.shift();
        this.next += 4;
        s.countdown=s.objects.length>1?4:undefined;
      }
    }
    if (g === "chairs" && this.timer <= 0 && s.signal === "Danse") {
      s.signal = "STOP";
      this.timer = 5;
      s.countdown=5;
    }
    for (const p of live) if (g !== "chairs" || p.carry < 0) this.move(p, live);
    if (g === "fight")
      for (const q of live) {
        if (!q.heldBy) continue;
        const holder = live.find((p) => p.id === q.heldBy);
        if (holder)
          Object.assign(q, { x: holder.x, z: holder.z, y: holder.y + 1.85, vx: 0, vz: 0, vy: 0 });
      }
    for (const [i, p] of live.entries())
      for (const q of live.slice(i + 1)) {
        if (p.heldBy || q.heldBy) continue;
        if (g === "chairs" && (p.carry >= 0 || q.carry >= 0)) continue;
        if (
          this.lock <= 0 &&
          dist(p, q) < 1.09 &&
          Math.abs(p.y - q.y) < 1.1 &&
          (g === "bomb" || g === "bird") &&
          [p.id, q.id].includes(s.carrier)
        ) {
          s.carrier = s.carrier === p.id ? q.id : p.id;
          this.lock = 1.1;
        }
        collide(p, q);
      }
    for (const p of live) {
      if (p.heldBy) continue;
      if (g === "fight" && dist(origin, p) > s.radius) {
        this.eliminate(p);
        continue;
      }
      if (Math.abs(p.x) > 5.5) {
        p.x = Math.sign(p.x) * 5.5;
        p.vx *= -0.55;
      }
      if (Math.abs(p.z) > 4.55) {
        p.z = Math.sign(p.z) * 4.55;
        p.vz *= -0.55;
      }
      if (g === "lava" && s.elapsed >= 5 && p.y < 0.14) this.eliminate(p);
      if (g === "chairs") {
        if (s.signal === "Danse" && dist(p, origin) < 2.57) {
          const a = Math.atan2(p.z, p.x);
          p.x = Math.cos(a) * 2.57;
          p.z = Math.sin(a) * 2.57;
        }
        if (s.signal === "STOP" && p.carry < 0) {
          const i = seats(s.objects.length).findIndex((a, i) => s.objects[i] < 0 && dist(a, p) < 0.81);
          if (i >= 0 && p.y<.85 && p.vy<=0 && !p.stun) {
            p.carry = i;
            s.objects[i] = p.seat;
            Object.assign(p, seats(s.objects.length)[i], { vx: 0, vz: 0, y: 0.3, vy: 0 });
          }
        }
      }
      if (g === "race" && dist(p, gates[p.score % 4]) < 1.17) p.score++;
      if (g === "sun") p.score = 4.55 - p.z;
    }
    if (g === "bomb") {
      s.signal = this.timer < 2 ? "Ça brûle !" : "Passe vite !";
      if (this.timer <= 0) {
        const victim = live.find((q) => q.id === s.carrier);
        if (victim) this.eliminate(victim);
        s.carrier = pick(this.active)?.id ?? "";
        this.lock=.85;
        this.timer = 5 + Math.random() * 5;
        s.countdown=this.timer;
      }
    }
    if (g === "chairs" && s.signal === "STOP" && (this.timer <= 0 || s.objects.every((x) => x >= 0))) {
      const loser = live
        .filter((p) => p.carry < 0)
        .sort((a, b) => dist(b, origin) - dist(a, origin))[0];
      if (loser) this.eliminate(loser);
      if(this.active.length>1)this.resetChairs();
    }
    if (g === "bird") {
      const holder = live.find((p) => p.id === s.carrier);
      if (holder) {
        holder.score += dt;
        s.bird = { x: holder.x, z: holder.z };
        if (this.timer <= 0) {
          s.carrier = "";
          this.lock = 0.55;
          this.timer = 6;
        }
      } else {
        s.bird.x += dt * 3.4 * Math.cos(s.elapsed * 1.83);
        s.bird.z += dt * 3.1 * Math.sin(s.elapsed * 2.7);
        s.bird.x = Math.min(5, Math.max(-5, s.bird.x));
        s.bird.z = Math.min(4, Math.max(-4, s.bird.z));
        const q = live.find((q) => dist(q, s.bird) < 1);
        if (q && this.lock <= 0) {
          s.carrier = q.id;
          this.lock = 0.85;
          this.timer = 5 + Math.random() * 4;
        }
      }
    }
    const elimination = ["bomb", "chairs", "lava", "fight"].includes(g);
    if (g === "bar" && (s.served >= s.goal || s.remaining <= 0)) {
      this.finish(s.served >= s.goal ? "Service réussi !" : "Service débordé…");
      return;
    }
    if (
      s.remaining <= 0 ||
      (elimination && this.active.length <= 1) ||
      live.some((p) =>
        g === "race" ? p.score >= 8 : g === "bird" ? p.score >= 30 : g === "sun" && p.z <= -4,
      )
    ) {
      if (elimination) this.active.forEach((p) => (p.score = s.elapsed + 1));
      this.finish(s.remaining <= 0 ? "Temps écoulé" : "Manche terminée");
    }
  }
}
