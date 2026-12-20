import React, { useState, useEffect } from "react";
import { useParams, Link } from "react-router-dom";
import { base44 } from "@/api/base44Client";
import { Star, Briefcase, Loader2 } from "lucide-react";
import { motion } from "framer-motion";

const categoryNames = {
  "graphics-design": "Graphics & Design",
  "programming-tech": "Programming & Tech",
  "digital-marketing": "Digital Marketing",
  "writing-translation": "Writing & Translation",
  "video-animation": "Video & Animation",
  "music-audio": "Music & Audio",
  "business": "Business",
  "ai-services": "AI Services",
};

export default function CategoryPage() {
  const { slug } = useParams();
  const [categoryTitle,setCategoryTitle]=useState("");
  const [gigs, setGigs] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => { loadGigs(); }, [slug]);

  const loadGigs = async () => {
    setLoading(true);
    try {
      const cats=await base44.entities.Category.filter({slug});setCategoryTitle(cats[0]?.name||slug);
      const all = await base44.entities.Gig.filter({ status: {$in:['published','featured']}, category_id: slug }, '-created_date', 50);
      setGigs(all);
    } catch {} finally { setLoading(false); }
  };

  const categoryName = categoryTitle || categoryNames[slug] || slug;

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8">
      <div className="mb-8">
        <h1 className="text-2xl sm:text-3xl font-bold text-gray-900">{categoryName}</h1>
        <p className="text-gray-500 mt-1">{gigs.length} services available</p>
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-20"><Loader2 className="w-8 h-8 animate-spin text-primary" /></div>
      ) : gigs.length === 0 ? (
        <div className="text-center py-20">
          <Briefcase className="w-12 h-12 text-gray-300 mx-auto mb-4" />
          <h3 className="text-lg font-medium text-gray-900">No services in this category yet</h3>
          <p className="text-gray-500 mt-1">Check back later or browse other categories</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
          {gigs.map(gig => (
            <Link key={gig.id} to={`/gig/${gig.id}`}>
              <motion.div whileHover={{ y: -4 }} className="bg-white rounded-xl border overflow-hidden hover:shadow-lg transition-all group">
                <div className="aspect-video bg-gray-100 overflow-hidden">
                  {gig.images?.[0] ? <img src={gig.images[0]} alt="" className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300" /> : <div className="w-full h-full flex items-center justify-center text-gray-400"><Briefcase className="w-8 h-8" /></div>}
                </div>
                <div className="p-4">
                  <h3 className="font-medium text-gray-900 text-sm line-clamp-2 mb-2">{gig.title}</h3>
                  <div className="flex items-center gap-1 mb-3"><Star className="w-3.5 h-3.5 fill-yellow-400 text-yellow-400" /><span className="text-sm font-medium">{gig.rating_average?.toFixed(1) || "New"}</span></div>
                  <div className="flex items-center justify-between"><span className="text-xs text-gray-500">Starting at</span><span className="text-lg font-bold">${gig.packages?.basic?.price || 0}</span></div>
                </div>
              </motion.div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}