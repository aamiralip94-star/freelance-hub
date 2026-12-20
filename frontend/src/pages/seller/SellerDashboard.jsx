import React, { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import { base44 } from "@/api/base44Client";
import { Button } from "@/components/ui/button";
import { DollarSign, ShoppingBag, Star, TrendingUp, Clock, CheckCircle, Package, ArrowRight, Loader2, Eye } from "lucide-react";
import moment from "moment";

export default function SellerDashboard() {
  const [user, setUser] = useState(null);
  const [profile, setProfile] = useState(null);
  const [wallet, setWallet] = useState(null);
  const [orders, setOrders] = useState([]);
  const [gigs, setGigs] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => { loadData(); }, []);

  const loadData = async () => {
    try {
      const u = await base44.auth.me();
      setUser(u);
      const sp = await base44.entities.SellerProfile.filter({ user_id: u.id });
      if (sp.length > 0) setProfile(sp[0]);
      const w = await base44.entities.Wallet.filter({ user_id: u.id });
      if (w.length > 0) setWallet(w[0]);
      const o = await base44.entities.Order.filter({ seller_id: u.id }, '-created_date', 10);
      setOrders(o);
      const g = await base44.entities.Gig.filter({ seller_id: u.id }, '-created_date', 10);
      setGigs(g);
    } catch {} finally { setLoading(false); }
  };

  if (loading) return <div className="flex items-center justify-center py-20"><Loader2 className="w-8 h-8 animate-spin text-primary" /></div>;

  const activeOrders = orders.filter(o => !["completed","cancelled","refunded"].includes(o.status));
  const completedOrders = orders.filter(o => o.status === "completed");
  const publishedGigs = gigs.filter(g => g.status === "published");

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Seller Dashboard</h1>
          <p className="text-gray-500 mt-1">Welcome back, {profile?.display_name || user?.full_name}</p>
        </div>
        <Link to="/seller/gigs/new"><Button>Create Gig</Button></Link>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: "Available Balance", value: `$${wallet?.available_balance?.toFixed(2) || '0.00'}`, icon: DollarSign, color: "text-green-600 bg-green-50" },
          { label: "In Escrow", value: `$${wallet?.escrow_balance?.toFixed(2) || '0.00'}`, icon: Clock, color: "text-yellow-600 bg-yellow-50" },
          { label: "Active Orders", value: activeOrders.length, icon: ShoppingBag, color: "text-blue-600 bg-blue-50" },
          { label: "Rating", value: profile?.rating_average?.toFixed(1) || "N/A", icon: Star, color: "text-purple-600 bg-purple-50" },
        ].map(s => (
          <div key={s.label} className="bg-white rounded-xl border p-5">
            <div className={`w-10 h-10 rounded-lg flex items-center justify-center ${s.color} mb-3`}>
              <s.icon className="w-5 h-5" />
            </div>
            <div className="text-2xl font-bold text-gray-900">{s.value}</div>
            <div className="text-sm text-gray-500">{s.label}</div>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Recent Orders */}
        <div className="bg-white rounded-xl border p-6">
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-semibold text-gray-900">Recent Orders</h2>
            <Link to="/seller/orders"><Button variant="ghost" size="sm">View All <ArrowRight className="w-4 h-4 ml-1" /></Button></Link>
          </div>
          {orders.length === 0 ? (
            <div className="text-center py-8">
              <Package className="w-10 h-10 text-gray-300 mx-auto mb-3" />
              <p className="text-sm text-gray-500">No orders yet. Share your gigs to get started!</p>
            </div>
          ) : (
            <div className="space-y-3">
              {orders.slice(0, 5).map(order => (
                <Link key={order.id} to={`/seller/orders/${order.id}`} className="flex items-center justify-between p-3 rounded-lg hover:bg-gray-50">
                  <div>
                    <p className="text-sm font-medium text-gray-900 truncate max-w-[200px]">{order.gig_title}</p>
                    <p className="text-xs text-gray-400">{moment(order.created_date).fromNow()}</p>
                  </div>
                  <div className="text-right">
                    <StatusBadge status={order.status} />
                    <p className="text-sm font-semibold mt-1">${order.seller_earnings?.toFixed(2)}</p>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </div>

        {/* My Gigs */}
        <div className="bg-white rounded-xl border p-6">
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-semibold text-gray-900">My Gigs</h2>
            <Link to="/seller/gigs"><Button variant="ghost" size="sm">View All <ArrowRight className="w-4 h-4 ml-1" /></Button></Link>
          </div>
          {gigs.length === 0 ? (
            <div className="text-center py-8">
              <Package className="w-10 h-10 text-gray-300 mx-auto mb-3" />
              <p className="text-sm text-gray-500 mb-3">Create your first gig</p>
              <Link to="/seller/gigs/new"><Button size="sm">Create Gig</Button></Link>
            </div>
          ) : (
            <div className="space-y-3">
              {gigs.slice(0, 5).map(gig => (
                <Link key={gig.id} to={`/seller/gigs/${gig.id}/edit`} className="flex items-center justify-between p-3 rounded-lg hover:bg-gray-50">
                  <div className="flex items-center gap-3">
                    <div className="w-12 h-9 bg-gray-100 rounded-lg overflow-hidden flex-shrink-0">
                      {gig.images?.[0] ? <img src={gig.images[0]} alt="" className="w-full h-full object-cover" /> : null}
                    </div>
                    <div>
                      <p className="text-sm font-medium text-gray-900 truncate max-w-[180px]">{gig.title}</p>
                      <div className="flex items-center gap-2 text-xs text-gray-400">
                        <span className="flex items-center gap-0.5"><Eye className="w-3 h-3" /> {gig.impressions || 0}</span>
                        <span>{gig.total_orders || 0} orders</span>
                      </div>
                    </div>
                  </div>
                  <GigStatusBadge status={gig.status} />
                </Link>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function StatusBadge({ status }) {
  const styles = { pending: "bg-yellow-50 text-yellow-700", requirements_pending: "bg-orange-50 text-orange-700", in_progress: "bg-blue-50 text-blue-700", delivered: "bg-purple-50 text-purple-700", revision: "bg-amber-50 text-amber-700", completed: "bg-green-50 text-green-700", cancelled: "bg-gray-100 text-gray-600", refunded: "bg-red-50 text-red-700", disputed: "bg-red-50 text-red-700" };
  return <span className={`inline-block px-2 py-0.5 rounded-full text-xs font-medium ${styles[status] || 'bg-gray-100 text-gray-600'}`}>{status?.replace(/_/g, ' ')}</span>;
}

function GigStatusBadge({ status }) {
  const styles = { draft: "bg-gray-100 text-gray-600", pending_review: "bg-yellow-50 text-yellow-700", published: "bg-green-50 text-green-700", paused: "bg-orange-50 text-orange-700", rejected: "bg-red-50 text-red-700", featured: "bg-purple-50 text-purple-700" };
  return <span className={`inline-block px-2 py-0.5 rounded-full text-xs font-medium ${styles[status] || 'bg-gray-100 text-gray-600'}`}>{status?.replace(/_/g, ' ')}</span>;
}