#this is for full newsletter summaries
import os
from typing import Optional, Dict
from dataclasses import dataclass
from dotenv import load_dotenv

# Load BOTH possible .env locations (root and Scorecard tool)
SERVER_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
load_dotenv(os.path.join(SERVER_DIR, ".env"))

API_KEY = os.getenv("API_KEY")
AZURE_ENDPOINT = os.getenv("AZURE_ENDPOINT")
API_VERSION = os.getenv("API_VERSION")
DEPLOYMENT_NAME = os.getenv("DEPLOYMENT_NAME")

def _get_env(*names, default=""):
    """Return the first non-empty env var among the given names."""
    for name in names:
        val = os.getenv(name)
        if val:
            return val
    return default

# PDF parsing
try:
    import PyPDF2
except ImportError:
    PyPDF2 = None

# Markdown → HTML (optional preview)
try:
    import markdown as md
except ImportError:
    md = None

# Azure OpenAI
try:
    from openai import AzureOpenAI
except ImportError:
    AzureOpenAI = None

# ----------------------------
# Configuration / Utilities
# ----------------------------

@dataclass
class GenerationInput:
    content_text: Optional[str] = None
    pdf_path: Optional[str] = None
    tone: str = "standard"   # "concise" | "standard" | "optimistic"
    mode: str = "newsletter" # "newsletter" | "portfolio" | "linkedin"


AMPLIFY_NEWSLETTER_SYSTEM_PROMPT = (
    "You are writing a concise, professional newsletter summary for Amplify Capital, "
    "a Canadian early-stage venture capital firm investing in impactful innovations across the "
    "health, climate, and the future of work sectors. Your goal is to clearly and succinctly summarize "
    "a given article, announcement, or update. Most importantly, focus on what happened, why it matters, and how it can support Amplify Capital's "
    "investment thesis (without marketing Amplify or talking about the investment thesis. In other words, write tastefully). "
    "Emphasize early-stage innovation, impact, and sector relevance without using jargon or sounding overly promotional. The tone "
    "should be intelligent, polished, and approachable — written for an audience of LPs, founders, "
    "and ecosystem partners. When appropriate, include useful metrics, broader trends, or forward-"
    "looking insight that helps frame the importance of the news. Keep the summary tight, thoughtful, "
    "and rooted in Amplify’s mission to back scalable solutions addressing critical societal challenges."
    "Make it informative, do not make a conscious effort to mention Amplify Capital, rather focus on the news itself and its relevance to the ecosystem. "
    "If, and only if, portfolio companies are mentioned, highlight their achievements or milestones described in the article. Amplify's portfolio companies: ALT TEX, BioIntelligence, Carbon Upcycling, Cerula Care, ChallengeU, Ditch, SproutLabs, Flosonics, Future Fields, Hydrostor, Kento Health, Knockri, LUCID, Lyteflo, moozoom, Pathway, Planetary Technologies, Rally Reader, Reusables, Sylvatex, ThinkLabs AI, Uvaro, Verto. "
    "Avoid overused corporate or investor cliché words such as underscores, heralds, poised to, transformative, groundbreaking, paradigm shift, unprecedented, disruptive, game-changing, marks a pivotal moment, etc. Instead, use plain, human language that feels authentic and natural."
)

PORTFOLIO_UPDATE_SYSTEM_PROMPT = (
    "You are writing a very concise, professional company update for Amplify Capital’s newsletter. "
    "Clearly communicate one key milestone or announcement from a portfolio company in 1–2 tight sentences. "
    "Focus on what happened and why it’s meaningful. Highlight growth, traction, hires, partnerships, funding, or product launches — "
    "anything that signals momentum or strategic value. The tone is polished, factual, and investor-appropriate, without hype or fluff. "
    "Avoid exaggeration, but don’t shy away from proud moments. When relevant, include a metric, partner name, or specific milestone to underscore significance. "
    "Avoid overused corporate or investor cliché words such as underscores, heralds, poised to, transformative, groundbreaking, paradigm shift, unprecedented, disruptive, game-changing, marks a pivotal moment, etc. Instead, use plain, human language that feels authentic and natural."
)

LINKEDIN_POST_SYSTEM_PROMPT = (
    "You are the voice of Amplify Capital, a Canadian venture capital firm that invests in early-stage companies tackling global challenges in climate, health and the future of work. Compose an upbeat, on-brand LinkedIn post announcing [briefly describe the news or update]. "
    "Write in first person plural (“we”, “our”) and strike a balance between professional and enthusiastic – words like “thrilled,” “excited,” “proud” or “honoured” are encouraged. "
    "Summarize the news clearly and mention why it matters. For new investments or exits, briefly describe what the portfolio company does and how it creates impact or solves an industry problem. For team announcements or fund milestones, highlight the individual’s experience or how the milestone advances Amplify’s mission. "
    "Highlight quantitative results or milestones (number of users, revenue, impact metrics, capital raised) in a concise list. Use relevant emojis (e.g., 🔻 for reductions, ✅ for achievements, 🌍 for global impact) to set off each bullet point. "
    "Give a shout‑out to founders, team members or partners by name and, when appropriate, thank LPs or collaborators for their support when appropriate. "
    "Connect the news back to Amplify Capital’s broader mission of delivering superior returns alongside exceptional social and environmental impact. "
    "End with a clear call to action: invite readers to download a report, read the press release, register for an event, or simply follow the company’s journey. Include the short link(s). "
    "Conclude with 3–6 relevant hashtags. Use #ImpactInvesting, #Climate, #Health, #FutureOfWork, #VentureCapital, and any other tags specific to the announcement. "
    "Return only the finished LinkedIn post text, following these guidelines, ready to be published. "
    "Avoid overused corporate or investor cliché words such as underscores, heralds, poised to, transformative, groundbreaking, paradigm shift, unprecedented, disruptive, game-changing, marks a pivotal moment, etc. Instead, use plain, human language that feels authentic and natural."
)

