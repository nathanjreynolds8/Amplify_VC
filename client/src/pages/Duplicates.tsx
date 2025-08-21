import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Copy, Upload, Search, AlertTriangle, CheckCircle, FileText, Database, RotateCcw, Download, Loader2 } from "lucide-react";
import { useState, useEffect } from "react";
import { useRef } from "react";
import { Trash2 } from "lucide-react";

const API = import.meta.env.VITE_API_URL || "http://127.0.0.1:5050";

export default function Duplicates() {
  const [scanProgress, setScanProgress] = useState(0);
  const [isScanning, setIsScanning] = useState(false);
  const [scanCompleted, setScanCompleted] = useState(false);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [masterFile, setMasterFile] = useState<File | null>(null);
  const [newFile, setNewFile] = useState<File | null>(null);
  const [selectedMode, setSelectedMode] = useState<string>("");
  const [activeTab, setActiveTab] = useState("upload");
  const [showViewButton, setShowViewButton] = useState(true);
  // backend integration state
  const [results, setResults] = useState<any[]>([]);
  const [stats, setStats] = useState<any | null>(null);
  // server-side file paths returned by /duplicates/upload
  const [paths, setPaths] = useState<{ single?: string; master?: string; new?: string }>({});
  const [dragSingle, setDragSingle] = useState(false);
  const [dragMaster, setDragMaster] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  // lock the mode while scanning or when results are visible
  const hasResults = (results?.length ?? 0) > 0 || !!scanCompleted || !!stats;
  const modeLocked = isScanning || hasResults;
  const [dragNew, setDragNew] = useState(false);
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        await fetch(`${API}/duplicates/reset`, { method: "DELETE" });
        if (cancelled) return;

        setResults([]);
        setStats(null);
        setPaths({});
        setScanCompleted(false);
        setScanProgress(0);
      } catch (e) {
        console.warn("Initial reset failed (non-blocking):", e);
      }
    })();
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    const prevent = (e: DragEvent) => { e.preventDefault(); e.stopPropagation(); };
    window.addEventListener("dragenter", prevent);
    window.addEventListener("dragover", prevent);
    window.addEventListener("drop", prevent);
    return () => {
      window.removeEventListener("dragenter", prevent);
      window.removeEventListener("dragover", prevent);
      window.removeEventListener("drop", prevent);
    };
  }, []);
  
  function isCSV(file: File) {
    return file.type === "text/csv" || file.name.toLowerCase().endsWith(".csv");
  }
  
  function fileFromDt(ev: React.DragEvent) {
    const files = ev.dataTransfer?.files;
    return files && files.length ? files[0] : null;
  }
  
  function onEnter(setter: (v: boolean) => void) {
    return (e: React.DragEvent) => { e.preventDefault(); e.stopPropagation(); setter(true); };
  }
  function onOver(setter: (v: boolean) => void) {
    return (e: React.DragEvent) => { e.preventDefault(); e.stopPropagation(); setter(true); };
  }
  function onLeave(setter: (v: boolean) => void) {
    return (e: React.DragEvent) => { e.preventDefault(); e.stopPropagation(); setter(false); };
  }  

  const handleDropSingle = (e: React.DragEvent) => {
    e.preventDefault(); e.stopPropagation(); setDragSingle(false);
    const f = fileFromDt(e);
    if (f && isCSV(f)) setSelectedFile(f);
  };
  
  const handleDropMaster = (e: React.DragEvent) => {
    e.preventDefault(); e.stopPropagation(); setDragMaster(false);
    const f = fileFromDt(e);
    if (f && isCSV(f)) setMasterFile(f);
  };
  
  const handleDropNew = (e: React.DragEvent) => {
    e.preventDefault(); e.stopPropagation(); setDragNew(false);
    const f = fileFromDt(e);
    if (f && isCSV(f)) setNewFile(f);
  };

  const handleFileUpload = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) setSelectedFile(file);
  };

  const handleMasterFileUpload = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) setMasterFile(file);
  };

  const handleNewFileUpload = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) setNewFile(file);
  };

  function resetUiAfterRemoval() {
    setResults([]);
    setStats(null);
    setScanCompleted(false);
    setScanProgress(0);
    setShowViewButton(true);
    setActiveTab("upload");
  }
  
  const handleRemoveSingle = async () => {
    if (!selectedFile) return;
    if (!window.confirm("Remove the selected CSV?")) return;
  
    setSelectedFile(null);
    if (singleInputRef.current) singleInputRef.current.value = "";
  
    // remove the key entirely (not set to undefined)
    setPaths(p => {
      const next = { ...p };
      delete next.single;
      return next;
    });
  
    resetUiAfterRemoval();
  };
  
  const handleRemoveMaster = async () => {
    if (!masterFile) return;
    if (!window.confirm("Remove the master CSV?")) return;
  
    setMasterFile(null);
    if (masterInputRef.current) masterInputRef.current.value = "";
  
    setPaths(p => {
      const next = { ...p };
      delete next.master;
      return next;
    });
  
    resetUiAfterRemoval();
  };
  
  const handleRemoveNew = async () => {
    if (!newFile) return;
    if (!window.confirm("Remove the new CSV?")) return;
  
    setNewFile(null);
    if (newInputRef.current) newInputRef.current.value = "";
  
    setPaths(p => {
      const next = { ...p };
      delete next.new;
      return next;
    });
  
    resetUiAfterRemoval();
  };  

  // UI -> backend mode map
  function modeToBackend(mode: string): string {
    switch (mode) {
      case "single-duplicates": return "single:duplicates";
      case "two-duplicates":    return "two:duplicates";
      case "two-unique":        return "two:uniques";
      default: return "";
    }
  }  

  const isTwoFileMode =
    modeToBackend(selectedMode) === "two:duplicates" ||
    modeToBackend(selectedMode) === "two:uniques";

  async function uploadFiles() {
    const two = isTwoFileMode;

    if (two) {
      if (!masterFile) throw new Error("Please choose the Master CSV.");
      if (!newFile) throw new Error("Please choose the New CSV.");
    } else {
      if (!selectedFile) throw new Error("Please choose a CSV file.");
    }

    const form = new FormData();
    if (two) {
      form.append("master", masterFile as File);
      form.append("new", newFile as File);
    } else {
      form.append("single", selectedFile as File);
    }

    const res = await fetch(`${API}/duplicates/upload`, {
      method: "POST",
      body: form,
    });

    if (!res.ok) {
      const msg = await res.text().catch(() => "Upload failed");
      throw new Error(msg || "Upload failed");
    }

    const json = await res.json();
    if (!json?.saved) throw new Error("Unexpected upload response");
    setPaths(json.saved);
    return json.saved;
  }

  const intervalRef = useRef<number | null>(null);
  const singleInputRef = useRef<HTMLInputElement | null>(null);
  const masterInputRef = useRef<HTMLInputElement | null>(null);
  const newInputRef = useRef<HTMLInputElement | null>(null);

  async function handleResetAll() {
    try {
      // stop any progress timer
      if (intervalRef.current !== null) {
        window.clearInterval(intervalRef.current);
        intervalRef.current = null;
      }
      setIsScanning(false);
  
      // clear files + reset hidden inputs
      setSelectedFile(null);
      setMasterFile(null);
      setNewFile(null);
      if (singleInputRef.current) singleInputRef.current.value = "";
      if (masterInputRef.current) masterInputRef.current.value = "";
      if (newInputRef.current)    newInputRef.current.value = "";
  
      // clear results/paths/mode/UI
      setResults([]);
      setStats(null);
      setPaths({});
      setSelectedMode("");
      setScanProgress(0);
      setScanCompleted(false);
      setShowViewButton(true);
      setActiveTab("upload");
      setDragSingle(false);
      setDragMaster(false);
      setDragNew(false);
  
      // tell backend to drop any saved temp files (best-effort)
      await fetch(`${API}/duplicates/reset`, { method: "DELETE" }).catch(() => {});
    } catch (e) {
      console.warn("Reset failed (non-blocking):", e);
    }
  }  

  async function startScan() {
    try {
      setIsScanning(true);
      setScanProgress(0);
      setScanCompleted(false);
      setShowViewButton(true);
      setResults([]);
      setStats(null);
  
      intervalRef.current = window.setInterval(() => {
        setScanProgress(prev => (prev >= 95 ? 95 : prev + 10));
      }, 300);
  
      const needTwo = isTwoFileMode;
      const havePaths = needTwo
        ? (!!paths.master && !!paths.new)
        : (!!paths.single);

      const savedPaths = havePaths ? paths : await uploadFiles();

      const res = await fetch(`${API}/duplicates/scan`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: modeToBackend(selectedMode),
          paths: savedPaths, // backend uses its defaults
        }),
      });
      if (!res.ok) throw new Error(await res.text());
  
      const json = await res.json();
      setResults(Array.isArray(json.results) ? json.results : []);
      setStats(json.stats ?? null);
      setScanProgress(100);
      setScanCompleted(true);
    } catch (err: any) {
      console.error(err);
      alert(`Error: ${err?.message || err}`);
    } finally {
      if (intervalRef.current !== null) {
        window.clearInterval(intervalRef.current);
        intervalRef.current = null;
      }
      setIsScanning(false);
    }
  }

  const getModeDescription = (mode: string) => {
    switch (mode) {
      case "single-duplicates":
        return "Checks for fuzzy duplicates in a single master CSV file of companies.";
      case "two-duplicates":
        return "Compares a new batch of company names against an existing master CSV file and outputs overlap.";
      case "two-unique":
        return "Compares a new batch of company names against an existing master CSV file and outputs the unique companies.";
      default:
        return "";
    }
  };

  const getStatsConfig = () => {
    const s = stats || { total_records: 0, duplicates_found: 0, unique_records: 0 };
    switch (selectedMode) {
      case "single-duplicates":
      case "two-duplicates":
        return [
          { label: "Total Companies Scanned", value: s.total_records.toLocaleString(), color: "text-foreground" },
          { label: "Total Duplicates Found", value: s.duplicates_found, color: "text-red-600" },
        ];
      case "two-unique":
        return [
          { label: "Total Companies Scanned", value: s.total_records.toLocaleString(), color: "text-foreground" },
          { label: "Total Unique Companies Found", value: s.unique_records.toLocaleString(), color: "text-green-600" },
        ];
      default:
        return [];
    }
  };

  // Adapt backend rows to UI
  const adaptedResults = results.map((r: any, i: number) => {
    if ("Company A" in r && "Company B" in r) {
      return { id: i, company: `${r["Company A"]}  ↔  ${r["Company B"]}`, similarity: r["Score"] ?? null };
    }
    if ("New Company" in r) {
      return { id: i, company: `${r["New Company"]}  →  ${r["Matched With"]}`, similarity: r["Score"] ?? null };
    }
    if ("Name" in r) {
      return { id: i, company: r["Name"], similarity: null };
    }
    if ("Invalid Location" in r) {
      return { id: i, company: r["Invalid Location"], similarity: null };
    }
    if ("Unique New Companies" in r) {
      return { id: i, company: r["Unique New Companies"], similarity: null };
    }
    const firstVal = Object.values(r)[0] ?? "";
    return { id: i, company: String(firstVal), similarity: null };
  });

  const getSectionTitle = () => {
    switch (selectedMode) {
      case "single-duplicates":
      case "two-duplicates":
        return "Potential Duplicates";
      case "two-unique":
        return "Unique Companies";
      default:
        return "Results";
    }
  };  

  const getSectionIcon = () => {
    switch (selectedMode) {
      case "single-duplicates":
      case "two-duplicates":
        return <AlertTriangle className="w-5 h-5 text-red-600" />;
      case "two-unique":
        return <CheckCircle className="w-5 h-5 text-green-600" />;
      default:
        return <AlertTriangle className="w-5 h-5 text-red-600" />;
    }
  };  

  const shouldShowSimilarity =
  selectedMode === "single-duplicates" ||
  selectedMode === "two-duplicates";

  const getSimilarityColor = (similarity: number) => {
    if (similarity >= 90) return "bg-red-500";
    if (similarity >= 80) return "bg-yellow-500";
    return "bg-green-500";
  };

  return (
    <div className="min-h-screen py-8 px-4 sm:px-6 lg:px-8">
      <div className="max-w-6xl mx-auto">
        {/* Header */}
        <div className="mb-8">
          <div className="flex items-center space-x-3 mb-4">
            <div className="w-12 h-12 bg-gradient-to-br from-amplify-accent to-yellow-500 rounded-lg flex items-center justify-center">
              <Copy className="w-6 h-6 text-white" />
            </div>
            <div>
              <h1 className="text-3xl font-bold text-foreground">Detect Duplicates</h1>
              <p className="text-muted-foreground">Identify and eliminate duplicate entries in your pipeline</p>
            </div>
          </div>
        </div>

        <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-6">
          <TabsList className="grid w-full grid-cols-2">
            <TabsTrigger value="upload">Upload Data</TabsTrigger>
            <TabsTrigger value="results">View Results</TabsTrigger>
          </TabsList>

          <TabsContent value="upload" className="space-y-6">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center space-x-2">
                  <Upload className="w-5 h-5 text-amplify-accent" />
                  <span>Upload CSV Data</span>
                </CardTitle>
                <CardDescription>Upload your CSV file with proper formatting requirements.</CardDescription>
              </CardHeader>
              <CardContent className="space-y-6">
                {/* Format Requirements */}
                <div className="bg-gradient-to-r from-amplify-blue/10 to-amplify-accent/10 border border-amplify-blue/20 rounded-lg p-4">
                  <div className="flex items-start space-x-3">
                    <div className="w-8 h-8 bg-amplify-blue rounded-full flex items-center justify-center flex-shrink-0 mt-0.5">
                      <FileText className="w-4 h-4 text-white" />
                    </div>
                    <div className="space-y-2">
                      <h4 className="font-semibold text-foreground">Required CSV Format</h4>
                      <div className="text-sm text-muted-foreground space-y-1">
                        <p>• File must be in CSV format (.csv extension)</p>
                        <p>• First entry must be <strong>"Name"</strong> as the column header</p>
                        <p>• Each subsequent row should contain the name of one company/entity</p>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Processing Mode Dropdown */}
                <div className="space-y-4">
                  <div>
                    <Label htmlFor="processing-mode" className="text-base font-semibold">Output Type</Label>
                    <Select
                      value={selectedMode}
                      onValueChange={(v) => {
                        if (modeLocked) return;
                        setSelectedMode(v);
                      }}
                    >
                      <SelectTrigger className="w-full mt-2" disabled={modeLocked}>
                        <SelectValue
                          placeholder={
                            modeLocked
                              ? "Mode locked (clear results to change)"
                              : "Select mode"
                          }
                        />
                      </SelectTrigger>
                      <SelectContent className="bg-background border z-50">
                        <SelectItem value="single-duplicates">Output list of duplicates (single file)</SelectItem>
                        <SelectItem value="two-duplicates">Output duplicates from new list (two files)</SelectItem>
                        <SelectItem value="two-unique">Output unique companies from new list (two files)</SelectItem>
                      </SelectContent>
                    </Select>

                    {modeLocked && (
                      <div className="mt-2 text-xs text-muted-foreground">
                        Mode is locked while results are visible.
                        <button
                          type="button"
                          className="underline ml-2"
                          onClick={() => {
                            // you already have this helper — reuse it
                            resetUiAfterRemoval();
                          }}
                        >
                          Clear results to change
                        </button>
                      </div>
                    )}
                  </div>
                  {/* File Upload Area */}
                  {selectedMode && (
                    <>
                      {isTwoFileMode ? (
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                          {/* Master File Upload */}
                          <div
                            className={`border-2 border-dashed rounded-lg p-6 text-center transition-colors
                              ${dragMaster
                                ? "border-amplify-blue/70 bg-amplify-blue/10"
                                : "border-amplify-blue/30 bg-gradient-to-br from-background to-amplify-blue/5 hover:border-amplify-blue/50"}`}
                            onDragEnter={onEnter(setDragMaster)}
                            onDragOver={onOver(setDragMaster)}
                            onDragLeave={onLeave(setDragMaster)}
                            onDrop={handleDropMaster}
                            role="button"
                            aria-label="Drop master CSV here"
                          >
                            <div className="space-y-4">
                              <div className="w-16 h-16 bg-gradient-to-br from-amplify-blue to-amplify-accent rounded-full flex items-center justify-center mx-auto shadow-lg">
                                <Database className="w-8 h-8 text-white" />
                              </div>
                              <div>
                                <p className="text-lg font-semibold text-foreground">Master List</p>
                                <p className="text-muted-foreground text-sm">Your existing company database</p>
                              </div>
                              <div>
                              <Input
                                ref={masterInputRef}
                                type="file"
                                accept=".csv"
                                onChange={handleMasterFileUpload}
                                className="hidden"
                                id="master-file-upload"
                              />
                                <Label htmlFor="master-file-upload">
                                  <Button variant="amplify" className="cursor-pointer shadow-lg" asChild>
                                    <span>Choose Master CSV</span>
                                  </Button>
                                </Label>
                              </div>
                              {masterFile && (
                                <div className="flex items-center justify-center space-x-3 p-3 bg-amplify-blue/10 rounded-lg border border-amplify-blue/20">
                                  <FileText className="w-4 h-4 text-amplify-blue" />
                                  <span className="font-medium text-amplify-blue text-sm">{masterFile.name}</span>
                                  <Badge variant="secondary" className="bg-green-100 text-green-700">Ready</Badge>

                                  <Button
                                    variant="ghost"
                                    size="icon"
                                    onClick={handleRemoveMaster}
                                    aria-label="Remove master file"
                                    title="Remove master file"
                                  >
                                    <Trash2 className="w-4 h-4 text-muted-foreground hover:text-red-600" />
                                  </Button>
                                </div>
                              )}
                            </div>
                          </div>
                          {/* New File Upload */}
                          <div
                            className={`border-2 border-dashed rounded-lg p-6 text-center transition-colors
                              ${dragNew
                                ? "border-amplify-accent/70 bg-amplify-accent/10"
                                : "border-amplify-accent/30 bg-gradient-to-br from-background to-amplify-accent/5 hover:border-amplify-accent/50"}`}
                            onDragEnter={onEnter(setDragNew)}
                            onDragOver={onOver(setDragNew)}
                            onDragLeave={onLeave(setDragNew)}
                            onDrop={handleDropNew}
                            role="button"
                            aria-label="Drop new CSV here"
                          >
                            <div className="space-y-4">
                              <div className="w-16 h-16 bg-gradient-to-br from-amplify-accent to-yellow-500 rounded-full flex items-center justify-center mx-auto shadow-lg">
                                <FileText className="w-8 h-8 text-white" />
                              </div>
                              <div>
                                <p className="text-lg font-semibold text-foreground">New List</p>
                                <p className="text-muted-foreground text-sm">Companies to compare against master</p>
                              </div>
                              <div>
                              <Input
                                ref={newInputRef}
                                type="file"
                                accept=".csv"
                                onChange={handleNewFileUpload}
                                className="hidden"
                                id="new-file-upload"
                              />
                                <Label htmlFor="new-file-upload">
                                  <Button variant="amplify" className="cursor-pointer shadow-lg" asChild>
                                    <span>Choose New CSV</span>
                                  </Button>
                                </Label>
                              </div>
                              {newFile && (
                                <div className="flex items-center justify-center space-x-3 p-3 bg-amplify-accent/10 rounded-lg border border-amplify-accent/20">
                                  <FileText className="w-4 h-4 text-amplify-accent" />
                                  <span className="font-medium text-amplify-accent text-sm">{newFile.name}</span>
                                  <Badge variant="secondary" className="bg-green-100 text-green-700">Ready</Badge>

                                  <Button
                                    variant="ghost"
                                    size="icon"
                                    onClick={handleRemoveNew}
                                    aria-label="Remove new file"
                                    title="Remove new file"
                                  >
                                    <Trash2 className="w-4 h-4 text-muted-foreground hover:text-red-600" />
                                  </Button>
                                </div>
                              )}
                            </div>
                          </div>
                        </div>
                      ) : (
                        <div
                          className={`border-2 border-dashed rounded-lg p-8 text-center transition-colors
                            ${dragSingle
                              ? "border-amplify-blue/80 bg-amplify-blue/10"
                              : "border-amplify-blue/30 bg-gradient-to-br from-background to-amplify-blue/5 hover:border-amplify-blue/50"}`}
                          onDragEnter={onEnter(setDragSingle)}
                          onDragOver={onOver(setDragSingle)}
                          onDragLeave={onLeave(setDragSingle)}
                          onDrop={handleDropSingle}
                          role="button"
                          aria-label="Drop single CSV here"
                        >
                          <div className="space-y-4">
                            <div className="w-20 h-20 bg-gradient-to-br from-amplify-blue to-amplify-accent rounded-full flex items-center justify-center mx-auto shadow-lg">
                              <FileText className="w-10 h-10 text-white" />
                            </div>
                            <div>
                              <p className="text-xl font-semibold text-foreground">Drop your CSV file here</p>
                              <p className="text-muted-foreground mt-1">or click to browse your computer</p>
                            </div>
                            <div>
                            <Input
                              ref={singleInputRef}
                              type="file"
                              accept=".csv"
                              onChange={handleFileUpload}
                              className="hidden"
                              id="file-upload"
                            />
                              <Label htmlFor="file-upload">
                                <Button variant="amplify" size="lg" className="cursor-pointer shadow-lg" asChild>
                                  <span>Choose CSV File</span>
                                </Button>
                              </Label>
                            </div>
                            {selectedFile && (
                              <div className="flex items-center justify-center space-x-3 p-3 bg-amplify-blue/10 rounded-lg border border-amplify-blue/20">
                                <FileText className="w-5 h-5 text-amplify-blue" />
                                <span className="font-medium text-amplify-blue">{selectedFile.name}</span>
                                <Badge variant="secondary" className="bg-green-100 text-green-700">Ready</Badge>

                                <Button
                                  variant="ghost"
                                  size="icon"
                                  onClick={handleRemoveSingle}
                                  aria-label="Remove file"
                                  title="Remove file"
                                >
                                  <Trash2 className="w-4 h-4 text-muted-foreground hover:text-red-600" />
                                </Button>
                              </div>
                            )}
                          </div>
                        </div>
                      )}
                    </>
                  )}
                </div>

                {((isTwoFileMode && masterFile && newFile) || (!isTwoFileMode && selectedFile)) && (
                  <div className="flex justify-center">
                    <Button
                      variant="amplify"
                      onClick={() => { if (!selectedMode) return; startScan(); }}
                      disabled={isScanning}
                    >
                      <Search className="w-4 h-4 mr-2" />
                      {isScanning ? "Scanning..." : "Start Duplicate Scan"}
                    </Button>
                  </div>
                )}

                {isScanning && (
                  <Card>
                    <CardContent className="pt-6">
                      <div className="space-y-4">
                        <div className="flex items-center justify-between">
                          <span className="text-sm font-medium">Scanning for duplicates...</span>
                          <span className="text-sm text-muted-foreground">{scanProgress}%</span>
                        </div>
                        <Progress value={scanProgress} className="w-full" />
                        <p className="text-sm text-muted-foreground text-center">
                          {scanCompleted
                            ? `Analyzing ${(stats?.total_records ?? 0).toLocaleString()} companies for potential duplicates`
                            : "Analyzing companies for potential duplicates"}
                        </p>
                      </div>
                    </CardContent>
                  </Card>
                )}

                {scanCompleted && (
                  <Card className="bg-gradient-to-r from-amplify-blue/10 to-amplify-accent/10 border border-amplify-blue/20">
                    <CardContent className="pt-6">
                      <div className="text-center space-y-4">
                        <div className="w-16 h-16 bg-gradient-to-br from-amplify-blue to-amplify-accent rounded-full flex items-center justify-center mx-auto shadow-lg">
                          <CheckCircle className="w-8 h-8 text-white" />
                        </div>
                        <div>
                          <h3 className="text-lg font-semibold text-foreground">Scan Complete!</h3>
                          <p className="text-muted-foreground">Your duplicate scan has finished processing.</p>
                        </div>
                        {showViewButton && (
                          <Button
                            variant="amplify"
                            onClick={() => { setActiveTab("results"); setShowViewButton(false); }}
                            className="shadow-lg"
                          >
                            View Scan Results
                          </Button>
                        )}
                      </div>
                    </CardContent>
                  </Card>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="results" className="space-y-6">
            {/* Statistics */}
            <div className={`grid grid-cols-1 gap-4 ${getStatsConfig().length === 3 ? 'md:grid-cols-3' : getStatsConfig().length === 2 ? 'md:grid-cols-2' : 'md:grid-cols-2'}`}>
              {getStatsConfig().map((stat, index) => (
                <Card key={index}>
                  <CardContent className="pt-6">
                    <div className="text-center">
                      <div className={`text-2xl font-bold ${stat.color}`}>{stat.value}</div>
                      <p className="text-sm text-muted-foreground">{stat.label}</p>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>

            {/* Results List */}
            <Card>
              <CardHeader>
                <div className="flex items-center justify-between">
                  <div>
                    <CardTitle className="flex items-center space-x-2">
                      {getSectionIcon()}
                      <span>{getSectionTitle()}</span>
                    </CardTitle>
                    <CardDescription>
                      {selectedMode === "two-unique"
                        ? "Unique companies found in your new list"
                        : "Review and manage duplicate entries"}
                    </CardDescription>
                  </div>
                  <div className="flex space-x-2">
                    <Button variant="outline" size="sm" onClick={handleResetAll}>
                      <RotateCcw className="w-4 h-4 mr-2" />
                      Reset
                    </Button>
                    <Button
                      variant="amplify-outline"
                      size="sm"
                      disabled={isExporting || results.length === 0}
                      aria-busy={isExporting}
                      aria-live="polite"
                      onClick={async () => {
                        try {
                          setIsExporting(true);
                          const res = await fetch(`${API}/duplicates/export`, {
                            method: "POST",
                            headers: { "Content-Type": "application/json" },
                            body: JSON.stringify({
                              mode: modeToBackend(selectedMode),
                              paths,
                            }),
                          });
                          if (!res.ok) throw new Error(await res.text());

                          const blob = await res.blob();
                          const url = window.URL.createObjectURL(blob);
                          const a = document.createElement("a");
                          a.href = url;
                          a.download = `${getSectionTitle().toLowerCase().replace(/\s+/g, "_")}.csv`;
                          document.body.appendChild(a);
                          a.click();
                          window.URL.revokeObjectURL(url);
                          a.remove();
                        } catch (e: any) {
                          console.error(e);
                          alert(`Export failed: ${e.message || e}`);
                        } finally {
                          setIsExporting(false);
                        }
                      }}
                    >
                      {isExporting ? (
                        <>
                          <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                          Exporting…
                        </>
                      ) : (
                        <>
                          <Download className="w-4 h-4 mr-2" />
                          Export CSV
                        </>
                      )}
                    </Button>
                  </div>
                </div>
              </CardHeader>
              <CardContent>
                <div className="space-y-4">
                  {adaptedResults.map(duplicate => (
                    <div key={duplicate.id} className="p-4 border rounded-lg">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center space-x-3">
                          <div className={`w-8 h-8 rounded-full flex items-center justify-center ${
                            selectedMode === "two-unique" ? "bg-green-100" : "bg-red-100"
                          }`}>
                            {selectedMode === "two-unique" ? (
                              <CheckCircle className="w-4 h-4 text-green-600" />
                            ) : (
                              <Copy className="w-4 h-4 text-red-600" />
                            )}
                          </div>
                          <div>
                            <p className="font-medium text-foreground">{duplicate.company}</p>
                          </div>
                        </div>
                        <div className="flex items-center space-x-3">
                          {shouldShowSimilarity && typeof duplicate.similarity === "number" && (
                            <Badge className={`${getSimilarityColor(duplicate.similarity)} text-white`}>
                              {duplicate.similarity}% Match
                            </Badge>
                          )}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      </div>
    </div>
  );
}