import AccountSecurity from '@/components/AccountSecurity';
import React, { useState, useEffect } from "react";
import { base44 } from "@/api/base44Client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Save, Loader2, User } from "lucide-react";
import { useToast } from "@/components/ui/use-toast";

export default function SettingsPage() {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({ phone: "", country: "" });
  const { toast } = useToast();

  useEffect(() => {
    base44.auth.me().then(u => {
      setUser(u);
      setForm({ full_name:u.full_name||"",phone: u.phone || "", country: u.country || "",preferredLanguage:u.preferredLanguage||"en",email_notifications:u.email_notifications!==false });
      setLoading(false);
    }).catch(() => setLoading(false));
  }, []);

  const handleSave = async () => {
    setSaving(true);
    try {
      const updated=await base44.auth.updateMe(form);setUser(updated);
      toast({ title: "Settings saved!" });
    } catch (err) { toast({ title: "Error", description: err.message, variant: "destructive" }); } finally { setSaving(false); }
  };

  if (loading) return <div className="flex items-center justify-center py-20"><Loader2 className="w-8 h-8 animate-spin text-primary" /></div>;

  return (
    <div className="space-y-6 max-w-2xl">
      <h1 className="text-2xl font-bold text-gray-900">Settings</h1>

      <Tabs defaultValue="profile">
        <TabsList>
          <TabsTrigger value="profile">Profile</TabsTrigger>
          <TabsTrigger value="account">Account</TabsTrigger>
        </TabsList>

        <TabsContent value="profile" className="mt-6">
          <div className="bg-white rounded-xl border p-6 space-y-4">
            <div className="flex items-center gap-4 mb-4">
              <div className="w-16 h-16 bg-primary/10 text-primary rounded-full flex items-center justify-center text-xl font-bold">
                {user?.full_name?.charAt(0)?.toUpperCase() || "U"}
              </div>
              <div>
                <p className="font-semibold">{user?.full_name || "User"}</p>
                <p className="text-sm text-gray-500">{user?.email}</p>
              </div>
            </div>
            <div>
<Label>Full name</Label><Input aria-label="Full name" value={form.full_name||""} maxLength={200} onChange={e=>setForm(p=>({...p,full_name:e.target.value}))}/></div><div>
              <Label>Phone</Label>
              <Input value={form.phone} onChange={(e) => setForm(p => ({ ...p, phone: e.target.value }))} placeholder="+1 234 567 8900" className="mt-1" />
            </div>
            <div>
              <Label>Country</Label>
              <Input value={form.country} onChange={(e) => setForm(p => ({ ...p, country: e.target.value }))} placeholder="Your country" className="mt-1" />
            </div>
            <label className="block text-sm">Preferred language<Input value={form.preferredLanguage||'en'} maxLength={20} onChange={e=>setForm(p=>({...p,preferredLanguage:e.target.value}))}/></label>
            <label className="flex gap-2 text-sm items-center"><input type="checkbox" checked={form.email_notifications!==false} onChange={e=>setForm(p=>({...p,email_notifications:e.target.checked}))}/>Email me message and account activity notifications</label><p className="text-xs text-gray-500">Security and required verification emails remain enabled. Mail delivery requires the platform's email connection.</p>
            <Button onClick={handleSave} disabled={saving}>
              {saving ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Save className="w-4 h-4 mr-2" />}
              Save Changes
            </Button>
          </div>
        </TabsContent>

        <TabsContent value="account" className="mt-6">
          <div className="bg-white rounded-xl border p-6 space-y-4">
            <h3 className="font-semibold">Account Information</h3>
            <AccountSecurity user={user}/>
            <div className="space-y-3 text-sm">
              <div className="flex justify-between p-3 bg-gray-50 rounded-lg"><span className="text-gray-500">Email</span><span>{user?.email}</span></div>
              <div className="flex justify-between p-3 bg-gray-50 rounded-lg"><span className="text-gray-500">Role</span><span className="capitalize">{user?.role}</span></div>
              <div className="flex justify-between p-3 bg-gray-50 rounded-lg"><span className="text-gray-500">Seller Account</span><span>{user?.is_seller ? 'Active' : 'Not active'}</span></div>
              <div className="flex justify-between p-3 bg-gray-50 rounded-lg"><span className="text-gray-500">Member Since</span><span>{new Date(user?.created_date).toLocaleDateString()}</span></div>
            </div>
          </div>
        </TabsContent>
      </Tabs>
    </div>
  );
}