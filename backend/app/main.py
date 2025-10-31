# backend/app/main.py

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from typing import List, Literal, Tuple
import re

# ---- basic types ----
Cell = Tuple[int, int]
Dir8 = Literal[0, 45, 90, 135, 180, 225, 270, 315]

# ---- Pydantic models ----
class LevelConfig(BaseModel):
    width: int
    height: int
    start: Cell
    start_dir: Dir8
    mangoes: List[Cell]
    water: List[Cell]
    objective: Literal["collect_all", "reach_goal"] = "collect_all"
    # 👇 NEW: let agent/user pick the emoji (🎃 👻 🍬 🦇 🥭 …)
    item_emoji: str | None = None

class AgentRequest(BaseModel):
    prompt: str

# ---- FastAPI app ----
app = FastAPI()

# allow Vite dev (5173)
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://127.0.0.1:5173"],
    allow_methods=["*"],
    allow_headers=["*"],
)

DIRMAP = {
    "N": 90, "NE": 45, "E": 0, "SE": 315,
    "S": 270, "SW": 225, "W": 180, "NW": 135,
}

# ---------- tiny NL → LevelConfig parser ----------
def prompt_to_level(text: str) -> LevelConfig:
    # start with a default level
    lvl = LevelConfig(
        width=10,
        height=10,
        start=(0, 0),
        start_dir=0,
        water=[(x, 5) for x in range(10)],
        mangoes=[(2, 2), (7, 8)],
        item_emoji=None,
    )

    lower = text.lower()

    # 1) size: "12x8", "12 x 8"
    m = re.search(r"(\d+)\s*[x×]\s*(\d+)", text, re.I)
    if m:
        lvl.width = int(m.group(1))
        lvl.height = int(m.group(2))
        # if we changed width we should also stretch water if set
        lvl.water = [(x, 5) for x in range(lvl.width)]

    # 2) start: "start (2,3) NE"
    m = re.search(r"start\s*\(\s*(\d+)\s*,\s*(\d+)\s*\)\s*([A-Z]{1,2})?", text, re.I)
    if m:
        sx, sy = int(m.group(1)), int(m.group(2))
        lvl.start = (sx, sy)
        d = m.group(3)
        if d:
            d = d.upper()
            lvl.start_dir = DIRMAP.get(d, 0)

    # 3) water: "water on row 3"
    m = re.search(r"water.*row\s+(\d+)", text, re.I)
    if m:
        row = int(m.group(1))
        lvl.water = [(x, row) for x in range(lvl.width)]

    # 4) mango positions: "(2,2) (7,8)"
    coords = re.findall(r"\((\d+)\s*,\s*(\d+)\)", text)
    if coords:
        lvl.mangoes = [(int(x), int(y)) for x, y in coords]

    # 5) theme / emoji from text
    # you can expand this list freely
    if "pumpkin" in lower or "🎃" in lower or "halloween" in lower:
        lvl.item_emoji = "🎃"
    elif "ghost" in lower or "👻" in lower:
        lvl.item_emoji = "👻"
    elif "candy" in lower or "🍬" in lower or "sweet" in lower:
        lvl.item_emoji = "🍬"
    elif "bat" in lower or "🦇" in lower:
        lvl.item_emoji = "🦇"
    elif "mango" in lower or "🥭" in lower:
        lvl.item_emoji = "🥭"
    else:
        # leave it None → frontend can use its default (🥭)
        lvl.item_emoji = None

    # clamp everything to the grid
    def inside(c: Cell) -> bool:
        x, y = c
        return 0 <= x < lvl.width and 0 <= y < lvl.height

    if not inside(lvl.start):
        lvl.start = (0, 0)

    lvl.water = [c for c in lvl.water if inside(c)]
    lvl.mangoes = [c for c in lvl.mangoes if inside(c)]

    return lvl

# ---------- endpoint ----------
@app.post("/agent/level", response_model=LevelConfig)
def agent_level(req: AgentRequest):
    lvl = prompt_to_level(req.prompt)
    return lvl