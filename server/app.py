from flask import Flask, request, send_file, jsonify
from flask_cors import CORS
from flask import current_app
import os
import json
import threading, uuid
from werkzeug.utils import secure_filename
import shutil
from Tools.Scorecard.Scorecard_Creator import analyze_scorecard
from Tools.Scorecard.Scorecard_Creator import export_scorecard_to_docx
from Tools.Duplicates import service
from Tools.Newsletter.Newsletter import generate_newsletter_summary, GenerationInput
from Tools.Newsletter.perplexity import search_newsletters
from Tools.Pipeline_Automation.description_writer import enrich_descriptions
from Tools.Pipeline_Automation.Nonqualified_Duplicate_Checker import flag_duplicates
from Tools.Pipeline_Automation.geography_filter import filter_by_geography
from Tools.Pipeline_Automation.funding_stage_filter import filter_by_funding_stage
from Tools.Pipeline_Automation.sector_classifier import classify_sectors
from Tools.Pipeline_Automation.pipeline import run_pipeline

app = Flask(__name__)
CORS(app, resources={r"/*": {"origins": ["http://localhost:8080", "https://vctoolsuite.netlify.app"]}}, supports_credentials=True)

PIPE_BASE = os.path.join("Tools", "Pipeline_Automation")   # rename folder accordingly
PIPE_UPLOAD = os.path.join(PIPE_BASE, "uploads")
PIPE_OUTPUT = os.path.join(PIPE_BASE, "outputs")
os.makedirs(PIPE_UPLOAD, exist_ok=True)
os.makedirs(PIPE_OUTPUT, exist_ok=True)

UPLOAD_FOLDER = os.path.join("Tools", "Scorecard", "uploads")
OUTPUT_FOLDER = os.path.join("Tools", "Scorecard", "outputs")
os.makedirs(UPLOAD_FOLDER, exist_ok=True)
os.makedirs(OUTPUT_FOLDER, exist_ok=True)

@app.route("/", methods=["GET"])
def home():
    return "🟢 Amplify Backend is Live"

# ✅ Upload files immediately on selection
@app.route("/upload", methods=["POST"])
def upload_file():
    if 'file' not in request.files:
        return "❌ No file part", 400

    files = request.files.getlist("file")
    if not files:
        return "❌ No files uploaded", 400

    for file in files:
        if file and file.filename != "":
            file_path = os.path.join(UPLOAD_FOLDER, file.filename)
            file.save(file_path)
            print(f"📥 Saved: {file_path}")
    
    return "✅ Files uploaded successfully", 200

# ✅ Delete individual file
@app.route("/delete/<filename>", methods=["DELETE"])
def delete_file(filename):
    file_path = os.path.join(UPLOAD_FOLDER, filename)
    if os.path.exists(file_path):
        os.remove(file_path)
        print(f"🗑 Deleted: {file_path}")
        return "✅ File deleted", 200
    else:
        return "❌ File not found", 404

# ✅ Analyze and return JSON only (no file)
@app.route("/generate", methods=["POST"])
def generate():
    data = request.get_json()
    company_name = data.get("company_name")

    if not company_name:
        return "❌ Missing company name", 400

    print(f"⚙️ Analyzing for: {company_name}")
    print(f"📂 Files in upload folder: {os.listdir(UPLOAD_FOLDER)}")

    try:
        results = analyze_scorecard(UPLOAD_FOLDER, company_name)
        return jsonify(results), 200
    except Exception as e:
        import traceback
        traceback.print_exc()
        return f"❌ Error: {str(e)}", 500

# ✅ Export analyzed results to .docx
@app.route("/export", methods=["POST"])
def export():
    data = request.get_json()
    company_name = data.get("company_name")
    results = data.get("results")

    if not company_name or not results:
        return "❌ Missing data", 400

    try:
        output_path = export_scorecard_to_docx(results, OUTPUT_FOLDER, company_name)
        filename = os.path.basename(output_path)
        print(f"📄 Exported DOCX to: {output_path}")
        return jsonify({"filename": filename}), 200  # ⬅️ Return filename only
    except Exception as e:
        import traceback
        traceback.print_exc()
        return f"❌ Error exporting file: {str(e)}", 500
    
