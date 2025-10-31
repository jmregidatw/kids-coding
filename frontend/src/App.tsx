import { useEffect, useRef, useState } from "react";
import { Game } from "./engine";
import type { LevelConfig } from "./engine";
import "./App.css";

// Default emoji
const DEFAULT_EMOJI = "🥭";
const MONKEY = "🐒";

// Grid / directions
const CELL = 50 as const;
const DIRMAP: Record<string, 0|45|90|135|180|225|270|315> = {
  N:90, NE:45, E:0, SE:315, S:270, SW:225, W:180, NW:135
};

// ---------- Tiny DSL for kids ----------
type KidCmd =
  | { t: "rotate"; deg: number }
  | { t: "go"; n: number }
  | { t: "jump"; n: number }
  | { t: "abs"; dir: "left"|"right"|"up"|"down"; n: number };

function parseKidCode(src: string): KidCmd[] {
  const lines = src.split("\n").map(s => s.trim()).filter(Boolean);
  const cmds: KidCmd[] = [];
  for (const line of lines) {
    const rot = line.match(/^rotate\((-?\d+)\)$/i);
    if (rot) { cmds.push({ t:"rotate", deg: parseInt(rot[1],10) }); continue; }

    const go = line.match(/^go\((\d+)\)$/i);
    if (go) { cmds.push({ t:"go", n: parseInt(go[1],10) }); continue; }

    const jump = line.match(/^jump\((\d+)\)$/i);
    if (jump) { cmds.push({ t:"jump", n: parseInt(jump[1],10) }); continue; }

    const abs = line.match(/^(left|right|up|down)\((\d+)\)$/i);
    if (abs) { cmds.push({ t:"abs", dir: abs[1].toLowerCase() as any, n: parseInt(abs[2],10) }); continue; }
  }
  return cmds;
}

function compileToProgram(kids: KidCmd[]) {
  const prog: { commands: any[] } = { commands: [] };

  function absMove(dir: "left"|"right"|"up"|"down", n: number) {
    const target = { left:180, right:0, up:90, down:270 }[dir];
    // rotate to target, move, rotate back to preserve facing
    prog.commands.push({ op:"turn", angle: target });
    prog.commands.push({ op:"forward", steps: n });
    prog.commands.push({ op:"turn", angle: -target });
  }

  for (const kc of kids) {
    switch (kc.t) {
      case "rotate": {
        const snapped = Math.round(kc.deg / 45) * 45; // snap to 45°
        prog.commands.push({ op:"turn", angle: snapped });
        break;
      }
      case "go":
        prog.commands.push({ op:"forward", steps: kc.n });
        break;
      case "jump":
        prog.commands.push({ op:"jump", steps: kc.n });
        break;
      case "abs":
        absMove(kc.dir, kc.n);
        break;
    }
  }
  return prog;
}

// Initial level
const initialLevel: LevelConfig = {
  width: 10,
  height: 10,
  start: [0,0],
  start_dir: 0,
  mangoes: [[2,2],[7,8]],
  water: Array.from({length:10}, (_,x)=>[x,5]) as [number,number][],
  objective: "collect_all",
};

