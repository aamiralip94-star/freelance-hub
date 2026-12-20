import React, { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import { base44 } from "@/api/base44Client";
import { Button } from "@/components/ui/button";
import { Plus, MoreVertical, Edit, Trash2, Eye, Pause, Play, Package, Loader2, Star } from "lucide-react";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { useToast } from "@/components/ui/use-toast";

export default function SellerGigs() {
  const [gigs, setGigs] = useState([]);
  const [loading, setLoading] = useState(true);
  const { toast } = useToast();

  useEffect(() => { loadGigs(); }, []);

  const loadGigs = async () => {
    try {
      const u = await base44.auth.me();
      const g = await base44.entities.Gig.filter({ seller_id: u.id }, '-created_date', 50);
      setGigs(g);
    } catch {} finally { setLoading(false); }
  };

  const handleDelete = async (id) => {
    if (!confirm("Are you sure you want to delete this gig?")) return;
    try {
      await base44.entities.Gig.delete(id);
      setGigs(gigs.filter(g => g.id !== id));
      toast({ title: "Gig deleted" });
    } catch (err) { toast({ title: "Error", description: err.message, variant: "destructive" }); }
  };

  const togglePause = async (gig) => {
    try {
      const newStatus = gig.status === "paused" ? "pending_review" : "paused";
      await base44.entities.Gig.update(gig.id, { status: newStatus });
      setGigs(gigs.map(g => g.id === gig.id ? { ...g, status: newStatus } : g));
      toast({ title: `Gig ${newStatus === 'paused' ? 'paused' : 'submitted for review'}` });
    } catch (err) { toast({ title: "Error", description: err.message, variant: "destructive" }); }
  };

  if (loading) return <div className="flex items-center justify-center py-20"><Loader2 className="w-8 h-8 animate-spin text-primary" /></div>;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">My Gigs</h1>
          <p className="text-gray-500 mt-1">{gigs.length} gigs total</p>
        </div>
        <Link to="/seller/gigs/new"><Button><Plus className="w-4 h-4 mr-2" /> Create Gig</Button></Link>
      </div>

      {gigs.length === 0 ? (
        <div className="text-center py-20 bg-white rounded-xl border">
          <Package className="w-16 h-16 text-gray-300 mx-auto mb-4" />
          <h3 className="text-lg font-medium text-gray-900 mb-2">No gigs yet</h3>
          <p className="text-gray-500 mb-4">Create your first gig and start earning</p>
          <Link to="/seller/gigs/new"><Button><Plus className="w-4 h-4 mr-2" /> Create Gig</Button></Link>
        </div>
      ) : (
        <div className="grid gap-4">
          {gigs.map(gig => {
            const price = gig.packages?.basic?.price || 0;
            return (
              <div key={gig.id} className="bg-white rounded-xl border p-4 flex items-center gap-4 hover:shadow-sm transition-shadow">
                <div className="w-24 h-16 bg-gray-100 rounded-lg overflow-hidden flex-shrink-0">
                  {gig.images?.[0] ? <img src={gig.images[0]} alt="" className="w-full h-full object-cover" /> : <div className="w-full h-full flex items-center justify-center text-gray-400"><Package className="w-6 h-6" /></div>}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <h3 className="font-medium text-gray-900 truncate">{gig.title}</h3>
                    <GigStatusBadge status={gig.status} />
                  </div>
                  <div className="flex items-center gap-4 mt-1 text-sm text-gray-500">
                    <span className="flex items-center gap-1"><Eye className="w-3.5 h-3.5" /> {gig.impressions || 0}</span>
                    <span className="flex items-center gap-1"><Star className="w-3.5 h-3.5" /> {gig.rating_average?.toFixed(1) || "N/A"}</span>
                    <span>{gig.total_orders || 0} orders</span>
                    <span className="font-medium text-gray-900">From ${price}</span>
                  </div>
                </div>
                <DropdownMenu>
                  <DropdownMenuTrigger asChild><Button variant="ghost" size="icon"><MoreVertical className="w-4 h-4" /></Button></DropdownMenuTrigger>
                  <DropdownMenuContent align="end">
                    <DropdownMenuItem onClick={() => window.open(`/gig/${gig.id}`, '_blank')}><Eye className="w-4 h-4 mr-2" /> Preview</DropdownMenuItem>
                    <DropdownMenuItem asChild><Link to={`/seller/gigs/${gig.id}/edit`}><Edit className="w-4 h-4 mr-2" /> Edit</Link></DropdownMenuItem>
                    <DropdownMenuItem onClick={() => togglePause(gig)}>
                      {gig.status === 'paused' ? <><Play className="w-4 h-4 mr-2" /> Activate</> : <><Pause className="w-4 h-4 mr-2" /> Pause</>}
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={() => handleDelete(gig.id)} className="text-red-600"><Trash2 className="w-4 h-4 mr-2" /> Delete</DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

function GigStatusBadge({ status }) {
  const styles = { draft: "bg-gray-100 text-gray-600", pending_review: "bg-yellow-50 text-yellow-700", published: "bg-green-50 text-green-700", paused: "bg-orange-50 text-orange-700", rejected: "bg-red-50 text-red-700", featured: "bg-purple-50 text-purple-700" };
  return <span className={`inline-block px-2 py-0.5 rounded-full text-xs font-medium ${styles[status] || 'bg-gray-100 text-gray-600'}`}>{status?.replace(/_/g, ' ')}</span>;
}