@app.route("/download/<filename>", methods=["GET"])
def download_and_delete(filename):
    file_path = os.path.join(OUTPUT_FOLDER, filename)

    if not os.path.exists(file_path):
        return "❌ File not found", 404

    try:
        response = send_file(file_path, as_attachment=True)
        print(f"⬇️ Sent file: {file_path}")
        os.remove(file_path)
        print(f"🗑 Deleted after download: {file_path}")
        return response
    except Exception as e:
        import traceback
        traceback.print_exc()
        return f"❌ Error serving file: {str(e)}", 500

# ✅ Clear both folders (used for reset)
@app.route("/reset", methods=["DELETE"])
def reset():
    for folder in [UPLOAD_FOLDER, OUTPUT_FOLDER]:
        for file in os.listdir(folder):
            file_path = os.path.join(folder, file)
            os.remove(file_path)
            print(f"🧼 Deleted: {file_path}")
    return "✅ All files cleared", 200

# =========================
# 📂 Duplicates Detector
# =========================
DUP_UPLOAD_FOLDER = os.path.join("Tools", "Duplicates", "uploads")
DUP_OUTPUT_FOLDER = os.path.join("Tools", "Duplicates", "outputs")
os.makedirs(DUP_UPLOAD_FOLDER, exist_ok=True)
os.makedirs(DUP_OUTPUT_FOLDER, exist_ok=True)

# Upload CSVs for duplicates scan
@app.route("/duplicates/upload", methods=["POST"])
def upload_duplicates_files():
    saved = {}

    # accept any of these fields; UI will send one or two depending on mode
    for field in ("single", "master", "new"):
        f = request.files.get(field)
        if f and f.filename:
            fname = secure_filename(f.filename)
            fpath = os.path.join(DUP_UPLOAD_FOLDER, fname)
            f.save(fpath)
            saved[field] = fpath
            print(f"📥 [Duplicates] Saved {field}: {fpath}")

    if not saved:
        return "❌ No files uploaded (expected fields: single/master/new)", 400

    return jsonify({"saved": saved}), 200


# Run a duplicates scan
@app.route("/duplicates/scan", methods=["POST"])
def run_duplicates_scan():
    try:
        data = request.get_json(force=True)
        mode = data.get("mode")
        threshold = data.get("threshold")
        threshold = int(threshold) if threshold is not None else None
        paths = data.get("paths") or {}

        if not mode:
            return "❌ Missing mode", 400
        if not isinstance(paths, dict):
            return "❌ 'paths' must be an object like {'single': '...', 'master': '...', 'new': '...'}", 400

        print(f"⚙️ [Duplicates] Running scan mode={mode}, threshold={threshold}")
        scan = service.run_scan(mode, threshold, paths)

        return jsonify({
            "mode": mode,
            "threshold": scan.get("stats", {}).get("accuracy"),
            "results": scan.get("results", []),
            "stats": scan.get("stats", {}),
        }), 200

    except Exception as e:
        import traceback
        traceback.print_exc()
        return f"❌ Error scanning duplicates: {str(e)}", 500


@app.route("/duplicates/export", methods=["POST"])
def export_duplicates_csv():
    try:
        data = request.get_json(force=True)
        mode = data.get("mode")
        threshold = int(data.get("threshold") or 0)
        paths = data.get("paths") or {}

        if not mode:
            return "❌ Missing mode", 400
        if not isinstance(paths, dict):
            return "❌ 'paths' must be an object like {'single': '...', 'master': '...', 'new': '...'}", 400

        csv_path = service.export_csv(mode, threshold, paths, DUP_OUTPUT_FOLDER)
        fname = os.path.basename(csv_path)
        print(f"📄 [Duplicates] Exported: {csv_path}")

        return send_file(csv_path, as_attachment=True, download_name=fname)

    except Exception as e:
        import traceback
        traceback.print_exc()
        return f"❌ Error exporting CSV: {str(e)}", 500


# Reset Duplicates tool
@app.route("/duplicates/reset", methods=["DELETE"])
def reset_duplicates():
    for folder in [DUP_UPLOAD_FOLDER, DUP_OUTPUT_FOLDER]:
        for file in os.listdir(folder):
            file_path = os.path.join(folder, file)
            os.remove(file_path)
            print(f"🧼 [Duplicates] Deleted: {file_path}")
    return "✅ Duplicates files cleared", 200

# =========================
# 📂 Newsletter Assistance
# =========================

NEWS_UPLOAD_FOLDER = os.path.join("Tools", "Newsletter", "uploads")
os.makedirs(NEWS_UPLOAD_FOLDER, exist_ok=True)

