import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  FileText,
  Upload,
  BarChart3,
  Trash2,
  Download,
  AlertTriangle,
  Lightbulb,
  DollarSign,
  Target,
  TrendingUp,
  Star,
  Users,
  Building,
  Clock,
  CheckCircle
} from "lucide-react";
import { useState, useEffect } from "react";
import type React from "react";

export default function Scorecard() {
  const [companyName, setCompanyName] = useState("");
  const [uploadedFiles, setUploadedFiles] = useState<File[]>([]);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [analysis, setAnalysis] = useState<Record<string, string> | null>(null);
  const API_URL = import.meta.env.VITE_API_URL;

  useEffect(() => {
    // Clear backend folders when the page loads
    fetch(`${API_URL}/reset`, { method: "DELETE" })
      .then(() => {
        console.log("🧼 Cleared backend on page load");
        setUploadedFiles([]);
      })
      .catch((err) => console.error("❌ Error clearing backend on load:", err));
  }, []);

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files) return;

    const selectedFiles = Array.from(files).filter(
      (file) => file.type === "application/pdf" || file.type === "text/plain"
    );

    setUploadedFiles(selectedFiles);

    const formData = new FormData();
    selectedFiles.forEach((file) => {
      formData.append("file", file);
    });

    try {
      const res = await fetch(`${API_URL}/upload`, {
        method: "POST",
        body: formData,
      });
      if (!res.ok) throw new Error("Upload failed");
      console.log("✅ Files uploaded");
    } catch (err) {
      console.error("❌ Upload error:", err);
    }
  };

  const handleDragOver = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
  };
  
  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    if (isAnalyzing) return; // pause drag & drop during analysis
    const files = e.dataTransfer.files;
    const synthetic = { target: { files } } as unknown as React.ChangeEvent<HTMLInputElement>;
    handleFileUpload(synthetic);
  };
  

  const handleRemoveFile = async (filename: string) => {
    setUploadedFiles((prev) => prev.filter((file) => file.name !== filename));
    try {
      await fetch(`${API_URL}/delete/${encodeURIComponent(filename)}`, {
        method: "DELETE",
      });
      console.log(`🗑 Deleted ${filename}`);
    } catch (err) {
      console.error(`❌ Failed to delete ${filename}`, err);
    }
  };

  const handleAnalyze = async () => {
    if (!companyName || uploadedFiles.length === 0) return;

    setIsAnalyzing(true);

    try {
      const res = await fetch(`${API_URL}/generate`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ company_name: companyName }),
      });

      if (!res.ok) throw new Error("Generation failed");

      const data = await res.json();
      setAnalysis(data);
    } catch (err) {
      console.error("❌ Error generating scorecard:", err);
    }

    setIsAnalyzing(false);
  };

  const handleExport = async () => {
    try {
      const res = await fetch(`${API_URL}/export`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ company_name: companyName, results: analysis }),
      });

      if (!res.ok) throw new Error("Export failed");

      const { filename } = await res.json();
      const fileUrl = `${API_URL}/download/${filename}`;

      const link = document.createElement("a");
      link.href = fileUrl;
      link.setAttribute("download", filename);
      document.body.appendChild(link);
      link.click();
      link.remove();

      console.log("✅ DOCX exported and downloaded");
    } catch (err) {
      console.error("❌ Error exporting DOCX:", err);
    }
  };

  const handleNewAnalysis = async () => {
    try {
      await fetch(`${API_URL}/reset`, { method: "DELETE" });
    } catch (err) {
      console.error("❌ Reset error:", err);
    }

    setCompanyName("");
    setUploadedFiles([]);
    setAnalysis(null);
  };

  const sections = [
    { key: "Problem", icon: AlertTriangle, color: "text-red-500" },
    { key: "Solution", icon: Lightbulb, color: "text-blue-500" },
    { key: "Business Model", icon: DollarSign, color: "text-green-500" },
    { key: "Round Details", icon: Target, color: "text-purple-500" },
    { key: "Use of Funds", icon: TrendingUp, color: "text-indigo-500" },
    { key: "Impact", icon: Star, color: "text-yellow-500" },
    { key: "Team", icon: Users, color: "text-orange-500" },
    { key: "Product/Tech", icon: Building, color: "text-cyan-500" },
    { key: "Market Timing", icon: Clock, color: "text-pink-500" },
    { key: "Traction", icon: CheckCircle, color: "text-green-600" },
    { key: "Risks", icon: AlertTriangle, color: "text-red-600" },
    { key: "Alignment With Amplify", icon: Star, color: "text-blue-800" },
  ];

  return (
    <div className="min-h-screen py-8 px-4 sm:px-6 lg:px-8">
      <div className="max-w-6xl mx-auto">
        {/* Header */}
        <div className="mb-8">
          <div className="flex items-center space-x-3 mb-4">
            <div className="w-12 h-12 bg-gradient-to-br from-blue-900 to-blue-500 rounded-lg flex items-center justify-center">
              <BarChart3 className="w-6 h-6 text-white" />
            </div>
            <div>
              <h1 className="text-3xl font-bold text-foreground">Create Scorecards</h1>
              <p className="text-muted-foreground">Analyze pitch decks and generate detailed VC evaluations</p>
            </div>
          </div>
        </div>

        {!analysis ? (
          <div className="max-w-2xl mx-auto">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center space-x-2">
                  <Upload className="w-5 h-5 text-blue-800" />
                  <span>Upload Documents</span>
                </CardTitle>
                <CardDescription>
                  Upload a pitch deck (PDF) or text file along with the company name to generate a comprehensive analysis
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-6">
                <div>
                  <Label htmlFor="company">Company Name</Label>
                  <Input
                    id="company"
                    value={companyName}
                    onChange={(e) => setCompanyName(e.target.value)}
                    placeholder="Enter company name"
                    disabled={isAnalyzing}
                  />
                </div>

                <div>
                  <Label htmlFor="file">Pitch Deck or Meeting Transcript</Label>
                  <div className="mt-2">
                  <div onDragOver={handleDragOver} onDrop={handleDrop}>
                    <label
                      htmlFor="file"
                      className="flex flex-col items-center justify-center w-full h-32 border-2 border-dashed border-border rounded-lg cursor-pointer hover:bg-muted/50"
                    >
                      <div className="flex flex-col items-center justify-center pt-5 pb-6">
                        <FileText className="w-10 h-10 mb-3 text-muted-foreground" />
                        <p className="mb-2 text-sm text-muted-foreground">
                          <span className="font-semibold">Click to upload</span> or drag and drop
                        </p>
                        <p className="text-xs text-green-500">PDF or TXT files only</p>
                      </div>
                      <input
                        id="file"
                        type="file"
                        className="hidden"
                        accept=".pdf,.txt"
                        multiple
                        onChange={handleFileUpload}
                        disabled={isAnalyzing}
                      />
                    </label>
                  </div>

                    {uploadedFiles.length > 0 && (
                      <div className="mt-2 space-y-2">
                        {uploadedFiles.map((file, idx) => (
                          <div key={idx} className="p-2 bg-muted rounded-md flex items-center justify-between">
                            <div className="flex items-center space-x-2">
                              <FileText className="w-4 h-4 text-muted-foreground" />
                              <span className="text-sm">{file.name}</span>
                            </div>
                            <button
                              onClick={() => handleRemoveFile(file.name)}
                              disabled={isAnalyzing}
                              className={`text-red-500 hover:text-red-700 ${isAnalyzing ? "opacity-50 cursor-not-allowed" : ""}`}
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                <Button
                  onClick={handleAnalyze}
                  disabled={!companyName || uploadedFiles.length === 0 || isAnalyzing}
                  className="w-full"
                  variant="amplify"
                >
                  {isAnalyzing ? (
                    <>
                      <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin mr-2" />
                      Analyzing Document...
                    </>
                  ) : (
                    <>
                      <BarChart3 className="w-4 h-4 mr-2" />
                      Generate Analysis
                    </>
                  )}
                </Button>
              </CardContent>
            </Card>
          </div>
        ) : (
          <div className="space-y-6">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-2xl font-bold text-foreground">{companyName} Analysis</h2>
                <p className="text-muted-foreground">Comprehensive VC evaluation based on uploaded documents</p>
              </div>
              <div className="flex space-x-2">
                <Button variant="amplify-outline" onClick={handleNewAnalysis}>
                  New Analysis
                </Button>
                {analysis && (
                  <Button variant="amplify" onClick={handleExport}>
                    <Download className="w-4 h-4 mr-2" />
                    Export DOCX
                  </Button>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {sections.map(({ key, icon: IconComponent, color }) => (
                <Card key={key}>
                  <CardHeader>
                    <CardTitle className="flex items-center space-x-2">
                      <IconComponent className={`w-5 h-5 ${color}`} />
                      <span>{key}</span>
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="whitespace-pre-line text-sm text-muted-foreground leading-relaxed">
                      {analysis?.[key] || "No data available"}
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
