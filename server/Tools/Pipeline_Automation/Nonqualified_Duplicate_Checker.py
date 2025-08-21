import pandas as pd
from rapidfuzz import fuzz
import re

# Stop words to ignore in company names
stop_words = {
    "inc", "inc.", "corp", "corp.", "corporation", "company", "co", "co.",
    "technologies", "technology", "tech", "solutions", "group", "llc", "ltd", "ltd.",
    "incorporated", "systems", "partners", "enterprises", "holdings",
    "international", "canada", "usa", "limited", "plc", "diagnostics", "services",
    "analytics", "labs", "ai", "health", "bio", "energy"
}

# Clean name function
def clean_company_name(name):
    if pd.isna(name):
        return ""
    name = re.sub(r'[^\w\s]', '', name.lower())
    words = name.split()
    return ' '.join(word for word in words if word not in stop_words)

# Main function to flag duplicates within non-qualified companies
def flag_duplicates(df, name_col="Name", stage_col="Stage", next_steps_col="Next Steps", threshold=93):
    # Work only on non-qualified rows
    non_qualified = df[stage_col].str.lower() == "non-qualified leads"
    df_filtered = df[non_qualified].copy()

    # Clean the names
    df_filtered["CleanName"] = df_filtered[name_col].apply(clean_company_name)

    # Ensure next steps column exists
    if next_steps_col not in df.columns:
        df[next_steps_col] = ""

    # Track duplicates
    duplicate_indexes = set()

    for i in range(len(df_filtered)):
        name_i = df_filtered.iloc[i]["CleanName"]
        index_i = df_filtered.index[i]

        for j in range(i + 1, len(df_filtered)):
            name_j = df_filtered.iloc[j]["CleanName"]
            index_j = df_filtered.index[j]

            score = fuzz.token_sort_ratio(name_i, name_j)

            if score >= threshold:
                duplicate_indexes.add(index_i)
                duplicate_indexes.add(index_j)

    # Add "check for duplicate" to next steps column
    for idx in duplicate_indexes:
        existing = str(df.at[idx, next_steps_col])
        if "check for duplicate" not in existing.lower():
            df.at[idx, next_steps_col] = existing + "; check for duplicate" if existing else "check for duplicate"

    return df

# === Run the checker ===
if __name__ == "__main__":
    file_path = "master_streak.csv"

    # Load file
    df = pd.read_csv(file_path)

    # Flag duplicates
    df = flag_duplicates(df)

    # Overwrite the original file
    df.to_csv(file_path, index=False)
    print("✅ Duplicate check complete — 'master_streak.csv' updated.")