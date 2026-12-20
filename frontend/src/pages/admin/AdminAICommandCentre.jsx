import React, { useState, useEffect } from "react";
import { base44 } from "@/api/base44Client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useToast } from "@/components/ui/use-toast";
import SafeAIMarkdown from "@/components/SafeAIMarkdown";
import {
  Bot, ShieldAlert, BarChart3, Activity, Settings, FileCheck,
  Download, CheckCircle2, XCircle, Send, Loader2, RefreshCw, Database, Wallet, Megaphone, Trash2,
} from "lucide-react";

const REPORT_TYPES = [
  "daily", "weekly", "monthly", "sellers", "buyers", "revenue",
  "commission", "payments", "withdrawals", "disputes", "listings",
  "marketing", "reviews", "security", "ai_usage",
];

export default function AdminAICommandCentre() {
  const { toast } = useToast();
  const [tab, setTab] = useState("overview");
  const [overview, setOverview] = useState(null);
  const [health, setHealth] = useState(null);
  const [configState, setConfigState] = useState(null);
  const [approvals, setApprovals] = useState([]);
  const [audit, setAudit] = useState([]);
  const [auditVerify, setAuditVerify] = useState(null);
  const [errors, setErrors] = useState([]);
  const [risks, setRisks] = useState([]);
  const [reportType, setReportType] = useState("daily");
  const [report, setReport] = useState(null);
  const [usage, setUsage] = useState(null);
  const [websites, setWebsites] = useState([]);
  const [assets, setAssets] = useState([]);
  const [chatInput, setChatInput] = useState("");
  const [chatLog, setChatLog] = useState([]);
  const [convId, setConvId] = useState(null);
  const [busy, setBusy] = useState(false);
  const [paymentReadiness, setPaymentReadiness] = useState(null);
  const [adAccounts, setAdAccounts] = useState([]);
  const [adForm, setAdForm] = useState({ platform: "meta", label: "", account_id: "", notes: "" });

  useEffect(() => {
    loadAll();
  }, []);

  const loadAll = async () => {
    try {
      const [ov, hl, cfg, app, au, er, rk, us, ws, as, pr, ads] = await Promise.all([
        base44.aiOS.request("/admin/overview").catch(() => null),
        base44.aiOS.request("/admin/health").catch(() => null),
        base44.aiOS.request("/admin/config").catch(() => null),
        base44.aiOS.request("/admin/approvals").catch(() => []),
        base44.aiOS.request("/admin/audit").catch(() => []),
        base44.aiOS.request("/admin/errors").catch(() => []),
        base44.aiOS.request("/admin/tools/admin_security_risks", "POST", {}).catch(() => ({ data: { cases: [] } })),
        base44.aiOS.request("/admin/usage").catch(() => null),
        base44.aiOS.request("/admin/websites").catch(() => []),
        base44.aiOS.request("/admin/assets").catch(() => []),
        base44.aiOS.request("/payment-readiness").catch(() => null),
        base44.aiOS.request("/ad-accounts?all=true").catch(() => []),
      ]);
      setOverview(ov);
      setHealth(hl);
      setConfigState(cfg);
      setApprovals(app || []);
      setAudit(au || []);
      setErrors(er || []);
      setRisks(rk?.data?.cases || []);
      setUsage(us);
      setWebsites(ws || []);
      setAssets(as || []);
      setPaymentReadiness(pr);
      setAdAccounts(ads || []);
    } catch (err) {
      toast({ title: "Command centre load error", description: err.message, variant: "destructive" });
    }
  };

  const askAdminAI = async (e) => {
    e?.preventDefault();
    if (!chatInput.trim() || busy) return;
    const text = chatInput.trim();
    setChatInput("");
    setBusy(true);
    try {
      const res = await base44.aiOS.request("/chat", "POST", {
        conversation_id: convId,
        mode: "owner_admin",
        content: text,
      });
      setConvId(res.conversation._id);
      setChatLog((p) => [...p, res.user_message, res.assistant_message]);
    } catch (err) {
      toast({ title: "Admin AI error", description: err.message, variant: "destructive" });
    } finally {
      setBusy(false);
    }
  };

  const handleReview = async (id, decision) => {
    try {
      await base44.aiOS.request(`/admin/approvals/${id}/review`, "POST", { decision, execute_now: true });
      toast({ title: `Proposal ${decision}` });
      setApprovals(await base44.aiOS.request("/admin/approvals"));
      setAudit(await base44.aiOS.request("/admin/audit"));
    } catch (err) {
      toast({ title: "Review failed", description: err.message, variant: "destructive" });
    }
  };

  const handleVerifyAudit = async () => {
    try {
      const res = await base44.aiOS.request("/admin/audit/verify");
      setAuditVerify(res);
      toast({ title: res.valid ? "Audit chain intact" : "Audit chain warning", description: `Checked ${res.checked} entries` });
    } catch (err) {
      toast({ title: "Verify failed", description: err.message, variant: "destructive" });
    }
  };

  const handleSaveConfig = async () => {
    if (!configState?.config) return;
    try {
      const updated = await base44.aiOS.request("/admin/config", "PUT", configState.config);
      setConfigState(updated);
      toast({ title: "AI OS settings saved (keys remain strictly in server env)" });
    } catch (err) {
      toast({ title: "Save failed", description: err.message, variant: "destructive" });
    }
  };

  const handleLoadReport = async (type) => {
    setReportType(type);
    try {
      setReport(await base44.aiOS.request(`/admin/reports/${type}`));
    } catch (err) {
      toast({ title: "Report failed", description: err.message, variant: "destructive" });
    }
  };

  const handleSaveAdAccount = async (e) => {
    e?.preventDefault();
    if (!adForm.label.trim() || !adForm.account_id.trim()) return;
    try {
      await base44.aiOS.request("/ad-accounts", "POST", { ...adForm, currency: "USD" });
      setAdForm({ platform: "meta", label: "", account_id: "", notes: "" });
      setAdAccounts(await base44.aiOS.request("/ad-accounts?all=true"));
      toast({ title: "Owner ad account saved (metadata only)" });
    } catch (err) {
      toast({ title: "Save failed", description: err.message, variant: "destructive" });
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

  const tabs = [
    { id: "overview", label: "Overview & Chat", icon: Bot },
    { id: "approvals", label: `Approvals (${approvals.filter((a) => a.status === "pending").length})`, icon: FileCheck },
    { id: "security", label: `Security (${risks.length})`, icon: ShieldAlert },
    { id: "reports", label: "BI Reports", icon: BarChart3 },
    { id: "health", label: `Health & Errors (${errors.length})`, icon: Activity },
    { id: "providers", label: "Models & Quotas", icon: Settings },
    { id: "payments", label: "Payments & Ads", icon: Wallet },
    { id: "audit", label: "Audit Log", icon: Database },
    { id: "exports", label: "Websites, Assets & ZIPs", icon: Download },
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold flex items-center gap-2">
            <Bot className="w-6 h-6 text-primary" /> Owner AI Command Centre
          </h1>
          <p className="text-sm text-gray-500">Live platform monitoring, permission-gated AI tools, reports, security review, and clean ZIP exports.</p>
        </div>
        <Button size="sm" variant="outline" onClick={loadAll}><RefreshCw className="w-4 h-4 mr-1" /> Refresh</Button>
      </div>

      <div className="flex flex-wrap gap-1.5 border-b pb-2">
        {tabs.map((t) => (
          <button
            key={t.id}
            onClick={() => setTab(t.id)}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-medium ${
              tab === t.id ? "bg-gray-900 text-white" : "text-gray-600 hover:bg-gray-100"
            }`}
          >
            <t.icon className="w-4 h-4" /> {t.label}
          </button>
        ))}
      </div>

      {tab === "overview" && (
        <div className="space-y-5">
          {overview && (
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
              {Object.entries(overview).map(([k, v]) => (
                <div key={k} className="bg-white border rounded-xl p-3">
                  <div className="text-xs text-gray-500 capitalize">{k.replace(/_/g, " ")}</div>
                  <div className="text-xl font-bold mt-1">{String(v)}</div>
                </div>
              ))}
            </div>
          )}

          <div className="bg-white border rounded-xl p-4 space-y-3">
            <div className="font-semibold flex items-center justify-between">
              <span>Owner Admin AI Assistant (English / Urdu / Roman Urdu)</span>
              <div className="flex flex-wrap gap-1">
                {["Check my entire marketplace", "Pending withdrawals", "Find payment failures", "System health"].map((q) => (
                  <button key={q} onClick={() => setChatInput(q)} className="text-xs px-2 py-1 border rounded hover:bg-gray-50">{q}</button>
                ))}
              </div>
            </div>
            <div className="border rounded-lg p-3 h-72 overflow-y-auto space-y-2 bg-gray-50">
              {chatLog.map((m, i) => (
                <div key={i} className={`text-sm p-2.5 rounded-lg ${m.role === "user" ? "bg-gray-900 text-white ml-12" : "bg-white border mr-12"}`}>
                  <SafeAIMarkdown content={m.content} invert={m.role === "user"} />
                </div>
              ))}
              {!chatLog.length && <p className="text-xs text-gray-400 text-center py-12">Ask Owner AI to inspect live platform records.</p>}
              {busy && <Loader2 className="w-4 h-4 animate-spin text-primary" />}
            </div>
            <form onSubmit={askAdminAI} className="flex gap-2">
              <Input value={chatInput} onChange={(e) => setChatInput(e.target.value)} placeholder="Ask about orders, sellers, payouts, disputes, security, errors..." />
              <Button type="submit" disabled={busy || !chatInput.trim()}><Send className="w-4 h-4" /></Button>
            </form>
          </div>
        </div>
      )}

      {tab === "approvals" && (
        <div className="space-y-3">
          <p className="text-xs text-gray-500">Sensitive actions (money, refunds, payouts, suspensions, config/code repairs) always wait for explicit Owner confirmation.</p>
          {approvals.map((a) => (
            <div key={a._id} className="bg-white border rounded-xl p-4 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <div className="font-semibold">{a.title}</div>
                <span className="text-xs px-2 py-0.5 rounded bg-gray-100">{a.action_type} · {a.status}</span>
              </div>
              <p className="text-sm text-gray-600">{a.summary}</p>
              {a.status === "pending" && (
                <div className="flex gap-2">
                  <Button size="sm" onClick={() => handleReview(a._id, "approved")}><CheckCircle2 className="w-4 h-4 mr-1" /> Approve</Button>
                  <Button size="sm" variant="outline" onClick={() => handleReview(a._id, "rejected")}><XCircle className="w-4 h-4 mr-1" /> Reject</Button>
                </div>
              )}
              {a.execution_result && <pre className="text-xs bg-gray-50 p-2 rounded overflow-x-auto">{JSON.stringify(a.execution_result, null, 2)}</pre>}
            </div>
          ))}
          {!approvals.length && <div className="bg-white border rounded-xl p-8 text-center text-sm text-gray-400">No approval requests queued.</div>}
        </div>
      )}

      {tab === "security" && (
        <div className="space-y-3">
          <p className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-lg p-3">
            Automated scam/circumvention alerts are allegations requiring human review. No user is ever banned automatically by AI.
          </p>
          {risks.map((r) => (
            <div key={r.id} className="bg-white border rounded-xl p-4 space-y-1">
              <div className="flex justify-between items-center">
                <span className="font-semibold text-sm">{r.summary}</span>
                <span className={`text-xs px-2 py-0.5 rounded ${r.severity === "high" ? "bg-red-100 text-red-700" : "bg-amber-100 text-amber-700"}`}>{r.severity} · {r.status}</span>
              </div>
              <div className="text-xs text-gray-500">User: {r.user_id} · Conversation: {r.conversation_id}</div>
              {r.evidence?.length > 0 && <pre className="text-xs bg-gray-50 p-2 rounded">{r.evidence.join("\n")}</pre>}
            </div>
          ))}
          {!risks.length && <div className="bg-white border rounded-xl p-8 text-center text-sm text-gray-400">No open security alerts.</div>}
        </div>
      )}

      {tab === "reports" && (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-2">
            {REPORT_TYPES.map((rt) => (
              <Button key={rt} size="sm" variant={reportType === rt ? "default" : "outline"} onClick={() => handleLoadReport(rt)}>
                {rt.replace(/_/g, " ")}
              </Button>
            ))}
          </div>
          {report && (
            <div className="bg-white border rounded-xl p-4 space-y-3">
              <div className="flex justify-between items-center">
                <div>
                  <h3 className="font-semibold capitalize">{report.type} Report</h3>
                  <div className="text-xs text-gray-500">Generated: {report.generated_at}</div>
                </div>
                <Button size="sm" variant="outline" onClick={() => base44.aiOS.download(`/admin/reports/${report.type}?format=csv`, `freelancehub-${report.type}-report.csv`)}>
                  <Download className="w-4 h-4 mr-1" /> Export CSV
                </Button>
              </div>
              <pre className="text-xs bg-gray-50 p-3 rounded overflow-x-auto">{JSON.stringify(report.summary, null, 2)}</pre>
              <div className="max-h-72 overflow-auto text-xs">
                <pre>{JSON.stringify(report.rows?.slice(0, 50), null, 2)}</pre>
              </div>
            </div>
          )}
        </div>
      )}

      {tab === "health" && (
        <div className="space-y-4">
          {health && (
            <div className="bg-white border rounded-xl p-4 grid grid-cols-2 sm:grid-cols-4 gap-3 text-sm">
              <div><div className="text-xs text-gray-500">Database</div><div className="font-semibold capitalize">{health.database_state}</div></div>
              <div><div className="text-xs text-gray-500">Unresolved Errors</div><div className="font-semibold">{health.unresolved_errors}</div></div>
              <div><div className="text-xs text-gray-500">Failed Emails</div><div className="font-semibold">{health.failed_emails}</div></div>
              <div><div className="text-xs text-gray-500">AI Requests Today</div><div className="font-semibold">{health.ai_requests_today}</div></div>
            </div>
          )}
          <div className="bg-white border rounded-xl divide-y">
            {errors.map((e) => (
              <div key={e._id} className="p-3 flex items-center justify-between gap-3 text-xs">
                <div>
                  <div className="font-semibold">{e.source} · {e.status_code} · {e.path}</div>
                  <div className="text-gray-600">{e.message}</div>
                </div>
                <Button size="sm" variant="outline" onClick={async () => { await base44.aiOS.request(`/admin/errors/${e._id}/resolve`, "POST"); setErrors(await base44.aiOS.request("/admin/errors")); }}>
                  Resolve
                </Button>
              </div>
            ))}
            {!errors.length && <p className="p-6 text-center text-sm text-gray-400">No unresolved error events.</p>}
          </div>
        </div>
      )}

      {tab === "providers" && configState && (
        <div className="space-y-4">
          <div className="bg-white border rounded-xl p-4 space-y-2 text-sm">
            <h3 className="font-semibold">Server Provider Status (API Keys live strictly in server environment secrets — never in UI)</h3>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              {Object.entries(configState.providers || {}).map(([k, p]) => (
                <div key={k} className="border rounded-lg p-3">
                  <div className="font-medium flex justify-between">
                    <span>{p.name}</span>
                    <span className={`text-xs px-1.5 py-0.5 rounded ${p.configured ? "bg-emerald-100 text-emerald-700" : "bg-gray-100 text-gray-600"}`}>
                      {p.configured ? "Configured" : "Not Set"}
                    </span>
                  </div>
                  <div className="text-[11px] text-gray-500 mt-1">Env: {(p.required_env || []).join(", ")}</div>
                </div>
              ))}
            </div>
          </div>

          <div className="bg-white border rounded-xl p-4 grid grid-cols-1 sm:grid-cols-3 gap-3 text-sm">
            <div>
              <label className="text-xs text-gray-500">Active Text Provider</label>
              <select className="w-full border rounded-md p-2 mt-1" value={configState.config.active_text_provider} onChange={(e) => setConfigState({ ...configState, config: { ...configState.config, active_text_provider: e.target.value } })}>
                <option value="gemini">Google Gemini</option>
                <option value="openai">OpenAI</option>
                <option value="anthropic">Anthropic Claude</option>
                <option value="ollama">Local Ollama</option>
              </select>
            </div>
            <div>
              <label className="text-xs text-gray-500">Pricing Mode</label>
              <select className="w-full border rounded-md p-2 mt-1" value={configState.config.pricing_mode} onChange={(e) => setConfigState({ ...configState, config: { ...configState.config, pricing_mode: e.target.value } })}>
                <option value="free">Free</option>
                <option value="paid">Paid Credits</option>
              </select>
            </div>
            <div>
              <label className="text-xs text-gray-500">Daily Text Quota</label>
              <Input type="number" className="mt-1" value={configState.config.daily_text_quota} onChange={(e) => setConfigState({ ...configState, config: { ...configState.config, daily_text_quota: Number(e.target.value) } })} />
            </div>
            <div>
              <label className="text-xs text-gray-500">Daily Image Quota</label>
              <Input type="number" className="mt-1" value={configState.config.daily_image_quota} onChange={(e) => setConfigState({ ...configState, config: { ...configState.config, daily_image_quota: Number(e.target.value) } })} />
            </div>
            <div>
              <label className="text-xs text-gray-500">Daily Video Quota</label>
              <Input type="number" className="mt-1" value={configState.config.daily_video_quota} onChange={(e) => setConfigState({ ...configState, config: { ...configState.config, daily_video_quota: Number(e.target.value) } })} />
            </div>
            <div className="flex items-end">
              <Button onClick={handleSaveConfig} className="w-full">Save Configuration</Button>
            </div>
          </div>

          {usage && (
            <div className="bg-white border rounded-xl p-4">
              <h3 className="font-semibold text-sm mb-2">Usage Summary</h3>
              <pre className="text-xs bg-gray-50 p-2 rounded overflow-x-auto">{JSON.stringify(usage.by_provider, null, 2)}</pre>
            </div>
          )}
        </div>
      )}

      {tab === "payments" && (
        <div className="space-y-4">
          {paymentReadiness && (
            <div className="bg-white border rounded-xl p-5 space-y-4">
              <div>
                <h3 className="font-semibold">Payment, PayPal & Pakistani Withdrawal Readiness</h3>
                <p className="text-xs text-gray-500">
                  Customers pay in <b>{paymentReadiness.customer_currency}</b>. Gateway keys live strictly in server environment variables — never entered in UI.
                </p>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-sm">
                <div className="border rounded-lg p-3 space-y-1">
                  <div className="font-medium flex justify-between">
                    <span>PayPal Checkout (USD)</span>
                    <span className={`text-xs px-1.5 py-0.5 rounded ${paymentReadiness.paypal_checkout?.enabled ? "bg-emerald-100 text-emerald-700" : "bg-amber-100 text-amber-800"}`}>
                      {paymentReadiness.paypal_checkout?.enabled ? `Enabled (${paymentReadiness.paypal_checkout.environment})` : "Ready for Env Keys"}
                    </span>
                  </div>
                  <div className="text-[11px] text-gray-500">Webhook: {paymentReadiness.paypal_checkout?.webhook_configured ? "Set" : "Not Set"}</div>
                  <div className="text-[11px] text-gray-500">Env: {(paymentReadiness.paypal_checkout?.required_env || []).join(", ")}</div>
                </div>
                <div className="border rounded-lg p-3 space-y-1">
                  <div className="font-medium flex justify-between">
                    <span>Stripe Checkout (USD)</span>
                    <span className={`text-xs px-1.5 py-0.5 rounded ${paymentReadiness.stripe_checkout?.enabled ? "bg-emerald-100 text-emerald-700" : "bg-amber-100 text-amber-800"}`}>
                      {paymentReadiness.stripe_checkout?.enabled ? "Enabled" : "Ready for Env Keys"}
                    </span>
                  </div>
                  <div className="text-[11px] text-gray-500">Webhook: {paymentReadiness.stripe_checkout?.webhook_configured ? "Set" : "Not Set"}</div>
                  <div className="text-[11px] text-gray-500">Env: {(paymentReadiness.stripe_checkout?.required_env || []).join(", ")}</div>
                </div>
                <div className="border rounded-lg p-3 space-y-1">
                  <div className="font-medium flex justify-between">
                    <span>Marketing Live API</span>
                    <span className={`text-xs px-1.5 py-0.5 rounded ${paymentReadiness.marketing_live_api?.enabled ? "bg-emerald-100 text-emerald-700" : "bg-gray-100 text-gray-600"}`}>
                      {paymentReadiness.marketing_live_api?.enabled ? "Enabled" : "Optional"}
                    </span>
                  </div>
                  <div className="text-[11px] text-gray-500">Meta token: {paymentReadiness.marketing_live_api?.meta_token_present ? "Set" : "Not Set"} · TikTok: {paymentReadiness.marketing_live_api?.tiktok_token_present ? "Set" : "Not Set"}</div>
                </div>
              </div>
              <div className="bg-emerald-50 border border-emerald-200 rounded-lg p-3 text-xs text-emerald-900 space-y-1">
                <div className="font-semibold">Supported Pakistani Seller Withdrawal Methods</div>
                <div>{(paymentReadiness.pakistan_withdrawal_methods || []).map((m) => m.replace(/_/g, " ").toUpperCase()).join(" · ")}</div>
                <div className="text-emerald-800">{paymentReadiness.pci_card_rule}</div>
              </div>
            </div>
          )}

          <div className="bg-white border rounded-xl p-5 space-y-3">
            <h3 className="font-semibold flex items-center gap-2">
              <Megaphone className="w-4 h-4 text-primary" /> Owner & Seller Ad Accounts ({adAccounts.length})
            </h3>
            <p className="text-xs text-gray-500">Add your own Meta, TikTok, or Google Ads public Account ID (metadata only — never paste access tokens or secrets).</p>
            <form onSubmit={handleSaveAdAccount} className="grid grid-cols-1 sm:grid-cols-4 gap-2">
              <select
                className="border rounded-md px-3 py-2 text-sm bg-white"
                value={adForm.platform}
                onChange={(e) => setAdForm((p) => ({ ...p, platform: e.target.value }))}
              >
                <option value="meta">Meta Ads</option>
                <option value="tiktok">TikTok Ads</option>
                <option value="google">Google Ads</option>
              </select>
              <Input value={adForm.label} onChange={(e) => setAdForm((p) => ({ ...p, label: e.target.value }))} placeholder="Label (e.g. Owner Marketing)" />
              <Input value={adForm.account_id} onChange={(e) => setAdForm((p) => ({ ...p, account_id: e.target.value }))} placeholder="Public Ad Account ID" />
              <Button type="submit" disabled={!adForm.label.trim() || !adForm.account_id.trim()}>Save Owner Ad Account</Button>
            </form>
            <div className="divide-y border rounded-lg">
              {adAccounts.map((a) => (
                <div key={a._id} className="p-3 flex items-center justify-between text-xs">
                  <div>
                    <span className="font-semibold capitalize">{a.owner_type} · {a.platform}</span> · {a.label} <span className="font-mono text-gray-500">({a.account_id})</span> · {a.currency}
                  </div>
                  <Button size="sm" variant="ghost" onClick={() => handleDeleteAdAccount(a._id)}>
                    <Trash2 className="w-3.5 h-3.5 text-red-500" />
                  </Button>
                </div>
              ))}
              {!adAccounts.length && <p className="p-4 text-xs text-gray-400">No ad accounts saved yet.</p>}
            </div>
          </div>
        </div>
      )}

      {tab === "audit" && (
        <div className="space-y-3">
          <div className="flex items-center gap-3">
            <Button size="sm" onClick={handleVerifyAudit}>Verify Hash Chain</Button>
            {auditVerify && (
              <span className={`text-sm font-medium ${auditVerify.valid ? "text-emerald-700" : "text-red-700"}`}>
                {auditVerify.valid ? `Valid (${auditVerify.checked} immutable records)` : `Chain broken at seq ${auditVerify.brokenAtSeq}`}
              </span>
            )}
          </div>
          <div className="bg-white border rounded-xl divide-y max-h-[520px] overflow-auto">
            {audit.map((a) => (
              <div key={a._id} className="p-3 text-xs flex justify-between gap-4">
                <div>
                  <span className="font-mono text-gray-400 mr-2">#{a.seq}</span>
                  <span className="font-semibold">{a.action}</span> · {a.module} · {a.summary}
                </div>
                <div className="text-gray-400 whitespace-nowrap">{a.actor_role}</div>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === "exports" && (
        <div className="space-y-4">
          <div className="bg-white border rounded-xl p-5 space-y-3">
            <h3 className="font-semibold">Download Clean Source ZIP Packages (Owner Only — Zero Secrets / node_modules)</h3>
            <div className="flex flex-wrap gap-3">
              <Button onClick={() => base44.aiOS.download("/admin/exports/ai-zip", "freelancehub-ai-module.zip").catch((e) => toast({ title: "Download failed", description: e.message, variant: "destructive" }))}>
                <Download className="w-4 h-4 mr-1" /> Download AI Module ZIP
              </Button>
              <Button variant="outline" onClick={() => base44.aiOS.download("/admin/exports/platform-zip", "freelancehub-complete.zip").catch((e) => toast({ title: "Download failed", description: e.message, variant: "destructive" }))}>
                <Download className="w-4 h-4 mr-1" /> Download Complete Platform ZIP
              </Button>
            </div>
          </div>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="bg-white border rounded-xl p-4">
              <h3 className="font-semibold text-sm mb-2">Seller Website Projects ({websites.length})</h3>
              <div className="space-y-1 text-xs">
                {websites.map((w) => (
                  <div key={w._id} className="flex justify-between py-1 border-b">
                    <span>{w.title} (/sites/{w.slug})</span>
                    <span className="text-gray-500">{w.status} · {w.analytics?.views || 0} views</span>
                  </div>
                ))}
                {!websites.length && <p className="text-gray-400">No websites yet.</p>}
              </div>
            </div>
            <div className="bg-white border rounded-xl p-4">
              <h3 className="font-semibold text-sm mb-2">AI Generated Assets ({assets.length})</h3>
              <div className="space-y-1 text-xs">
                {assets.map((a) => (
                  <div key={a._id} className="flex justify-between py-1 border-b">
                    <span className="truncate max-w-[260px]">{a.kind}: {a.prompt}</span>
                    <span className="text-gray-500">{a.status}</span>
                  </div>
                ))}
                {!assets.length && <p className="text-gray-400">No assets yet.</p>}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
