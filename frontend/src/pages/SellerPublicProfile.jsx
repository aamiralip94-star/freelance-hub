import React, { useState, useEffect } from "react";
import { useParams, Link } from "react-router-dom";
import { base44 } from "@/api/base44Client";
import { Star, MapPin, Clock, CheckCircle, Briefcase, Loader2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";

export default function SellerPublicProfile() {
  const { id } = useParams();
  const [seller, setSeller] = useState(null);
  const [gigs, setGigs] = useState([]);
  const [reviews, setReviews] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => { loadProfile(); }, [id]);

  const loadProfile = async () => {
    try {
      const s = await base44.entities.SellerProfile.get(id);
      setSeller(s);
      const g = await base44.entities.Gig.filter({ seller_profile_id: id, status: "published" }, '-created_date', 20);
      setGigs(g);
      const r = await base44.entities.Review.filter({ seller_id: s.user_id, status: "active" }, '-created_date', 10);
      setReviews(r);
    } catch {} finally { setLoading(false); }
  };

  if (loading) return <div className="flex items-center justify-center py-32"><Loader2 className="w-8 h-8 animate-spin text-primary" /></div>;
  if (!seller) return <div className="text-center py-20"><p>Seller not found</p></div>;

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-8">
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        <div className="space-y-6">
          <div className="bg-white rounded-xl border p-6 text-center">
            <div className="w-24 h-24 bg-primary/10 text-primary rounded-full flex items-center justify-center mx-auto text-3xl font-bold mb-4">
              {seller.display_name?.charAt(0)?.toUpperCase()}
            </div>
            <h1 className="text-xl font-bold text-gray-900">{seller.display_name}</h1>
            <p className="text-gray-500 text-sm mt-1">{seller.tagline}</p>
            <div className="flex items-center justify-center gap-2 mt-3">
              <div className="flex items-center gap-1"><Star className="w-4 h-4 fill-yellow-400 text-yellow-400" /><span className="font-semibold">{seller.rating_average?.toFixed(1) || "New"}</span></div>
              <span className="text-gray-300">•</span>
              <span className="text-sm text-gray-500">{seller.total_reviews || 0} reviews</span>
            </div>
            {seller.country && <div className="flex items-center justify-center gap-1 mt-2 text-sm text-gray-500"><MapPin className="w-3.5 h-3.5" />{seller.country}</div>}
            <div className="flex items-center justify-center gap-1 mt-1 text-sm text-gray-500"><Clock className="w-3.5 h-3.5" />Avg. Response: {seller.response_time_hours || 24}h</div>

            <Badge variant="outline" className="mt-3 capitalize">{seller.level?.replace(/_/g, ' ')}</Badge>
          </div>

          {seller.bio && (
            <div className="bg-white rounded-xl border p-6">
              <h3 className="font-semibold text-gray-900 mb-3">About</h3>
              <p className="text-sm text-gray-600 whitespace-pre-line">{seller.bio}</p>
            </div>
          )}

          {seller.skills?.length > 0 && (
            <div className="bg-white rounded-xl border p-6">
              <h3 className="font-semibold text-gray-900 mb-3">Skills</h3>
              <div className="flex flex-wrap gap-2">
                {seller.skills.map((s, i) => <Badge key={i} variant="secondary">{s}</Badge>)}
              </div>
            </div>
          )}
        </div>

        <div className="lg:col-span-2 space-y-6">
          <div>
            <h2 className="text-lg font-semibold text-gray-900 mb-4">Services ({gigs.length})</h2>
            {gigs.length === 0 ? (
              <div className="bg-white rounded-xl border p-8 text-center"><p className="text-gray-500">No services listed yet</p></div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {gigs.map(gig => (
                  <Link key={gig.id} to={`/gig/${gig.id}`} className="bg-white rounded-xl border overflow-hidden hover:shadow-md transition-shadow group">
                    <div className="aspect-video bg-gray-100 overflow-hidden">
                      {gig.images?.[0] ? <img src={gig.images[0]} alt="" className="w-full h-full object-cover group-hover:scale-105 transition-transform" /> : <div className="w-full h-full flex items-center justify-center text-gray-400"><Briefcase className="w-8 h-8" /></div>}
                    </div>
                    <div className="p-4">
                      <h3 className="font-medium text-sm text-gray-900 line-clamp-2 mb-2">{gig.title}</h3>
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-1"><Star className="w-3.5 h-3.5 fill-yellow-400 text-yellow-400" /><span className="text-sm">{gig.rating_average?.toFixed(1) || "New"}</span></div>
                        <span className="font-bold">${gig.packages?.basic?.price || 0}</span>
                      </div>
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </div>

          <div>
            <h2 className="text-lg font-semibold text-gray-900 mb-4">Reviews ({reviews.length})</h2>
            {reviews.length === 0 ? (
              <div className="bg-white rounded-xl border p-8 text-center"><p className="text-gray-500">No reviews yet</p></div>
            ) : (
              <div className="space-y-3">
                {reviews.map(r => (
                  <div key={r.id} className="bg-white rounded-xl border p-4">
                    <div className="flex items-center gap-2 mb-2">
                      <div className="flex">{[1,2,3,4,5].map(s => <Star key={s} className={`w-3.5 h-3.5 ${s <= r.rating ? 'fill-yellow-400 text-yellow-400' : 'text-gray-200'}`} />)}</div>
                    </div>
                    <p className="text-sm text-gray-600">{r.comment}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}