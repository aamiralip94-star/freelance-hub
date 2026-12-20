import React, { useState, useEffect, useRef } from "react";
import { Link, useLocation } from "react-router-dom";
import { useAuth } from "@/lib/AuthContext";
import { base44 } from "@/api/base44Client";
import { ADMIN_PATH } from "@/config/routes";
import SafeAIMarkdown from "@/components/SafeAIMarkdown";
import {
  Bot, X, Send, Sparkles, Mic, MicOff, Paperclip, Maximize2, Minimize2,
  Loader2, Plus, Globe, Shield, LayoutGrid, PlusCircle, LogIn,
} from "lucide-react";

function getQuickPrompts(user, isAuthenticated) {
  if (!isAuthenticated || !user) {
    return [
      "Complete launch kit for React websites",
      "Best logo designer gigs dikhao",
      "Logo design image prompt & color concept",
      "Short promo video script & storyboard",
    ];
  }
  if (user.role === "admin") {
    return [
      "Check my entire marketplace",
      "Pending withdrawals",
      "Find payment failures",
      "System health & errors",
    ];
  }
  if (user.is_seller || user.role === "seller") {
    return [
      "My seller analytics and balance",
      "Create a gig listing draft for video editing",
      "Logo thumbnail image concept",
      "Promo reel video storyboard",
    ];
  }
  return [
    "Show my recent orders and wallet balance",
    "Best website developer gigs dikhao",
    "Logo design image concept",
    "How do escrow and refunds work?",
  ];
}

