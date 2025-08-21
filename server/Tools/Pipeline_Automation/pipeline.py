# pipeline.py
import os
import pandas as pd
from dotenv import load_dotenv
from collections.abc import Callable
from Tools.Pipeline_Automation.description_writer import enrich_descriptions
from Tools.Pipeline_Automation.Nonqualified_Duplicate_Checker import flag_duplicates
from Tools.Pipeline_Automation.geography_filter import filter_by_geography
from Tools.Pipeline_Automation.funding_stage_filter import filter_by_funding_stage
from Tools.Pipeline_Automation.sector_classifier import classify_sectors

load_dotenv()

def run_pipeline(
    csv_path: str,
    theses: dict | None = None,
    enrich: bool = True,
    outputs_dir: str = "Tools/Pipeline_Automation/outputs",
    should_cancel: Callable[[], bool] = lambda: False,  # 👈 added
) -> dict:
    def _check():
        if should_cancel():
            raise RuntimeError("CANCELLED")

    os.makedirs(outputs_dir, exist_ok=True)
    _check()

    df = pd.read_csv(csv_path)
    _check()

    # We consider only current NQ rows for pass/qualify stats, but keep full DF for output.
    nq_mask = df["Stage"].astype(str).str.lower() == "non-qualified leads"
    considered = int(nq_mask.sum())
    _check()
    if enrich:
        _check()
        try:
            df = enrich_descriptions(df, should_cancel=should_cancel)
        except TypeError:
            df = enrich_descriptions(df)

    _check()
    df = flag_duplicates(df)  # annotates Next Steps for NQ rows

    _check()
    df = filter_by_geography(df)

    _check()
    df = filter_by_funding_stage(df)

    _check()
    # If your classify_sectors accepts should_cancel, pass it; else fall back.
    try:
        df = classify_sectors(df, theses=theses, should_cancel=should_cancel)
    except TypeError:
        df = classify_sectors(df, theses=theses)

    # Compute summary based on rows that were NQ at start
    after = df.loc[nq_mask].copy()
    qualified = int((after["Stage"] == "Qualified Leads").sum())
    eliminated = int((after["Stage"] == "Passed").sum())

    _check()

    # Build eliminated list for UI
    eliminated_rows = after[after["Stage"] == "Passed"]
    eliminated_list = []
    for _, r in eliminated_rows.iterrows():
        eliminated_list.append({
            "company": r.get("Name", "") or r.get("Company", ""),
            "sector": r.get("Auto Category", "") or "",
            "reason": (r.get("Reason Code", "") or "").lower() or "other",
        })

    _check()
    # Save updated CSV for download
    out_path = os.path.join(outputs_dir, "pipeline_filtered.csv")
    df.to_csv(out_path, index=False)

    return {
        "totalDeals": considered,
        "qualifiedDeals": qualified,
        "eliminatedDeals": eliminated,
        "eliminatedList": eliminated_list,
        "outputCsvPath": out_path,
    }

# Keep script mode if you want quick local runs
if __name__ == "__main__":
    info = run_pipeline("master_streak.csv", theses=None)
    print("\n🔎 Summary:", info["qualifiedDeals"], "qualified /", info["eliminatedDeals"], "eliminated")