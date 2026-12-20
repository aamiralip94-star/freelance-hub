import React, { useState, useEffect } from "react";
import { base44 } from "@/api/base44Client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Search, MoreVertical, Eye, CheckCircle, X, Trash2, Package, Loader2, Star } from "lucide-react";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { useToast } from "@/components/ui/use-toast";
import moment from "moment";

export default function AdminGigs() {
  const [gigs, setGigs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const { toast } = useToast();

  useEffect(() => { loadGigs(); }, []);

  const loadGigs = async () => {
    try {
      const g = await base44.entities.Gig.list('-created_date', 50);
      setGigs(g);
    } catch {} finally { setLoading(false); }
  };

  const updateStatus = async (id, status) => {
    try {
      await base44.entities.Gig.update(id, { status });
      setGigs(gigs.map(g => g.id === id ? { ...g, status } : g));
      toast({ title: `Gig ${status}` });
    } catch (err) { toast({ title: "Error", description: err.message, variant: "destructive" }); }
  };

  const deleteGig = async (id) => {
    if (!confirm("Delete this gig?")) return;
    try {
      await base44.entities.Gig.delete(id);
      setGigs(gigs.filter(g => g.id !== id));
      toast({ title: "Gig deleted" });
    } catch (err) { toast({ title: "Error", description: err.message, variant: "destructive" }); }
  };

  const filtered = gigs.filter(g => !search.trim() || g.title?.toLowerCase().includes(search.toLowerCase()));

  if (loading) return <div className="flex items-center justify-center py-20"><Loader2 className="w-8 h-8 animate-spin text-primary" /></div>;

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold text-gray-900">Gigs Management</h1>
      <div className="bg-white rounded-xl border">
        <div className="p-4 border-b">
          <div className="relative max-w-md">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
            <Input placeholder="Search gigs..." value={search} onChange={(e) => setSearch(e.target.value)} className="pl-9" />
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead><tr className="border-b bg-gray-50">
              <th className="text-left px-4 py-3 text-xs font-medium text-gray-500 uppercase">Gig</th>
              <th className="text-left px-4 py-3 text-xs font-medium text-gray-500 uppercase">Status</th>
              <th className="text-left px-4 py-3 text-xs font-medium text-gray-500 uppercase">Price</th>
              <th className="text-left px-4 py-3 text-xs font-medium text-gray-500 uppercase">Orders</th>
              <th className="text-left px-4 py-3 text-xs font-medium text-gray-500 uppercase">Created</th>
              <th className="text-right px-4 py-3 text-xs font-medium text-gray-500 uppercase">Actions</th>
            </tr></thead>
            <tbody className="divide-y">
              {filtered.map(g => (
                <tr key={g.id} className="hover:bg-gray-50">
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-3">
                      <div className="w-12 h-8 bg-gray-100 rounded overflow-hidden flex-shrink-0">
                        {g.images?.[0] ? <img src={g.images[0]} alt="" className="w-full h-full object-cover" /> : null}
                      </div>
                      <p className="text-sm font-medium text-gray-900 truncate max-w-xs">{g.title}</p>
                    </div>
                  </td>
                  <td className="px-4 py-3"><GigStatusBadge status={g.status} /></td>
                  <td className="px-4 py-3 text-sm">${g.packages?.basic?.price || 0}</td>
                  <td className="px-4 py-3 text-sm">{g.total_orders || 0}</td>
                  <td className="px-4 py-3 text-sm text-gray-500">{moment(g.created_date).format("MMM D")}</td>
                  <td className="px-4 py-3 text-right">
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild><Button variant="ghost" size="icon"><MoreVertical className="w-4 h-4" /></Button></DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        <DropdownMenuItem onClick={() => window.open(`/gig/${g.id}`, '_blank')}><Eye className="w-4 h-4 mr-2" /> View</DropdownMenuItem>
                        <DropdownMenuItem onClick={() => updateStatus(g.id, "published")}><CheckCircle className="w-4 h-4 mr-2" /> Approve</DropdownMenuItem>
                        <DropdownMenuItem onClick={() => updateStatus(g.id, "rejected")}><X className="w-4 h-4 mr-2" /> Reject</DropdownMenuItem>
                        <DropdownMenuItem onClick={() => updateStatus(g.id, "featured")}><Star className="w-4 h-4 mr-2" /> Feature</DropdownMenuItem>
                        <DropdownMenuItem onClick={() => deleteGig(g.id)} className="text-red-600"><Trash2 className="w-4 h-4 mr-2" /> Delete</DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

function GigStatusBadge({ status }) {
  const styles = { draft: "bg-gray-100 text-gray-600", pending_review: "bg-yellow-50 text-yellow-700", published: "bg-green-50 text-green-700", paused: "bg-orange-50 text-orange-700", rejected: "bg-red-50 text-red-700", featured: "bg-purple-50 text-purple-700" };
  return <span className={`inline-block px-2 py-0.5 rounded-full text-xs font-medium ${styles[status] || 'bg-gray-100 text-gray-600'}`}>{status?.replace(/_/g, ' ')}</span>;
}