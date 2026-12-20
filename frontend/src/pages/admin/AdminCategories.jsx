import React, { useState, useEffect } from "react";
import { base44 } from "@/api/base44Client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Plus, Trash2, Edit, Loader2, FolderTree } from "lucide-react";
import { useToast } from "@/components/ui/use-toast";

export default function AdminCategories() {
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState({ name: "", slug: "", description: "", icon: "" });
  const { toast } = useToast();

  useEffect(() => { loadCategories(); }, []);

  const loadCategories = async () => {
    try {
      const c = await base44.entities.Category.list('order', 50);
      setCategories(c);
    } catch {} finally { setLoading(false); }
  };

  const handleSave = async () => {
    try {
      if (editing) {
        await base44.entities.Category.update(editing.id, form);
        toast({ title: "Category updated" });
      } else {
        await base44.entities.Category.create({ ...form, is_active: true, order: categories.length });
        toast({ title: "Category created" });
      }
      setShowForm(false);
      setEditing(null);
      setForm({ name: "", slug: "", description: "", icon: "" });
      loadCategories();
    } catch (err) { toast({ title: "Error", description: err.message, variant: "destructive" }); }
  };

  const handleDelete = async (id) => {
    if (!confirm("Delete this category?")) return;
    try {
      await base44.entities.Category.delete(id);
      setCategories(categories.filter(c => c.id !== id));
      toast({ title: "Category deleted" });
    } catch (err) { toast({ title: "Error", description: err.message, variant: "destructive" }); }
  };

  const startEdit = (cat) => {
    setEditing(cat);
    setForm({ name: cat.name, slug: cat.slug, description: cat.description || "", icon: cat.icon || "" });
    setShowForm(true);
  };

  if (loading) return <div className="flex items-center justify-center py-20"><Loader2 className="w-8 h-8 animate-spin text-primary" /></div>;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-gray-900">Categories</h1>
        <Button onClick={() => { setEditing(null); setForm({ name: "", slug: "", description: "", icon: "" }); setShowForm(true); }}>
          <Plus className="w-4 h-4 mr-2" /> Add Category
        </Button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {categories.map(cat => (
          <div key={cat.id} className="bg-white rounded-xl border p-5">
            <div className="flex items-start justify-between">
              <div className="w-10 h-10 bg-primary/10 text-primary rounded-lg flex items-center justify-center mb-3">
                <FolderTree className="w-5 h-5" />
              </div>
              <div className="flex gap-1">
                <Button variant="ghost" size="icon" onClick={() => startEdit(cat)}><Edit className="w-4 h-4" /></Button>
                <Button variant="ghost" size="icon" onClick={() => handleDelete(cat.id)}><Trash2 className="w-4 h-4 text-red-500" /></Button>
              </div>
            </div>
            <h3 className="font-semibold text-gray-900">{cat.name}</h3>
            <p className="text-xs text-gray-500 mt-1">{cat.description || "No description"}</p>
            <p className="text-xs text-gray-400 mt-2">{cat.gig_count || 0} gigs</p>
          </div>
        ))}
      </div>

      <Dialog open={showForm} onOpenChange={setShowForm}>
        <DialogContent>
          <DialogHeader><DialogTitle>{editing ? "Edit Category" : "New Category"}</DialogTitle></DialogHeader>
          <div className="space-y-4">
            <div><Label>Name</Label><Input value={form.name} onChange={e => setForm(p => ({ ...p, name: e.target.value }))} className="mt-1" /></div>
            <div><Label>Slug</Label><Input value={form.slug} onChange={e => setForm(p => ({ ...p, slug: e.target.value }))} className="mt-1" placeholder="graphics-design" /></div>
            <div><Label>Description</Label><Input value={form.description} onChange={e => setForm(p => ({ ...p, description: e.target.value }))} className="mt-1" /></div>
            <div><Label>Icon Name</Label><Input value={form.icon} onChange={e => setForm(p => ({ ...p, icon: e.target.value }))} className="mt-1" placeholder="Palette" /></div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowForm(false)}>Cancel</Button>
            <Button onClick={handleSave}>{editing ? "Update" : "Create"}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}