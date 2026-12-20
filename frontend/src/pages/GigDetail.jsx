import React, { useState, useEffect } from "react";
import { useParams, useNavigate, Link } from "react-router-dom";
import { base44 } from "@/api/base44Client";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Star, Clock, RefreshCcw, Check, Heart, Share2, MessageSquare, ChevronRight, User, MapPin, Calendar, Loader2 } from "lucide-react";
import { useToast } from "@/components/ui/use-toast";

import {ReportButton} from "@/pages/PlatformTools";
export default function GigDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { toast } = useToast();
  const [gig, setGig] = useState(null);
  const [seller, setSeller] = useState(null);
  const [reviews, setReviews] = useState([]);
  const [selectedPackage, setSelectedPackage] = useState("basic");
  const [loading, setLoading] = useState(true);
  const [ordering, setOrdering] = useState(false);
  const [currentUser, setCurrentUser] = useState(null);
  const [isFavorited, setIsFavorited] = useState(false);
  const [contacting, setContacting] = useState(false);
  const [activeImage, setActiveImage] = useState(0);

  useEffect(() => { loadGig(); }, [id]);

  const loadGig = async () => {
    setLoading(true);
    try {
      const g = await base44.entities.Gig.get(id);
      setGig(g);
      if (g.seller_profile_id) {
        try { const sp = await base44.entities.SellerProfile.get(g.seller_profile_id); setSeller(sp); } catch {}
      }
      const revs = await base44.entities.Review.filter({ gig_id: id, status: "active" }, '-created_date', 10);
      setReviews(revs);
      if (base44.auth.hasToken()) {
        try {
          const u = await base44.auth.me();
          setCurrentUser(u);
          const favs = await base44.entities.Favorite.filter({ user_id: u.id, gig_id: id });
          setIsFavorited(favs.length > 0);
        } catch {}
      }
    } catch { navigate("/"); } finally { setLoading(false); }
  };

  const handleOrder = async () => {
    if (!currentUser) { navigate("/login"); return; }
    navigate(`/checkout?gig=${gig.id}&package=${selectedPackage}`);
  };

  const toggleFavorite = async () => {
    if (!currentUser) { navigate("/login"); return; }
    try {
      if (isFavorited) {
        const favs = await base44.entities.Favorite.filter({ user_id: currentUser.id, gig_id: id });
        if (favs.length > 0) await base44.entities.Favorite.delete(favs[0].id);
        setIsFavorited(false);
      } else {
        await base44.entities.Favorite.create({ user_id: currentUser.id, gig_id: id });
        setIsFavorited(true);
      }
    } catch {}
  };

  const handleContact = async () => {
    if (!currentUser) { navigate("/login"); return; }
    if (!gig?.seller_id) { toast({ title: "Error", description: "Seller not found", variant: "destructive" }); return; }
    if (gig.seller_id === currentUser.id) {
      toast({ title: "Cannot message yourself", variant: "destructive" });
      return;
    }
    setContacting(true);
    try {
      const conv = await base44.api.startConversation({ userId: gig.seller_id, gigId: gig.id });
      navigate(`/inbox?c=${conv.id}`);
    } catch (err) {
      toast({ title: "Could not start conversation", description: err.message, variant: "destructive" });
    } finally { setContacting(false); }
  };

  if (loading) return <div className="flex items-center justify-center py-32"><Loader2 className="w-8 h-8 animate-spin text-primary" /></div>;
  if (!gig) return null;

  const pkg = gig.packages?.[selectedPackage] || {};

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8">
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        {/* Left Content */}
        <div className="lg:col-span-2 space-y-6">
          <div>
            <h1 className="text-2xl sm:text-3xl font-bold text-gray-900 mb-3">{gig.title}</h1>
            {gig.is_editor_pick&&<span className="text-xs text-primary font-semibold">Platform editor pick</span>}
            <ReportButton type="gig" id={gig.id}/>
            {seller && (
              <Link to={`/seller-profile/${seller.id}`} className="flex items-center gap-3 mb-4">
                <div className="w-10 h-10 bg-primary/10 text-primary rounded-full flex items-center justify-center text-sm font-semibold">
                  {seller.display_name?.charAt(0)?.toUpperCase()}
                </div>
                <div>
                  <span className="font-medium text-gray-900 text-sm">{seller.display_name}</span>
                  <div className="flex items-center gap-2 text-xs text-gray-500">
                    <div className="flex items-center gap-0.5"><Star className="w-3 h-3 fill-yellow-400 text-yellow-400" /> {seller.rating_average?.toFixed(1) || "New"}</div>
                    <span>•</span>
                    <span>{seller.total_orders || 0} orders</span>
                  </div>
                </div>
              </Link>
            )}
          </div>

          {/* Gallery */}
          <div className="space-y-3">
            <div className="aspect-video bg-gray-100 rounded-xl overflow-hidden">
              {gig.images?.[activeImage] ? (
                <img src={gig.images[activeImage]} alt={gig.title} className="w-full h-full object-cover" />
              ) : (
                <div className="w-full h-full flex items-center justify-center text-gray-400"><User className="w-16 h-16" /></div>
              )}
            </div>
            {gig.images?.length > 1 && (
              <div className="flex gap-2 overflow-x-auto">
                {gig.images.map((img, i) => (
                  <button key={i} onClick={() => setActiveImage(i)} className={`w-20 h-14 rounded-lg overflow-hidden border-2 flex-shrink-0 ${activeImage === i ? 'border-primary' : 'border-transparent'}`}>
                    <img src={img} alt="" className="w-full h-full object-cover" />
                  </button>
                ))}
              </div>
            )}
          </div>

          {gig.video_url&&<video className="w-full rounded-xl border max-h-96" src={gig.video_url} controls preload="metadata"/>}
          {/* Description */}
          <div className="bg-white rounded-xl border p-6">
            <h2 className="text-lg font-semibold text-gray-900 mb-4">About This Gig</h2>
            <div className="prose prose-sm text-gray-600 max-w-none whitespace-pre-line">{gig.description || "No description provided."}</div>
          </div>

          {/* FAQ */}
          {gig.faq?.length > 0 && (
            <div className="bg-white rounded-xl border p-6">
              <h2 className="text-lg font-semibold text-gray-900 mb-4">FAQ</h2>
              <div className="space-y-4">
                {gig.faq.map((f, i) => (
                  <div key={i}>
                    <h4 className="font-medium text-gray-900 text-sm">{f.question}</h4>
                    <p className="text-sm text-gray-500 mt-1">{f.answer}</p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Reviews */}
          <div className="bg-white rounded-xl border p-6">
            <h2 className="text-lg font-semibold text-gray-900 mb-4">Reviews ({reviews.length})</h2>
            {reviews.length === 0 ? (
              <p className="text-gray-500 text-sm">No reviews yet.</p>
            ) : (
              <div className="space-y-6">
                {reviews.map(r => (
                  <div key={r.id} className="border-b pb-4 last:border-0">
                    <div className="flex items-center gap-2 mb-2">
                      <div className="flex">{[1,2,3,4,5].map(s => <Star key={s} className={`w-3.5 h-3.5 ${s <= r.rating ? 'fill-yellow-400 text-yellow-400' : 'text-gray-200'}`} />)}</div>
                      <span className="text-sm font-medium">{r.rating}</span>
                    </div>
                    <p className="text-sm text-gray-600">{r.comment}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Right Sidebar - Package Selection */}
        <div className="lg:col-span-1">
          <div className="sticky top-20 space-y-4">
            <div className="bg-white rounded-xl border overflow-hidden">
              <Tabs value={selectedPackage} onValueChange={setSelectedPackage}>
                <TabsList className="w-full grid grid-cols-3 rounded-none h-12">
                  {gig.packages?.basic && <TabsTrigger value="basic" className="text-xs sm:text-sm">Basic</TabsTrigger>}
                  {gig.packages?.standard && <TabsTrigger value="standard" className="text-xs sm:text-sm">Standard</TabsTrigger>}
                  {gig.packages?.premium && <TabsTrigger value="premium" className="text-xs sm:text-sm">Premium</TabsTrigger>}
                </TabsList>
              </Tabs>
              <div className="p-6">
                <div className="flex items-center justify-between mb-2">
                  <h3 className="font-semibold text-gray-900">{pkg.name || selectedPackage}</h3>
                  <span className="text-2xl font-bold text-gray-900">${pkg.price || 0}</span>
                </div>
                <p className="text-sm text-gray-500 mb-4">{pkg.description || ""}</p>
                <div className="flex items-center gap-4 mb-4 text-sm text-gray-600">
                  <div className="flex items-center gap-1"><Clock className="w-4 h-4" />{pkg.delivery_days || 3} day delivery</div>
                  <div className="flex items-center gap-1"><RefreshCcw className="w-4 h-4" />{pkg.revisions || 1} revision{(pkg.revisions || 1) > 1 ? 's' : ''}</div>
                </div>
                {pkg.features?.length > 0 && (
                  <ul className="space-y-2 mb-6">
                    {pkg.features.map((f, i) => (
                      <li key={i} className="flex items-start gap-2 text-sm text-gray-600">
                        <Check className="w-4 h-4 text-primary mt-0.5 flex-shrink-0" />{f}
                      </li>
                    ))}
                  </ul>
                )}
                <Button className="w-full h-12 text-base" onClick={handleOrder} disabled={ordering}>
                  {ordering ? <><Loader2 className="w-4 h-4 mr-2 animate-spin" />Processing...</> : `Continue ($${pkg.price || 0})`}
                </Button>
              </div>
            </div>

            <div className="flex gap-2">
              <Button variant="outline" className="flex-1" onClick={toggleFavorite}>
                <Heart className={`w-4 h-4 mr-2 ${isFavorited ? 'fill-red-500 text-red-500' : ''}`} />
                {isFavorited ? "Saved" : "Save"}
              </Button>
              <Button variant="outline" className="flex-1" onClick={handleContact} disabled={contacting}>
                {contacting ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <MessageSquare className="w-4 h-4 mr-2" />}
                Contact
              </Button>
            </div>

            {/* Seller Card */}
            {seller && (
              <div className="bg-white rounded-xl border p-5">
                <div className="text-center mb-4">
                  <div className="w-16 h-16 bg-primary/10 text-primary rounded-full flex items-center justify-center mx-auto text-xl font-bold mb-2">
                    {seller.display_name?.charAt(0)?.toUpperCase()}
                  </div>
                  <h4 className="font-semibold">{seller.display_name}</h4>
                  <p className="text-sm text-gray-500">{seller.tagline}</p>
                </div>
                <div className="grid grid-cols-2 gap-3 text-center text-sm border-t pt-4">
                  <div><div className="font-semibold text-gray-900">{seller.total_orders || 0}</div><div className="text-gray-500 text-xs">Orders</div></div>
                  <div><div className="font-semibold text-gray-900">{seller.rating_average?.toFixed(1) || "N/A"}</div><div className="text-gray-500 text-xs">Rating</div></div>
                </div>
                <Link to={`/seller-profile/${seller.id}`}>
                  <Button variant="outline" className="w-full mt-4" size="sm">View Profile</Button>
                </Link>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}