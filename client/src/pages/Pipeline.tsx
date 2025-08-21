import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
// (Optional) Remove unused to silence lints:
// import { Input } from "@/components/ui/input";
// import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import {
  Upload,
  Download,
  RotateCcw,
  Edit3,
  Check,
  X,
  FileText,
  Target,
  Filter,
  TrendingDown
} from "lucide-react";
import { useState, useEffect } from "react";

type Theses = {
  climate: string;
  health: string;
  futureOfWork: string;
};
type ThesisKey = keyof Theses;
const API_URL = import.meta.env.VITE_API_URL as string;

const THEME: Record<ThesisKey, { text: string; border: string; bg: string }> = {
  climate:      { text: "text-emerald-700", border: "border-emerald-400", bg: "!bg-emerald-50" },
  futureOfWork: { text: "text-rose-700",    border: "border-rose-400",    bg: "!bg-rose-50" },
  health:       { text: "text-sky-700",     border: "border-sky-400",     bg: "!bg-sky-50" },
};

type EliminatedDeal = {
  company: string;
  reason: string;
  sector: string;
};

type Results = {
  totalDeals: number;
  qualifiedDeals: number;
  eliminatedDeals: number;
  eliminatedList: EliminatedDeal[];
};

// ---- Defaults ----
const defaultTheses: Theses = {
  climate:
    "Include companies that have a direct, measurable impact on climate through emission reduction, avoidance, capture, removal, resilience, or efficiency. This spans software, deeptech, and hardtech solutions across sectors such as energy, mobility, the built environment, agriculture, carbon management, circular economy, and industrial decarbonization. Eligible technologies range from grid optimization and emissions reporting platforms to low-carbon manufacturing and sustainable materials. Exclude companies whose climate impact does not directly reduce emissions or enhance resilience in a meaningful way. This may include carbon credit exchanges, cryptocurrency mining efficiency businesses, and more that don't have a direct impact on emissions.",
  health:
    "Include companies that use digital technologies to improve healthcare delivery, access, coordination, or outcomes. This includes telemedicine, mental health platforms, digital therapeutics, remote monitoring, virtual-first care, healthcare AI, and health IT infrastructure such as electronic health records (EHRs), patient engagement tools, or care management platforms. Exclude companies primarily focused on developing or selling physical medical devices, pharmaceuticals, or in-person clinical services without a core digital component.",
  futureOfWork:
    "Include companies developing technology that transforms how people work, learn, or access economic opportunity, with a focus on up-skilling, re-skilling, workforce enablement, or job placement. This includes platforms for vocational training, professional development, credentialing, job marketplaces, employee engagement, and HR tech designed for front-line or knowledge workers. Solutions may serve individuals, employers, or institutions, but must be explicitly tied to career advancement, job readiness, or labor productivity. Exclude platforms focused primarily general-purpose knowledge sharing, or consumer-focused tutoring that is not directly related to workforce outcomes."
};

// ---- UI helpers ----
const getReasonColor = (reason: string) => {
  switch (reason) {
    case "geography":
      return "bg-red text-red-foreground";
    case "stage":
      return "bg-amplify-accent text-accent-foreground";
    case "thesis":
      return "bg-amplify-blue text-primary-foreground";
    case "size":
      return "bg-amplify-green text-green-foreground";
    case "competition":
      return "bg-muted text-muted-foreground";
    default:
      return "bg-secondary text-secondary-foreground";
  }
};

