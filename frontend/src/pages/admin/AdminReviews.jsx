import React, { useState, useEffect } from "react";
import { base44 } from "@/api/base44Client";
import { Button } from "@/components/ui/button";
import { Star, Trash2, Eye, Loader2 } from "lucide-react";
import { useToast } from "@/components/ui/use-toast";
import moment from "moment";

export default function AdminReviews() {
  const [reviews, setReviews] = useState([]);
  const [loading, setLoading] = useState(true);
  const { toast } = useToast();

  useEffect(() => { base44.entities.Review.list('-created_date', 50).then(setReviews).catch(() => {}).finally(() => setLoading(false)); }, []);

  const removeReview = async (id) => {
    if (!confirm("Remove this review?")) return;
    try {
      await base44.entities.Review.update(id, { status: "removed" });
      setReviews(reviews.map(r => r.id === id ? { ...r, status: "removed" } : r));
      toast({ title: "Review removed" });
    } catch (err) { toast({ title: "Error", description: err.message, variant: "destructive" }); }
  };

  if (loading) return <div className="flex items-center justify-center py-20"><Loader2 className="w-8 h-8 animate-spin text-primary" /></div>;

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold text-gray-900">Reviews</h1>
      <div className="bg-white rounded-xl border">
        <div className="divide-y">
          {reviews.length === 0 ? (
            <div className="p-12 text-center"><Star className="w-12 h-12 text-gray-300 mx-auto mb-3" /><p className="text-gray-500">No reviews yet</p></div>
          ) : reviews.map(r => (
            <div key={r.id} className="p-4 flex items-start justify-between">
              <div>
                <div className="flex items-center gap-2 mb-1">
                  <div className="flex">{[1,2,3,4,5].map(s => <Star key={s} className={`w-3.5 h-3.5 ${s <= r.rating ? 'fill-yellow-400 text-yellow-400' : 'text-gray-200'}`} />)}</div>
                  <span className={`text-xs px-2 py-0.5 rounded-full ${r.status === 'removed' ? 'bg-red-50 text-red-700' : r.status === 'flagged' ? 'bg-yellow-50 text-yellow-700' : 'bg-green-50 text-green-700'}`}>{r.status}</span>
                </div>
                <p className="text-sm text-gray-700">{r.comment}</p>
                <p className="text-xs text-gray-400 mt-1">{moment(r.created_date).format("MMM D, YYYY")}</p>
              </div>
              {r.status !== "removed" && (
                <Button variant="ghost" size="icon" onClick={() => removeReview(r.id)}><Trash2 className="w-4 h-4 text-red-500" /></Button>
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}