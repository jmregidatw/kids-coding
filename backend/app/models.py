from pydantic import BaseModel
from typing import List, Literal, Tuple

Cell = Tuple[int, int]
Dir8 = Literal[0, 45, 90, 135, 180, 225, 270, 315]


class LevelConfig(BaseModel):
    width: int
    height: int
    start: Cell
    start_dir: Dir8
    mangoes: List[Cell]
    water: List[Cell]
    objective: Literal["collect_all", "reach_goal"] = "collect_all"
    item_emoji: str | None = None


class AgentRequest(BaseModel):
    prompt: str
