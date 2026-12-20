import React, { useState, useEffect } from "react";
import { useParams, Link } from "react-router-dom";
import { base44 } from "@/api/base44Client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/components/ui/use-toast";
import { Globe, Plus, Sparkles, Undo2, Eye, Save, Trash2, Monitor, Smartphone, ExternalLink, Loader2 } from "lucide-react";

const THEMES = ["studio", "dark_purple", "minimal", "classic", "ocean", "emerald"];

function SafeSitePreview({ site, mobile = false }) {
  const palette = site?.palette || { primary: "#059669", background: "#ffffff", surface: "#f8fafc", text: "#0f172a" };
  const sections = site?.pages?.[0]?.sections || [];
  return (
    <div
      className={`border rounded-xl overflow-hidden shadow-sm mx-auto ${mobile ? "max-w-[390px]" : "w-full"}`}
      style={{ backgroundColor: palette.background, color: palette.text, fontFamily: site?.fonts?.body || "Inter, sans-serif" }}
    >
      {sections.map((sec) => (
        <div
          key={sec.id}
          className={`px-6 ${sec.type === "hero" ? "py-14 text-center" : "py-8 border-t border-black/5"}`}
          style={sec.type === "services" || sec.type === "faq" ? { backgroundColor: palette.surface } : undefined}
        >
          {sec.heading && (
            <h2 className={`${sec.type === "hero" ? "text-3xl sm:text-4xl font-bold" : "text-xl font-bold"}`}>{sec.heading}</h2>
          )}
          {sec.subheading && <p className="mt-2 text-sm opacity-80">{sec.subheading}</p>}
          {sec.body && <p className="mt-3 text-sm max-w-2xl mx-auto opacity-90 whitespace-pre-wrap">{sec.body}</p>}
          {sec.image_url && <img src={sec.image_url} alt={sec.heading || ""} className="mt-4 max-h-64 rounded-lg mx-auto object-cover" />}
          {sec.items?.length > 0 && (
            <div className={`mt-5 grid gap-3 ${mobile ? "grid-cols-1" : "grid-cols-1 sm:grid-cols-2"}`}>
              {sec.items.map((item, i) => (
                <div key={i} className="p-4 rounded-lg border border-black/10 bg-white/70 text-left text-gray-900">
                  <div className="font-semibold flex justify-between">
                    <span>{item.title}</span>
                    {item.price !== undefined && <span style={{ color: palette.primary }}>${item.price}</span>}
                  </div>
                  {item.description && <p className="text-xs text-gray-600 mt-1">{item.description}</p>}
                </div>
              ))}
            </div>
          )}
          {sec.button_text && (
            <a
              href={sec.button_link || "#"}
              className="inline-block mt-5 px-5 py-2.5 rounded-lg text-sm font-medium text-white"
              style={{ backgroundColor: palette.primary }}
            >
              {sec.button_text}
            </a>
          )}
        </div>
      ))}
    </div>
  );
}

