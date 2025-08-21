#Check to see if the .env file is loaded correctly and variables are set
import os
from dotenv import load_dotenv

# Load .env file
load_dotenv()

# Grab variables
API_KEY = os.getenv("API_KEY")
DEPLOYMENT_NAME = os.getenv("DEPLOYMENT_NAME")
AZURE_ENDPOINT = os.getenv("AZURE_ENDPOINT")
API_VERSION = os.getenv("API_VERSION")

# Print them to check
print("✅ API key loaded:", "Yes" if API_KEY else "Missing")
print("📦 Deployment name:", DEPLOYMENT_NAME)
print("🌐 Endpoint:", AZURE_ENDPOINT)
print("🗓️ API version:", API_VERSION)