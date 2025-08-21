import os
import fitz  # PyMuPDF
from docx import Document
from dotenv import load_dotenv
from openai import AzureOpenAI

# Load environment variables
load_dotenv()

client = AzureOpenAI(
    api_key=os.getenv("API_KEY"),
    api_version=os.getenv("API_VERSION"),
    azure_endpoint=os.getenv("AZURE_ENDPOINT")
)
deployment_name = os.getenv("DEPLOYMENT_NAME")

def load_transcript(txt_path):
    with open(txt_path, 'r', encoding='utf-8') as f:
        return f.read()

def load_pitch_deck(pdf_path):
    doc = fitz.open(pdf_path)
    text = ""
    for page in doc:
        text += page.get_text()
    return text

#Have the section order be consistent across all scorecards, ensure that it's organized in a way that makes sense for the reader
SECTION_ORDER = [
    "Problem",
    "Solution",
    "Business Model",
    "Round Details",
    "Use of Funds",
    "Impact",
    "Team",
    "Product/Tech",
    "Market Timing",
    "Traction",
    "Risks",
    "Alignment With Amplify",
    "Sanity Check",  # keep if you want this in the doc; remove if not
]

def write_scorecard_to_docx(results_dict, output_path, company_name="Company"):
    doc = Document()
    doc.add_heading(f"{company_name} - Initial Meeting Scorecard", level=1)

    # write sections in the exact order we want
    for section in SECTION_ORDER:
        if section in results_dict:
            content = results_dict[section]
            clean_content = content.replace("**", "").strip()
            doc.add_heading(section, level=2)
            doc.add_paragraph(clean_content)

    # if any unexpected sections exist, append them at the end (optional)
    for extra_key in results_dict.keys():
        if extra_key not in SECTION_ORDER:
            clean_content = results_dict[extra_key].replace("**", "").strip()
            doc.add_heading(extra_key, level=2)
            doc.add_paragraph(clean_content)

    doc.save(output_path)

