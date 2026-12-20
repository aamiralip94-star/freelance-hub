import React, { useState, useEffect, useRef } from "react";
import { base44 } from "@/api/base44Client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/components/ui/use-toast";
import SafeAIMarkdown from "@/components/SafeAIMarkdown";
import {
  Bot, Send, Plus, Trash2, Mic, MicOff, Paperclip, Sparkles,
  Image as ImageIcon, Video, FileText, Brain, MessageSquare, HelpCircle,
  Loader2, Download, Briefcase, Megaphone, CheckCircle2,
} from "lucide-react";

const TABS = [
  { id: "chat", label: "FreelanceHub AI", icon: Bot },
  { id: "studio", label: "Creative Studio", icon: ImageIcon },
  { id: "briefs", label: "Project Briefs", icon: Briefcase },
  { id: "ads", label: "Ad Accounts", icon: Megaphone },
  { id: "messaging", label: "Message & Support AI", icon: HelpCircle },
  { id: "memory", label: "Memory & Privacy", icon: Brain },
];

export default function AIHub() {
  const { toast } = useToast();
  const [tab, setTab] = useState("chat");
  const [status, setStatus] = useState(null);
  const [conversations, setConversations] = useState([]);
  const [activeConv, setActiveConv] = useState(null);
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [listening, setListening] = useState(false);
  const [attachments, setAttachments] = useState([]);
  const [saveAsFile, setSaveAsFile] = useState(false);
  const [memories, setMemories] = useState([]);
  const [memForm, setMemForm] = useState({ key: "", value: "", category: "preference" });
  const [assets, setAssets] = useState([]);
  const [mediaPrompt, setMediaPrompt] = useState("");
  const [generatingMedia, setGeneratingMedia] = useState(false);
  const [briefs, setBriefs] = useState([]);
  const [briefIdea, setBriefIdea] = useState("");
  const [briefBudget, setBriefBudget] = useState("");
  const [briefBusy, setBriefBusy] = useState(false);
  const [assistText, setAssistText] = useState("");
  const [assistLang, setAssistLang] = useState("English");
  const [assistResult, setAssistResult] = useState(null);
  const [supportQ, setSupportQ] = useState("");
  const [supportRes, setSupportRes] = useState(null);
  const [ticketSub, setTicketSub] = useState("");
  const [adAccounts, setAdAccounts] = useState([]);
  const [adForm, setAdForm] = useState({ platform: "meta", label: "", account_id: "", notes: "" });
  const endRef = useRef(null);
  const recogRef = useRef(null);

  useEffect(() => {
    loadBootstrap();
  }, []);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length, sending]);

  const loadBootstrap = async () => {
    try {
      const [st, convs, mems, as, br, ads] = await Promise.all([
        base44.aiOS.request("/status"),
        base44.aiOS.request("/conversations"),
        base44.aiOS.request("/memory"),
        base44.aiOS.request("/assets"),
        base44.aiOS.request("/briefs"),
        base44.aiOS.request("/ad-accounts").catch(() => []),
      ]);
      setStatus(st);
      setConversations(convs || []);
      setMemories(mems || []);
      setAssets(as || []);
      setBriefs(br || []);
      setAdAccounts(ads || []);
    } catch (err) {
      toast({ title: "AI Hub load failed", description: err.message, variant: "destructive" });
    }
  };

  const openConversation = async (id) => {
    try {
      const data = await base44.aiOS.request(`/conversations/${id}`);
      setActiveConv(data.conversation);
      setMessages(data.messages || []);
    } catch (err) {
      toast({ title: "Failed to open chat", description: err.message, variant: "destructive" });
    }
  };

  const startNewChat = () => {
    setActiveConv(null);
    setMessages([]);
    setAttachments([]);
  };

  const handleDeleteConv = async (id) => {
    try {
      await base44.aiOS.request(`/conversations/${id}`, "DELETE");
      setConversations((p) => p.filter((c) => c._id !== id));
      if (activeConv?._id === id) startNewChat();
    } catch (err) {
      toast({ title: "Error", description: err.message, variant: "destructive" });
    }
  };

  const handleUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const res = await base44.integrations.Core.UploadFile({ file });
      const kind = file.type.startsWith("image/") ? "image" : file.type === "application/pdf" ? "pdf" : file.type.startsWith("audio/") ? "audio" : "document";
      setAttachments((p) => [...p, { kind, name: file.name, file_url: res.file_url, mime_type: file.type, size_bytes: file.size }]);
      toast({ title: "File attached", description: file.name });
    } catch (err) {
      toast({ title: "Upload failed", description: err.message, variant: "destructive" });
    }
  };

  const toggleVoice = () => {
    const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRec) {
      toast({ title: "Voice input unsupported", description: "Use Chrome or Edge for browser voice recognition.", variant: "destructive" });
      return;
    }
    if (listening) {
      recogRef.current?.stop();
      setListening(false);
      return;
    }
    const r = new SpeechRec();
    r.lang = "en-US";
    r.interimResults = false;
    r.onresult = (ev) => {
      const transcript = ev.results?.[0]?.[0]?.transcript || "";
      setInput((prev) => `${prev ? prev + " " : ""}${transcript}`);
    };
    r.onend = () => setListening(false);
    r.onerror = () => setListening(false);
    recogRef.current = r;
    setListening(true);
    r.start();
  };

  const handleSend = async (e) => {
    e?.preventDefault();
    if (!input.trim() || sending) return;
    const text = input.trim();
    setInput("");
    setSending(true);
    try {
      const endpoint = activeConv?._id ? `/conversations/${activeConv._id}/messages` : "/chat";
      const res = await base44.aiOS.request(endpoint, "POST", {
        content: text,
        attachments,
        save_as_file: saveAsFile,
        file_ext: "md",
      });
      setActiveConv(res.conversation);
      setMessages((p) => [...p, res.user_message, res.assistant_message]);
      setAttachments([]);
      setSaveAsFile(false);
      const convs = await base44.aiOS.request("/conversations");
      setConversations(convs || []);
    } catch (err) {
      toast({ title: "Message failed", description: err.message, variant: "destructive" });
    } finally {
      setSending(false);
    }
  };

  const handleGenerateMedia = async (kind) => {
    if (!mediaPrompt.trim()) return;
    setGeneratingMedia(true);
    try {
      const res = await base44.aiOS.request(kind === "image" ? "/assets/image" : "/assets/video", "POST", {
        prompt: mediaPrompt,
        request_key: crypto.randomUUID(),
      });
      toast({ title: kind === "image" ? "Image generated" : "Video job created", description: res.provider || "" });
      setMediaPrompt("");
      setAssets(await base44.aiOS.request("/assets"));
    } catch (err) {
      toast({ title: `${kind} unavailable`, description: err.message, variant: "destructive" });
    } finally {
      setGeneratingMedia(false);
    }
  };

  const handleSaveMemory = async () => {
    if (!memForm.key.trim() || !memForm.value.trim()) return;
    try {
      await base44.aiOS.request("/memory", "POST", memForm);
      setMemForm({ key: "", value: "", category: "preference" });
      setMemories(await base44.aiOS.request("/memory"));
      toast({ title: "Preference saved" });
    } catch (err) {
      toast({ title: "Cannot save memory", description: err.message, variant: "destructive" });
    }
  };

  const handleGenerateBrief = async () => {
    if (!briefIdea.trim()) return;
    setBriefBusy(true);
    try {
      await base44.aiOS.request("/briefs/generate", "POST", { idea: briefIdea, budget: briefBudget });
      setBriefIdea("");
      setBriefBudget("");
      setBriefs(await base44.aiOS.request("/briefs"));
      toast({ title: "Project brief generated" });
    } catch (err) {
      toast({ title: "Brief generation unavailable", description: err.message, variant: "destructive" });
    } finally {
      setBriefBusy(false);
    }
  };

  const handleAssistMessage = async (action) => {
    try {
      const res = await base44.aiOS.request("/messaging/assist", "POST", { action, text: assistText, target_language: assistLang });
      setAssistResult(res);
    } catch (err) {
      toast({ title: "Assistant error", description: err.message, variant: "destructive" });
    }
  };

  const handleSupportAsk = async () => {
    if (!supportQ.trim()) return;
    try {
      setSupportRes(await base44.aiOS.request("/support/ask", "POST", { question: supportQ }));
    } catch (err) {
      toast({ title: "Support AI error", description: err.message, variant: "destructive" });
    }
  };

  const handleEscalate = async () => {
    try {
      const t = await base44.aiOS.request("/support/escalate", "POST", { subject: ticketSub || supportQ.slice(0, 80) || "Support Request", summary: supportQ });
      toast({ title: "Support ticket opened", description: `Ticket ID: ${t._id}` });
      setTicketSub("");
    } catch (err) {
      toast({ title: "Escalation failed", description: err.message, variant: "destructive" });
    }
  };

  const handleSaveAdAccount = async (e) => {
    e?.preventDefault();
    if (!adForm.label.trim() || !adForm.account_id.trim()) return;
    try {
      await base44.aiOS.request("/ad-accounts", "POST", { ...adForm, currency: "USD" });
      setAdForm({ platform: "meta", label: "", account_id: "", notes: "" });
      setAdAccounts(await base44.aiOS.request("/ad-accounts"));
      toast({ title: "Ad account saved (metadata only)" });
    } catch (err) {
      toast({ title: "Cannot save ad account", description: err.message, variant: "destructive" });
    }
  };

  const handleDeleteAdAccount = async (id) => {
    try {
      await base44.aiOS.request(`/ad-accounts/${id}`, "DELETE");
      setAdAccounts((p) => p.filter((a) => a._id !== id));
    } catch (err) {
      toast({ title: "Delete failed", description: err.message, variant: "destructive" });
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-2">
            <Bot className="w-6 h-6 text-primary" /> FreelanceHub AI
          </h1>
          <p className="text-sm text-gray-500">
            Supports English, Urdu (اردو), and Roman Urdu. Backed by real FreelanceHub database records.
          </p>
        </div>
        {status && (
          <div className="flex items-center gap-2 text-xs bg-emerald-50 border border-emerald-200 text-emerald-800 px-3 py-2 rounded-lg">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>
              {status.external_text_ready && status.external_text_health === "ready"
                ? `AI Ready (${status.active_text_provider} + Built-in Local AI fallback)`
                : status.external_text_health === "invalid_key"
                  ? "Built-in AI Active (External Key Needs Update)"
                  : "Built-in AI Active — No API Key Required"}
            </span>
          </div>
        )}
      </div>

      <div className="flex flex-wrap gap-2 border-b pb-2">
        {TABS.map((t) => (
          <button
            key={t.id}
            onClick={() => setTab(t.id)}
            className={`flex items-center gap-2 px-3 py-2 rounded-lg text-sm font-medium transition-colors ${
              tab === t.id ? "bg-primary text-white" : "text-gray-600 hover:bg-gray-100"
            }`}
          >
            <t.icon className="w-4 h-4" />
            {t.label}
          </button>
        ))}
      </div>

      {tab === "chat" && (
        <div className="grid grid-cols-1 lg:grid-cols-4 gap-4 min-h-[580px]">
          <div className="bg-white border rounded-xl p-3 flex flex-col gap-2">
            <Button onClick={startNewChat} className="w-full" size="sm">
              <Plus className="w-4 h-4 mr-1" /> New Chat
            </Button>
            <div className="flex-1 overflow-y-auto space-y-1 max-h-[500px]">
              {conversations.map((c) => (
                <div
                  key={c._id}
                  className={`group flex items-center justify-between px-2.5 py-2 rounded-lg text-sm cursor-pointer ${
                    activeConv?._id === c._id ? "bg-primary/10 text-primary font-medium" : "hover:bg-gray-50 text-gray-700"
                  }`}
                  onClick={() => openConversation(c._id)}
                >
                  <span className="truncate flex items-center gap-1.5">
                    <MessageSquare className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">{c.title}</span>
                  </span>
                  <button
                    className="opacity-0 group-hover:opacity-100 text-gray-400 hover:text-red-500"
                    onClick={(e) => { e.stopPropagation(); handleDeleteConv(c._id); }}
                    aria-label="Archive chat"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
              {!conversations.length && <p className="text-xs text-gray-400 text-center py-6">No chats yet</p>}
            </div>
          </div>

          <div className="lg:col-span-3 bg-white border rounded-xl flex flex-col h-[580px]">
            <div className="flex-1 overflow-y-auto p-4 space-y-4">
              {!messages.length && (
                <div className="h-full flex flex-col items-center justify-center text-center text-gray-500 space-y-3">
                  <Sparkles className="w-8 h-8 text-primary" />
                  <p className="font-medium text-gray-800">Ask anything about FreelanceHub</p>
                  <div className="flex flex-wrap justify-center gap-2 max-w-lg">
                    {[
                      "Show my recent orders and wallet balance",
                      "Find a logo designer under $100",
                      "Explain FreelanceHub refund and escrow policies",
                      "How do I become a verified seller?",
                    ].map((prompt) => (
                      <button
                        key={prompt}
                        onClick={() => setInput(prompt)}
                        className="text-xs px-3 py-1.5 rounded-full border hover:bg-gray-50 text-gray-700"
                      >
                        {prompt}
                      </button>
                    ))}
                  </div>
                  <p className="text-xs text-gray-400 max-w-md">
                    Never paste passwords, OTPs, or payment card numbers in chat.
                  </p>
                </div>
              )}

              {messages.map((m, idx) => (
                <div key={m._id || idx} className={`flex ${m.role === "user" ? "justify-end" : "justify-start"}`}>
                  <div
                    className={`max-w-[85%] rounded-2xl px-4 py-3 text-sm ${
                      m.role === "user" ? "bg-primary text-white" : "bg-gray-100 text-gray-900"
                    }`}
                  >
                    <SafeAIMarkdown content={m.content} invert={m.role === "user"} />
                    {m.attachments?.length > 0 && (
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {m.attachments.map((a, i) => (
                          <span key={i} className="text-xs px-2 py-0.5 rounded bg-black/10">{a.name}</span>
                        ))}
                      </div>
                    )}
                    {m.generated_files?.length > 0 && (
                      <div className="mt-2 space-y-1">
                        {m.generated_files.map((f, i) => (
                          <a
                            key={i}
                            href={f.file_url}
                            download={f.name}
                            className="inline-flex items-center gap-1 text-xs underline text-primary"
                          >
                            <Download className="w-3.5 h-3.5" /> Download {f.name}
                          </a>
                        ))}
                      </div>
                    )}
                    {m.role === "assistant" && m.provider && m.provider !== "none" && (
                      <div className="mt-2 text-[10px] opacity-60">Provider: {m.provider} {m.model ? `(${m.model})` : ""}</div>
                    )}
                  </div>
                </div>
              ))}
              {sending && (
                <div className="flex items-center gap-2 text-sm text-gray-500">
                  <Loader2 className="w-4 h-4 animate-spin text-primary" /> Checking live platform data...
                </div>
              )}
              <div ref={endRef} />
            </div>

            {attachments.length > 0 && (
              <div className="px-4 py-2 border-t flex flex-wrap gap-2 bg-gray-50">
                {attachments.map((a, i) => (
                  <span key={i} className="text-xs bg-white border rounded px-2 py-1 flex items-center gap-1">
                    <FileText className="w-3 h-3" /> {a.name}
                    <button onClick={() => setAttachments((p) => p.filter((_, x) => x !== i))} className="text-gray-400 hover:text-red-500 ml-1">×</button>
                  </span>
                ))}
              </div>
            )}

            <form onSubmit={handleSend} className="p-3 border-t flex items-center gap-2">
              <label className="cursor-pointer p-2 rounded-lg hover:bg-gray-100 text-gray-600" title="Attach image, PDF, or document">
                <Paperclip className="w-4 h-4" />
                <input type="file" className="hidden" onChange={handleUpload} />
              </label>
              <button
                type="button"
                onClick={toggleVoice}
                className={`p-2 rounded-lg ${listening ? "bg-red-100 text-red-600" : "hover:bg-gray-100 text-gray-600"}`}
                title="Voice input"
              >
                {listening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
              </button>
              <Input
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="Ask in English, Urdu, or Roman Urdu..."
                className="flex-1"
              />
              <label className="text-xs text-gray-500 flex items-center gap-1 whitespace-nowrap">
                <input type="checkbox" checked={saveAsFile} onChange={(e) => setSaveAsFile(e.target.checked)} />
                Save file
              </label>
              <Button type="submit" disabled={sending || !input.trim()}>
                <Send className="w-4 h-4" />
              </Button>
            </form>
          </div>
        </div>
      )}

      {tab === "studio" && (
        <div className="space-y-6">
          <div className="bg-white border rounded-xl p-5 space-y-3">
            <h2 className="font-semibold text-gray-900">AI Image & Video Studio</h2>
            <p className="text-xs text-gray-500">
              Image readiness: <b>{status?.image_ready ? "Ready" : "Not configured"}</b> · Video readiness: <b>{status?.video_ready ? "Ready" : "Not configured"}</b>. Real provider APIs only — videos are never faked with static images.
            </p>
            <Textarea value={mediaPrompt} onChange={(e) => setMediaPrompt(e.target.value)} rows={3} placeholder="Describe the visual design, banner, thumbnail, or video concept..." />
            <div className="flex flex-wrap gap-2">
              <Button onClick={() => handleGenerateMedia("image")} disabled={generatingMedia || !mediaPrompt.trim()}>
                {generatingMedia ? <Loader2 className="w-4 h-4 mr-1 animate-spin" /> : <ImageIcon className="w-4 h-4 mr-1" />} Generate Image
              </Button>
              <Button variant="outline" onClick={() => handleGenerateMedia("video")} disabled={generatingMedia || !mediaPrompt.trim()}>
                <Video className="w-4 h-4 mr-1" /> Generate Video
              </Button>
            </div>
          </div>

          <div className="bg-white border rounded-xl p-5">
            <h3 className="font-semibold mb-3">Saved AI Assets ({assets.length})</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {assets.map((a) => (
                <div key={a._id} className="border rounded-lg overflow-hidden bg-gray-50">
                  {a.kind === "image" && a.file_url && <img src={a.file_url} alt={a.prompt} className="w-full h-44 object-cover" />}
                  {a.kind === "video" && a.file_url && <video src={a.file_url} controls className="w-full h-44 bg-black" />}
                  <div className="p-3 text-xs space-y-1">
                    <div className="font-medium truncate">{a.prompt}</div>
                    <div className="text-gray-500">{a.kind} · {a.provider} · {a.status}</div>
                    <div className="text-[10px] text-amber-700">{a.disclosure}</div>
                    {a.file_url && (
                      <a href={a.file_url} download className="inline-flex items-center gap-1 text-primary underline">
                        <Download className="w-3 h-3" /> Download
                      </a>
                    )}
                  </div>
                </div>
              ))}
              {!assets.length && <p className="text-sm text-gray-400">No generated assets yet.</p>}
            </div>
          </div>
        </div>
      )}

      {tab === "briefs" && (
        <div className="space-y-4">
          <div className="bg-white border rounded-xl p-5 space-y-3">
            <h2 className="font-semibold">Buyer AI Project Brief Generator</h2>
            <Textarea value={briefIdea} onChange={(e) => setBriefIdea(e.target.value)} rows={3} placeholder="Describe what you need built, designed, or written..." />
            <div className="flex gap-2">
              <Input value={briefBudget} onChange={(e) => setBriefBudget(e.target.value)} placeholder="Budget (e.g. $200)" className="max-w-xs" />
              <Button onClick={handleGenerateBrief} disabled={briefBusy || !briefIdea.trim()}>
                {briefBusy ? <Loader2 className="w-4 h-4 mr-1 animate-spin" /> : <Sparkles className="w-4 h-4 mr-1" />} Generate Brief
              </Button>
            </div>
          </div>
          <div className="grid gap-3">
            {briefs.map((b) => (
              <div key={b._id} className="bg-white border rounded-xl p-4 space-y-1">
                <div className="flex items-center justify-between">
                  <h3 className="font-semibold">{b.title}</h3>
                  <span className="text-xs px-2 py-0.5 rounded bg-gray-100 capitalize">{b.status}</span>
                </div>
                <p className="text-sm text-gray-600">{b.description}</p>
                <div className="text-xs text-gray-500">Budget: ${b.budget_min}–${b.budget_max} · Deadline: {b.deadline_days} days · Category: {b.category_id}</div>
                {b.status === "draft" && (
                  <Button size="sm" variant="outline" onClick={async () => { await base44.aiOS.request(`/briefs/${b._id}/publish`, "POST"); setBriefs(await base44.aiOS.request("/briefs")); }}>
                    Publish Brief
                  </Button>
                )}
              </div>
            ))}
            {!briefs.length && <p className="text-sm text-gray-400">No briefs created yet.</p>}
          </div>
        </div>
      )}

      {tab === "ads" && (
        <div className="space-y-4">
          <div className="bg-white border rounded-xl p-5 space-y-3">
            <h2 className="font-semibold">Connect Your Own Ad Account (Meta / TikTok / Google Ads)</h2>
            <p className="text-xs text-gray-500">
              Save your own public Ad Account ID for campaign tracking (USD). Never paste access tokens, API keys, or passwords — only account metadata is stored.
            </p>
            <form onSubmit={handleSaveAdAccount} className="grid grid-cols-1 sm:grid-cols-4 gap-2">
              <select
                className="border rounded-md px-3 py-2 text-sm bg-white"
                value={adForm.platform}
                onChange={(e) => setAdForm((p) => ({ ...p, platform: e.target.value }))}
              >
                <option value="meta">Meta (Facebook / Instagram)</option>
                <option value="tiktok">TikTok Ads</option>
                <option value="google">Google Ads</option>
              </select>
              <Input
                value={adForm.label}
                onChange={(e) => setAdForm((p) => ({ ...p, label: e.target.value }))}
                placeholder="Label (e.g. My Brand Ads)"
              />
              <Input
                value={adForm.account_id}
                onChange={(e) => setAdForm((p) => ({ ...p, account_id: e.target.value }))}
                placeholder="Public Ad Account ID"
              />
              <Button type="submit" disabled={!adForm.label.trim() || !adForm.account_id.trim()}>
                Save Ad Account
              </Button>
            </form>
            <Input
              value={adForm.notes}
              onChange={(e) => setAdForm((p) => ({ ...p, notes: e.target.value }))}
              placeholder="Optional note (e.g. target country, campaign goal — no tokens or secrets)"
            />
          </div>
          <div className="bg-white border rounded-xl divide-y">
            {adAccounts.map((a) => (
              <div key={a._id} className="p-3 flex items-center justify-between gap-3 text-sm">
                <div>
                  <div className="font-medium capitalize">
                    {a.platform} · {a.label} <span className="text-xs text-gray-500 font-mono">({a.account_id})</span>
                  </div>
                  <div className="text-xs text-gray-500">
                    {a.currency} · {a.owner_type} · {a.status}{a.notes ? ` · ${a.notes}` : ""}
                  </div>
                </div>
                <Button size="sm" variant="ghost" onClick={() => handleDeleteAdAccount(a._id)}>
                  <Trash2 className="w-4 h-4 text-red-500" />
                </Button>
              </div>
            ))}
            {!adAccounts.length && <p className="p-4 text-sm text-gray-400">No ad accounts saved yet.</p>}
          </div>
        </div>
      )}

      {tab === "messaging" && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="bg-white border rounded-xl p-5 space-y-3">
            <h2 className="font-semibold">Messaging Assistant (Never Auto-Sends)</h2>
            <Textarea value={assistText} onChange={(e) => setAssistText(e.target.value)} rows={4} placeholder="Paste a message to translate, summarize, polish tone, or run a safety check..." />
            <div className="flex flex-wrap gap-2 items-center">
              <Input value={assistLang} onChange={(e) => setAssistLang(e.target.value)} placeholder="Target language" className="w-36" />
              <Button size="sm" onClick={() => handleAssistMessage("suggest")}>Reply Drafts</Button>
              <Button size="sm" variant="outline" onClick={() => handleAssistMessage("translate")}>Translate</Button>
              <Button size="sm" variant="outline" onClick={() => handleAssistMessage("summarize")}>Summarize</Button>
              <Button size="sm" variant="outline" onClick={() => handleAssistMessage("tone")}>Fix Tone</Button>
              <Button size="sm" variant="outline" onClick={() => handleAssistMessage("spam_check")}>Safety Check</Button>
            </div>
            {assistResult && (
              <pre className="text-xs bg-gray-50 border rounded-lg p-3 whitespace-pre-wrap">{assistResult.result || JSON.stringify(assistResult, null, 2)}</pre>
            )}
          </div>

          <div className="bg-white border rounded-xl p-5 space-y-3">
            <h2 className="font-semibold">Customer Support AI & Human Escalation</h2>
            <Textarea value={supportQ} onChange={(e) => setSupportQ(e.target.value)} rows={3} placeholder="Ask about orders, refunds, escrow, verification, or disputes..." />
            <div className="flex flex-wrap gap-2">
              <Button size="sm" onClick={handleSupportAsk}>Ask Policy AI</Button>
              <Input value={ticketSub} onChange={(e) => setTicketSub(e.target.value)} placeholder="Ticket subject (optional)" className="flex-1" />
              <Button size="sm" variant="outline" onClick={handleEscalate}>Escalate to Human</Button>
            </div>
            {supportRes && (
              <div className="text-xs bg-gray-50 border rounded-lg p-3 whitespace-pre-wrap">{supportRes.answer}</div>
            )}
          </div>
        </div>
      )}

      {tab === "memory" && (
        <div className="space-y-4">
          <div className="bg-white border rounded-xl p-5 space-y-3">
            <h2 className="font-semibold">Personal AI Memory Controls</h2>
            <p className="text-xs text-gray-500">Save preferences like language or business niche. Toggle or delete any entry anytime. Never save passwords, OTPs, or payment details.</p>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <Input value={memForm.key} onChange={(e) => setMemForm((p) => ({ ...p, key: e.target.value }))} placeholder="Key (e.g. preferred_language)" />
              <Input value={memForm.value} onChange={(e) => setMemForm((p) => ({ ...p, value: e.target.value }))} placeholder="Value (e.g. Roman Urdu)" />
              <Button onClick={handleSaveMemory}>Save Memory</Button>
            </div>
          </div>
          <div className="bg-white border rounded-xl divide-y">
            {memories.map((m) => (
              <div key={m._id} className="p-3 flex items-center justify-between gap-3 text-sm">
                <div>
                  <span className="font-medium">{m.key}:</span> <span className="text-gray-600">{m.value}</span>
                </div>
                <div className="flex items-center gap-2">
                  <Button size="sm" variant="outline" onClick={async () => { await base44.aiOS.request(`/memory/${m._id}`, "PATCH", { enabled: !m.enabled }); setMemories(await base44.aiOS.request("/memory")); }}>
                    {m.enabled ? "Disable" : "Enable"}
                  </Button>
                  <Button size="sm" variant="ghost" onClick={async () => { await base44.aiOS.request(`/memory/${m._id}`, "DELETE"); setMemories(await base44.aiOS.request("/memory")); }}>
                    <Trash2 className="w-4 h-4 text-red-500" />
                  </Button>
                </div>
              </div>
            ))}
            {!memories.length && <p className="p-4 text-sm text-gray-400">No saved memories yet.</p>}
          </div>
        </div>
      )}
    </div>
  );
}