export default function FloatingAIWidget() {
  const { user, isAuthenticated } = useAuth();
  const location = useLocation();
  const [open, setOpen] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [status, setStatus] = useState(null);
  const [messages, setMessages] = useState([]);
  const [convId, setConvId] = useState(null);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [listening, setListening] = useState(false);
  const [attachments, setAttachments] = useState([]);
  const [errorMsg, setErrorMsg] = useState("");
  const endRef = useRef(null);
  const fileRef = useRef(null);
  const recogRef = useRef(null);

  const isOnFullHub = location.pathname === "/assistant";

  useEffect(() => {
    if (!open) return;
    fetch("/api/ai-os/status")
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data) setStatus(data);
      })
      .catch(() => {});
  }, [open]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length, sending, open]);

  useEffect(() => {
    // Reset thread cleanly when auth identity changes
    setConvId(null);
    setMessages([]);
    setAttachments([]);
    setErrorMsg("");
  }, [user?._id, user?.id, isAuthenticated]);

  if (isOnFullHub) return null;

  const roleLabel = !isAuthenticated
    ? "Guest"
    : user?.role === "admin"
      ? "Owner Admin"
      : user?.is_seller || user?.role === "seller"
        ? "Seller"
        : "Buyer";

  const chatMode = !isAuthenticated
    ? "guest"
    : user?.role === "admin"
      ? "owner_admin"
      : user?.is_seller || user?.role === "seller"
        ? "seller"
        : "master";

  const quickPrompts = getQuickPrompts(user, isAuthenticated);

  const handleNewChat = () => {
    setConvId(null);
    setMessages([]);
    setAttachments([]);
    setErrorMsg("");
  };

  const handleUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = "";
    if (!isAuthenticated) {
      setErrorMsg("Please sign in to upload files to AI chat.");
      return;
    }
    setErrorMsg("");
    try {
      const res = await base44.integrations.Core.UploadFile({ file });
      const kind = file.type.startsWith("image/")
        ? "image"
        : file.type === "application/pdf"
          ? "pdf"
          : file.type.startsWith("audio/")
            ? "audio"
            : "document";
      setAttachments((p) => [
        ...p,
        { kind, name: file.name, file_url: res.file_url, mime_type: file.type, size_bytes: file.size },
      ]);
    } catch (err) {
      setErrorMsg(err.message || "File upload failed.");
    }
  };

  const toggleVoice = () => {
    const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRec) {
      setErrorMsg("Voice input requires Chrome or Edge.");
      return;
    }
    if (listening) {
      recogRef.current?.stop();
      setListening(false);
      return;
    }
    setErrorMsg("");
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

  const sendMessage = async (textToSend) => {
    const text = String(textToSend ?? input).trim();
    if (!text || sending) return;
    setInput("");
    setErrorMsg("");
    const sentAttachments = [...attachments];
    setAttachments([]);

    const optimisticUserMsg = {
      role: "user",
      content: text,
      attachments: sentAttachments,
    };
    setMessages((p) => [...p, optimisticUserMsg]);
    setSending(true);

    try {
      if (!isAuthenticated) {
        const res = await fetch("/api/ai-os/guest-chat", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ content: text }),
        });
        const rawText = await res.text();
        let data = {};
        try { data = JSON.parse(rawText); } catch { data = {}; }
        if (!res.ok || !data?.assistant_message?.content) {
          throw new Error(
            data?.message ||
              (res.status === 429
                ? "Too many messages. Please wait a few seconds and retry."
                : res.status >= 500 || res.status === 404
                  ? "Server is refreshing. Please tap Send again in a moment."
                  : `AI request error (${res.status}). Please try again.`)
          );
        }
        setMessages((p) => [...p, data.assistant_message]);
      } else {
        const endpoint = convId ? `/conversations/${convId}/messages` : "/chat";
        const res = await base44.aiOS.request(endpoint, "POST", {
          content: text,
          mode: chatMode,
          attachments: sentAttachments,
        });
        if (res.conversation?._id) setConvId(res.conversation._id);
        setMessages((p) => [...p, res.assistant_message]);
      }
    } catch (err) {
      setErrorMsg(err.message || "Unable to reach FreelanceHub AI right now.");
      setMessages((p) => [
        ...p,
        {
          role: "assistant",
          content: `Could not complete that request: ${err.message || "temporary error"}. Please try again.`,
          provider: "error",
        },
      ]);
    } finally {
      setSending(false);
    }
  };

  const handleSubmit = (e) => {
    e?.preventDefault();
    sendMessage();
  };

  const activeProviderBadge = !isAuthenticated
    ? "Built-in AI Ready"
    : status?.external_text_ready && status?.external_text_health === "ready"
      ? `${status.active_text_provider} + Built-in AI`
      : status?.external_text_health === "invalid_key"
        ? "Built-in AI Active (Instant)"
        : "Built-in AI Active";

  return (
    <div className="fixed bottom-4 right-4 z-[70] flex flex-col items-end">
      {open && (
        <div
          className={`mb-3 bg-white border border-gray-200 rounded-2xl shadow-2xl flex flex-col overflow-hidden transition-all duration-200 ${
            expanded
              ? "w-[min(94vw,680px)] h-[min(86vh,720px)]"
              : "w-[min(94vw,400px)] h-[min(78vh,560px)]"
          }`}
          role="dialog"
          aria-label="FreelanceHub AI Assistant"
        >
          {/* Header */}
          <div className="px-4 py-3 bg-gray-900 text-white flex items-center justify-between gap-2 shrink-0">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-xl bg-primary flex items-center justify-center shrink-0">
                <Bot className="w-4 h-4 text-white" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <span className="font-semibold text-sm truncate">FreelanceHub AI</span>
                  <span className="text-[10px] px-1.5 py-0.5 rounded bg-white/15 text-white/90 shrink-0">
                    {roleLabel}
                  </span>
                </div>
                <div className="text-[11px] text-emerald-300 truncate">{activeProviderBadge}</div>
              </div>
            </div>
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={handleNewChat}
                className="p-1.5 rounded-lg hover:bg-white/10 text-gray-200"
                title="New chat"
                aria-label="New chat"
              >
                <Plus className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setExpanded((v) => !v)}
                className="p-1.5 rounded-lg hover:bg-white/10 text-gray-200 hidden sm:inline-flex"
                title={expanded ? "Compact view" : "Expand view"}
                aria-label={expanded ? "Compact view" : "Expand view"}
              >
                {expanded ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
              </button>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="p-1.5 rounded-lg hover:bg-white/10 text-gray-200"
                title="Close"
                aria-label="Close AI assistant"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Quick Shortcuts */}
          <div className="px-3 py-2 bg-gray-50 border-b flex items-center gap-1.5 overflow-x-auto text-xs shrink-0">
            {isAuthenticated ? (
              <>
                <Link
                  to="/assistant"
                  onClick={() => setOpen(false)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white border border-gray-200 hover:bg-gray-100 text-gray-700 whitespace-nowrap"
                >
                  <LayoutGrid className="w-3 h-3" /> Full AI Hub
                </Link>
                {(user?.is_seller || user?.role === "seller" || user?.role === "admin") && (
                  <>
                    <Link
                      to="/seller/gigs/new"
                      onClick={() => setOpen(false)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white border border-gray-200 hover:bg-gray-100 text-gray-700 whitespace-nowrap"
                    >
                      <PlusCircle className="w-3 h-3" /> AI Gig
                    </Link>
                    <Link
                      to="/seller/website"
                      onClick={() => setOpen(false)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white border border-gray-200 hover:bg-gray-100 text-gray-700 whitespace-nowrap"
                    >
                      <Globe className="w-3 h-3" /> Site Studio
                    </Link>
                  </>
                )}
                {user?.role === "admin" && (
                  <Link
                    to={`${ADMIN_PATH}/ai`}
                    onClick={() => setOpen(false)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-gray-900 text-white hover:bg-gray-800 whitespace-nowrap"
                  >
                    <Shield className="w-3 h-3" /> Admin AI
                  </Link>
                )}
              </>
            ) : (
              <div className="flex items-center justify-between w-full gap-2">
                <span className="text-gray-500 text-[11px] truncate">
                  Sign in for saved chats, orders, wallet & uploads.
                </span>
                <Link
                  to="/login"
                  onClick={() => setOpen(false)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-primary text-white hover:opacity-90 whitespace-nowrap shrink-0"
                >
                  <LogIn className="w-3 h-3" /> Sign In
                </Link>
              </div>
            )}
          </div>

          {/* Messages */}
          <div className="flex-1 overflow-y-auto p-3.5 space-y-3 bg-white">
            {!messages.length && (
              <div className="h-full flex flex-col items-center justify-center text-center px-2 space-y-3">
                <div className="w-10 h-10 rounded-2xl bg-primary/10 flex items-center justify-center">
                  <Sparkles className="w-5 h-5 text-primary" />
                </div>
                <div className="space-y-1">
                  <p className="font-semibold text-gray-900 text-sm">
                    Ask in English, Urdu, or Roman Urdu
                  </p>
                  <p className="text-xs text-gray-500 max-w-xs">
                    Live gig recommendations, seller comparison, gig drafts, image prompts, video scripts, and website plans.
                  </p>
                </div>
                <div className="flex flex-col w-full gap-1.5 max-w-xs">
                  {quickPrompts.map((p) => (
                    <button
                      key={p}
                      type="button"
                      onClick={() => sendMessage(p)}
                      className="text-left text-xs px-3 py-2 rounded-xl border border-gray-200 hover:border-primary/40 hover:bg-primary/5 text-gray-700 transition-colors"
                    >
                      {p}
                    </button>
                  ))}
                </div>
                <p className="text-[10px] text-gray-400">
                  Never share passwords, OTPs, or card numbers in chat.
                </p>
              </div>
            )}

            {messages.map((m, idx) => (
              <div key={m._id || idx} className={`flex ${m.role === "user" ? "justify-end" : "justify-start"}`}>
                <div
                  className={`max-w-[88%] rounded-2xl px-3.5 py-2.5 text-[13px] ${
                    m.role === "user"
                      ? "bg-primary text-white rounded-br-md"
                      : "bg-gray-100 text-gray-900 rounded-bl-md"
                  }`}
                >
                  <SafeAIMarkdown content={m.content} invert={m.role === "user"} />
                  {m.attachments?.length > 0 && (
                    <div className="mt-1.5 flex flex-wrap gap-1">
                      {m.attachments.map((a, i) => (
                        <span key={i} className="text-[10px] px-1.5 py-0.5 rounded bg-black/15">
                          {a.name}
                        </span>
                      ))}
                    </div>
                  )}
                  {m.role === "assistant" && m.provider && m.provider !== "none" && m.provider !== "error" && (
                    <div className="mt-1.5 text-[10px] text-gray-500">
                      {m.provider}
                      {m.model ? ` · ${m.model}` : ""}
                    </div>
                  )}
                </div>
              </div>
            ))}

            {sending && (
              <div className="flex items-center gap-2 text-xs text-gray-500 pl-1">
                <Loader2 className="w-3.5 h-3.5 animate-spin text-primary" /> Checking live platform data...
              </div>
            )}
            <div ref={endRef} />
          </div>

          {/* Pending attachments & error */}
          {attachments.length > 0 && (
            <div className="px-3 py-1.5 border-t bg-gray-50 flex flex-wrap gap-1.5 shrink-0">
              {attachments.map((a, i) => (
                <span key={i} className="text-[11px] bg-white border rounded px-2 py-0.5 flex items-center gap-1">
                  {a.name}
                  <button
                    type="button"
                    onClick={() => setAttachments((p) => p.filter((_, x) => x !== i))}
                    className="text-gray-400 hover:text-red-500"
                  >
                    ×
                  </button>
                </span>
              ))}
            </div>
          )}
          {errorMsg && (
            <div className="px-3 py-1 text-[11px] text-red-600 bg-red-50 border-t shrink-0">
              {errorMsg}
            </div>
          )}

          {/* Composer */}
          <form onSubmit={handleSubmit} className="p-2.5 border-t bg-white flex items-center gap-1.5 shrink-0">
            <input
              ref={fileRef}
              type="file"
              className="hidden"
              accept="image/*,.pdf,.txt,.doc,.docx,.csv"
              onChange={handleUpload}
            />
            {isAuthenticated && (
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                className="p-2 rounded-xl text-gray-500 hover:bg-gray-100 hover:text-gray-800 shrink-0"
                title="Attach file"
                aria-label="Attach file"
              >
                <Paperclip className="w-4 h-4" />
              </button>
            )}
            <button
              type="button"
              onClick={toggleVoice}
              className={`p-2 rounded-xl shrink-0 ${
                listening
                  ? "bg-red-100 text-red-600"
                  : "text-gray-500 hover:bg-gray-100 hover:text-gray-800"
              }`}
              title="Voice input"
              aria-label="Voice input"
            >
              {listening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
            </button>
            <input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask AI or describe what to build..."
              className="flex-1 min-w-0 px-3 py-2 text-sm bg-gray-50 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-primary/30 focus:bg-white"
              disabled={sending}
            />
            <button
              type="submit"
              disabled={sending || !input.trim()}
              className="p-2 rounded-xl bg-primary text-white disabled:opacity-40 hover:opacity-90 shrink-0"
              aria-label="Send message"
            >
              <Send className="w-4 h-4" />
            </button>
          </form>
        </div>
      )}

      {/* Global Launcher Button */}
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="group flex items-center gap-2 px-4 py-3 rounded-full bg-gray-900 hover:bg-primary text-white shadow-xl border border-white/10 transition-colors"
        aria-label={open ? "Close FreelanceHub AI" : "Open FreelanceHub AI"}
      >
        {open ? (
          <X className="w-5 h-5" />
        ) : (
          <>
            <Bot className="w-5 h-5 text-emerald-300 group-hover:text-white" />
            <span className="text-sm font-semibold">Ask AI</span>
          </>
        )}
      </button>
    </div>
  );
}
