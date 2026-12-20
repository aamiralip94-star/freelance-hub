import React, { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import { base44 } from "@/api/base44Client";
import { Button } from "@/components/ui/button";
import { Heart, Trash2, Star, Briefcase, Loader2 } from "lucide-react";
import { useToast } from "@/components/ui/use-toast";

export default function Favorites() {
  const [favorites, setFavorites] = useState([]);
  const [gigs, setGigs] = useState([]);
  const [loading, setLoading] = useState(true);
  const { toast } = useToast();

  useEffect(() => { loadFavorites(); }, []);

  const loadFavorites = async () => {
    try {
      const u = await base44.auth.me();
      const favs = await base44.entities.Favorite.filter({ user_id: u.id }, '-created_date', 50);
      setFavorites(favs);
      const gigDetails = [];
      for (const f of favs) {
        try { const g = await base44.entities.Gig.get(f.gig_id); gigDetails.push({ ...g, fav_id: f.id }); } catch {}
      }
      setGigs(gigDetails);
    } catch {} finally { setLoading(false); }
  };

  const removeFavorite = async (favId, gigId) => {
    try {
      await base44.entities.Favorite.delete(favId);
      setGigs(gigs.filter(g => g.fav_id !== favId));
      toast({ title: "Removed from favorites" });
    } catch {}
  };

  if (loading) return <div className="flex items-center justify-center py-20"><Loader2 className="w-8 h-8 animate-spin text-primary" /></div>;

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold text-gray-900">My Favorites</h1>
      {gigs.length === 0 ? (
        <div className="text-center py-16 bg-white rounded-xl border">
          <Heart className="w-12 h-12 text-gray-300 mx-auto mb-3" />
          <h3 className="font-medium text-gray-900 mb-1">No favorites yet</h3>
          <p className="text-gray-500 text-sm mb-4">Browse services and save the ones you like</p>
          <Link to="/"><Button>Browse Services</Button></Link>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {gigs.map(gig => (
            <div key={gig.id} className="bg-white rounded-xl border overflow-hidden group">
              <Link to={`/gig/${gig.id}`}>
                <div className="aspect-video bg-gray-100 overflow-hidden">
                  {gig.images?.[0] ? <img src={gig.images[0]} alt="" className="w-full h-full object-cover group-hover:scale-105 transition-transform" /> : <div className="w-full h-full flex items-center justify-center text-gray-400"><Briefcase className="w-8 h-8" /></div>}
                </div>
              </Link>
              <div className="p-4">
                <Link to={`/gig/${gig.id}`}><h3 className="font-medium text-gray-900 text-sm line-clamp-2 mb-2 hover:text-primary">{gig.title}</h3></Link>
                <div className="flex items-center justify-between">
                  <span className="text-lg font-bold">${gig.packages?.basic?.price || 0}</span>
                  <Button variant="ghost" size="icon" onClick={() => removeFavorite(gig.fav_id, gig.id)}><Trash2 className="w-4 h-4 text-red-500" /></Button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}