// Keep a permanent copy to restore later
const ORIGINAL_LEVEL = JSON.parse(JSON.stringify(initialLevel));

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement|null>(null);

  // game state
  const [level, setLevel] = useState<LevelConfig>(initialLevel);
  const [game, setGame] = useState<Game>(new Game(initialLevel));
  const [status, setStatus] = useState("");

  // agent stub (natural language → level)
  const [agentText, setAgentText] = useState("make 10x10, start (0,0) E, water on row 5, mangoes (2,2) (7,8)");

  // Kid DSL
  const [kidCode, setKidCode] = useState("right(3)\nrotate(90)\nright(4)");

  // Continue mode & animation position
  const [continueMode, setContinueMode] = useState(true);
  const [renderPos, setRenderPos] = useState<[number, number] | null>(null);

  // 🆕 emoji state (from agent or dropdown)
  const [itemEmoji, setItemEmoji] = useState(DEFAULT_EMOJI);

  // redraw when things change
  useEffect(() => { draw(); }, [game, level, renderPos, itemEmoji]);

  function draw() {
    const cvs = canvasRef.current; if (!cvs) return;
    const ctx = cvs.getContext("2d")!;
    cvs.width = level.width * CELL;
    cvs.height = level.height * CELL;

    ctx.clearRect(0,0,cvs.width,cvs.height);

    // grid
    for (let y=0;y<level.height;y++){
      for (let x=0;x<level.width;x++){
        ctx.strokeStyle = "#ddd";
        ctx.strokeRect(x*CELL, y*CELL, CELL, CELL);
      }
    }

    // --- WATER (blue squares) ---
    ctx.fillStyle = "#8ec6ff";
    for (const [x, y] of game.waterToArray()) {
      ctx.fillRect(x * CELL, y * CELL, CELL, CELL);
    }

    // --- MANGOES (emoji, ensure font set) ---
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = `${CELL * 0.7}px system-ui`;
    for (const [x, y] of game.mangoesToArray()) {
      ctx.fillText(itemEmoji, x * CELL + CELL / 2, y * CELL + CELL / 2);
    }

    // --- MONKEY (emoji rotated to heading) ---
    const [mx, my] = (renderPos ?? game.currentPos());
    const dirDeg = (game as any).dir ?? 0;
    const cx = mx * CELL + CELL / 2;
    const cy = my * CELL + CELL / 2;

    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate((-dirDeg * Math.PI) / 180);
    ctx.font = `${CELL * 0.7}px system-ui`;
    ctx.fillText(MONKEY, 0, 0);
    ctx.restore();
  }

  function reset() {
    const restoredLevel: LevelConfig = JSON.parse(JSON.stringify(ORIGINAL_LEVEL));
    const g = new Game(restoredLevel);
    g.reset();
    setLevel(restoredLevel);
    setGame(g);
    setRenderPos(null);
    setStatus("🔄 Reset to original mango layout");
    setItemEmoji(DEFAULT_EMOJI);
    draw();
  }

  function randomizeMangoesEverywhere() {
    const newLevel: LevelConfig = JSON.parse(JSON.stringify(level));
    const dryTiles: [number, number][] = [];
    for (let y = 0; y < newLevel.height; y++) {
      for (let x = 0; x < newLevel.width; x++) {
        const isWater = newLevel.water.some(([wx, wy]) => wx === x && wy === y);
        const isStart = newLevel.start[0] === x && newLevel.start[1] === y;
        if (!isWater && !isStart) {
          dryTiles.push([x, y]);
        }
      }
    }

    const count = Math.floor(dryTiles.length * 0.3);
    const shuffled = [...dryTiles].sort(() => Math.random() - 0.5);
    const newMangoes = shuffled.slice(0, count);

    newLevel.mangoes = newMangoes;
    const g = new Game(newLevel);
    g.reset();
    setLevel(newLevel);
    setGame(g);
    setRenderPos(null);
    setStatus(`🥭 Placed ${count} mangoes (30% of dry tiles)`);
    draw();
  }

  async function applyAgent(text: string) {
    try {
      const res = await fetch("http://127.0.0.1:8000/agent/level", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ prompt: text }),
      });
      if (!res.ok) throw new Error(await res.text());
      const out = await res.json();

      const newGame = new Game(out);
      newGame.reset();

      setLevel(out);
      setGame(newGame);
      setRenderPos(null);
      setStatus("Level updated by agent ✅");

      // 🆕 use emoji if agent provided one
      if ((out as any).item_emoji) {
        setItemEmoji((out as any).item_emoji);
      } else {
        setItemEmoji(DEFAULT_EMOJI);
      }

    } catch (err: any) {
      setStatus("❌ Agent failed: " + String(err?.message || err));
    }
  }

  // Animation helpers
  function animatePath(start: [number, number], points: [number, number][], msPerTile = 180, done: () => void) {
    if (!points.length) { setRenderPos(null); done(); return; }
    let i = 0;
    setRenderPos(start);
    const timer = setInterval(() => {
      setRenderPos(points[i]);
      draw();
      i++;
      if (i >= points.length) {
        clearInterval(timer);
        setRenderPos(null);
        done();
      }
    }, msPerTile);
  }

  function expandToPerTile(start: [number, number], rawPoints: [number, number][]) {
    const out: [number, number][] = [];
    let prev = start;
    for (const p of rawPoints) {
      let [cx, cy] = prev;
      const dx = Math.sign(p[0] - cx);
      const dy = Math.sign(p[1] - cy);
      while (cx !== p[0] || cy !== p[1]) {
        cx += dx;
        cy += dy;
        out.push([cx, cy] as [number, number]);
      }
      prev = p;
    }
    return out;
  }

  // Run Kid Code with animation
  function runKidCode() {
    try {
      const kids = parseKidCode(kidCode);
      const program = compileToProgram(kids);
      const g = continueMode ? game : new Game(level);
      const raw: [number, number][] = [];
      const startPos = continueMode ? (renderPos ?? g.currentPos()) : g.currentPos();
      const result = g.run(program as any, (pos) => raw.push([pos[0], pos[1]]));
      const perTile = expandToPerTile(startPos as [number, number], raw);
      animatePath(startPos as [number, number], perTile, 180, () => {
        setGame(g);
        setStatus(result.ok ? `Win! ${itemEmoji}` : `❌ ${result.reason}`);
        draw();
      });
    } catch (e: any) {
      setStatus("❌ " + String(e?.message || e));
    }
  }

  return (
    <div style={{display:"grid", gridTemplateColumns:"360px 1fr", gap:12, padding:16}}>
      <div>
        <h3>Kid Code 🐒</h3>
        <textarea
          value={kidCode}
          onChange={e => setKidCode(e.target.value)}
          rows={8}
          style={{ width: "100%", fontFamily: "ui-monospace" }}
        />

        {/* Buttons */}
        <div style={{ marginTop: 8, display:"flex", alignItems:"center", gap:12, flexWrap:"wrap" }}>
          <button onClick={runKidCode}>Run</button>
          <button onClick={reset}>Reset</button>
          <button onClick={randomizeMangoesEverywhere}>Randomize {itemEmoji}</button>
          <label style={{ display:"inline-flex", alignItems:"center", gap:6 }}>
            <input
              type="checkbox"
              checked={continueMode}
              onChange={e=>setContinueMode(e.target.checked)}
            />
            Continue
          </label>
        </div>

        {/* 🧙 Emoji selector for kids */}
        <div style={{ marginTop: 10 }}>
          <label>Pick emoji: </label>
          <select value={itemEmoji} onChange={e => setItemEmoji(e.target.value)}>
            <option value="🥭">Mango</option>
            <option value="🎃">Pumpkin</option>
            <option value="👻">Ghost</option>
            <option value="🍬">Candy</option>
            <option value="🦇">Bat</option>
          </select>
        </div>

        {/* Agent box */}
        <h3 style={{marginTop:16}}>Agent (natural language → level)</h3>
        <textarea
          value={agentText}
          onChange={e=>setAgentText(e.target.value)}
          rows={5}
          style={{width:"100%"}}
        />
        <div style={{marginTop:8}}>
          <button onClick={() => applyAgent(agentText)}>Apply</button>
        </div>

        <pre style={{whiteSpace:"pre-wrap"}}>{status}</pre>
      </div>

      <div>
        <canvas ref={canvasRef} />
      </div>
    </div>
  );
}