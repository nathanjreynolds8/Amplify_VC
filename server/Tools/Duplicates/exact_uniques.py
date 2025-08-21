#This script checks to find entries in a new_streak.csv file that can't be found in a master_streak.csv file. Originally used to see if locations entered in streak are valid for formatting
import pandas as pd

# Load valid locations from master_streak.csv
valid_df = pd.read_csv("master_streak.csv")
valid_names = set(valid_df["Name"].dropna().astype(str).str.strip())

# Load entries to check
new_df = pd.read_csv("new_streak.csv")

# Set to store unique invalid values
invalid_values = set()

# Check each location
for location in new_df["Name"]:
    if pd.isna(location):  # blank is allowed
        continue
    location_stripped = str(location).strip()
    if location_stripped not in valid_names:
        invalid_values.add(location_stripped)

# Save as DataFrame
invalid_df = pd.DataFrame(sorted(list(invalid_values)), columns=["Invalid Location"])
invalid_df.to_csv("unique_invalid_locations.csv", index=False)

print(f"Done! Found {len(invalid_values)} unique invalid entries.")