import React, { useState, useEffect } from "react";
import { 
  useTailorResume, 
  useAnalyzeJd, 
} from "@workspace/api-client-react";
import { useLocalStorage } from "@/hooks/use-local-storage";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  ResizableHandle,
  ResizablePanel,
  ResizablePanelGroup,
} from "@/components/ui/resizable";
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@/components/ui/tabs";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Badge } from "@/components/ui/badge";
import { 
  FileText, Briefcase, FileSearch, Sparkles, CheckCircle2, 
  XCircle, Copy, Download, History, ChevronRight, AlertCircle, RefreshCw
} from "lucide-react";
import ReactMarkdown from "react-markdown";
import { motion, AnimatePresence } from "framer-motion";
import { TailorResult, JdAnalysis } from "@workspace/api-client-react/src/generated/api.schemas";
import { useToast } from "@/hooks/use-toast";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";

// --- Subcomponents ---

function CircularProgress({ value, label, colorClass }: { value: number, label: string, colorClass: string }) {
  const radius = 38;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference - (value / 100) * circumference;

  return (
    <div className="flex flex-col items-center justify-center relative">
      <svg className="w-24 h-24 transform -rotate-90">
        <circle
          cx="48"
          cy="48"
          r={radius}
          stroke="currentColor"
          strokeWidth="8"
          fill="transparent"
          className="text-muted/30"
        />
        <motion.circle
          cx="48"
          cy="48"
          r={radius}
          stroke="currentColor"
          strokeWidth="8"
          fill="transparent"
          strokeDasharray={circumference}
          initial={{ strokeDashoffset: circumference }}
          animate={{ strokeDashoffset }}
          transition={{ duration: 1.5, ease: "easeOut" }}
          className={colorClass}
          strokeLinecap="round"
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="text-2xl font-bold tracking-tighter">{value}</span>
      </div>
      <span className="mt-2 text-xs font-medium text-muted-foreground uppercase tracking-widest">{label}</span>
    </div>
  );
}

const loadingMessages = [
  "Analyzing job description...",
  "Mapping technologies and requirements...",
  "Rewriting bullets for ATS...",
  "Scoring match...",
  "Finalizing layout...",
];

