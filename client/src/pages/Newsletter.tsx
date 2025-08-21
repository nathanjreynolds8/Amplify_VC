import { useEffect, useMemo, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Mail, Upload, Brain, Settings, RotateCcw, Copy, Trash2, CheckCircle } from "lucide-react";

// === Key ideas this draft demonstrates ===
// 1) Each generated piece becomes its own SECTION (card) with a small header that shows the content type.
// 2) A single, standalone Reset button in the top-right clears EVERYTHING (including localStorage) only when clicked.
// 3) Summaries persist across reloads via localStorage and do NOT auto-delete.
// 4) Each section/card has its own Copy button with its own "Copied ✓" state.
// 5) Works with your existing backend: POST /newsletter/generate (mode, tone, content, file?)

const API_BASE = import.meta.env.VITE_API_URL as string | undefined;

const STORAGE_KEY = "amplify_news_items"; // localStorage key for persistence

const MODES = [
  { key: "newsletter", label: "Newsletter Summaries" },
  { key: "portfolio", label: "Portfolio Updates" },
  { key: "linkedin", label: "LinkedIn Posts" },
] as const;

 // Review state
 const TONES = ["concise", "standard", "optimistic"] as const;
 type Tone = typeof TONES[number];

type ModeKey = typeof MODES[number]["key"]; // "newsletter" | "portfolio" | "linkedin"

type DraftItem = {
  id: string;
  mode: ModeKey;
  tone: Tone;
  markdown: string;
  createdAt: number;
};

