#As opposed to just checking for duplicates in a file, like streak_duplicates_checker.py, this script deduplicates the master_streak.csv file by removing entries that have the same cleaned name.
import pandas as pd
import re

# Load the master file
master_csv = 'master_streak.csv'
master_df = pd.read_csv(master_csv)

# Stop words to ignore during matching
stop_words = [
    "inc", "inc.", "corp", "corp.", "corporation", "company", "co", "co.",
    "technologies", "technology", "tech", "solutions", "group", "llc", "ltd", "ltd.",
    "incorporated", "systems", "partners", "enterprises", "holdings",
    "international", "canada", "usa", "limited", "plc", "diagnostics", "services",
    "analytics", "labs", "ai", "health", "bio", "energy"
]

# Cleaning function
def clean_company_name(name):
    if pd.isna(name):
        return ""
    name = re.sub(r'[^\w\s]', '', name.lower())  # remove punctuation
    words = name.split()
    filtered_words = [word for word in words if word not in stop_words]
    return ' '.join(filtered_words)

# Apply cleaning to get a new column
master_df['CleanName'] = master_df['Name'].apply(clean_company_name)

# Drop duplicates based on cleaned name, keeping the first occurrence
deduplicated_df = master_df.drop_duplicates(subset='CleanName', keep='first')

# Drop the CleanName column before saving
deduplicated_df = deduplicated_df.drop(columns=['CleanName'])

# Overwrite the original file with deduplicated data
deduplicated_df.to_csv(master_csv, index=False)

print(f"✅ Deduplicated file saved. Original rows: {len(master_df)}, Remaining: {len(deduplicated_df)}")