RUN_EVENTS: dict[str, threading.Event] = {}
CANCELLED_MSG = "CANCELLED"

@app.post("/newsletter/generate")
def newsletter_generate():
    mode = request.form.get("mode", "newsletter")   # reserved for future branching
    tone = request.form.get("tone", "standard")
    content = request.form.get("content", "")
    file = request.files.get("file")

    pdf_path = None
    if file and file.filename:
        if not file.filename.lower().endswith(".pdf"):
            return jsonify({"error": "Only .pdf is accepted"}), 400
        filename = secure_filename(file.filename)
        pdf_path = os.path.join(NEWS_UPLOAD_FOLDER, filename)
        file.save(pdf_path)
        print(f"📥 [Newsletter] ({mode}) Saved PDF: {pdf_path}")

    try:
        out = generate_newsletter_summary(
            GenerationInput(
                content_text=content,
                pdf_path=pdf_path,
                tone=tone,
                mode=mode,   # 👈 add this
            )
        )
        return jsonify(out), 200
    except Exception as e:
        # surfaces Azure/env/parse errors to the client cleanly
        return jsonify({"error": str(e)}), 400
    finally:
        if pdf_path and os.path.exists(pdf_path):
            try:
                os.remove(pdf_path)
                print(f"🗑 [Newsletter] Deleted temp: {pdf_path}")
            except Exception:
                pass

@app.post("/newsletter/reset")
def newsletter_reset():
    try:
        for f in os.listdir(NEWS_UPLOAD_FOLDER):
            fp = os.path.join(NEWS_UPLOAD_FOLDER, f)
            if os.path.isfile(fp):
                os.remove(fp)
    except Exception:
        pass
    return jsonify({"ok": True}), 200

@app.post("/discover/newsletters")
def discover_newsletters():
    payload = request.get_json(silent=True)
    if not payload or not payload.get("q"):
        return jsonify({"error": "Missing JSON body or 'q'"}), 400

    q = payload["q"]
    try:
        results = search_newsletters(q)
        return jsonify({"results": results}), 200
    except Exception as e:
        # print to server logs AND return message to client
        print(f"[discover] ERROR: {e}")
        return jsonify({"error": str(e)}), 400

# =========================
# 📂 Pipeline_Automation
# =========================

CONFIG_DIR = os.path.join(PIPE_BASE, "config")
os.makedirs(CONFIG_DIR, exist_ok=True)
THESES_PATH = os.path.join(CONFIG_DIR, "theses.json")

DEFAULT_THESES = {
    "climate": "Include companies that have a direct, measurable impact on climate through emission reduction, avoidance, capture, removal, resilience, or efficiency. This spans software, deeptech, and hardtech solutions across sectors such as energy, mobility, the built environment, agriculture, carbon management, circular economy, and industrial decarbonization. Eligible technologies range from grid optimization and emissions reporting platforms to low-carbon manufacturing and sustainable materials. Exclude companies whose climate impact does not directly reduce emissions or enhance resilience in a meaningful way. This may include carbon credit exchanges, cryptocurrency mining efficiency businesses, and more that don't have a direct impact on emissions.",
    "health": "Include companies that use digital technologies to improve healthcare delivery, access, coordination, or outcomes. This includes telemedicine, mental health platforms, digital therapeutics, remote monitoring, virtual-first care, healthcare AI, and health IT infrastructure such as electronic health records (EHRs), patient engagement tools, or care management platforms. Exclude companies primarily focused on developing or selling physical medical devices, pharmaceuticals, or in-person clinical services without a core digital component.",
    "futureOfWork": "Include companies developing technology that transforms how people work, learn, or access economic opportunity, with a focus on up-skilling, re-skilling, workforce enablement, or job placement. This includes platforms for vocational training, professional development, credentialing, job marketplaces, employee engagement, and HR tech designed for front-line or knowledge workers. Solutions may serve individuals, employers, or institutions, but must be explicitly tied to career advancement, job readiness, or labor productivity. Exclude platforms focused primarily general-purpose knowledge sharing, or consumer-focused tutoring that is not directly related to workforce outcomes."
}

def load_saved_theses():
    try:
        if os.path.exists(THESES_PATH):
            with open(THESES_PATH, "r") as f:
                data = json.load(f)
                return {
                    "climate": data.get("climate", DEFAULT_THESES["climate"]),
                    "health": data.get("health", DEFAULT_THESES["health"]),
                    "futureOfWork": data.get("futureOfWork", DEFAULT_THESES["futureOfWork"]),
                }
    except Exception:
        pass
    return DEFAULT_THESES

