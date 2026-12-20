import React, { useState, useEffect } from "react";
import { Link, useNavigate } from "react-router-dom";
import { base44 } from "@/api/base44Client";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Search, Star, ArrowRight, Shield, Clock, CheckCircle, Users, Briefcase, TrendingUp, Palette, Code, Megaphone, PenTool, Video, Music, BarChart3, Cpu } from "lucide-react";
import { motion } from "framer-motion";
import { useLanguage } from "@/lib/LanguageContext";

const defaultCategories = [
  { name: "Graphics & Design", slug: "graphics-design", icon: Palette, color: "bg-pink-50 text-pink-600" },
  { name: "Programming & Tech", slug: "programming-tech", icon: Code, color: "bg-blue-50 text-blue-600" },
  { name: "Digital Marketing", slug: "digital-marketing", icon: Megaphone, color: "bg-orange-50 text-orange-600" },
  { name: "Writing & Translation", slug: "writing-translation", icon: PenTool, color: "bg-purple-50 text-purple-600" },
  { name: "Video & Animation", slug: "video-animation", icon: Video, color: "bg-red-50 text-red-600" },
  { name: "Music & Audio", slug: "music-audio", icon: Music, color: "bg-indigo-50 text-indigo-600" },
  { name: "Business", slug: "business", icon: BarChart3, color: "bg-green-50 text-green-600" },
  { name: "AI Services", slug: "ai-services", icon: Cpu, color: "bg-cyan-50 text-cyan-600" },
];

