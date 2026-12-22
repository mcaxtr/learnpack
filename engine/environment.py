"""Settings shared by the local server and exercises."""
import os
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent


def project_env() -> dict:
    env = dict(os.environ)
    dotenv = ROOT / ".env"
    if dotenv.is_file():
        for line in dotenv.read_text().splitlines():
            line = line.strip()
            if line and not line.startswith("#") and "=" in line:
                k, v = line.split("=", 1)
                env.setdefault(k.strip(), v.strip().strip("'\""))  # real environment variables win
    return env
