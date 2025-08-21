#This file compares a new batch of company names against an existing master CSV file, checking for fuzzy duplicates and outputting results.
import pandas as pd
from fuzzywuzzy import fuzz
from fuzzywuzzy import process
import re

# Paths to your CSVs (adjust filenames as needed)
master_csv = 'master_streak.csv'  # existing database
new_csv = 'new_streak.csv'   # new batch

# Load the files (assuming column is called 'Name' in both)
master_df = pd.read_csv(master_csv)
new_df = pd.read_csv(new_csv)

#A list of common stop words to ignore in company names, because it affects the fuzzy matching, which is character based (e.g., "Company 1 Inc." won't mantch with "Company 1", but "Company 1" may match with "Company 2" if the characters are similar enough)
#We need to omit these so that we can increase the threshold of the fuzzy matching, so that we can avoid false positives.
stop_words = [
    "inc", "inc.", "corp", "corp.", "corporation", "company", "co", "co.",
    "technologies", "technology", "tech", "solutions", "group", "llc", "ltd", "ltd.",
    "incorporated", "systems", "partners", "enterprises", "group", "holdings", "innovations",
    "international", "canada", "usa", "limited", "plc", "diagnostics", "services", "analytics", "labs",
    "ai", "health", "bio", "energy"
]

# Function to clean and normalize company names
def clean_company_name(name):
    if pd.isna(name):
        return ""
    name = re.sub(r'[^\w\s]', '', name.lower())  # remove punctuation & lowercase
    words = name.split()
    filtered_words = [word for word in words if word not in stop_words]
    return ' '.join(filtered_words)

# Ensure columns are clean - this way it can cleanly handle all inputs
# This funtion below gives all clean names by removing irrelevant words
master_df['CleanName'] = master_df['Name'].apply(clean_company_name)
new_df['CleanName'] = new_df['Name'].apply(clean_company_name)

# Threshold for fuzzy match (adjust based on how strict you want to be)
threshold = 98

# Lists to store results
duplicates = []
uniques = []

# Iterate through new companies
for idx, row in new_df.iterrows():
    company_clean = row['CleanName']           # cleaned string for matching
    company_original = row['Name']             # original string for output

    match_clean, score = process.extractOne(
        company_clean,
        master_df['CleanName'].tolist(),       # cleaned master names
        scorer=fuzz.token_sort_ratio
    )
    if score >= threshold:
        # Retrieve original name from matched CleanName
        matched_row = master_df[master_df['CleanName'] == match_clean].iloc[0]
        duplicates.append({
            'New Company': company_original,
            'Matched With': matched_row['Name'],
            'Score': score
        })
    else:
        uniques.append(company_original)

# Convert results to DataFrames
duplicates_df = pd.DataFrame(duplicates)
uniques_df = pd.DataFrame(uniques, columns=['Unique New Companies'])

# Output results
print("\n--- Duplicates Found ---")
print(duplicates_df)

print("\n--- Unique Companies ---")
print(uniques_df)

# Optional: Save to CSVs
duplicates_df.to_csv('duplicates_found.csv', index=False)
uniques_df.to_csv('unique_new_companies.csv', index=False)