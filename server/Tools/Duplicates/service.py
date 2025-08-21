#This file connects all of the duplicator tools that you built in the other files.
import os
import shutil
import tempfile
import subprocess
import pandas as pd

def _csv_len(path: str) -> int:
    """Count valid rows in a CSV, preferring a 'Name' column if present."""
    try:
        df = pd.read_csv(path)
        if "Name" in df.columns:
            # count non-empty names
            s = df["Name"].astype(str).str.strip()
            return int((s != "").sum())
        # fallback: count non-empty rows
        return int(len(df.dropna(how="all")))
    except Exception:
        return 0

def _df_len(df: pd.DataFrame | None) -> int:
    return 0 if df is None else int(len(df))


# Map modes to: script path, expected inputs, expected outputs
MODE_SPEC = {
    # single file -> list pairs of fuzzy dupes
    "single:duplicates": {
        "script": "fuzzy_pairs_single.py",     # <-- name this whatever your single-list fuzzy file is
        "inputs": ["master_streak.csv"],               # your single-file script reads 'master_streak.csv'
        "outputs": ["fuzzy_duplicates_in_master.csv"], # produced by that script
        "uses_threshold": True,                        # only if you add the ENV line; else False
        "threshold_default": 90,
    },
    # two files -> duplicates from new vs master
    "two:duplicates": {
        "script": "fuzzy_new_vs_master.py",
        "inputs": ["master_streak.csv", "new_streak.csv"],
        "outputs": ["duplicates_found.csv", "unique_new_companies.csv"],
        "uses_threshold": True,
        "threshold_default": 98,
    },
    # two files -> uniques from new vs master (exact non-membership)
    "two:uniques": {
        "script": "exact_uniques.py",
        "inputs": ["master_streak.csv", "new_streak.csv"],
        "outputs": ["unique_invalid_locations.csv"],
        "uses_threshold": False,
        "threshold_default": 100,
    },
}

def _copy_in(tmpdir: str, paths: dict, spec: dict):
    # Put uploaded files into the names your scripts expect
    for need in spec["inputs"]:
        if need == "master_streak.csv":
            src = paths.get("master") or paths.get("single")
        elif need == "new_streak.csv":
            src = paths.get("new")
        else:
            raise ValueError(f"Unknown required input name: {need}")

        if not src or not os.path.exists(src):
            raise FileNotFoundError(f"Missing input for {need}")
        shutil.copy(src, os.path.join(tmpdir, need))

def _read_outputs(tmpdir: str, spec: dict):
    # Return the first existing CSV as the primary results
    dataframes = {}
    for outname in spec["outputs"]:
        outpath = os.path.join(tmpdir, outname)
        if os.path.exists(outpath):
            try:
                dataframes[outname] = pd.read_csv(outpath)
            except Exception:
                dataframes[outname] = pd.DataFrame()
    return dataframes

def run_scan(mode: str, threshold: int, paths: dict):
    """
    paths: {"single": "..."} or {"master": "...", "new": "..."}
    Returns: {"results": <list of dicts>, "stats": {...}, "artifacts": {...}}
    """
    if mode not in MODE_SPEC:
        raise ValueError("Unknown mode")

    spec = MODE_SPEC[mode]
    script_path = os.path.join(os.path.dirname(__file__), spec["script"])

    # --- measure input sizes up-front (nice for debugging, optional to keep) ---
    input_counts = {}
    if paths.get("single"):
        input_counts["single"] = _csv_len(paths["single"])
        input_counts["master"] = input_counts["single"]
    if paths.get("master"):
        input_counts["master"] = _csv_len(paths["master"])
    if paths.get("new"):
        input_counts["new"] = _csv_len(paths["new"])

    with tempfile.TemporaryDirectory() as tmpdir:
        _copy_in(tmpdir, paths, spec)

        env = os.environ.copy()
        if spec["uses_threshold"]:
            env["THRESHOLD"] = str(threshold or spec["threshold_default"])

        proc = subprocess.run(
            ["python3", script_path],
            cwd=tmpdir,
            env=env,
            capture_output=True,
            text=True
        )
        if proc.returncode != 0:
            raise RuntimeError(f"Script failed: {proc.stderr.strip() or proc.stdout.strip()}")

        # Read whatever CSVs it produced
        outs = _read_outputs(tmpdir, spec)

        # Normalize to a single "results" table for the UI
        prefer = [
            "duplicates_found.csv",
            "unique_new_companies.csv",
            "unique_invalid_locations.csv",
            "fuzzy_duplicates_in_master.csv",
            "master_streak.csv",
        ]
        df = None
        for name in prefer:
            if name in outs:
                df = outs[name]
                break
        if df is None and outs:
            df = list(outs.values())[0]
        if df is None:
            df = pd.DataFrame()

        results = df.fillna("").to_dict(orient="records")

        # ---- Better stats (single source of truth) ----
        def _count_rows(csv_path: str) -> int:
            try:
                import csv
                with open(csv_path, newline="", encoding="utf-8") as f:
                    return max(0, sum(1 for _ in csv.reader(f)) - 1)  # exclude header
            except Exception:
                return 0

        if mode.startswith("two:"):
            total_input = _count_rows(os.path.join(tmpdir, "new_streak.csv"))
        else:
            total_input = _count_rows(os.path.join(tmpdir, "master_streak.csv"))

        if mode.endswith(":duplicates"):
            duplicates_found = len(results)
            unique_records = 0
        elif mode.endswith(":uniques"):
            duplicates_found = 0
            unique_records = len(results)
        else:
            duplicates_found = 0
            unique_records = 0

        stats = {
            "total_records": int(total_input),
            "duplicates_found": int(duplicates_found),
            "unique_records": int(unique_records),
            "accuracy": int(threshold or (spec["threshold_default"] if spec.get("uses_threshold") else 100)),
        }

        artifacts = {name: os.path.join(tmpdir, name) for name in outs.keys()}
        return {"results": results, "stats": stats, "artifacts": artifacts}

def export_csv(mode: str, threshold: int, paths: dict, out_dir: str) -> str:
    scan = run_scan(mode, threshold, paths)
    os.makedirs(out_dir, exist_ok=True)
    # Save exactly what the UI is showing
    df = pd.DataFrame(scan["results"])
    fname = f"{mode.replace(':','_')}_{threshold}.csv"
    fpath = os.path.join(out_dir, fname)
    df.to_csv(fpath, index=False)
    return fpath