def analyze_scorecard(input_folder, company_name="Company"):
    txt_path = None
    pdf_path = None

    for fname in os.listdir(input_folder):
        if fname.endswith(".txt"):
            txt_path = os.path.join(input_folder, fname)
        elif fname.endswith(".pdf"):
            pdf_path = os.path.join(input_folder, fname)

    transcript_text = load_transcript(txt_path) if txt_path else ""
    pdf_text = load_pitch_deck(pdf_path) if pdf_path else ""

    if not (transcript_text or pdf_text):
        raise ValueError("No valid input files found in uploads/")

    full_context = transcript_text + "\n\n" + pdf_text

    prompts = {
   "Problem": """You are a VC analyst looking to evaluate the problem that a company is aiming to solve.
The transcript from the first founder-VC meeting has been uploaded. Carefully review the given transcript and extract the specific pain points the company is solving. Write 3–7 concise, factual bullet points that reflect the core challenges described in the transcript. Only include information explicitly stated or strongly implied. Do not infer or embellish. If available, try to back up the points with data, metrics, or concrete examples, but remember, quality over quantity, we don’t need random info in there. If the speaker conveys sentiments (e.g., frustration with the status quo or scalability limitations), capture those clearly and objectively. Be business-focused, clear, highly accurate, and very concise. Only describe the problem, don’t describe the solution, business model, round details, team, product/tech, risks or traction as they will be covered elsewhere. Max 150 words total.""",
   "Solution": """You are a VC analyst evaluating a company’s solution to a problem.
The transcript from the initial founder-VC meeting has been uploaded. Carefully review the transcript and extract a clear, factual summary of the solution the company is building. Write 3–7 concise bullet points that outline the company’s product or service and how it solves the problem. Only include information explicitly stated or strongly implied. Do not speculate or generalize. Support points with any concrete claims, data, or examples mentioned (e.g., “patented algorithm generates zero-waste patterns in real time”). If the founder expresses a unique philosophy, strategic approach, or technical principle guiding the solution, capture that precisely and objectively. The output should be business-focused, clear, highly accurate, and very concise. Don’t oversell. Only describe their solution to the problem, don’t describe the problem, business model, round details, use of funds, team, risks or traction as they will be covered elsewhere. Max 150 words total.""",
   "Business Model": """You are a VC analyst describing a startup’s business model.
The transcript from the initial founder-VC meeting has been uploaded. Carefully review the transcript and extract a concise, accurate summary of how the company makes money and structures its offering. Write 3–7 bullet points that describe the company’s revenue model, pricing approach, customer segmentation, and any recurring or transactional elements. Only include information explicitly stated or strongly implied. Do not assume or invent missing pieces. If pricing examples or revenue figures are mentioned, include them. If there are phases to the model (e.g., onboarding vs. SaaS subscription), capture that clearly. Your goal is to outline very clearly and concisely how the company structures its business model, and captures value in a way that is scalable, clear, and grounded in what the founder shared. Only describe the business model, how they make money, don’t go in depth on the solution or describe round details, use of funds, team, risks or traction as they will be covered elsewhere. Max 150 words total.""",
   "Round Details": """You are a VC analyst documenting a startup’s current fundraising round.
The transcript from the initial founder-VC meeting has been uploaded. Carefully review the transcript and extract a clear, factual summary of the company’s current or upcoming funding round. Write 3–7 concise bullet points that include the round type (e.g., pre-seed, seed, Series A), amount being raised, valuation, deal structure (e.g., SAFE, convertible note, equity), and any relevant context around investor interest (e.g., oversubscribed, lead investor in place). Only include information that is explicitly stated or strongly implied, do not infer, assume, or generalize. Ensure there is absolutely 0 misinformation as this section is very important. Max 150 words total.""",
   "Use of Funds": """You are a VC analyst outlining how a startup plans to use capital from its current fundraising round.
The transcript from the initial founder-VC meeting has been uploaded. Carefully review the transcript and extract a clear, factual summary of the company’s intended use of funds. Write 3–7 concise bullet points that reflect how the startup plans to allocate the capital — whether toward product development, hiring, customer onboarding, scaling infrastructure, expanding go-to-market efforts, or anything else explicitly stated or clearly implied. If the founder describes strategic priorities tied to funding (e.g., “build for full SaaS rollout” or “hit milestones for Series A”), include those. Only include what is explicitly stated or strongly implied. Do not guess, speculate, or extrapolate, and please keep it concise. Max 150 words total.""",
   "Impact": """You are a VC analyst assessing the potential social or environmental impact of a startup.
The transcript from the initial founder-VC meeting has been uploaded. Carefully review the transcript and extract a concise summary of the impact the company is creating or aims to create. Write 3–7 bullet points that clearly describe the company’s outcomes in areas such as climate, health, education, equity, access, sustainability, or systemic change. When applicable, include quantified outcomes (e.g., “10,000x more carbon-efficient than SAF” or “reduces material waste by 75%”). Do not make up quantities, they must be pulled directly from the transcript. Include both metrics and founder philosophies if they are relevant and explicitly mentioned. If the founder expresses a values-driven approach or a broader mission (e.g., “building something my grandchildren would be proud of”), include that as long as it ties into the company’s impact goals. Do not infer or generalize. Stick to what is stated or strongly implied. In this section, be specific and only focus on their beneficial impact. Max 150 words total.""",
   "Team": """You are a VC analyst evaluating a startup’s founding / leadership team
The transcript from the initial founder-VC meeting has been uploaded. Carefully review the transcript and extract a clear, factual summary of the team’s composition, qualifications / experiences, and strengths. Write 3–7 concise bullet points highlighting the current team’s relevant background, experience, skills, and any standout characteristics. If team members convey a particular mindset, motivation, or leadership philosophy that is explicitly stated, you may include that as long as it relates directly to their ability to build and scale the company. Only include information explicitly stated or strongly implied, do not guess or interpret. Max 150 words total.""",
   "Product/Tech": """You are a VC analyst explaining the technical side of a product or solution a startup has built.
The transcript from the initial founder-VC meeting has been uploaded. Carefully review the transcript and extract a clear, factual summary of the company’s core product or technology or any additional offerings. Write 3–8 concise bullet points that describe the product’s key features, technical approach, proprietary features / elements, and any mention of performance or scalability. If the founder mentions patents, data sources, integrations, or outputs, include them. Only include details that are explicitly stated. Do not infer, speculate, or oversell. Max 150 words total.""",
   "Market Timing": """You are a VC analyst evaluating the market context and timing for a startup’s solution.
The transcript from the initial founder-VC meeting has been uploaded. Carefully review the transcript and extract a clear, factual summary of the market opportunity, drivers, macro trends, and timing factors that support the company’s growth. Write 3–6 concise bullet points that describe the industry pain points, regulatory shifts, investor or consumer pressures, any technological inflection points, or anything else in the market the company can take advantage of. If the founder mentions urgency, tailwinds, or external signals that make now the right time (e.g., “92M tons of textile waste annually” or “brands under pressure to decarbonize”), include those. Only include information that is explicitly stated or strongly implied. Do not include general industry trends unless they were directly mentioned in the transcript. Max 150 words total.""",
   "Traction": """You are a VC analyst summarizing a startup’s traction to date.
The transcript from the initial founder-VC meeting has been uploaded. Carefully review the transcript and extract a clear, factual summary of the company’s progress and validation. Write 3–7 concise bullet points highlighting key indicators of traction, including non-dilutive funding, past raises, revenue, paying customers, pilots, partnerships, cost savings, proof points of demand or more. If metrics such as ARR, user growth, retention, or customer outcomes are shared, include them. Only include information that is explicitly stated or strongly implied. Never assume milestones, funding, or success metrics that aren’t mentioned. Be specific, measurable, concise, and clear. Max 150 words total.""",
   "Risks": """You are a VC analyst identifying key risks or challenges facing a startup.
The transcript from the initial founder-VC meeting has been uploaded. Carefully review the transcript and extract a clear, factual summary of the potential execution, technical, product, team, market, or strategic risks discussed or implied by the VC analyst or the founder. Write 3–8 concise bullet points describing any risks related to team capacity, speed of execution, go-to-market strategy, technical precision, competitive threats, or any other explicitly mentioned limitations. Order the bullet points such that the highest risks are listed at the top. It will be very case by case. If the founder is candid about their gaps (e.g., “first-time founder,” “limited capacity to meet demand”), capture that directly. The goal is to capture real risks the company or investor might need to address. Max 150 words total.""",
   "Alignment With Amplify": """You are a VC analyst assessing how well a startup aligns with Amplify Capital’s mission.
Amplify invests in early-stage companies in climate, health, and education that deliver scalable, measurable, and long-term impact, especially for underserved populations. Review the given transcript and extract 3–6 concise bullet points showing alignment with these goals. Include any explicit or strongly implied mentions of impact focus, values, or mission-fit (e.g., sustainability, equity, systems change). Also include convictions about the potential returns (e.g., “there’s a lower valuation so funding will be cheaper”, “the team is strong”, “the product has a moat”, etc.). Do not infer or stretch to fit. Only use information clearly stated or implied. Max 150 words total.""",
   "Sanity Check": """The transcript uploaded has been transcribed by AI. Carefully review the given transcript and identify anything that may be inaccurate, inconsistent, confusing, or contradictory in case it made a mistake during communication. Flag possible misinterpretations, unclear statements, or points that don’t logically follow. You are not correcting or rewriting, just highlighting areas that may require human review due to potential AI error or ambiguity."""
}


    results = {}
    for section, prompt in prompts.items():
        messages = [
            {"role": "system", "content": "You are a professional VC analyst."},
            {"role": "user", "content": f"{prompt}\n\nHere is the combined transcript and deck:\n\n{full_context}"}
        ]
        response = client.chat.completions.create(
            model=deployment_name,
            messages=messages,
            temperature=0.2
        )
        raw_content = response.choices[0].message.content
        clean_content = raw_content.replace("**", "").strip()
        results[section] = clean_content

    return results

def export_scorecard_to_docx(results, output_folder, company_name="Company"):
    os.makedirs(output_folder, exist_ok=True)
    output_path = os.path.join(output_folder, f"{company_name} - Scorecard.docx")
    write_scorecard_to_docx(results, output_path, company_name)
    return output_path