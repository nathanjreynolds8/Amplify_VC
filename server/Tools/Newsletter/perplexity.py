# server/Tools/Newsletter/perplexity.py - this tool allows you to search for recent newsletters and articles using the Perplexity AI API.
import os
import json
import pathlib
from typing import List, Dict, Any
from dotenv import load_dotenv
import requests
from datetime import datetime, timedelta

# --- Load env from server/.env (self-contained) ---
# This file lives at: server/Tools/Newsletter/perplexity.py
# parents[0] = Newsletter, [1] = Tools, [2] = server
SERVER_ROOT = pathlib.Path(__file__).resolve().parents[2]
load_dotenv(SERVER_ROOT / ".env")   # won't override already-set env vars

PPLX_API_KEY = os.getenv("PERPLEXITY_API_KEY")
# Default model to "sonar" unless you override with PERPLEXITY_MODEL in .env
MODEL = os.getenv("PERPLEXITY_MODEL", "sonar").strip()
API_URL = "https://api.perplexity.ai/chat/completions"

today = datetime.today()
two_months_ago = today - timedelta(days=60)

class PerplexityError(RuntimeError):
    pass

def _validate_env() -> None:
    missing = []
    if not PPLX_API_KEY:
        missing.append("PERPLEXITY_API_KEY")
    if not MODEL:
        missing.append("PERPLEXITY_MODEL")
    if missing:
        raise PerplexityError(
            "Missing required env var(s): "
            + ", ".join(missing)
            + ". Make sure server/.env has PERPLEXITY_API_KEY and (optionally) PERPLEXITY_MODEL."
        )

def search_newsletters(query: str, max_results: int = 10) -> List[Dict[str, Any]]:
    """
    Ask Perplexity to return a strict-JSON list of sources.
    Each item: {title, url, snippet, published?, source?}
    """
    _validate_env()

    headers = {
        "Authorization": f"Bearer {PPLX_API_KEY}",
        "Content-Type": "application/json",
        "Accept": "application/json",
    }

    # Ask for JSON only (makes parsing reliable)
    system = (
        "Amplify Capital is an impact-based venture capital firm that invests in technology companies across the climate tech, health tech, and future of work sectors. "
        "Find recent, trustworthy news for a newsletter highlighting recent sector news written by the team at Amplify Capital. "
        "Required scope: "
        "- News with clear, specific triggers (e.g., new data, product launch, funding announcement, acquisition, partnership) "
        "- Recent policy or regulatory changes "
        "- Funding news, including rounds, grants, or public offerings "
        "- Emerging technologies with evidence of deployment or commercial progress "
        "- Market analysis from reputable sources such as Mckinsey with concrete new data or shifts "
        "Strict exclusions: "
        "- EXCLUDE list articles (e.g., titles with numbers + 'trends', 'predictions', 'ways', 'tips', etc.) "
        "- EXClUDE generic “state of the industry” recaps without a specific event or measurable change "
        "- Exclude opinion pieces from random people that don't have a factual component "
        "- Exclude unspecific news or speculative content without concrete details "
        "- Exclude low-quality sources (random blogs, non-reputable sites) "
        "Keep only articles that: "
        "- Are from the last 60 days "
        "- Are 100 percent relevant to climate tech, health tech, or future of work sectors "
        "- Contain a specific event, launch, funding round, policy change, merger/acquisition, product release, research publication, or measurable environmental/market change "
        "- Are directly relevant to investments, investors, and companies in these sectors "
        "- Come from reputable outlets (e.g., recognized news, government, research institutions, established trade publications) "
        "Output format: "
        "Return ONLY raw JSON with an array 'results', where each item is: "
        "{title, url, snippet, published, source} "
        "No prose, no markdown fences, no explanations — just JSON. "
    )
    user = (
        f"Today’s date is {today.strftime('%Y-%m-%d')}. "
        f"Find only news published between {two_months_ago.strftime('%Y-%m-%d')} and {today.strftime('%Y-%m-%d')} "
        f"about: {query}. "
        "Reject anything outside this range. "
    )

    body = {
        "model": MODEL,
        "messages": [
            {"role": "system", "content": system},
            {"role": "user", "content": user},
        ],
        "temperature": 0.5,
    }

    try:
        r = requests.post(API_URL, headers=headers, json=body, timeout=30)
    except requests.RequestException as e:
        raise PerplexityError(f"Network error calling Perplexity: {e}") from e

    if r.status_code == 401:
        # Perplexity sometimes returns HTML (Cloudflare) on 401; make it explicit.
        raise PerplexityError(
            "Perplexity 401 Unauthorized — check PERPLEXITY_API_KEY and account/model access."
        )
    if r.status_code >= 400:
        raise PerplexityError(f"Perplexity API error {r.status_code}: {r.text[:600]}")

    data = r.json()
    content = (
        data.get("choices", [{}])[0]
            .get("message", {})
            .get("content", "")
    ) or ""

        # Try strict JSON parse (because we asked for JSON only)
    # --- parse content into results (be tolerant of code fences) ---
    def _try_parse_json_from_content(text: str):
        s = text.strip()

        # 1) Strip ```json ... ``` or ``` ... ``` fences if present
        if s.startswith("```"):
            first_newline = s.find("\n")
            if first_newline != -1:
                # drop the first fence line (may include 'json')
                s = s[first_newline + 1:]
            if s.endswith("```"):
                s = s[:-3].strip()

        # 2) If still not valid JSON, try to extract the first {...} block
        if not (s.startswith("{") and s.rstrip().endswith("}")):
            first = s.find("{")
            last = s.rfind("}")
            if first != -1 and last != -1 and last > first:
                s = s[first:last + 1]

        try:
            return json.loads(s)
        except json.JSONDecodeError:
            return None

    results = []
    payload = _try_parse_json_from_content(content)

    if isinstance(payload, dict) and isinstance(payload.get("results"), list):
        for item in payload["results"]:
            if not isinstance(item, dict):
                continue
            results.append({
                "title": str(item.get("title", "")).strip(),
                "url": str(item.get("url", "")).strip(),
                "snippet": str(item.get("snippet", "")).strip(),
                "published": item.get("published"),
                "source": item.get("source"),
            })

    # Fallback: raw blob if parsing failed
    if not results:
        results = [{"title": "Results", "url": "", "snippet": content[:2000]}]

    # Enforce max_results
    results = [r for r in results if r.get("title") or r.get("url")][:max_results]
    return results

# Optional: quick CLI test
if __name__ == "__main__":
    q = input("Query: ").strip() or "climate tech funding newsletters"
    try:
        out = search_newsletters(q)
        print(json.dumps({"results": out}, indent=2))
    except Exception as e:
        print("ERROR:", e)