import pandas as pd
import requests
import os
from dotenv import load_dotenv
import time

load_dotenv()

PPLX_API_KEY = os.getenv("PERPLEXITY_API_KEY")
PPLX_MODEL = os.getenv("PERPLEXITY_MODEL", "sonar-small-online")  # fallback

headers = {
    "Authorization": f"Bearer {PPLX_API_KEY}",
    "Accept": "application/json"
}

def get_description_from_website(website_url):
    prompt = f"What does the company at {website_url} do? Please respond with 3-4 sentences."
    try:
        response = requests.post(
            "https://api.perplexity.ai/chat/completions",
            json={
                "model": PPLX_MODEL,
                "messages": [{"role": "user", "content": prompt}],
                "temperature": 0.2
            },
            headers=headers
        )
        if response.status_code == 200:
            return response.json()["choices"][0]["message"]["content"].strip()
        else:
            print(f"❌ API error {response.status_code}: {response.text}")
            return ""
    except Exception as e:
        print(f"❌ Request failed: {e}")
        return ""

def enrich_descriptions(df, desc_col="Company Description", website_col="Website", stage_col="Stage"):
    updated = 0
    for i, row in df.iterrows():
        stage = str(row.get(stage_col, "")).strip()
        description = str(row.get(desc_col, "")).strip()
        website = str(row.get(website_col, "")).strip()

        if stage != "Non-Qualified Leads":
            continue
        if not website:
            continue
        if not description or len(description.split()) < 15:
            new_desc = get_description_from_website(website)
            if new_desc:
                df.at[i, desc_col] = new_desc
                updated += 1
                print(f"✅ Row {i+1} | {row.get('Name', 'Unnamed')} — Description updated.")
                time.sleep(1)

    print(f"\n✨ Done! {updated} descriptions updated.\n")
    return df

# ✅ Add this to make it a runnable script
if __name__ == "__main__":
    df = pd.read_csv("master_streak.csv")
    df = enrich_descriptions(df)
    df.to_csv("master_streak.csv", index=False)
