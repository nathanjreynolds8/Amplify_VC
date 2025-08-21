import requests
import os
from dotenv import load_dotenv

load_dotenv()

PPLX_API_KEY = os.getenv("PERPLEXITY_API_KEY")

headers = {
    "Authorization": f"Bearer {PPLX_API_KEY}",
    "Accept": "application/json"
}

response = requests.post(
    "https://api.perplexity.ai/chat/completions",
    json={
        "model": os.getenv("PERPLEXITY_MODEL"),
        "messages": [{"role": "user", "content": "Can you tell me about 5 startups Tech Crunch has recently covered?"}],
        "temperature": 0.2
    },
    headers=headers
)

print(response.json())