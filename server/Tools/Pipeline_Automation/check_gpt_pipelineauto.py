import os
from openai import AzureOpenAI
from openai._exceptions import OpenAIError
from dotenv import load_dotenv

# Load environment variables from .env
load_dotenv()

def check_azure_gpt_api():
    print("Checking Azure GPT API connection...")

    api_key = os.getenv("API_KEY")
    endpoint = os.getenv("AZURE_ENDPOINT")
    api_version = os.getenv("API_VERSION")
    deployment_name = os.getenv("DEPLOYMENT_NAME")

    print("API_KEY:", api_key)
    print("AZURE_ENDPOINT:", endpoint)
    print("API_VERSION:", api_version)
    print("DEPLOYMENT_NAME:", deployment_name)

    client = AzureOpenAI(
        api_key=api_key,
        api_version=api_version,
        azure_endpoint=endpoint,
    )

    try:
        response = client.chat.completions.create(
            model=deployment_name,
            messages=[
                {"role": "system", "content": "you're a helpful assistant"},
                {"role": "user", "content": "are you the fastest version of gpt to use?"}
            ],
            max_tokens=50,
            temperature=0,
        )

        print("✅ Azure GPT API is working! Response:", response.choices[0].message.content)
        return True

    except OpenAIError as e:
        print("❌ Azure OpenAI API call failed:", str(e))
        return False

# Run the check
if __name__ == "__main__":
    check_azure_gpt_api()