export default function Pipeline() {
  const [theses, setTheses] = useState<Theses>(defaultTheses);
  const [editingThesis, setEditingThesis] = useState<keyof Theses | null>(null);
  const [uploadedFile, setUploadedFile] = useState<File | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [results, setResults] = useState<Results | null>(null);
  const [dragActive, setDragActive] = useState(false);
  const [runId, setRunId] = useState<string | null>(null);
  const [expanded, setExpanded] = useState<Record<ThesisKey, boolean>>({
    climate: false,
    health: false,
    futureOfWork: false,
  });
  
  
  useEffect(() => {
    (async () => {
      try {
        const res = await fetch(`${API_URL}/pipeline/theses`);
        if (res.ok) {
          const data: Theses = await res.json();
          setTheses(data); // hydrate cards from server
        }
      } catch (err) {
        console.warn("Could not load saved theses; using defaults.", err);
      }
    })();
  }, []);  
  
  useEffect(() => {
    try {
      const raw = localStorage.getItem("thesis.expanded");
      if (raw) setExpanded(JSON.parse(raw));
    } catch {}
  }, []);
  
  useEffect(() => {
    try {
      localStorage.setItem("thesis.expanded", JSON.stringify(expanded));
    } catch {}
  }, [expanded]);

  useEffect(() => {
    if (!runId) return;
    const url = `${API_URL}/pipeline/cancel`;
    const handler = () => {
      try {
        const blob = new Blob([JSON.stringify({ runId })], { type: "application/json" });
        navigator.sendBeacon?.(url, blob);
      } catch {}
    };
    window.addEventListener("pagehide", handler);
    window.addEventListener("beforeunload", handler);
    return () => {
      window.removeEventListener("pagehide", handler);
      window.removeEventListener("beforeunload", handler);
    };
  }, [runId]);  

  const toggleExpanded = (key: ThesisKey) =>
    setExpanded(prev => ({ ...prev, [key]: !prev[key] }));  

  const handleThesisEdit = async (key: keyof Theses, value: string) => {
    const updated = { ...theses, [key]: value };
    setTheses(updated);
    setEditingThesis(null);
    try {
      const res = await fetch(`${API_URL}/pipeline/theses`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(updated),
      });
      if (!res.ok) console.error("Failed to persist theses:", await res.text());
    } catch (err) {
      console.error("Error saving theses:", err);
    }
  };  

  const handleFileUpload = async (file: File) => {
    setUploadedFile(file);
    setResults(null);
    try {
      const form = new FormData();
      form.append("file", file);
      const res = await fetch(`${API_URL}/pipeline/upload`, {
        method: "POST",
        body: form,
      });
      if (!res.ok) console.error("Upload failed:", await res.text());
    } catch (err) {
      console.error("Upload error:", err);
    }
  };  

  const runPipeline = async () => {
    if (!uploadedFile) return;
    setIsProcessing(true);
  
    const id = (crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random()}`).toString();
    setRunId(id);
  
    try {
      const res = await fetch(`${API_URL}/pipeline/run`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ theses, runId: id }), // 👈 send it
      });
      const data = await res.json();
      if (!res.ok) {
        console.error("Run failed:", data);
        return;
      }
      if (data.cancelled) {
        // optional: show “Cancelled” toast/state
        return;
      }
      setResults(data);
    } catch (err) {
      console.error("Run error:", err);
    } finally {
      setIsProcessing(false);
      setRunId(null); // clear when done
    }
  }; 

  const cancelRun = async () => {
    if (!runId) return;
    try {
      await fetch(`${API_URL}/pipeline/cancel`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ runId }),
      });
    } catch (e) {
      console.error("Cancel failed:", e);
    } finally {
      setIsProcessing(false);
      setRunId(null);
    }
  };

  const downloadCSV = () => {
    window.location.href = `${API_URL}/pipeline/download`;
  };

  const resetPipeline = async () => {
    await fetch(`${API_URL}/pipeline/reset`, { method: "DELETE" });
    setUploadedFile(null);
    setResults(null);
    setIsProcessing(false);
  };

  const handleDrag = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.type === "dragenter" || e.type === "dragover") setDragActive(true);
    else if (e.type === "dragleave") setDragActive(false);
  };

  useEffect(() => {
    const url = `${API_URL}/pipeline/upload/clear`;
    const send = () => {
      if ("sendBeacon" in navigator) {
        // body is optional; sending empty string works and keeps the request alive during unload
        const blob = new Blob([], { type: "text/plain" });
        navigator.sendBeacon(url, blob);
      } else {
        // fallback for older browsers
        fetch(url, { method: "POST", keepalive: true });
      }
    };
  
    // fire on tab close, reload, or navigation
    window.addEventListener("pagehide", send);
    window.addEventListener("beforeunload", send);
  
    return () => {
      // also clear if the component unmounts
      send();
      window.removeEventListener("pagehide", send);
      window.removeEventListener("beforeunload", send);
    };
  }, []);  

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);

    const files = e.dataTransfer.files;
    const file = files?.[0];
    if (file && /\.csv$/i.test(file.name)) {
      void handleFileUpload(file);
    }
  };  

  // ---- Render ----
  return (
    <div className="min-h-screen py-8 px-4 sm:px-6 lg:px-8">
      <div className="max-w-6xl mx-auto">
        {/* Header */}
        <div className="mb-8">
          <div className="flex items-center space-x-3 mb-4">
            <div className="w-12 h-12 bg-gradient-to-br from-amplify-blue to-amplify-blue-dark rounded-lg flex items-center justify-center shadow-lg">
              <Filter className="w-6 h-6 text-white" />
            </div>
            <div>
              <h1 className="text-3xl font-bold text-foreground">Pipeline Automation Tool</h1>
              <p className="text-muted-foreground">Filter and qualify deals based on your investment theses</p>
            </div>
          </div>
        </div>

        {/* Investment Theses */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-8">
          {(Object.entries(theses) as Array<[keyof Theses, string]>).map(([key, value]) => (
            <Card key={key} className={`border ${THEME[key].border} ${THEME[key].bg}`}>
              <CardHeader>
                <div className="flex items-center justify-between">
                  <CardTitle className="flex items-center space-x-2">
                    <Target className={`w-5 h-5 ${THEME[key].text}`} />
                    <span className="capitalize">
                      {key === "futureOfWork" ? "Future of Work" : (key.charAt(0).toUpperCase() + key.slice(1))}
                    </span>
                  </CardTitle>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => setEditingThesis(editingThesis === key ? null : key)}
                  >
                    <Edit3 className="w-4 h-4" />
                  </Button>
                </div>
              </CardHeader>
              <CardContent>
                {editingThesis === key ? (
                  <div className="space-y-3">
                    <Textarea
                      value={value}
                      onChange={(e) => setTheses(prev => ({ ...prev, [key]: e.target.value }))}
                      className="min-h-[120px]"
                    />
                    <div className="flex space-x-2">
                      <Button size="sm" variant="amplify" onClick={() => handleThesisEdit(key, value)}>
                        <Check className="w-4 h-4 mr-1" />
                        Save
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          setTheses(prev => ({ ...prev, [key]: defaultTheses[key] }));
                          setEditingThesis(null);
                        }}
                      >
                        <X className="w-4 h-4 mr-1" />
                        Cancel
                      </Button>
                    </div>
                  </div>
                ) : (
                  <>
                    <div className={`relative ${expanded[key] ? "" : "max-h-36 overflow-hidden"}`}>
                      <p className="text-sm text-muted-foreground leading-relaxed">
                        {value}
                      </p>
                
                      {!expanded[key] && (
                        <div className="pointer-events-none absolute bottom-0 left-0 right-0 h-12 bg-gradient-to-t from-background to-transparent" />
                      )}
                    </div>
                
                    <div className="mt-2">
                      <Button
                        variant="link"
                        size="sm"
                        className="px-0"
                        onClick={() => toggleExpanded(key as ThesisKey)}
                      >
                        {expanded[key] ? "See less" : "See more"}
                      </Button>
                    </div>
                  </>
                )}
              </CardContent>
            </Card>
          ))}
        </div>

        {/* CSV Upload Section */}
        <Card className="mb-8">
          <CardHeader>
            <CardTitle className="flex items-center space-x-2">
              <Upload className="w-5 h-5 text-amplify-blue" />
              <span>Upload Pipeline Data</span>
            </CardTitle>
            <CardDescription>
              Upload a CSV file containing your non-qualified deals, or your entire pipeline (we'll filter only non-qualified automatically).
              The system will apply geography, stage, and thesis alignment filters to identify qualified opportunities.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div
              className={`border-2 border-dashed rounded-lg p-8 text-center transition-colors ${
                dragActive ? "border-amplify-blue bg-amplify-blue/5" : "border-muted-foreground/25 hover:border-amplify-blue/50"
              }`}
              onDragEnter={handleDrag}
              onDragLeave={handleDrag}
              onDragOver={handleDrag}
              onDrop={handleDrop}
            >
              <FileText className="w-12 h-12 text-muted-foreground mx-auto mb-4" />
              {uploadedFile ? (
                <div className="space-y-2">
                  <p className="font-medium text-foreground">{uploadedFile.name}</p>
                  <p className="text-sm text-muted-foreground">
                    {(uploadedFile.size / 1024).toFixed(1)} KB • Ready to process
                  </p>
                </div>
              ) : (
                <div className="space-y-2">
                  <p className="text-lg font-medium text-foreground">Drag and drop your CSV file here</p>
                  <p className="text-muted-foreground">or</p>
                  <Button variant="outline" asChild>
                    <label>
                      <input
                        type="file"
                        accept=".csv"
                        className="hidden"
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (file) void handleFileUpload(file);
                        }}
                      />
                      Select CSV File
                    </label>
                  </Button>
                </div>
              )}
            </div>
            {/* Filter Parameters */}
            {uploadedFile && (
              <div className="mt-6 p-4 bg-muted/30 rounded-lg">
                <h3 className="font-medium text-foreground mb-3 flex items-center space-x-2">
                  <Filter className="w-4 h-4 text-amplify-blue" />
                  <span>Active Filters</span>
                </h3>

                {/* ⬇️ spaced chips */}
                <div className="flex flex-wrap items-center gap-x-8 gap-y-3 text-sm">
                  <div className="inline-flex items-center gap-2">
                    <span className="h-2 w-2 rounded-full bg-amplify-blue" />
                    <span>Geography: N.A. States/Provinces</span>
                  </div>
                  <div className="inline-flex items-center gap-2">
                    <span className="h-2 w-2 rounded-full bg-amplify-green" />
                    <span>Stage: Pre-Seed to Series A</span>
                  </div>
                  <div className="inline-flex items-center gap-2">
                    <span className="h-2 w-2 rounded-full bg-amplify-accent" />
                    <span>Sector: Climate, Health, FoW</span>
                  </div>
                </div>
              </div>
            )}
            {/* Action Buttons */}
            <div className="flex items-center justify-between mt-6">
              <div className="flex space-x-3">
                <Button
                  variant="amplify"
                  onClick={runPipeline}
                  disabled={!uploadedFile || isProcessing}
                  className="min-w-[120px]"
                >
                  {isProcessing ? (
                    <>
                      <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin mr-2" />
                      Processing...
                    </>
                  ) : (
                    <>
                      <Filter className="w-4 h-4 mr-2" />
                      Run Pipeline
                    </>
                  )}
                </Button>

                {isProcessing && (
                  <Button
                    variant="destructive"
                    onClick={cancelRun}
                    disabled={!runId}
                    className="min-w-[120px]"
                  >
                    <X className="w-4 h-4 mr-2" />
                    Cancel
                  </Button>
                )}

                {results && !isProcessing && (
                  <>
                    <Button variant="outline" onClick={resetPipeline}>
                      <RotateCcw className="w-4 h-4 mr-2" />
                      Reset
                    </Button>
                    <Button variant="outline" onClick={downloadCSV}>
                      <Download className="w-4 h-4 mr-2" />
                      Download CSV
                    </Button>
                  </>
                )}
              </div>
            </div>
          </CardContent>
        </Card>
        {/* Results Section */}
        {results && (
          <>
            {/* Results Summary */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
              <Card className="border-amplify-blue/20 bg-amplify-blue/5">
                <CardContent className="pt-6">
                  <div className="text-center">
                    <div className="text-2xl font-bold text-amplify-blue">{results.totalDeals}</div>
                    <p className="text-sm text-muted-foreground">Total Deals Processed</p>
                  </div>
                </CardContent>
              </Card>
              <Card className="border-amplify-green/20 bg-amplify-green/5">
                <CardContent className="pt-6">
                  <div className="text-center">
                    <div className="text-2xl font-bold text-amplify-green">{results.qualifiedDeals}</div>
                    <p className="text-sm text-muted-foreground">Deals Made It Through</p>
                  </div>
                </CardContent>
              </Card>
              <Card className="border-red/20 bg-red/5">
                <CardContent className="pt-6">
                  <div className="text-center">
                    <div className="text-2xl font-bold text-red">{results.eliminatedDeals}</div>
                    <p className="text-sm text-muted-foreground">Deals Eliminated</p>
                  </div>
                </CardContent>
              </Card>
            </div>

            <Card>
              <CardHeader>
                <CardTitle className="flex items-center space-x-2">
                  <TrendingDown className="w-5 h-5 text-red" />
                  <span>Eliminated Deals</span>
                </CardTitle>
                <CardDescription>Companies that didn't meet the qualification criteria</CardDescription>
              </CardHeader>
              <CardContent>
                <div className="space-y-3">
                  {results.eliminatedList.map((deal: EliminatedDeal, index: number) => (
                    <div
                      key={index}
                      className="flex items-center justify-between p-4 bg-muted/30 rounded-lg hover:bg-muted/50 transition-colors"
                    >
                      <div className="flex items-center space-x-4">
                        <div className="font-medium text-foreground">{deal.company}</div>
                        <Badge variant="outline" className="text-xs">
                          {deal.sector}
                        </Badge>
                      </div>
                      <Badge className={getReasonColor(deal.reason)}>{deal.reason}</Badge>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          </>
        )}
      </div>
    </div>
  );
}