import pandas as pd

# Define the funding stages that disqualify a company
DISQUALIFYING_STAGES = {
    "series b", "series c", "series d", "series e", "series f",
    "private equity", "ipo"
}

def filter_by_funding_stage(
    df, funding_col="Series Raising", stage_col="Stage",
    reasons_col="Reasons for Pass", reason_code_col="Reason Code"
):
    for idx, row in df.iterrows():
        funding_stage = row.get(funding_col, "")
        stage = str(row.get(stage_col, "")).strip().lower()

        if isinstance(funding_stage, str):
            normalized = funding_stage.strip().lower()
            if normalized in DISQUALIFYING_STAGES and stage == "non-qualified leads":
                df.at[idx, stage_col] = "Passed"
                df.at[idx, reason_code_col] = "stage"        # NEW
                df.at[idx, reasons_col] = f"Raising a later-stage round ({funding_stage})"
    return df