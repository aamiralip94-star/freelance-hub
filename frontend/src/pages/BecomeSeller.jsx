import React, { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { base44 } from "@/api/base44Client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Briefcase, CheckCircle, Loader2, X } from "lucide-react";
import { useToast } from "@/components/ui/use-toast";

import EmailVerification from '@/components/EmailVerification';
export default function BecomeSeller() {
  const navigate = useNavigate();
  const { toast } = useToast();
  const [user, setUser] = useState(null);
  const [isAlreadySeller, setIsAlreadySeller] = useState(false);
  const [approvalStatus,setApprovalStatus]=useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [skill, setSkill] = useState("");
  const [form, setForm] = useState({
    display_name: "", tagline: "", bio: "", country: "",
    skills: [], languages: ["English"],
  });

  useEffect(() => {
    checkStatus();
  }, []);

  const checkStatus = async () => {
    try {
      const u = await base44.auth.me();
      setUser(u);
      setForm(prev => ({ ...prev, display_name: u.full_name || "" }));
      if (u.is_seller) { setIsAlreadySeller(true); }
      const sp = await base44.entities.SellerProfile.filter({ user_id: u.id });
      if (sp.length > 0) { setApprovalStatus(sp[0].status);setIsAlreadySeller(sp[0].status==="approved"); }
    } catch { navigate("/login"); } finally { setLoading(false); }
  };

  const handleSubmit = async () => {
    if (!form.display_name.trim()) { toast({ title: "Display name is required", variant: "destructive" }); return; }
    setSaving(true);
    try {
      const profile = await base44.entities.SellerProfile.create({
        user_id: user.id, ...form,
        status: "pending",
      });
      setApprovalStatus(profile.status);
      // Create wallet if doesn't exist
      const w = await base44.entities.Wallet.filter({ user_id: user.id });
      if (w.length === 0) await base44.entities.Wallet.create({ user_id: user.id });

      toast({ title: "Application submitted for admin approval" });
    } catch (err) {
      toast({ title: "Error", description: err.message, variant: "destructive" });
    } finally { setSaving(false); }
  };

  const addSkill = () => {
    if (skill.trim() && form.skills.length < 10 && !form.skills.includes(skill.trim())) {
      setForm(prev => ({ ...prev, skills: [...prev.skills, skill.trim()] }));
      setSkill("");
    }
  };

  if (loading) return <div className="flex items-center justify-center py-20"><Loader2 className="w-8 h-8 animate-spin text-primary" /></div>;

  if(approvalStatus && approvalStatus!=='approved')return <div className="max-w-lg mx-auto py-20 text-center"><EmailVerification user={user} onVerified={checkStatus}/><h1 className="text-2xl font-bold mb-3">Seller application: {approvalStatus}</h1><p>Your profile must be approved by an admin before you can publish services or withdraw earnings.</p><a className="block text-primary underline mt-3" href="/verification">Complete document/selfie and company verification</a></div>;
  if (isAlreadySeller) {
    return (
      <div className="max-w-lg mx-auto py-20 text-center">
        <CheckCircle className="w-16 h-16 text-primary mx-auto mb-4" />
        <h1 className="text-2xl font-bold text-gray-900 mb-2">You're already a seller!</h1>
        <p className="text-gray-500 mb-6">Head to your seller dashboard to manage gigs and orders.</p>
        <Button onClick={() => navigate("/seller")}>Go to Seller Dashboard</Button>
      </div>
    );
  }

  return (
    <div className="max-w-2xl mx-auto px-4 sm:px-6 py-12">
      <div className="text-center mb-8">
        <div className="w-16 h-16 bg-primary/10 text-primary rounded-2xl flex items-center justify-center mx-auto mb-4">
          <Briefcase className="w-8 h-8" />
        </div>
        <h1 className="text-3xl font-bold text-gray-900 mb-2">Become a Seller</h1>
        <p className="text-gray-500">Create your seller profile and start earning</p>
      </div>

      <EmailVerification user={user} onVerified={checkStatus}/>
      <div className="bg-white rounded-xl border p-6 space-y-5">
        <div>
          <Label>Display Name *</Label>
          <Input value={form.display_name} onChange={(e) => setForm(p => ({ ...p, display_name: e.target.value }))} placeholder="Your professional name" className="mt-1" />
        </div>
        <div>
          <Label>Professional Tagline</Label>
          <Input value={form.tagline} onChange={(e) => setForm(p => ({ ...p, tagline: e.target.value }))} placeholder="e.g. Full Stack Developer | UI/UX Designer" className="mt-1" maxLength={100} />
        </div>
        <div>
          <Label>Bio</Label>
          <Textarea value={form.bio} onChange={(e) => setForm(p => ({ ...p, bio: e.target.value }))} placeholder="Tell us about yourself and your experience..." className="mt-1" rows={4} />
        </div>
        <div>
          <Label>Country</Label>
          <Select value={form.country} onValueChange={(v) => setForm(p => ({ ...p, country: v }))}>
            <SelectTrigger className="mt-1"><SelectValue placeholder="Select country" /></SelectTrigger>
            <SelectContent>
              {["United States", "United Kingdom", "Canada", "Germany", "India", "Australia", "France", "Pakistan", "Bangladesh", "Nigeria", "Brazil", "Philippines"].map(c => (
                <SelectItem key={c} value={c}>{c}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div>
          <Label>Skills</Label>
          <div className="flex gap-2 mt-1">
            <Input value={skill} onChange={(e) => setSkill(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), addSkill())} placeholder="Add a skill" className="flex-1" />
            <Button variant="outline" onClick={addSkill}>Add</Button>
          </div>
          {form.skills.length > 0 && (
            <div className="flex flex-wrap gap-2 mt-2">
              {form.skills.map((s, i) => (
                <span key={i} className="px-2.5 py-1 bg-primary/10 text-primary rounded-full text-sm flex items-center gap-1">
                  {s} <button onClick={() => setForm(p => ({ ...p, skills: p.skills.filter((_, idx) => idx !== i) }))}><X className="w-3 h-3" /></button>
                </span>
              ))}
            </div>
          )}
        </div>
        <Button className="w-full h-12 text-base" onClick={handleSubmit} disabled={saving}>
          {saving ? <><Loader2 className="w-4 h-4 mr-2 animate-spin" /> Creating Profile...</> : "Submit for Approval"}
        </Button>
      </div>
    </div>
  );
}