export default function NewsletterSectionsDraft() {
  // CREATE state
  const [content, setContent] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [mode, setMode] = useState<ModeKey>("newsletter");
  const [tone, setTone] = useState<Tone>("standard");
  const [isGenerating, setIsGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [justGenerated, setJustGenerated] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [tab, setTab] = useState<"create" | "preview" | "discover">("create");
  

  // Discover state
  const [discoverQ, setDiscoverQ] = useState("");
  const [discoverLoading, setDiscoverLoading] = useState(false);
  const [discoverResults, setDiscoverResults] = useState<
    { title: string; url: string; snippet: string; published?: string; source?: string }[]
  >([]);

  // PERSISTED list of generated items
  const [items, setItems] = useState<DraftItem[]>([]);

  // Per-item copied state (ephemeral)
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const canGenerate = useMemo(() => Boolean(content.trim() || file), [content, file]);

  // --- Persistence ---
  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) setItems(JSON.parse(raw));
    } catch {}
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
    } catch {}
  }, [items]);

  useEffect(() => {
    if (mode !== "newsletter") setTone("standard");
  }, [mode]);  

  // --- Handlers ---
  
  async function handleDiscover() {
    if (!API_BASE) { setError("VITE_API_URL not set"); return; }
    if (!discoverQ.trim()) return;
    setDiscoverLoading(true);
    try {
      const res = await fetch(`${API_BASE}/discover/newsletters`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ q: discoverQ }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Search failed");
      setDiscoverResults(data.results || []);
    } catch (e: any) {
      setError(e.message || "Search failed");
    } finally {
      setDiscoverLoading(false);
    }
  }  
  
  function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    setFile(e.target.files?.[0] ?? null);
  }

  function removeItem(id: string) {
    setItems((cur) => cur.filter((it) => it.id !== id));
    if (copiedId === id) setCopiedId(null);
    // localStorage is already updated by your useEffect([items])
  }  

  async function handleGenerate() {
    setIsGenerating(true);
    setError(null);
    setJustGenerated(false);
    try {
      if (!API_BASE) throw new Error("VITE_API_URL is not set");
      const fd = new FormData();
      fd.append("mode", mode);
      fd.append("tone", tone);
      fd.append("content", content);
      if (file) fd.append("file", file);

      const res = await fetch(`${API_BASE}/newsletter/generate`, { method: "POST", body: fd });
      if (!res.ok) throw new Error((await res.text()) || `Generate failed (${res.status})`);
      const data = await res.json();

      const item: DraftItem = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        mode,
        tone,
        markdown: data.draft_markdown ?? "",
        createdAt: Date.now(),
      };
      setItems((cur) => [item, ...cur]); // newest first
      setFile(null);
      if (fileInputRef.current) fileInputRef.current.value = "";
      setJustGenerated(true);
      setTimeout(() => setJustGenerated(false), 5000);
    } catch (e: any) {
      setError(e.message || "Failed to generate");
    } finally {
      setIsGenerating(false);
    }
  }

  function handleResetAll() {
    setItems([]);
    setCopiedId(null);
    setJustGenerated(false);
    setFile(null); // ← clear file state
    if (fileInputRef.current) fileInputRef.current.value = ""; // ← clear the input element
    try { localStorage.removeItem(STORAGE_KEY); } catch {}
  }  

  function handleDiscoverReset() {
    setDiscoverResults([]);
    setDiscoverQ("");
    setError(null);
    setDiscoverLoading(false);
  }  

  function copyItem(markdown: string, id: string) {
    if (!markdown.trim()) return;
    navigator.clipboard.writeText(markdown).then(() => {
      setCopiedId(id);
      setTimeout(() => setCopiedId((c) => (c === id ? null : c)), 1600);
    });
  }

  // --- UI ---
  return (
    <div className="min-h-screen py-8 px-4 sm:px-6 lg:px-8">
      <div className="max-w-6xl mx-auto">
        {/* Header */}
        <div className="mb-8">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center space-x-3">
              <div className="w-12 h-12 bg-gradient-to-br from-emerald-500 to-green-600 rounded-lg flex items-center justify-center">
                <Mail className="w-6 h-6 text-white" />
              </div>
              <div>
                <h1 className="text-3xl font-bold text-foreground">Newsletter Tool</h1>
                <p className="text-muted-foreground">Each generated piece becomes its own section and persists across reloads.</p>
              </div>
            </div>
          </div>
        </div>

        <Tabs value={tab} onValueChange={(v) => setTab(v as typeof tab)} className="space-y-6">
          <TabsList className="grid w-full grid-cols-3">
            <TabsTrigger value="create">Create</TabsTrigger>
            <TabsTrigger value="preview">Review</TabsTrigger>
            <TabsTrigger value="discover">Discover</TabsTrigger>
          </TabsList>

          {/* Create tab */}
          <TabsContent value="create" className="space-y-6">
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {/* Input card */}
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center space-x-2">
                    <Upload className="w-5 h-5 text-emerald-600" />
                    <span>Content Input</span>
                  </CardTitle>
                  <CardDescription>Paste a link or text, or upload a PDF. Then choose type + tone and Generate.</CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  <Textarea rows={12} placeholder="Paste content here…" value={content} onChange={(e) => setContent(e.target.value)} />
                  <div className="space-y-2">
                    <Label htmlFor="file">Optional PDF</Label>
                    <Input id="file" type="file" accept=".pdf" onChange={handleFileChange} ref={fileInputRef} />
                  </div>
                  <div className="grid grid-cols-1 gap-2">
                    <Button variant="amplify" onClick={handleGenerate} disabled={isGenerating || !canGenerate}>
                      <Brain className="w-4 h-4 mr-2" /> {isGenerating ? "Generating…" : "Generate"}
                    </Button>
                    {error && <p className="text-sm text-red-600">{error}</p>}
                  </div>
                </CardContent>
              </Card>

              {/* Options card */}
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center space-x-2">
                    <Settings className="w-5 h-5 text-emerald-600" />
                    <span>Summary Options</span>
                  </CardTitle>
                  <CardDescription>Choose output type and tone</CardDescription>
                </CardHeader>
                <CardContent className="space-y-6">
                  <div>
                    <Label>Output Type</Label>
                    <div className="grid grid-cols-1 gap-2 mt-2">
                      {MODES.map((m) => (
                        <Button key={m.key} variant={mode === m.key ? "amplify" : "outline"} size="sm" onClick={() => setMode(m.key)}>
                          {m.label}
                        </Button>
                      ))}
                    </div>
                  </div>
                {/* Tone (only for newsletter mode) */}
                {mode === "newsletter" && (
                  <div>
                    <Label>Tone</Label>
                    <div className="flex flex-wrap gap-2 mt-2">
                      {TONES.map((t) => (
                        <Button
                          key={t}
                          variant={tone === t ? "amplify" : "outline"}
                          size="sm"
                          onClick={() => setTone(t)}
                        >
                          {t[0].toUpperCase() + t.slice(1)}
                        </Button>
                      ))}
                    </div>
                  </div>
                )}
                  <div className="border-t pt-4">
                    {justGenerated ? (
                      <div className="inline-flex items-center text-green-600 text-lg font-medium">
                        <CheckCircle className="w-5 h-5 mr-2" />
                        Done! Check the Review section.
                      </div>
                    ) : (
                      <div className="h-6" /> 
                    )}
                  </div>
                </CardContent>
              </Card>
            </div>
          </TabsContent>
          {/* Sections tab (persistent list) */}
          <TabsContent value="preview" className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-xl font-semibold">Sections</h2>
            <Button
              variant="destructive"
              size="sm"
              onClick={handleResetAll}   // or handleReset if that's your reset fn
            >
              <RotateCcw className="w-4 h-4 mr-1" /> Reset
            </Button>
          </div>
            {items.length === 0 ? (
              <Card className="bg-muted/30">
                <CardHeader>
                  <CardTitle>No sections yet</CardTitle>
                  <CardDescription>Generate content in the Create tab. Your sections will appear here and persist across reloads.</CardDescription>
                </CardHeader>
              </Card>
            ) : (
              items.map((it) => (
                <Card key={it.id} className="hover:shadow-md transition-shadow">
                  <CardHeader>
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-3">
                        <Badge variant="secondary" className="capitalize">{it.mode}</Badge>
                        <span className="text-sm text-muted-foreground">{new Date(it.createdAt).toLocaleString()}</span>
                      </div>
                      <div className="flex items-center gap-2">
                        {it.mode === "newsletter" && (
                          <Badge variant="outline" className="capitalize">{it.tone}</Badge>
                        )}
                        <Button variant="outline" size="sm" onClick={() => copyItem(it.markdown, it.id)} disabled={!it.markdown.trim()}>
                          {copiedId === it.id ? "Copied ✓" : (<><Copy className="w-4 h-4 mr-1" /> Copy</>)}
                        </Button>
                        <Button variant="destructive" size="sm" onClick={() => removeItem(it.id)} aria-label="Remove section">
                          <Trash2 className="w-4 h-4" />
                        </Button>
                      </div>
                    </div>
                  </CardHeader>
                  <CardContent>
                    <Textarea value={it.markdown} readOnly rows={8} />
                  </CardContent>
                </Card>
              ))
            )}
          </TabsContent>
          <TabsContent value="discover" className="space-y-4">        
            <Card>
              <CardHeader className="flex flex-row items-center justify-between space-y-0">
                <div>
                  <CardTitle>Find Newsletters & Articles</CardTitle>
                  <CardDescription>Search Perplexity for recent, relevant sources.</CardDescription>
                </div>

                <Button
                  variant="destructive"
                  size="sm"
                  onClick={handleDiscoverReset}
                  disabled={!discoverQ && discoverResults.length === 0}
                  className="shrink-0"
                >
                  <RotateCcw className="w-4 h-4 mr-1" /> Reset
                </Button>
              </CardHeader>
              <CardContent className="space-y-3">
                <div className="flex gap-2">
                  <Input
                    value={discoverQ}
                    onChange={(e) => setDiscoverQ(e.target.value)}
                    placeholder="e.g. climate tech funding newsletters"
                  />
                  <Button onClick={handleDiscover} disabled={discoverLoading || !discoverQ.trim()}>
                    {discoverLoading ? "Searching…" : "Find"}
                  </Button>
                </div>
                {discoverResults.length > 0 && (
                  <div className="space-y-3">
                    {discoverResults.map((r, i) => (
                      <Card key={i} className="bg-muted/30">
                        <CardHeader className="pb-2">
                          <CardTitle className="text-base">{r.title}</CardTitle>
                          <CardDescription className="truncate">{r.url}</CardDescription>
                        </CardHeader>
                        <CardContent className="space-y-2">
                          {r.published && (
                            <p className="text-xs text-muted-foreground">
                              Published: {r.published}{r.source ? ` • ${r.source}` : ""}
                            </p>
                          )}
                          <p className="text-sm text-muted-foreground">{r.snippet}</p>
                          <div className="flex flex-wrap gap-2">
                            <Button variant="outline" size="sm" onClick={() => window.open(r.url, "_blank")}>
                              Open
                            </Button>
                            <Button variant="outline" size="sm" onClick={() => navigator.clipboard.writeText(r.url)}>
                              Copy link
                            </Button>
                            <Button
                              variant="amplify"
                              size="sm"
                              onClick={() => {
                                setContent(r.url);           // ⬅️ URL only
                                setTab("create");
                                window.scrollTo({ top: 0, behavior: "smooth" });
                              }}
                            >
                              Use as source
                            </Button>
                          </div>
                        </CardContent>
                      </Card>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      </div>
    </div>
  );
}