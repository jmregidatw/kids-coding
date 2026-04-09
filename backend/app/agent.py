from pydantic_ai import Agent
from pydantic_ai.models.openai import OpenAIModel
from pydantic_ai.providers.ollama import OllamaProvider
from app.config import OLLAMA_BASE_URL, OLLAMA_MODEL
from app.models import LevelConfig

model = OpenAIModel(
    OLLAMA_MODEL,
    provider=OllamaProvider(base_url=OLLAMA_BASE_URL),
)

agent = Agent(
    model,
    output_type=LevelConfig,
    instructions=(
        "You are a level designer for a kids coding game called Monkey Coder.\n"
        "Given a natural language description, return a valid LevelConfig.\n\n"
        "Rules:\n"
        "- The grid is width x height (default 10x10, max 20x20).\n"
        "- Coordinates are (x, y) where (0,0) is top-left.\n"
        "- Directions use degrees: E=0, NE=45, N=90, NW=135, W=180, SW=225, S=270, SE=315.\n"
        "- start_dir must be one of: 0, 45, 90, 135, 180, 225, 270, 315.\n"
        "- water is a list of (x, y) cells the monkey cannot walk through.\n"
        "- mangoes is a list of (x, y) cells the monkey needs to collect.\n"
        "- item_emoji can be any single emoji to theme the collectibles, or null for default.\n"
        "- objective is either 'collect_all' or 'reach_goal'.\n"
        "- All coordinates must be within the grid bounds.\n"
        "- The start position must not overlap with water.\n"
        "- Make levels fun and appropriately challenging for kids.\n"
    ),
)