def save_theses(theses: dict):
    required = {"climate", "health", "futureOfWork"}
    if not isinstance(theses, dict) or not required.issubset(theses.keys()):
        raise ValueError("Payload must contain keys: climate, health, futureOfWork")
    with open(THESES_PATH, "w") as f:
        json.dump(
            {
                "climate": str(theses["climate"]),
                "health": str(theses["health"]),
                "futureOfWork": str(theses["futureOfWork"]),
            },
            f,
            indent=2,
        )

@app.get("/pipeline/theses")
def pipeline_get_theses():
    return jsonify(load_saved_theses()), 200

@app.put("/pipeline/theses")
def pipeline_put_theses():
    payload = request.get_json(silent=True) or {}
    try:
        save_theses(payload)
        return jsonify(load_saved_theses()), 200
    except Exception as e:
        return jsonify({"error": str(e)}), 400

@app.post("/pipeline/upload")
def pipeline_upload():
    f = request.files.get("file")
    if not f or not f.filename:
        return "❌ No file uploaded", 400
    fname = secure_filename(f.filename)
    save_path = os.path.join(PIPE_UPLOAD, "master_streak.csv")  # normalize expected name
    f.save(save_path)
    print(f"📥 [Pipeline] Saved: {save_path}")
    return jsonify({"path": save_path}), 200

@app.post("/pipeline/run")
def pipeline_run():
    payload = request.get_json(silent=True) or {}
    theses = payload.get("theses") or load_saved_theses()
    run_id = payload.get("runId") or str(uuid.uuid4())

    ev = threading.Event()
    RUN_EVENTS[run_id] = ev

    input_path = os.path.join(PIPE_UPLOAD, "master_streak.csv")
    if not os.path.exists(input_path):
        # cleanup registry entry
        RUN_EVENTS.pop(run_id, None)
        return "❌ No uploaded CSV found", 400

    try:
        info = run_pipeline(
            input_path,
            theses=theses,
            enrich=True,
            outputs_dir=PIPE_OUTPUT,
            should_cancel=ev.is_set,  # 👈 pass cancel checker
        )
        return jsonify({
            "runId": run_id,
            "totalDeals": info["totalDeals"],
            "qualifiedDeals": info["qualifiedDeals"],
            "eliminatedDeals": info["eliminatedDeals"],
            "eliminatedList": info["eliminatedList"],
        }), 200
    except Exception as e:
        if str(e) == CANCELLED_MSG:
            return jsonify({"runId": run_id, "cancelled": True}), 200
        import traceback; traceback.print_exc()
        return f"❌ Pipeline error: {str(e)}", 500
    finally:
        # run finished or cancelled — drop the event
        RUN_EVENTS.pop(run_id, None)
    
@app.get("/pipeline/download")
def pipeline_download():
    out_path = os.path.join(PIPE_OUTPUT, "pipeline_filtered.csv")
    if not os.path.exists(out_path):
        return "❌ No output CSV found", 404
    return send_file(out_path, as_attachment=True, download_name="pipeline_filtered.csv")

@app.post("/pipeline/cancel")
def pipeline_cancel():
    payload = request.get_json(silent=True) or {}
    run_id = payload.get("runId")
    ev = RUN_EVENTS.get(run_id)
    if not ev:
        return jsonify({"ok": False, "error": "Unknown or finished runId"}), 404
    ev.set()
    return jsonify({"ok": True}), 200


@app.delete("/pipeline/reset")
def pipeline_reset():
    for folder in [PIPE_UPLOAD, PIPE_OUTPUT]:
        for f in os.listdir(folder):
            try:
                os.remove(os.path.join(folder, f))
            except Exception:
                pass
    return "✅ Pipeline files cleared", 200

@app.post("/pipeline/upload/clear")
def pipeline_clear_uploads():
    try:
        for f in os.listdir(PIPE_UPLOAD):
            fp = os.path.join(PIPE_UPLOAD, f)
            if os.path.isfile(fp):
                os.remove(fp)
        print("🧹 [Pipeline] Cleared uploads via unload beacon")
        return jsonify({"ok": True}), 200
    except Exception as e:
        return jsonify({"error": str(e)}), 500

# ✅ Run the server
if __name__ == "__main__":
    app.run(host="0.0.0.0", port=int(os.environ.get("PORT", 5050)))