export default function Home() {
  const { toast } = useToast();
  const [masterResume, setMasterResume] = useLocalStorage("rt_master", "");
  const [jobDescription, setJobDescription] = useState("");
  const [targetRole, setTargetRole] = useState("");
  const [notes, setNotes] = useState("");

  const [history, setHistory] = useLocalStorage<any[]>("rt_history", []);
  const [isHistoryOpen, setIsHistoryOpen] = useState(false);

  const tailorMutation = useTailorResume();
  const analyzeMutation = useAnalyzeJd();

  const [tailorResult, setTailorResult] = useState<TailorResult | null>(null);
  const [jdAnalysis, setJdAnalysis] = useState<JdAnalysis | null>(null);

  const [loadingMsgIdx, setLoadingMsgIdx] = useState(0);

  useEffect(() => {
    let interval: any;
    if (tailorMutation.isPending) {
      interval = setInterval(() => {
        setLoadingMsgIdx((prev) => (prev + 1) % loadingMessages.length);
      }, 3000);
    }
    return () => clearInterval(interval);
  }, [tailorMutation.isPending]);

  const handleTailor = () => {
    if (!masterResume || !jobDescription) return;
    tailorMutation.mutate({
      data: {
        masterResume,
        jobDescription,
        targetRole: targetRole || undefined,
        notes: notes || undefined,
      }
    }, {
      onSuccess: (data) => {
        setTailorResult(data);
        const newEntry = {
          id: Date.now().toString(),
          date: new Date().toISOString(),
          roleTitle: data.roleTitle || targetRole || "Unknown Role",
          matchScore: data.matchScore,
          masterResume,
          jobDescription,
          targetRole,
          notes,
          result: data
        };
        const newHistory = [newEntry, ...history].slice(0, 5);
        setHistory(newHistory);
      }
    });
  };

  const handleAnalyze = () => {
    if (!jobDescription) return;
    analyzeMutation.mutate({
      data: { jobDescription }
    }, {
      onSuccess: (data) => {
        setJdAnalysis(data);
      }
    });
  };

  const copyToClipboard = () => {
    if (tailorResult?.tailoredResume) {
      navigator.clipboard.writeText(tailorResult.tailoredResume);
      toast({
        title: "Copied to clipboard",
        description: "Markdown resume copied to your clipboard.",
      });
    }
  };

  const downloadFile = (format: "md" | "txt") => {
    if (!tailorResult?.tailoredResume) return;
    const blob = new Blob([tailorResult.tailoredResume], { type: "text/plain" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `Tailored_Resume_${tailorResult.roleTitle?.replace(/\\s+/g, "_") || "Role"}.${format}`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const addMissingKeywordToNotes = (kw: string) => {
    setNotes(prev => prev ? `${prev}\nEmphasize: ${kw}` : `Emphasize: ${kw}`);
    toast({
      title: "Keyword added to notes",
      description: `"${kw}" will be emphasized in the next tailor run.`,
    });
  };

  const loadHistoryEntry = (entry: any) => {
    setMasterResume(entry.masterResume);
    setJobDescription(entry.jobDescription);
    setTargetRole(entry.targetRole);
    setNotes(entry.notes);
    setTailorResult(entry.result);
    setIsHistoryOpen(false);
  };

  return (
    <div className="h-[100dvh] w-full flex flex-col bg-background text-foreground overflow-hidden font-sans">
      <header className="flex-none h-14 border-b border-border flex items-center justify-between px-4">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded bg-primary/20 flex items-center justify-center text-primary">
            <Sparkles className="w-5 h-5" />
          </div>
          <span className="font-semibold tracking-tight text-sm">Resume Tailor</span>
        </div>
        <div className="flex items-center gap-4">
          <Sheet open={isHistoryOpen} onOpenChange={setIsHistoryOpen}>
            <SheetTrigger asChild>
              <Button variant="ghost" size="sm" className="text-muted-foreground">
                <History className="w-4 h-4 mr-2" />
                History
              </Button>
            </SheetTrigger>
            <SheetContent>
              <SheetHeader>
                <SheetTitle>Recent Tailorings</SheetTitle>
                <SheetDescription>
                  Your last 5 tailoring runs.
                </SheetDescription>
              </SheetHeader>
              <div className="mt-6 space-y-4">
                {history.length === 0 ? (
                  <p className="text-sm text-muted-foreground">No history yet.</p>
                ) : (
                  history.map((entry) => (
                    <div 
                      key={entry.id} 
                      className="p-4 rounded-lg border border-border bg-card cursor-pointer hover:border-primary/50 transition-colors"
                      onClick={() => loadHistoryEntry(entry)}
                    >
                      <div className="flex items-center justify-between mb-2">
                        <span className="font-semibold text-sm">{entry.roleTitle}</span>
                        <Badge variant="secondary" className="text-xs">{entry.matchScore}% Match</Badge>
                      </div>
                      <div className="text-xs text-muted-foreground">
                        {new Date(entry.date).toLocaleDateString()}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </SheetContent>
          </Sheet>
        </div>
      </header>

      <ResizablePanelGroup direction="horizontal" className="flex-1 overflow-hidden">
        {/* Left Pane: Inputs */}
        <ResizablePanel defaultSize={40} minSize={30} className="flex flex-col bg-muted/20">
          <ScrollArea className="flex-1 p-6">
            <div className="space-y-8 pb-12">
              
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <Label className="text-base font-semibold flex items-center gap-2">
                    <FileText className="w-4 h-4 text-primary" /> Master Resume
                  </Label>
                  <span className="text-xs text-muted-foreground">{masterResume.length} chars</span>
                </div>
                <Textarea 
                  placeholder="Paste your base resume here..."
                  className="min-h-[250px] font-mono text-xs resize-y bg-background/50"
                  value={masterResume}
                  onChange={(e) => setMasterResume(e.target.value)}
                />
              </div>

              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <Label className="text-base font-semibold flex items-center gap-2">
                    <Briefcase className="w-4 h-4 text-primary" /> Job Description
                  </Label>
                  <div className="flex items-center gap-3">
                    <span className="text-xs text-muted-foreground">{jobDescription.length} chars</span>
                    <Button 
                      variant="outline" 
                      size="sm" 
                      onClick={handleAnalyze}
                      disabled={!jobDescription || analyzeMutation.isPending}
                      className="h-7 text-xs"
                    >
                      {analyzeMutation.isPending ? <RefreshCw className="w-3 h-3 mr-1 animate-spin" /> : <FileSearch className="w-3 h-3 mr-1" />}
                      Analyze JD
                    </Button>
                  </div>
                </div>
                
                {/* JD Analysis Quick View */}
                <AnimatePresence>
                  {jdAnalysis && (
                    <motion.div 
                      initial={{ opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: "auto" }}
                      exit={{ opacity: 0, height: 0 }}
                      className="overflow-hidden"
                    >
                      <div className="p-4 rounded-md border border-primary/20 bg-primary/5 text-sm mb-4 space-y-3">
                        <div className="flex justify-between items-start">
                          <div>
                            <div className="font-semibold text-primary">{jdAnalysis.roleTitle} {jdAnalysis.company && `@ ${jdAnalysis.company}`}</div>
                            <div className="text-muted-foreground text-xs mt-0.5">{jdAnalysis.seniority} Level</div>
                          </div>
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {jdAnalysis.mustHaveKeywords.slice(0, 5).map(kw => (
                            <Badge key={kw} variant="secondary" className="text-[10px] bg-background">{kw}</Badge>
                          ))}
                          {jdAnalysis.mustHaveKeywords.length > 5 && (
                            <Badge variant="outline" className="text-[10px]">+{jdAnalysis.mustHaveKeywords.length - 5} more</Badge>
                          )}
                        </div>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>

                <Textarea 
                  placeholder="Paste target job description..."
                  className="min-h-[200px] text-sm resize-y bg-background/50"
                  value={jobDescription}
                  onChange={(e) => setJobDescription(e.target.value)}
                />
              </div>

              <div className="space-y-4">
                <Label className="text-base font-semibold">Optional Configuration</Label>
                <div className="grid grid-cols-1 gap-4">
                  <div className="space-y-2">
                    <Label className="text-xs text-muted-foreground">Target Role (Override)</Label>
                    <Input 
                      placeholder="e.g. Senior Frontend Engineer" 
                      className="bg-background/50"
                      value={targetRole}
                      onChange={(e) => setTargetRole(e.target.value)}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label className="text-xs text-muted-foreground">Tailoring Notes</Label>
                    <Textarea 
                      placeholder="e.g. Emphasize my leadership experience, keep it to 1 page..." 
                      className="min-h-[80px] bg-background/50"
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                    />
                  </div>
                </div>
              </div>

            </div>
          </ScrollArea>
          
          <div className="p-4 border-t border-border bg-background flex items-center justify-between">
            <Button 
              size="lg" 
              className="w-full font-semibold shadow-lg shadow-primary/20"
              onClick={handleTailor}
              disabled={!masterResume || !jobDescription || tailorMutation.isPending}
            >
              {tailorMutation.isPending ? (
                <>
                  <RefreshCw className="w-5 h-5 mr-2 animate-spin" />
                  Tailoring...
                </>
              ) : (
                <>
                  <Sparkles className="w-5 h-5 mr-2" />
                  Tailor Resume
                </>
              )}
            </Button>
          </div>
        </ResizablePanel>

        <ResizableHandle withHandle />

        {/* Right Pane: Results */}
        <ResizablePanel defaultSize={60} className="flex flex-col bg-background relative">
          
          {tailorMutation.isPending && (
            <div className="absolute inset-0 z-50 bg-background/80 backdrop-blur-sm flex flex-col items-center justify-center p-8 text-center">
              <div className="w-16 h-16 rounded-full border-4 border-primary/30 border-t-primary animate-spin mb-6" />
              <motion.div
                key={loadingMsgIdx}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                className="text-lg font-medium text-foreground"
              >
                {loadingMessages[loadingMsgIdx]}
              </motion.div>
              <p className="text-sm text-muted-foreground mt-2">This typically takes 15-40 seconds</p>
            </div>
          )}

          {tailorMutation.isError && (
            <div className="p-8 flex flex-col items-center justify-center h-full text-center">
              <AlertCircle className="w-12 h-12 text-destructive mb-4" />
              <h3 className="text-xl font-semibold mb-2">Tailoring Failed</h3>
              <p className="text-muted-foreground mb-6 max-w-md">We encountered an error while processing your request. Please try again.</p>
              <Button onClick={handleTailor} variant="outline">Retry</Button>
            </div>
          )}

          {!tailorMutation.isPending && !tailorResult && !tailorMutation.isError && (
            <div className="flex-1 flex flex-col items-center justify-center p-12 text-center text-muted-foreground">
              <div className="w-20 h-20 bg-muted/30 rounded-2xl flex items-center justify-center mb-6">
                <Sparkles className="w-10 h-10 text-muted-foreground/50" />
              </div>
              <h2 className="text-2xl font-bold text-foreground mb-3">Ready to Tailor</h2>
              <p className="max-w-md mb-8 text-sm">
                Paste your master resume and a target job description. We'll rewrite bullets, optimize keywords, and generate a precision-targeted resume designed to pass ATS and impress hiring managers.
              </p>
              <div className="grid grid-cols-2 gap-4 w-full max-w-lg text-left text-sm">
                <div className="p-4 rounded-xl bg-muted/20 border border-border">
                  <div className="font-semibold text-foreground flex items-center gap-2 mb-2"><CheckCircle2 className="w-4 h-4 text-primary" /> ATS Optimized</div>
                  <div className="text-muted-foreground">Keywords naturally integrated into your existing experience.</div>
                </div>
                <div className="p-4 rounded-xl bg-muted/20 border border-border">
                  <div className="font-semibold text-foreground flex items-center gap-2 mb-2"><CheckCircle2 className="w-4 h-4 text-primary" /> Rewrite Diff</div>
                  <div className="text-muted-foreground">See exactly what changed and why side-by-side.</div>
                </div>
              </div>
            </div>
          )}

          {tailorResult && !tailorMutation.isPending && (
            <div className="flex flex-col h-full">
              <div className="p-6 border-b border-border bg-muted/10 flex items-center justify-between">
                <div className="flex items-center gap-8">
                  <CircularProgress value={tailorResult.matchScore} label="Match" colorClass="text-primary" />
                  <CircularProgress value={tailorResult.atsScore} label="ATS" colorClass="text-blue-500" />
                  
                  <div className="ml-4">
                    <h2 className="text-xl font-bold tracking-tight mb-1">{tailorResult.roleTitle || "Target Role"}</h2>
                    <p className="text-sm text-muted-foreground">{tailorResult.summaryLine}</p>
                  </div>
                </div>
                
                <div className="flex items-center gap-2">
                  <Button variant="outline" size="sm" onClick={copyToClipboard}>
                    <Copy className="w-4 h-4 mr-2" /> Copy
                  </Button>
                  <Button variant="outline" size="sm" onClick={() => downloadFile("md")}>
                    <Download className="w-4 h-4 mr-2" /> .md
                  </Button>
                  <Button variant="outline" size="sm" onClick={() => downloadFile("txt")}>
                    <Download className="w-4 h-4 mr-2" /> .txt
                  </Button>
                </div>
              </div>

              <Tabs defaultValue="preview" className="flex-1 flex flex-col min-h-0">
                <div className="px-6 border-b border-border bg-muted/5">
                  <TabsList className="h-12 bg-transparent">
                    <TabsTrigger value="preview" className="data-[state=active]:bg-transparent data-[state=active]:shadow-none data-[state=active]:border-b-2 data-[state=active]:border-primary rounded-none px-4">Preview</TabsTrigger>
                    <TabsTrigger value="keywords" className="data-[state=active]:bg-transparent data-[state=active]:shadow-none data-[state=active]:border-b-2 data-[state=active]:border-primary rounded-none px-4">Keywords</TabsTrigger>
                    <TabsTrigger value="changes" className="data-[state=active]:bg-transparent data-[state=active]:shadow-none data-[state=active]:border-b-2 data-[state=active]:border-primary rounded-none px-4">Diff / Changes</TabsTrigger>
                    <TabsTrigger value="tips" className="data-[state=active]:bg-transparent data-[state=active]:shadow-none data-[state=active]:border-b-2 data-[state=active]:border-primary rounded-none px-4">Feedback</TabsTrigger>
                  </TabsList>
                </div>

                <ScrollArea className="flex-1">
                  <div className="p-6">
                    
                    <TabsContent value="preview" className="m-0 mt-0">
                      <div className="bg-white text-black p-8 md:p-12 rounded-lg shadow-sm min-h-[800px] max-w-3xl mx-auto font-serif text-sm prose prose-sm prose-p:leading-snug prose-headings:mb-2">
                        <ReactMarkdown>
                          {tailorResult.tailoredResume}
                        </ReactMarkdown>
                      </div>
                    </TabsContent>

                    <TabsContent value="keywords" className="m-0 space-y-8">
                      <div className="max-w-4xl">
                        <h3 className="text-lg font-semibold mb-4">Keyword Coverage</h3>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                          <div>
                            <h4 className="text-sm font-medium text-muted-foreground mb-3 uppercase tracking-wider flex items-center"><CheckCircle2 className="w-4 h-4 mr-2 text-primary" /> Present in Resume</h4>
                            <div className="flex flex-wrap gap-2">
                              {tailorResult.keywordCoverage.filter(k => k.present).map(k => (
                                <Badge key={k.keyword} variant="secondary" className="bg-primary/10 text-primary hover:bg-primary/20 text-xs px-2 py-1">
                                  {k.keyword}
                                </Badge>
                              ))}
                              {tailorResult.keywordCoverage.filter(k => k.present).length === 0 && (
                                <span className="text-sm text-muted-foreground">None matched.</span>
                              )}
                            </div>
                          </div>
                          <div>
                            <h4 className="text-sm font-medium text-muted-foreground mb-3 uppercase tracking-wider flex items-center"><XCircle className="w-4 h-4 mr-2 text-destructive" /> Missing</h4>
                            <div className="flex flex-wrap gap-2">
                              {tailorResult.keywordCoverage.filter(k => !k.present).map(k => (
                                <Badge 
                                  key={k.keyword} 
                                  variant="outline" 
                                  className="border-destructive/30 text-destructive hover:bg-destructive/10 cursor-pointer text-xs px-2 py-1"
                                  onClick={() => addMissingKeywordToNotes(k.keyword)}
                                  title="Click to add to notes for next re-tailor"
                                >
                                  {k.keyword} +
                                </Badge>
                              ))}
                              {tailorResult.keywordCoverage.filter(k => !k.present).length === 0 && (
                                <span className="text-sm text-muted-foreground">All key terms covered!</span>
                              )}
                            </div>
                            {tailorResult.keywordCoverage.filter(k => !k.present).length > 0 && (
                              <p className="text-xs text-muted-foreground mt-3">Click a missing keyword to add it to your tailoring notes for the next run.</p>
                            )}
                          </div>
                        </div>
                      </div>
                    </TabsContent>

                    <TabsContent value="changes" className="m-0 space-y-6 max-w-4xl">
                      {tailorResult.bulletChanges.map((change, i) => (
                        <div key={i} className="rounded-lg border border-border bg-card overflow-hidden">
                          <div className="px-4 py-2 bg-muted/30 border-b border-border text-xs font-medium text-muted-foreground uppercase tracking-wider">
                            {change.section}
                          </div>
                          <div className="grid grid-cols-1 md:grid-cols-2 divide-y md:divide-y-0 md:divide-x divide-border">
                            <div className="p-4 space-y-2">
                              <div className="text-[10px] uppercase font-bold text-destructive/80 tracking-widest">Original</div>
                              <p className="text-sm text-muted-foreground line-through opacity-70">{change.original}</p>
                            </div>
                            <div className="p-4 space-y-2 bg-primary/5">
                              <div className="text-[10px] uppercase font-bold text-primary tracking-widest">Rewritten</div>
                              <p className="text-sm text-foreground">{change.rewritten}</p>
                            </div>
                          </div>
                          <div className="px-4 py-3 bg-muted/10 border-t border-border flex items-start gap-2">
                            <Sparkles className="w-4 h-4 text-primary shrink-0 mt-0.5" />
                            <p className="text-xs text-muted-foreground"><span className="font-medium text-foreground">Rationale:</span> {change.rationale}</p>
                          </div>
                        </div>
                      ))}
                      {tailorResult.bulletChanges.length === 0 && (
                        <div className="text-center py-12 text-muted-foreground">
                          No significant bullet rewrites were necessary.
                        </div>
                      )}
                    </TabsContent>

                    <TabsContent value="tips" className="m-0 max-w-3xl space-y-8">
                      {tailorResult.gapAnalysis && tailorResult.gapAnalysis.length > 0 && (
                        <div>
                          <h3 className="text-lg font-semibold mb-4 text-destructive">Critical Gaps</h3>
                          <ul className="space-y-3">
                            {tailorResult.gapAnalysis.map((gap, i) => (
                              <li key={i} className="flex gap-3 text-sm bg-destructive/10 text-destructive px-4 py-3 rounded-lg border border-destructive/20">
                                <AlertCircle className="w-5 h-5 shrink-0" />
                                <span>{gap}</span>
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}

                      <div>
                        <h3 className="text-lg font-semibold mb-4">ATS Recommendations</h3>
                        <ul className="space-y-3">
                          {tailorResult.atsTips.map((tip, i) => (
                            <li key={i} className="flex gap-3 text-sm px-4 py-3 rounded-lg border border-border bg-card">
                              <ChevronRight className="w-5 h-5 text-primary shrink-0" />
                              <span className="text-muted-foreground">{tip}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    </TabsContent>

                  </div>
                </ScrollArea>
              </Tabs>
            </div>
          )}

        </ResizablePanel>
      </ResizablePanelGroup>
    </div>
  );
}
