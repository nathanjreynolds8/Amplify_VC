import time
import os
from collections.abc import Callable
from openai import AzureOpenAI
from dotenv import load_dotenv

load_dotenv()

client = AzureOpenAI(
    api_key=os.getenv("API_KEY"),
    api_version=os.getenv("API_VERSION"),
    azure_endpoint=os.getenv("AZURE_ENDPOINT"),
)

DEFAULT_THESES = {
    "climate": "Include companies that have a direct, measurable impact on climate through emission reduction, avoidance, capture, removal, resilience, or efficiency. This spans software, deeptech, and hardtech solutions across sectors such as energy, mobility, the built environment, agriculture, carbon management, circular economy, and industrial decarbonization. Eligible technologies range from grid optimization and emissions reporting platforms to low-carbon manufacturing and sustainable materials. Exclude companies whose climate impact does not directly reduce emissions or enhance resilience in a meaningful way. This may include carbon credit exchanges, cryptocurrency mining efficiency businesses, and more that don't have a direct impact on emissions.",
    "health": "Include companies that use digital technologies to improve healthcare delivery, access, coordination, or outcomes. This includes telemedicine, mental health platforms, digital therapeutics, remote monitoring, virtual-first care, healthcare AI, and health IT infrastructure such as electronic health records (EHRs), patient engagement tools, or care management platforms. Exclude companies primarily focused on developing or selling physical medical devices, pharmaceuticals, or in-person clinical services without a core digital component.",
    "futureOfWork": "Include companies developing technology that transforms how people work, learn, or access economic opportunity, with a focus on up-skilling, re-skilling, workforce enablement, or job placement. This includes platforms for vocational training, professional development, credentialing, job marketplaces, employee engagement, and HR tech designed for front-line or knowledge workers. Solutions may serve individuals, employers, or institutions, but must be explicitly tied to career advancement, job readiness, or labor productivity. Exclude platforms focused primarily general-purpose knowledge sharing, or consumer-focused tutoring that is not directly related to workforce outcomes."
}

def _merge_theses(theses: dict | None) -> dict:
    """Return a full theses dict, filling missing keys with defaults."""
    base = DEFAULT_THESES.copy()
    if isinstance(theses, dict):
        base["climate"] = str(theses.get("climate", base["climate"]))
        base["health"] = str(theses.get("health", base["health"]))
        base["futureOfWork"] = str(theses.get("futureOfWork", base["futureOfWork"]))
    return base

def _sector_defs_text(theses: dict) -> str:
    """Build the text block used in prompts from a theses dict."""
    return (
        f"- Climate: {theses['climate']}\n\n"
        f"- Health: {theses['health']}\n\n"
        f"- Future of Work: {theses['futureOfWork']}\n\n"
        f"- Other: Use for companies that do not precisely match any of the definitions above or are ambiguous."
    )

def classify_description(description, theses=None):
    theses = _merge_theses(theses)

    if not isinstance(description, str) or description.strip() == "":
        return "Other"

    prompt = f"""
You are a strict classifier. Based on the company description below, classify it into exactly one of the following categories:

{_sector_defs_text(theses)}

Description: \"\"\"{description}\"\"\"

Respond with only one of the following words: Climate, Health, Future of Work, or Other.
"""
    try:
        response = client.chat.completions.create(
            model=os.getenv("DEPLOYMENT_NAME"),
            messages=[
                {"role": "system", "content": "You are a helpful and strict classification assistant."},
                {"role": "user", "content": prompt}
            ],
            temperature=0
        )
        category = response.choices[0].message.content.strip()
        return category if category in ["Climate", "Health", "Future of Work", "Other"] else "Other"
    except Exception as e:
        print(f"API Error during classification: {e}")
        return "Other"

def explain_sector_rejection(description, theses=None):
    theses = _merge_theses(theses)
    prompt = f"""
You are helping a VC explain why a startup does not fit their investment themes.

Themes:\n{_sector_defs_text(theses)}

Given the company description, write **one clear sentence** that:
1) states what the company does, and
2) explains **why** it does not qualify for investment under the above themes.

Avoid vague phrases. Be specific and use direct language suitable for internal VC notes.

Description: \"\"\"{description}\"\"\"

Respond with one sentence only.
"""
    try:
        response = client.chat.completions.create(
            model=os.getenv("DEPLOYMENT_NAME"),
            messages=[
                {"role": "system", "content": "You are a helpful assistant."},
                {"role": "user", "content": prompt}
            ],
            temperature=0
        )
        return response.choices[0].message.content.strip()
    except Exception as e:
        print(f"API Error during reason generation: {e}")
        return "Does not align with target sectors."

def update_stage(category: str) -> str:
    return "Qualified Leads" if category in ["Climate", "Health", "Future of Work"] else "Passed"

def classify_sectors(
    df,
    desc_col="Company Description",
    stage_col="Stage",
    reasons_col="Reasons for Pass",
    reason_code_col="Reason Code",
    theses=None,
    should_cancel: Callable[[], bool] = lambda: False,  # 👈 added
):
    def _check():
        if should_cancel():
            raise RuntimeError("CANCELLED")

    auto_categories = []
    updated_stages = []

    _check()
    # ensure reason columns exist
    if reasons_col not in df.columns:
        df[reasons_col] = ""
    if reason_code_col not in df.columns:
        df[reason_code_col] = ""
    _check()

    for i, row in df.iterrows():
        current_stage = str(row.get(stage_col, "")).strip()
        description = row.get(desc_col, "")
        _check()

        # only touch Non-Qualified Leads (case-insensitive)
        if current_stage.lower() != "non-qualified leads":
            auto_categories.append("")  # Leave unchanged
            updated_stages.append(current_stage)
            continue
        _check()

        if not isinstance(description, str) or description.strip() == "":
            print(f"⏭️ Row {i + 1} | {row.get('Name', 'Unnamed')} has no description — staying in Non-Qualified Leads")
            auto_categories.append("")  # No classification
            updated_stages.append(current_stage)
            continue
        _check()

        # Classify and update
        category = classify_description(description, theses=theses)
        new_stage = "Qualified Leads" if category in ["Climate", "Health", "Future of Work"] else "Passed"
        _check()

        auto_categories.append(category)
        updated_stages.append(new_stage)
        _check()

        if new_stage == "Passed":
            reason_txt = explain_sector_rejection(description, theses=theses)
            df.at[i, reasons_col] = reason_txt
            df.at[i, reason_code_col] = "thesis"
        _check()
        
        print(f"✅ Row {i + 1} | {row.get('Name', 'Unnamed')} classified as {category}")
        time.sleep(1)  # keep your current pacing
    _check()
    df["Auto Category"] = auto_categories
    df[stage_col] = updated_stages
    return df