export default function AIWebsiteStudio() {
  const { toast } = useToast();
  const [sites, setSites] = useState([]);
  const [active, setActive] = useState(null);
  const [newTitle, setNewTitle] = useState("");
  const [newType, setNewType] = useState("Creative Studio");
  const [aiPrompt, setAiPrompt] = useState("");
  const [busy, setBusy] = useState(false);
  const [mobileView, setMobileView] = useState(false);

  useEffect(() => {
    loadSites();
  }, []);

  const loadSites = async () => {
    try {
      const list = await base44.aiOS.request("/websites");
      setSites(list || []);
      if (list?.length && !active) setActive(list[0]);
    } catch (err) {
      toast({ title: "Failed to load websites", description: err.message, variant: "destructive" });
    }
  };

  const handleCreate = async () => {
    if (!newTitle.trim()) return;
    setBusy(true);
    try {
      const created = await base44.aiOS.request("/websites", "POST", { title: newTitle, business_type: newType });
      setSites((p) => [created, ...p]);
      setActive(created);
      setNewTitle("");
      toast({ title: "Website project created" });
    } catch (err) {
      toast({ title: "Create failed", description: err.message, variant: "destructive" });
    } finally {
      setBusy(false);
    }
  };

  const handleSave = async () => {
    if (!active) return;
    setBusy(true);
    try {
      const updated = await base44.aiOS.request(`/websites/${active._id}`, "PUT", {
        title: active.title,
        business_type: active.business_type,
        theme: active.theme,
        palette: active.palette,
        fonts: active.fonts,
        custom_domain: active.custom_domain,
        seo: active.seo,
        pages: active.pages,
      });
      setActive(updated);
      setSites((p) => p.map((s) => (s._id === updated._id ? updated : s)));
      toast({ title: "Website saved" });
    } catch (err) {
      toast({ title: "Save failed", description: err.message, variant: "destructive" });
    } finally {
      setBusy(false);
    }
  };

  const handleAIEdit = async () => {
    if (!active || !aiPrompt.trim()) return;
    setBusy(true);
    try {
      const res = await base44.aiOS.request(`/websites/${active._id}/ai-edit`, "POST", { instruction: aiPrompt });
      setActive(res.site);
      setAiPrompt("");
      toast({ title: "AI updated your site", description: `Provider: ${res.provider}` });
    } catch (err) {
      toast({ title: "AI edit unavailable", description: err.message, variant: "destructive" });
    } finally {
      setBusy(false);
    }
  };

  const handlePublish = async (publish) => {
    if (!active) return;
    try {
      const updated = await base44.aiOS.request(`/websites/${active._id}/publish`, "POST", { publish });
      setActive(updated);
      toast({ title: publish ? "Website published!" : "Website set to draft" });
    } catch (err) {
      toast({ title: "Publish failed", description: err.message, variant: "destructive" });
    }
  };

  const handleUndo = async () => {
    if (!active) return;
    try {
      const updated = await base44.aiOS.request(`/websites/${active._id}/undo`, "POST");
      setActive(updated);
      toast({ title: "Reverted to previous version" });
    } catch (err) {
      toast({ title: "Undo unavailable", description: err.message, variant: "destructive" });
    }
  };

  const updateSection = (secIdx, field, val) => {
    setActive((prev) => {
      const pages = JSON.parse(JSON.stringify(prev.pages || []));
      if (pages[0]?.sections?.[secIdx]) pages[0].sections[secIdx][field] = val;
      return { ...prev, pages };
    });
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold flex items-center gap-2">
            <Globe className="w-6 h-6 text-primary" /> AI Website Studio
          </h1>
          <p className="text-sm text-gray-500">Private, isolated website builder for your FreelanceHub business. Draft, preview, undo, and publish safely.</p>
        </div>
        <div className="flex gap-2">
          <Input value={newTitle} onChange={(e) => setNewTitle(e.target.value)} placeholder="New site name" className="w-44" />
          <Input value={newType} onChange={(e) => setNewType(e.target.value)} placeholder="Business type" className="w-40" />
          <Button onClick={handleCreate} disabled={busy || !newTitle.trim()}>
            <Plus className="w-4 h-4 mr-1" /> Create
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-3 space-y-3">
          <div className="bg-white border rounded-xl p-3 space-y-1">
            <div className="text-xs font-semibold text-gray-500 px-2 pb-1">My Websites ({sites.length})</div>
            {sites.map((s) => (
              <button
                key={s._id}
                onClick={() => setActive(s)}
                className={`w-full text-left px-3 py-2 rounded-lg text-sm flex items-center justify-between ${
                  active?._id === s._id ? "bg-primary/10 text-primary font-medium" : "hover:bg-gray-50"
                }`}
              >
                <span className="truncate">{s.title}</span>
                <span className="text-[10px] px-1.5 py-0.5 rounded bg-gray-100 text-gray-600">{s.status}</span>
              </button>
            ))}
            {!sites.length && <p className="text-xs text-gray-400 p-2">Create your first website above.</p>}
          </div>

          {active && (
            <div className="bg-white border rounded-xl p-4 space-y-3 text-sm">
              <div className="font-semibold">Style & Settings</div>
              <Input value={active.title} onChange={(e) => setActive({ ...active, title: e.target.value })} placeholder="Site title" />
              <div>
                <label className="text-xs text-gray-500">Theme</label>
                <select
                  className="w-full mt-1 border rounded-md p-2 text-sm"
                  value={active.theme}
                  onChange={(e) => setActive({ ...active, theme: e.target.value })}
                >
                  {THEMES.map((t) => <option key={t} value={t}>{t}</option>)}
                </select>
              </div>
              <div className="flex items-center gap-2">
                <label className="text-xs text-gray-500 flex-1">Accent</label>
                <input type="color" value={active.palette?.primary || "#059669"} onChange={(e) => setActive({ ...active, palette: { ...active.palette, primary: e.target.value } })} />
              </div>
              <div>
                <label className="text-xs text-gray-500">Custom Domain (DNS verified separately)</label>
                <Input value={active.custom_domain || ""} onChange={(e) => setActive({ ...active, custom_domain: e.target.value })} placeholder="studio.yourdomain.com" />
              </div>
              <div className="text-xs text-gray-500">Views: {active.analytics?.views || 0} · Hosting: FreelanceHub Hosted</div>
              <div className="flex flex-wrap gap-2">
                <Button size="sm" onClick={handleSave} disabled={busy}><Save className="w-3.5 h-3.5 mr-1" /> Save</Button>
                <Button size="sm" variant="outline" onClick={handleUndo}><Undo2 className="w-3.5 h-3.5 mr-1" /> Undo</Button>
                <Button size="sm" variant="outline" onClick={() => handlePublish(active.status !== "published")}>
                  {active.status === "published" ? "Unpublish" : "Publish"}
                </Button>
              </div>
              {active.status === "published" && (
                <Link to={`/sites/${active.slug}`} className="inline-flex items-center gap-1 text-xs text-primary underline">
                  <ExternalLink className="w-3.5 h-3.5" /> View live /sites/{active.slug}
                </Link>
              )}
              <Button
                size="sm"
                variant="ghost"
                className="text-red-600 w-full"
                onClick={async () => {
                  await base44.aiOS.request(`/websites/${active._id}`, "DELETE");
                  const remaining = sites.filter((s) => s._id !== active._id);
                  setSites(remaining);
                  setActive(remaining[0] || null);
                }}
              >
                <Trash2 className="w-3.5 h-3.5 mr-1" /> Delete Website
              </Button>
            </div>
          )}
        </div>

        <div className="lg:col-span-9 space-y-4">
          {!active ? (
            <div className="bg-white border rounded-xl p-12 text-center text-gray-400">Select or create a website project to begin editing.</div>
          ) : (
            <>
              <div className="bg-white border rounded-xl p-4 flex flex-wrap gap-2 items-center">
                <Input
                  value={aiPrompt}
                  onChange={(e) => setAiPrompt(e.target.value)}
                  placeholder="Ask AI to edit (e.g. 'Use dark purple theme and rewrite hero for a VTuber rigging studio')"
                  className="flex-1 min-w-[240px]"
                />
                <Button onClick={handleAIEdit} disabled={busy || !aiPrompt.trim()}>
                  {busy ? <Loader2 className="w-4 h-4 mr-1 animate-spin" /> : <Sparkles className="w-4 h-4 mr-1" />} Apply AI Edit
                </Button>
                <Button variant="outline" size="icon" onClick={() => setMobileView(false)} title="Desktop view"><Monitor className="w-4 h-4" /></Button>
                <Button variant="outline" size="icon" onClick={() => setMobileView(true)} title="Mobile view"><Smartphone className="w-4 h-4" /></Button>
              </div>

              <div className="bg-white border rounded-xl p-4 space-y-3">
                <div className="text-xs font-semibold text-gray-500 flex items-center gap-1"><Eye className="w-3.5 h-3.5" /> Live Safe Preview</div>
                <SafeSitePreview site={active} mobile={mobileView} />
              </div>

              <div className="bg-white border rounded-xl p-4 space-y-3">
                <div className="font-semibold text-sm">Visual Section Editor</div>
                {(active.pages?.[0]?.sections || []).map((sec, idx) => (
                  <div key={sec.id} className="border rounded-lg p-3 space-y-2">
                    <div className="text-xs font-semibold uppercase text-gray-500">{sec.type}</div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <Input value={sec.heading || ""} onChange={(e) => updateSection(idx, "heading", e.target.value)} placeholder="Heading" />
                      <Input value={sec.subheading || ""} onChange={(e) => updateSection(idx, "subheading", e.target.value)} placeholder="Subheading" />
                    </div>
                    <Textarea value={sec.body || ""} onChange={(e) => updateSection(idx, "body", e.target.value)} rows={2} placeholder="Body copy" />
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

export function PublicAIWebsite() {
  const { slug } = useParams();
  const [data, setData] = useState(null);
  const [err, setErr] = useState("");
  useEffect(() => {
    base44.aiOS.request(`/public/websites/${slug}`).then(setData).catch((e) => setErr(e.message));
  }, [slug]);
  if (err) return <div className="max-w-3xl mx-auto p-12 text-center text-gray-500">{err}</div>;
  if (!data) return <div className="p-12 text-center"><Loader2 className="w-6 h-6 animate-spin mx-auto text-primary" /></div>;
  return (
    <div className="max-w-5xl mx-auto py-6 px-4 space-y-6">
      <SafeSitePreview site={data.site} />
      {data.gigs?.length > 0 && (
        <div className="space-y-3">
          <h3 className="text-xl font-bold">Available FreelanceHub Services</h3>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            {data.gigs.map((g) => (
              <Link key={g.id} to={`/gig/${g.id}`} className="border rounded-xl overflow-hidden hover:shadow bg-white">
                {g.image && <img src={g.image} alt={g.title} className="h-36 w-full object-cover" />}
                <div className="p-3 text-sm">
                  <div className="font-medium line-clamp-2">{g.title}</div>
                  <div className="text-xs text-gray-500 mt-1">From ${g.starting_price} · ★ {g.rating || "New"}</div>
                </div>
              </Link>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
