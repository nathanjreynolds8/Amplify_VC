import os
from dotenv import load_dotenv
from openai import AzureOpenAI

# Load the .env file
load_dotenv()

# Set up the Azure OpenAI client
client = AzureOpenAI(
    api_key = os.getenv("API_KEY"),
    api_version = os.getenv("API_VERSION"),
    azure_endpoint = os.getenv("AZURE_ENDPOINT")
)

# Get the deployment name
deployment_name = os.getenv("DEPLOYMENT_NAME")

# Print to sanity check
print("🔍 Using deployment:", deployment_name)

# Send a prompt to GPT
response = client.chat.completions.create(
    model=deployment_name,
    messages=[
        {"role": "system", "content": "You are a helpful assistant."},
        {"role": "user", "content": "What is the capital of Canada? In one word please. Then, what is the capital of France? In one word please."}
    ],
    temperature=0.4
)

# Print the result
print("\n💬 GPT says:", response.choices[0].message.content)