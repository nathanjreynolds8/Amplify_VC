#This script checks for fuzzy duplicates in a single master CSV file of company names. It then outputs a CSV file with pairs of names that are similar above a certain threshold.
import pandas as pd
from fuzzywuzzy import fuzz
from fuzzywuzzy import process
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
    "analytics", "labs", "ai", "health", "bio", "energy", "energies"
]

# Cleaning function
def clean_company_name(name):
    if pd.isna(name):
        return ""
    name = re.sub(r'[^\w\s]', '', name.lower())  # remove punctuation
    words = name.split()
    filtered_words = [word for word in words if word not in stop_words]
    return ' '.join(filtered_words)

# Apply cleaning
master_df['CleanName'] = master_df['Name'].apply(clean_company_name)

# Set threshold
threshold = 90

# Store fuzzy duplicates
fuzzy_duplicates = []

# Compare each name to every other name (inefficient but works for <5k rows)
for i, row in master_df.iterrows():
    name_i = row['CleanName']
    original_i = row['Name']

    for j in range(i + 1, len(master_df)):
        name_j = master_df.loc[j, 'CleanName']
        original_j = master_df.loc[j, 'Name']

        score = fuzz.token_sort_ratio(name_i, name_j)

        if score >= threshold:
            fuzzy_duplicates.append({
                'Company A': original_i,
                'Company B': original_j,
                'Score': score
            })

# Output results
duplicates_df = pd.DataFrame(fuzzy_duplicates)
print(f"Number of fuzzy duplicate pairs: {len(duplicates_df)}")
print("\nSample fuzzy duplicates:")
print(duplicates_df.head())

# Save to CSV
duplicates_df.to_csv('fuzzy_duplicates_in_master.csv', index=False)