export default function Home() {
  const [categories,setCategories]=useState(defaultCategories);
  const [searchQuery, setSearchQuery] = useState("");
  const [featuredGigs, setFeaturedGigs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [stats,setStats]=useState({});
  const navigate = useNavigate();
  const { t } = useLanguage();

  useEffect(() => {
    loadData();
  }, []);

  const loadData = async () => {
    try {
      base44.entities.Category.list('order',200).then(rows=>setCategories(rows.map(c=>({...c,icon:defaultCategories.find(d=>d.slug===c.slug)?.icon||Briefcase,color:defaultCategories.find(d=>d.slug===c.slug)?.color||'bg-gray-50 text-gray-700'})))).catch(()=>{});
      base44.api.getStatistics().then(setStats).catch(()=>{});
      const gigs = await base44.entities.Gig.filter({ status: {$in:['published','featured']} }, '-created_date', 8);
      setFeaturedGigs(gigs);
    } catch {} finally { setLoading(false); }
  };

  const handleSearch = (e) => {
    e.preventDefault();
    if (searchQuery.trim()) navigate(`/search?q=${encodeURIComponent(searchQuery.trim())}`);
  };

  return (
    <div>
      {stats.demo_mode&&<p className="bg-amber-50 text-amber-900 text-sm text-center p-2">Local demo: sample accounts, listings and ratings. No live payments are enabled.</p>}
      {/* Hero Section */}
      <section className="relative bg-gradient-to-br from-gray-900 via-gray-800 to-gray-900 text-white overflow-hidden">
        <div className="absolute inset-0 bg-[url('https://images.unsplash.com/photo-1522071820081-009f0129c71c?w=1920')] bg-cover bg-center opacity-10" />
        <div className="relative max-w-7xl mx-auto px-4 sm:px-6 py-20 sm:py-32">
          <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6 }} className="max-w-3xl mx-auto text-center">
            <h1 className="text-4xl sm:text-5xl lg:text-6xl font-bold leading-tight mb-6">
              {t('find_talent')}
            </h1>
            <p className="text-lg sm:text-xl text-gray-300 mb-8 max-w-2xl mx-auto">
              {t('find_subtitle')}
            </p>
            <form onSubmit={handleSearch} className="max-w-2xl mx-auto flex">
              <div className="relative flex-1">
                <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
                <input type="text" value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder='Try "website design", "logo", "SEO"...'
                  className="w-full pl-12 pr-4 py-4 rounded-l-xl text-gray-900 text-base focus:outline-none" />
              </div>
              <Button type="submit" size="lg" className="rounded-l-none rounded-r-xl px-8 h-auto text-base">Search</Button>
            </form>
            <div className="mt-6 flex flex-wrap justify-center gap-2 text-sm text-gray-400">
              <span>Popular:</span>
              {["Web Design", "Logo Design", "WordPress", "AI", "SEO"].map(t => (
                <Link key={t} to={`/search?q=${t}`} className="px-3 py-1 bg-white/10 rounded-full hover:bg-white/20 transition-colors">{t}</Link>
              ))}
            </div>
          </motion.div>
        </div>
        <div className="relative max-w-7xl mx-auto px-4 sm:px-6 pb-12">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 sm:gap-6 max-w-3xl mx-auto">
            {[
              { label: "Active Freelancers", value: stats.activeFreelancers??"—", icon: Users },
              { label: "Completed Orders", value: stats.completedOrders??"—", icon: CheckCircle },
              { label: "5-Star Reviews", value: stats.fiveStarReviews??"—", icon: Star },
              { label: "Categories", value: stats.categories??"—", icon: Briefcase },
            ].map((stat) => (
              <div key={stat.label} className="text-center">
                <div className="text-2xl sm:text-3xl font-bold text-white">{stat.value}</div>
                <div className="text-xs sm:text-sm text-gray-400 mt-1">{stat.label}</div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Categories */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 py-16">
        <div className="text-center mb-10">
          <h2 className="text-2xl sm:text-3xl font-bold text-gray-900">{t('browse_categories')}</h2>
          <p className="mt-2 text-gray-500">{t('browse_categories')}</p>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
          {categories.map((cat) => (
            <Link key={cat.slug} to={`/categories/${cat.slug}`}>
              <motion.div whileHover={{ y: -4 }} className="p-6 bg-white rounded-xl border border-gray-100 hover:shadow-lg transition-all text-center group">
                <div className={`w-14 h-14 rounded-xl ${cat.color} flex items-center justify-center mx-auto mb-4`}>
                  <cat.icon className="w-6 h-6" />
                </div>
                <h3 className="font-semibold text-gray-900 text-sm group-hover:text-primary transition-colors">{cat.name}</h3>
              </motion.div>
            </Link>
          ))}
        </div>
      </section>

      {/* Featured Gigs */}
      <section className="bg-white py-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-6">
          <div className="flex items-center justify-between mb-10">
            <div>
              <h2 className="text-2xl sm:text-3xl font-bold text-gray-900">{t('featured_gigs')}</h2>
              <p className="mt-2 text-gray-500">{t('featured_gigs')}</p>
            </div>
            <Link to="/search"><Button variant="outline">{t('view_all_gigs')} <ArrowRight className="w-4 h-4 ml-1" /></Button></Link>
          </div>
          {loading ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
              {[1,2,3,4].map(i => (
                <div key={i} className="bg-gray-100 rounded-xl h-72 animate-pulse" />
              ))}
            </div>
          ) : featuredGigs.length === 0 ? (
            <div className="text-center py-16">
              <p className="text-gray-500 mb-4">No services listed yet. Be the first!</p>
              <Link to="/become-seller"><Button>Become a Seller</Button></Link>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
              {featuredGigs.map(gig => (
                <GigCard key={gig.id} gig={gig} />
              ))}
            </div>
          )}
        </div>
      </section>

      {/* How It Works */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 py-16">
        <div className="text-center mb-12">
          <h2 className="text-2xl sm:text-3xl font-bold text-gray-900">{t('how_it_works')}</h2>
          <p className="mt-2 text-gray-500">Get your project done in 3 simple steps</p>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
          {[
            { step: "1", title: "Find a Service", desc: "Browse services and discuss your project with a freelancer.", icon: Search },
            { step: "2", title: "Place Your Order", desc: "Select a package, share your requirements, and make a secure payment through our platform.", icon: Shield },
            { step: "3", title: "Get Results", desc: "Receive your work, request revisions if needed, and approve to release payment.", icon: CheckCircle },
          ].map((item) => (
            <motion.div key={item.step} whileHover={{ y: -4 }} className="text-center p-8 bg-white rounded-xl border border-gray-100">
              <div className="w-16 h-16 bg-primary/10 text-primary rounded-2xl flex items-center justify-center mx-auto mb-5">
                <item.icon className="w-7 h-7" />
              </div>
              <h3 className="text-lg font-semibold text-gray-900 mb-2">{item.title}</h3>
              <p className="text-gray-500 text-sm leading-relaxed">{item.desc}</p>
            </motion.div>
          ))}
        </div>
      </section>

      {/* CTA */}
      <section className="bg-primary">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-16 text-center">
          <h2 className="text-2xl sm:text-3xl font-bold text-white mb-4">Ready to get started?</h2>
          <p className="text-white/80 mb-8 max-w-lg mx-auto">Connect with freelancers and clients to build your next project.</p>
          <div className="flex flex-col sm:flex-row gap-3 justify-center">
            <Link to="/register"><Button size="lg" variant="secondary" className="px-8">Find Talent</Button></Link>
            <Link to="/become-seller"><Button size="lg" variant="outline" className="px-8 text-white border-white hover:bg-white/10">{t('become_seller')}</Button></Link>
          </div>
        </div>
      </section>
    </div>
  );
}

function GigCard({ gig }) {
  const price = gig.packages?.basic?.price || 0;
  return (
    <Link to={`/gig/${gig.id}`}>
      <motion.div whileHover={{ y: -4 }} className="bg-white rounded-xl border border-gray-100 overflow-hidden hover:shadow-lg transition-all group">
        <div className="aspect-video bg-gray-100 relative overflow-hidden">
          {gig.images?.[0] ? (
            <img src={gig.images[0]} alt={gig.title} className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300" />
          ) : (
            <div className="w-full h-full flex items-center justify-center text-gray-400">
              <Briefcase className="w-8 h-8" />
            </div>
          )}
          {gig.is_featured && <Badge className="absolute top-2 left-2 bg-yellow-500 text-white">Featured</Badge>}
        </div>
        <div className="p-4">
          <h3 className="font-medium text-gray-900 text-sm line-clamp-2 mb-2 group-hover:text-primary transition-colors">{gig.title}</h3>
          <div className="flex items-center gap-1 mb-3">
            <Star className="w-3.5 h-3.5 fill-yellow-400 text-yellow-400" />
            <span className="text-sm font-medium text-gray-900">{gig.rating_average?.toFixed(1) || "New"}</span>
            <span className="text-xs text-gray-400">({gig.total_reviews || 0})</span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-xs text-gray-500 uppercase tracking-wide">Starting at</span>
            <span className="text-lg font-bold text-gray-900">${price}</span>
          </div>
        </div>
      </motion.div>
    </Link>
  );
}