# New code
def filter_by_geography(
    df, location_col="Location", stage_col="Stage",
    reasons_col="Reasons for Pass", reason_code_col="Reason Code"
):
    for idx, row in df.iterrows():
        location = row.get(location_col, "")
        stage = str(row.get(stage_col, "")).strip().lower()

        if isinstance(location, str) and location.strip().lower() == "rest of world" and stage == "non-qualified leads":
            df.at[idx, stage_col] = "Passed"
            df.at[idx, reason_code_col] = "geography"       # NEW
            df.at[idx, reasons_col] = "Located outside North America"
    return df