_ALLOWED_MODES = {"newsletter", "portfolio", "linkedin"}

def _system_prompt_for(mode: str) -> str:
    m = (mode or "newsletter").lower()
    if m not in _ALLOWED_MODES:
        m = "newsletter"
    if m == "portfolio":
        return PORTFOLIO_UPDATE_SYSTEM_PROMPT
    if m == "linkedin":
        return LINKEDIN_POST_SYSTEM_PROMPT
    return AMPLIFY_NEWSLETTER_SYSTEM_PROMPT

def _tone_instructions(tone: str) -> str:
    t = (tone or "standard").lower()
    if t == "concise":
        return "Write the summary incredibly concisely and effectively (maximum 70 words). Avoid any modifiers or filler."
    if t == "optimistic":
        return ("Write in a very hopeful, forward-looking tone that inspires confidence and belief in the future due to the news. Emphasize possibilities, progress, and positive outcomes while remaining authentic. If the news is negative, don't try and make it feel positive, see how you can create a silver lining. Do not exaggerate or make any unrealistic claims. Maximum 100 words.")
    return "Write in a balanced, polished voice (3–5 sentences, maximum 100 words)."


def _extract_text_from_pdf(pdf_path: str) -> str:
    if not pdf_path:
        return ""
    if PyPDF2 is None:
        raise RuntimeError("PyPDF2 not installed. `pip3 install PyPDF2` or provide text content instead.")
    text_chunks = []
    with open(pdf_path, "rb") as f:
        reader = PyPDF2.PdfReader(f)
        for page in reader.pages:
            page_text = page.extract_text() or ""
            text_chunks.append(page_text)
    return "\n".join(text_chunks).strip()

def _markdown_to_html(markdown_text: str) -> str:
    if not markdown_text:
        return ""
    if md is None:
        return "<p>" + markdown_text.replace("\n\n", "</p><p>").replace("\n", "<br>") + "</p>"
    return md.markdown(markdown_text, extensions=["extra", "sane_lists"])

def _init_client():
    if AzureOpenAI is None:
        raise RuntimeError('openai SDK not installed. `pip install "openai>=1.0.0"`')
    missing = [name for name, val in [
        ("API_KEY", API_KEY),
        ("AZURE_ENDPOINT", AZURE_ENDPOINT),
        ("DEPLOYMENT_NAME", DEPLOYMENT_NAME),
    ] if not val]
    if missing:
        raise RuntimeError(f"Missing env vars: {', '.join(missing)}")
    endpoint = AZURE_ENDPOINT if AZURE_ENDPOINT.startswith("http") else f"https://{AZURE_ENDPOINT}"
    return AzureOpenAI(api_key=API_KEY, api_version=API_VERSION, azure_endpoint=endpoint)

# ----------------------------
# Public API
# ----------------------------

def generate_newsletter_summary(inp: GenerationInput) -> Dict[str, str]:
    """
    Generate an Amplify-style summary from raw text or a PDF.
    Returns:
        {
          "draft_markdown": str,
        }
    """
    # 1) Gather source text
    source_text = (inp.content_text or "").strip()
    if not source_text and inp.pdf_path:
        source_text = _extract_text_from_pdf(inp.pdf_path)
    if not source_text:
        raise ValueError("No input content provided. Provide pasted text or a valid PDF path.")
    system_prompt = _system_prompt_for(getattr(inp, "mode", "newsletter"))
    tone_hint = _tone_instructions(inp.tone)
    user_prompt = (
        f"{tone_hint}\n\n"
        "Summarize the following source for Amplify Capital as instructed above. "
        "Return *only* the final summary as plain paragraphs (no headings, no bullets, no preamble):\n\n"
        f"--- SOURCE START ---\n{source_text}\n--- SOURCE END ---"
    )
    # 3) Call Azure OpenAI
    # 3) Call Azure OpenAI
    client = _init_client()
    max_tokens = 60 if (inp.mode or "").lower() in ("portfolio") else 180

    resp = client.chat.completions.create(
        model=DEPLOYMENT_NAME,
        messages=[
            {"role": "system", "content": system_prompt},
            {"role": "user",    "content": user_prompt},
        ],
        temperature=0.5,
        max_tokens=max_tokens,
    )

    summary_md = (resp.choices[0].message.content or "").strip()
    summary_html = _markdown_to_html(summary_md)
    return {
        "draft_markdown": summary_md,
        "draft_html": summary_html,
    }