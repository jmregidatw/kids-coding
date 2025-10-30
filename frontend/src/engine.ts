export type Dir8 = 0|45|90|135|180|225|270|315;
export type Cell = [number, number];

export type LevelConfig = {
  width: number;
  height: number;
  start: Cell;
  start_dir: Dir8;
  mangoes: Cell[];
  water: Cell[];
  objective: "collect_all" | "reach_goal";
  goal?: Cell;
};

export type Command =
  | { op: "turn"; angle: number }
  | { op: "forward"; steps: number }
  | { op: "jump"; steps: number }          // ← NEW
  | { op: "repeat"; times: number; body: Command[] }
  | { op: "if_ahead"; tile: "water" | "mangoes" | "empty"; body: Command[] };

export type Program = { commands: Command[] };

const DIRS: Record<Dir8, Cell> = {
  0:[1,0], 45:[1,-1], 90:[0,-1], 135:[-1,-1],
  180:[-1,0], 225:[-1,1], 270:[0,1], 315:[1,1],
};

const key = (c: Cell) => `${c[0]},${c[1]}`;

export class Game {
  level: LevelConfig;
  pos: Cell;
  dir: Dir8;
  mangoes: Set<string>;
  water: Set<string>;
  collected = 0;

  constructor(level: LevelConfig) {
    this.level = level;
    this.pos = [...level.start] as Cell;
    this.dir = level.start_dir;
    this.mangoes = new Set(level.mangoes.map(key));
    this.water = new Set(level.water.map(key));
  }

  reset() {
    this.pos = [...this.level.start] as Cell;
    this.dir = this.level.start_dir;
    this.mangoes = new Set(this.level.mangoes.map(key));
    this.water = new Set(this.level.water.map(key));
    this.collected = 0;
  }

  private inBounds([x,y]: Cell) {
    return x>=0 && y>=0 && x<this.level.width && y<this.level.height;
  }
  private ahead(): Cell {
    const d = DIRS[this.dir];
    return [this.pos[0]+d[0], this.pos[1]+d[1]];
  }
  private tileAt(c: Cell): "water"|"mangoes"|"empty" {
    const k = key(c);
    if (this.water.has(k)) return "water";
    if (this.mangoes.has(k)) return "mangoes";
    return "empty";
  }

  run(program: Program, onStep?: (pos: Cell)=>void): { ok: boolean; reason?: string } {
    const clamp = (n:number, lo:number, hi:number)=> Math.max(lo, Math.min(hi, n));

    const execList = (cmds: Command[], depth: number) => {
      if (depth>200) throw new Error("Too deep (safety).");
      for (const c of cmds) exec(c, depth);
    };

    const exec = (c: Command, depth: number) => {
      switch (c.op) {
        case "turn": {
          const ang = c.angle ?? 0;
          const nd = (((this.dir - ang) % 360) + 360) % 360 as Dir8;
          if (!(nd in DIRS)) throw new Error("Turn must be a multiple of 45°.");
          this.dir = nd;
          break;
        }
        case "forward": {
          const steps = clamp(c.steps ?? 1, 1, 50);
          for (let i=0;i<steps;i++) {
            const nx = this.ahead();
            if (!this.inBounds(nx)) throw new Error("Out of bounds!");
            if (this.tileAt(nx) === "water") throw new Error("Fell in water!");
            // this.pos = nx as Cell;
            // this.mangoes.delete(key(nx as Cell));
            // onStep?.(this.pos);
            this.pos = nx as Cell;
            onStep?.(this.pos);              // tell React to animate first
            this.mangoes.delete(key(nx as Cell));  // then remove mango
          }
          break;
        }
        case "jump": { // ← NEW
          const steps = clamp(c.steps ?? 1, 1, 10);
          const d = DIRS[this.dir];
          const landing: Cell = [ this.pos[0] + d[0]*steps, this.pos[1] + d[1]*steps ];
          if (!this.inBounds(landing)) throw new Error("Out of bounds!");
          if (this.tileAt(landing) === "water") throw new Error("Splash! Landed in water!");
          // this.pos = landing;
          // this.mangoes.delete(key(landing));
          // onStep?.(this.pos);
          this.pos = landing;
          onStep?.(this.pos);
          this.mangoes.delete(key(landing));
          break;
        }
        case "repeat": {
          const t = clamp(c.times ?? 1, 1, 50);
          for (let i=0;i<t;i++) execList(c.body ?? [], depth+1);
          break;
        }
        case "if_ahead": {
          const nx = this.ahead() as Cell;
          const tile = this.inBounds(nx) ? this.tileAt(nx) : "water";
          if (tile === c.tile) execList(c.body ?? [], depth+1);
          break;
        }
        default: throw new Error("Unknown command");
      }
    };

    try {
      execList(program.commands, 0);
      if (this.level.objective === "collect_all" && this.mangoes.size>0) {
        return { ok:false, reason:"Not all mangoes collected!" };
      }
      if (this.level.objective === "reach_goal" && this.level.goal) {
        const atGoal = this.pos[0]===this.level.goal[0] && this.pos[1]===this.level.goal[1];
        if (!atGoal) return { ok:false, reason:"Goal not reached." };
      }
      return { ok:true };
    } catch (e: any) {
      return { ok:false, reason: String(e?.message ?? e) };
    }
  }

  // helpers for UI
  mangoesToArray(): [number,number][]{ return Array.from(this.mangoes).map(s=>s.split(",").map(Number) as [number,number]); }
  waterToArray():   [number,number][]{ return Array.from(this.water).map(s=>s.split(",").map(Number) as [number,number]); }
  currentPos():     [number,number]{ return this.pos; }
  currentDir():     Dir8 { return this.dir; } // optional, useful for drawing
}