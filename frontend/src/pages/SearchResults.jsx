import React, { useState, useEffect } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { base44 } from "@/api/base44Client";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Star, Briefcase, Filter, SlidersHorizontal } from "lucide-react";
import { motion } from "framer-motion";
import { Badge } from "@/components/ui/badge";

export default function SearchResults() {
  const [searchParams] = useSearchParams();
  const query = searchParams.get("q") || "";
  const [gigs, setGigs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [sortBy, setSortBy] = useState("relevance");
  const [priceRange, setPriceRange] = useState("all");

  useEffect(() => { loadGigs(); }, [query, sortBy]);

  const loadGigs = async () => {
    setLoading(true);
    try {
      const sortMap = { relevance: '-created_date', newest: '-created_date', rating: '-rating_average', price_low: 'created_date', price_high: '-created_date' };
      let all = await base44.entities.Gig.filter({ status: "published" }, sortMap[sortBy] || '-created_date', 50);
      if (query) {
        const q = query.toLowerCase();
        all = all.filter(g => g.title?.toLowerCase().includes(q) || g.tags?.some(t => t.toLowerCase().includes(q)) || g.description?.toLowerCase().includes(q));
      }
      if (priceRange === "0-50") all = all.filter(g => (g.packages?.basic?.price || 0) <= 50);
      else if (priceRange === "50-200") all = all.filter(g => { const p = g.packages?.basic?.price || 0; return p >= 50 && p <= 200; });
      else if (priceRange === "200+") all = all.filter(g => (g.packages?.basic?.price || 0) >= 200);
      setGigs(all);
    } catch {} finally { setLoading(false); }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8">
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-gray-900">
          {query ? `Results for "${query}"` : "All Services"}
        </h1>
        <p className="text-gray-500 mt-1">{gigs.length} services found</p>
      </div>

      <div className="flex flex-wrap items-center gap-3 mb-8">
        <Select value={sortBy} onValueChange={setSortBy}>
          <SelectTrigger className="w-40"><SlidersHorizontal className="w-4 h-4 mr-2" /><SelectValue placeholder="Sort By" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="relevance">Relevance</SelectItem>
            <SelectItem value="newest">Newest</SelectItem>
            <SelectItem value="rating">Best Rating</SelectItem>
          </SelectContent>
        </Select>
        <Select value={priceRange} onValueChange={(v) => { setPriceRange(v); }}>
          <SelectTrigger className="w-36"><SelectValue placeholder="Price" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Any Price</SelectItem>
            <SelectItem value="0-50">Under $50</SelectItem>
            <SelectItem value="50-200">$50 - $200</SelectItem>
            <SelectItem value="200+">$200+</SelectItem>
          </SelectContent>
        </Select>
        <Button variant="outline" onClick={loadGigs}><Filter className="w-4 h-4 mr-2" /> Apply</Button>
      </div>

      {loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
          {[1,2,3,4,5,6,7,8].map(i => <div key={i} className="bg-gray-100 rounded-xl h-72 animate-pulse" />)}
        </div>
      ) : gigs.length === 0 ? (
        <div className="text-center py-20">
          <Briefcase className="w-12 h-12 text-gray-300 mx-auto mb-4" />
          <h3 className="text-lg font-medium text-gray-900">No services found</h3>
          <p className="text-gray-500 mt-1">Try different keywords or browse categories</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
          {gigs.map(gig => {
            const price = gig.packages?.basic?.price || 0;
            return (
              <Link key={gig.id} to={`/gig/${gig.id}`}>
                <motion.div whileHover={{ y: -4 }} className="bg-white rounded-xl border border-gray-100 overflow-hidden hover:shadow-lg transition-all group">
                  <div className="aspect-video bg-gray-100 relative overflow-hidden">
                    {gig.images?.[0] ? (
                      <img src={gig.images[0]} alt={gig.title} className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300" />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-gray-400"><Briefcase className="w-8 h-8" /></div>
                    )}
                  </div>
                  <div className="p-4">
                    <h3 className="font-medium text-gray-900 text-sm line-clamp-2 mb-2">{gig.title}</h3>
                    <div className="flex items-center gap-1 mb-3">
                      <Star className="w-3.5 h-3.5 fill-yellow-400 text-yellow-400" />
                      <span className="text-sm font-medium">{gig.rating_average?.toFixed(1) || "New"}</span>
                      <span className="text-xs text-gray-400">({gig.total_reviews || 0})</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-xs text-gray-500">Starting at</span>
                      <span className="text-lg font-bold text-gray-900">${price}</span>
                    </div>
                  </div>
                </motion.div>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}