import React, { useState, useEffect } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { base44 } from "@/api/base44Client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { X, Plus, Loader2, Upload, Image as ImageIcon } from "lucide-react";
import {AIWorkbench} from "@/pages/PlatformTools";
import { useToast } from "@/components/ui/use-toast";

const DEFAULT_CATEGORIES = [
  { value: "graphics-design", label: "Graphics & Design" },
  { value: "programming-tech", label: "Programming & Tech" },
  { value: "digital-marketing", label: "Digital Marketing" },
  { value: "writing-translation", label: "Writing & Translation" },
  { value: "video-animation", label: "Video & Animation" },
  { value: "music-audio", label: "Music & Audio" },
  { value: "business", label: "Business" },
  { value: "ai-services", label: "AI Services" },
];

export default function CreateGig() {
  const { id } = useParams();
  const isEditing = Boolean(id);
  const navigate = useNavigate();
  const { toast } = useToast();
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [tag, setTag] = useState("");
  const [categories,setCategories]=useState(DEFAULT_CATEGORIES);
  const [user, setUser] = useState(null);
  const [sellerProfile, setSellerProfile] = useState(null);
  const [createMode, setCreateMode] = useState("manual");
  const [aiIdea, setAiIdea] = useState("");
  const [aiBusy, setAiBusy] = useState(false);

  const handleGenerateFullListing = async () => {
    if (!aiIdea.trim()) return;
    setAiBusy(true);
    try {
      const res = await base44.aiOS.request("/listings/generate", "POST", {
        idea: aiIdea,
        category_id: form.category_id,
      });
      const d = res.draft;
      setForm(p => ({
        ...p,
        title: (d.title || p.title).slice(0, 80),
        description: d.description || p.description,
        category_id: d.category_id || p.category_id,
        tags: Array.isArray(d.tags) ? d.tags.slice(0, 5) : p.tags,
        packages: d.packages || p.packages,
        faq: Array.isArray(d.faq) ? d.faq : p.faq,
      }));
      setCreateMode("manual");
      toast({ title: "AI draft generated", description: "Review every field carefully before submitting." });
    } catch (err) {
      toast({ title: "AI draft unavailable", description: err.message, variant: "destructive" });
    } finally { setAiBusy(false); }
  };

  const [form, setForm] = useState({
    title: "", description: "", category_id: "", tags: [],
    packages: {
      basic: { name: "Basic", description: "", price: 5, delivery_days: 3, revisions: 1, features: [] },
      standard: { name: "Standard", description: "", price: 25, delivery_days: 5, revisions: 2, features: [] },
      premium: { name: "Premium", description: "", price: 50, delivery_days: 7, revisions: 3, features: [] },
    },
    faq: [],
    images: [], video_url:"",
  });

  useEffect(() => {
    loadInitial();
  }, [id]);

  const loadInitial = async () => {
    try {
      const activeCategories=await base44.entities.Category.list("order",200);setCategories(activeCategories.map(c=>({value:c.slug,label:c.name})));
      const u = await base44.auth.me();
      setUser(u);
      const sp = await base44.entities.SellerProfile.filter({ user_id: u.id });
      if (sp.length > 0) setSellerProfile(sp[0]);

      if (isEditing) {
        setLoading(true);
        const gig = await base44.entities.Gig.get(id);
        setForm({
          title: gig.title || "", description: gig.description || "", category_id: gig.category_id || "",
          tags: gig.tags || [], packages: gig.packages || form.packages,
          faq: gig.faq || [], images: gig.images || [], video_url:gig.video_url||"",
        });
        setLoading(false);
      }
    } catch {}
  };

  const handleSave = async (status = "draft") => {
    if (!form.title.trim()) { toast({ title: "Title is required", variant: "destructive" }); return; }
    setSaving(true);
    try {
      const slug = form.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
      const data = {
        ...form,
        slug,
        status,
        seller_id: user.id,
        seller_profile_id: sellerProfile?.id,
      };

      if (isEditing) {
        await base44.entities.Gig.update(id, data);
        toast({ title: "Gig updated!" });
      } else {
        await base44.entities.Gig.create(data);
        toast({ title: "Gig created!" });
      }
      navigate("/seller/gigs");
    } catch (err) {
      toast({ title: "Error", description: err.message, variant: "destructive" });
    } finally { setSaving(false); }
  };

  const updatePackage = (tier, field, value) => {
    setForm(prev => ({
      ...prev,
      packages: { ...prev.packages, [tier]: { ...prev.packages[tier], [field]: value } }
    }));
  };

  const addTag = () => {
    if (tag.trim() && form.tags.length < 5 && !form.tags.includes(tag.trim())) {
      setForm(prev => ({ ...prev, tags: [...prev.tags, tag.trim()] }));
      setTag("");
    }
  };

  const addFaq = () => {
    setForm(prev => ({ ...prev, faq: [...prev.faq, { question: "", answer: "" }] }));
  };

  const handleImageUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const { file_url } = await base44.integrations.Core.UploadFile({ file });
      setForm(prev => ({ ...prev, images: [...prev.images, file_url] }));
    } catch (err) { toast({ title: "Upload failed", variant: "destructive" }); }
  };

  if (loading) return <div className="flex items-center justify-center py-20"><Loader2 className="w-8 h-8 animate-spin text-primary" /></div>;

  return (
    <div className="max-w-4xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">{isEditing ? "Edit Gig" : "Create a New Gig"}</h1>
          <p className="text-gray-500 mt-1">Fill in the details for your service</p>
        </div>
        {!isEditing && (
          <div className="flex gap-2">
            <Button type="button" size="sm" variant={createMode === "manual" ? "default" : "outline"} onClick={() => setCreateMode("manual")}>Create Manually</Button>
            <Button type="button" size="sm" variant={createMode === "ai" ? "default" : "outline"} onClick={() => setCreateMode("ai")}>Create with AI</Button>
          </div>
        )}
      </div>

      {createMode === "ai" && (
        <div className="bg-white rounded-xl border p-6 space-y-3">
          <h2 className="font-semibold text-gray-900">Generate Full Listing Draft with AI</h2>
          <p className="text-xs text-gray-500">Generates title, description, category, tags, FAQ, and 3 pricing packages for your review. Never publishes automatically.</p>
          <Textarea value={aiIdea} onChange={(e) => setAiIdea(e.target.value)} rows={3} placeholder="Describe the service you offer, tools used, and target buyers..." />
          <div className="flex gap-2">
            <Button type="button" onClick={handleGenerateFullListing} disabled={aiBusy || !aiIdea.trim()}>
              {aiBusy ? <><Loader2 className="w-4 h-4 mr-2 animate-spin" /> Generating...</> : "Generate Draft"}
            </Button>
            <Button type="button" variant="outline" onClick={() => setCreateMode("manual")}>Back to Manual Form</Button>
          </div>
        </div>
      )}

      {/* Basic Info */}
      <div className="bg-white rounded-xl border p-6 space-y-4">
        <h2 className="font-semibold text-gray-900">Basic Information</h2>
        <div>
          <Label>Gig Title</Label>
          <Input value={form.title} onChange={(e) => setForm(p => ({ ...p, title: e.target.value }))} placeholder="I will..." className="mt-1" maxLength={80} />
          <p className="text-xs text-gray-400 mt-1">{form.title.length}/80 characters</p>
        </div>
        <div>
          <Label>Category</Label>
          <Select value={form.category_id} onValueChange={(v) => setForm(p => ({ ...p, category_id: v }))}>
            <SelectTrigger className="mt-1"><SelectValue placeholder="Select category" /></SelectTrigger>
            <SelectContent>{categories.map(c => <SelectItem key={c.value} value={c.value}>{c.label}</SelectItem>)}</SelectContent>
          </Select>
        </div>
        <div>
          <Label>Description</Label>
          <Textarea value={form.description} onChange={(e) => setForm(p => ({ ...p, description: e.target.value }))} placeholder="Describe your service in detail..." className="mt-1" rows={6} />
        </div>
        <div>
          <Label>Tags (up to 5)</Label>
          <div className="flex gap-2 mt-1">
            <Input value={tag} onChange={(e) => setTag(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), addTag())} placeholder="Add a tag" className="flex-1" />
            <Button variant="outline" onClick={addTag}>Add</Button>
          </div>
          {form.tags.length > 0 && (
            <div className="flex flex-wrap gap-2 mt-2">
              {form.tags.map((t, i) => (
                <span key={i} className="px-2.5 py-1 bg-gray-100 rounded-full text-sm flex items-center gap-1">
                  {t} <button onClick={() => setForm(p => ({ ...p, tags: p.tags.filter((_, idx) => idx !== i) }))}><X className="w-3 h-3" /></button>
                </span>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Images */}
      <div className="bg-white rounded-xl border p-6 space-y-4">
        <h2 className="font-semibold text-gray-900">Gallery</h2>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {form.images.map((img, i) => (
            <div key={i} className="relative aspect-video bg-gray-100 rounded-lg overflow-hidden">
              <img src={img} alt="" className="w-full h-full object-cover" />
              <button onClick={() => setForm(p => ({ ...p, images: p.images.filter((_, idx) => idx !== i) }))}
                className="absolute top-1 right-1 w-6 h-6 bg-black/50 text-white rounded-full flex items-center justify-center"><X className="w-3 h-3" /></button>
            </div>
          ))}
          <label className="aspect-video border-2 border-dashed rounded-lg flex flex-col items-center justify-center cursor-pointer hover:border-primary hover:bg-primary/5 transition-colors">
            <Upload className="w-6 h-6 text-gray-400 mb-1" />
            <span className="text-xs text-gray-400">Upload</span>
            <input type="file" accept="image/*" className="hidden" onChange={handleImageUpload} />
          </label>
        </div>
      </div>

      <div className="bg-white rounded-xl border p-6 space-y-3"><h2 className="font-semibold">Listing video</h2><p className="text-sm text-gray-500">MP4 or WebM, up to 50 MB. Upload only media you own or may use.</p><input aria-label="Upload listing video" type="file" accept="video/mp4,video/webm" onChange={async e=>{const file=e.target.files?.[0];if(!file)return;try{const r=await base44.integrations.Core.UploadFile({file});setForm(p=>({...p,video_url:r.file_url}));}catch(err){toast({title:'Video upload failed',description:err.message,variant:'destructive'});}}}/>{form.video_url&&<video className="max-h-64 rounded" src={form.video_url} controls/>}</div>
      <AIWorkbench defaultTask="listing" onResult={(r,task)=>{if(task==='listing')setForm(p=>({...p,title:r.title.slice(0,80),description:r.description,category_id:r.category_id,tags:r.tags.slice(0,5)}));if(task==='image')setForm(p=>({...p,images:[...p.images,r.file_url]}));}}/>
      {/* Packages */}
      <div className="bg-white rounded-xl border p-6 space-y-6">
        <h2 className="font-semibold text-gray-900">Pricing Packages</h2>
        {["basic", "standard", "premium"].map(tier => (
          <div key={tier} className="border rounded-lg p-4 space-y-3">
            <h3 className="font-medium text-gray-900 capitalize">{tier}</h3>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <Label className="text-xs">Description</Label>
                <Input value={form.packages[tier]?.description || ""} onChange={(e) => updatePackage(tier, 'description', e.target.value)} placeholder="What's included" className="mt-1" />
              </div>
              <div>
                <Label className="text-xs">Price ($)</Label>
                <Input type="number" min="5" value={form.packages[tier]?.price || 5} onChange={(e) => updatePackage(tier, 'price', Number(e.target.value))} className="mt-1" />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <Label className="text-xs">Days</Label>
                  <Input type="number" min="1" value={form.packages[tier]?.delivery_days || 3} onChange={(e) => updatePackage(tier, 'delivery_days', Number(e.target.value))} className="mt-1" />
                </div>
                <div>
                  <Label className="text-xs">Revisions</Label>
                  <Input type="number" min="0" value={form.packages[tier]?.revisions || 1} onChange={(e) => updatePackage(tier, 'revisions', Number(e.target.value))} className="mt-1" />
                </div>
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* FAQ */}
      <div className="bg-white rounded-xl border p-6 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="font-semibold text-gray-900">FAQ</h2>
          <Button variant="outline" size="sm" onClick={addFaq}><Plus className="w-4 h-4 mr-1" /> Add Question</Button>
        </div>
        {form.faq.map((f, i) => (
          <div key={i} className="space-y-2 border rounded-lg p-3">
            <div className="flex items-center gap-2">
              <Input value={f.question} onChange={(e) => {
                const faq = [...form.faq]; faq[i].question = e.target.value; setForm(p => ({ ...p, faq }));
              }} placeholder="Question" className="flex-1" />
              <Button variant="ghost" size="icon" onClick={() => setForm(p => ({ ...p, faq: p.faq.filter((_, idx) => idx !== i) }))}><X className="w-4 h-4" /></Button>
            </div>
            <Textarea value={f.answer} onChange={(e) => {
              const faq = [...form.faq]; faq[i].answer = e.target.value; setForm(p => ({ ...p, faq }));
            }} placeholder="Answer" rows={2} />
          </div>
        ))}
      </div>

      {/* Actions */}
      <div className="flex items-center gap-3 justify-end pb-8">
        <Button variant="outline" onClick={() => navigate("/seller/gigs")}>Cancel</Button>
        <Button variant="outline" onClick={() => handleSave("draft")} disabled={saving}>Save as Draft</Button>
        <Button onClick={() => handleSave("pending_review")} disabled={saving}>
          {saving ? <><Loader2 className="w-4 h-4 mr-2 animate-spin" /> Saving...</> : (isEditing ? "Submit changes for review" : "Submit listing for review")}
        </Button>
      </div>
    </div>
  );
}