import { useEffect, useRef, useState } from "react";
import { Game } from "./engine";
import type { LevelConfig, Program } from "./engine";
import "./App.css";

const MONKEY = "🐒";
const BANANA = "🍌";
const WATER = "💧";

const CELL = 50 as const;
const DIRMAP: Record<string, 0|45|90|135|180|225|270|315> = {
  N:90, NE:45, E:0, SE:315, S:270, SW:225, W:180, NW:135
};

const initialLevel: LevelConfig = {
  width: 10,
  height: 10,
  start: [0,0],
  start_dir: 0,
  bananas: [[2,2],[7,8]],
  water: Array.from({length:10}, (_,x)=>[x,5]) as [number,number][],
  objective: "collect_all",
};

const initialProgram: Program = {
  commands: [
    {"op":"turn","angle":45},
    {"op":"repeat","times":3,"body":[
      {"op":"forward","steps":1},
      {"op":"turn","angle":90},
      {"op":"forward","steps":1},
      {"op":"turn","angle":-90}
    ]}
  ]
};

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement|null>(null);
  const [level, setLevel] = useState<LevelConfig>(initialLevel);
  const [game, setGame] = useState<Game>(new Game(initialLevel));
  const [progText, setProgText] = useState(JSON.stringify(initialProgram, null, 2));
  const [status, setStatus] = useState("");
  const [agentText, setAgentText] = useState("make 10x10, start (0,0) NE, water on row 5, bananas (2,2) (7,8)");

  useEffect(() => { draw(); }, [game, level]);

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

    // water 💧
    ctx.font = `${CELL * 0.6}px system-ui`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    for (const [x, y] of game.waterToArray()) {
      ctx.fillText(WATER, x * CELL + CELL / 2, y * CELL + CELL / 2);
    }

    // bananas 🍌
    for (const [x, y] of game.bananasToArray()) {
      ctx.fillText(BANANA, x * CELL + CELL / 2, y * CELL + CELL / 2);
    }

    // monkey 🐒
    const [mx, my] = game.currentPos();
    ctx.fillText(MONKEY, mx * CELL + CELL / 2, my * CELL + CELL / 2);
  }
  //   // water
  //   ctx.fillStyle="#8ec6ff";
  //   for (const [x,y] of game.waterToArray()) {
  //     ctx.fillRect(x*CELL, y*CELL, CELL, CELL);
  //   }
  //   // bananas
  //   ctx.fillStyle="#ffd84d";
  //   for (const [x,y] of game.bananasToArray()) {
  //     ctx.beginPath();
  //     ctx.arc(x*CELL+CELL/2, y*CELL+CELL/2, 10, 0, Math.PI*2);
  //     ctx.fill();
  //   }
  //   // monkey
  //   ctx.fillStyle="#6a4";
  //   const [mx,my] = game.currentPos();
  //   ctx.fillRect(mx*CELL+12, my*CELL+12, CELL-24, CELL-24);
  // }

  function reset() {
    const g = new Game(level);
    g.reset();
    setGame(g);
    setStatus("");
  }

  function run() {
    let program: Program;
    try { program = JSON.parse(progText); }
    catch { setStatus("❌ Invalid JSON program"); return; }

    const g = new Game(level);
    const result = g.run(program, () => draw());
    setGame(g);
    setStatus(result.ok ? "Win! 🍌" : `❌ ${result.reason}`);
    draw();
  }

  function applyAgentStub(text: string) {
    // minimal NL → LevelConfig parser (replace with backend/LLM later)
    const out: LevelConfig = JSON.parse(JSON.stringify(level));
    const size = text.match(/(\d+)\s*[x×]\s*(\d+)/i);
    if (size){ out.width = +size[1]; out.height = +size[2]; }

    const start = text.match(/start\s*\(\s*(\d+)\s*,\s*(\d+)\s*\)\s*(N|NE|E|SE|S|SW|W|NW)?/i);
    if (start){
      out.start = [ +start[1], +start[2] ] as [number,number];
      const dir = (start[3]||"NE").toUpperCase();
      out.start_dir = (DIRMAP[dir] ?? 45) as any;
    }

    const waterRow = text.match(/water.*row\s+(\d+)/i);
    if (waterRow){
      const row = +waterRow[1];
      out.water = Array.from({length: out.width}, (_,x)=> [x,row]) as [number,number][];
    }

    const bananasList = Array.from(text.matchAll(/\((\d+)\s*,\s*(\d+)\)/g))
      .map(m => [ +m[1], +m[2] ] as [number,number]);
    if (bananasList.length) out.bananas = bananasList;

    // clamp to bounds
    const inside = ([x,y]:[number,number]) => x>=0 && y>=0 && x<out.width && y<out.height;
    if (!inside(out.start)) out.start = [0,0];
    out.water = (out.water || []).filter(inside);
    out.bananas = (out.bananas || []).filter(inside);

    setLevel(out);
    const g = new Game(out);
    g.reset();
    setGame(g);
    setStatus("Level updated ✅");
  }

  return (
    <div style={{display:"grid", gridTemplateColumns:"360px 1fr", gap:12, padding:16}}>
      <div>
        <h3>Program (JSON)</h3>
        <textarea
          value={progText}
          onChange={e=>setProgText(e.target.value)}
          rows={16}
          style={{width:"100%", fontFamily:"ui-monospace"}}
        />
        <div style={{marginTop:8}}>
          <button onClick={run}>Run</button>
          <button onClick={reset} style={{marginLeft:8}}>Reset</button>
        </div>
        <h3 style={{marginTop:16}}>Agent (natural language → level)</h3>
        <textarea
          value={agentText}
          onChange={e=>setAgentText(e.target.value)}
          rows={5}
          style={{width:"100%"}}
        />
        <div style={{marginTop:8}}>
          <button onClick={()=>applyAgentStub(agentText)}>Apply</button>
        </div>
        <pre style={{whiteSpace:"pre-wrap"}}>{status}</pre>
      </div>
      <div>
        <canvas ref={canvasRef} />
      </div>
    </div>
  );
}