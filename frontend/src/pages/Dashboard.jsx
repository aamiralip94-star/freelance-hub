import React, { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import { base44 } from "@/api/base44Client";
import { ROUTES } from "@/config/routes";
import { Button } from "@/components/ui/button";
import { ShoppingBag, MessageSquare, Heart, Wallet, ArrowRight, Clock, Package, CheckCircle, Loader2 } from "lucide-react";

export default function Dashboard() {
  const [user, setUser] = useState(null);
  const [orders, setOrders] = useState([]);
  const [wallet, setWallet] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => { loadData(); }, []);

  const loadData = async () => {
    try {
      const u = await base44.auth.me();
      setUser(u);
      const o = await base44.entities.Order.filter({ buyer_id: u.id }, '-created_date', 5);
      setOrders(o);
      const w = await base44.entities.Wallet.filter({ user_id: u.id });
      if (w.length > 0) setWallet(w[0]);
    } catch {} finally { setLoading(false); }
  };

  if (loading) return <div className="flex items-center justify-center py-20"><Loader2 className="w-8 h-8 animate-spin text-primary" /></div>;

  const activeOrders = orders.filter(o => !["completed","cancelled","refunded"].includes(o.status));
  const completedOrders = orders.filter(o => o.status === "completed");

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Welcome back, {user?.full_name?.split(" ")[0] || "there"}!</h1>
        <p className="text-gray-500 mt-1">Here's what's happening with your account.</p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: "Active Orders", value: activeOrders.length, icon: Clock, color: "text-blue-600 bg-blue-50", to: "/orders" },
          { label: "Completed", value: completedOrders.length, icon: CheckCircle, color: "text-green-600 bg-green-50", to: "/orders" },
          { label: "Balance", value: `$${wallet?.available_balance?.toFixed(2) || '0.00'}`, icon: Wallet, color: "text-purple-600 bg-purple-50", to: ROUTES.wallet },
          { label: "Total Spent", value: `$${wallet?.total_spent?.toFixed(2) || '0.00'}`, icon: ShoppingBag, color: "text-orange-600 bg-orange-50", to: ROUTES.wallet },
        ].map(stat => (
          <Link key={stat.label} to={stat.to} className="bg-white rounded-xl border p-5 hover:shadow-md transition-shadow">
            <div className="flex items-center justify-between">
              <div className={`w-10 h-10 rounded-lg flex items-center justify-center ${stat.color}`}>
                <stat.icon className="w-5 h-5" />
              </div>
            </div>
            <div className="mt-3">
              <div className="text-2xl font-bold text-gray-900">{stat.value}</div>
              <div className="text-sm text-gray-500">{stat.label}</div>
            </div>
          </Link>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white rounded-xl border p-6">
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-semibold text-gray-900">Recent Orders</h2>
            <Link to="/orders"><Button variant="ghost" size="sm">View All <ArrowRight className="w-4 h-4 ml-1" /></Button></Link>
          </div>
          {orders.length === 0 ? (
            <div className="text-center py-8">
              <Package className="w-10 h-10 text-gray-300 mx-auto mb-3" />
              <p className="text-gray-500 text-sm">No orders yet</p>
              <Link to="/"><Button size="sm" className="mt-3">Browse Services</Button></Link>
            </div>
          ) : (
            <div className="space-y-3">
              {orders.slice(0, 5).map(order => (
                <Link key={order.id} to={`/orders/${order.id}`} className="flex items-center justify-between p-3 rounded-lg hover:bg-gray-50 transition-colors">
                  <div>
                    <p className="text-sm font-medium text-gray-900">{order.gig_title}</p>
                    <p className="text-xs text-gray-500">{order.order_number}</p>
                  </div>
                  <div className="text-right">
                    <StatusBadge status={order.status} />
                    <p className="text-sm font-semibold mt-1">${order.total_amount?.toFixed(2)}</p>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </div>

        <div className="space-y-6">
          <div className="bg-white rounded-xl border p-6">
            <h2 className="font-semibold text-gray-900 mb-4">Quick Actions</h2>
            <div className="grid grid-cols-2 gap-3">
              <Link to="/"><Button variant="outline" className="h-auto py-3 flex-col gap-2"><ShoppingBag className="w-5 h-5" /><span className="text-xs">Browse Services</span></Button></Link>
              <Link to="/inbox"><Button variant="outline" className="h-auto py-3 flex-col gap-2"><MessageSquare className="w-5 h-5" /><span className="text-xs">Messages</span></Button></Link>
              <Link to="/favorites"><Button variant="outline" className="h-auto py-3 flex-col gap-2"><Heart className="w-5 h-5" /><span className="text-xs">Favorites</span></Button></Link>
              <Link to={ROUTES.wallet}><Button variant="outline" className="h-auto py-3 flex-col gap-2"><Wallet className="w-5 h-5" /><span className="text-xs">Wallet</span></Button></Link>
            </div>
          </div>

          {!user?.is_seller && (
            <div className="bg-gradient-to-br from-primary/10 to-primary/5 rounded-xl border border-primary/20 p-6">
              <h3 className="font-semibold text-gray-900 mb-2">Start selling on FreelanceHub</h3>
              <p className="text-sm text-gray-600 mb-4">Turn your skills into income. Create your seller profile and start earning.</p>
              <Link to="/become-seller"><Button size="sm">Become a Seller</Button></Link>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function StatusBadge({ status }) {
  const styles = {
    pending: "bg-yellow-50 text-yellow-700", requirements_pending: "bg-orange-50 text-orange-700",
    in_progress: "bg-blue-50 text-blue-700", delivered: "bg-purple-50 text-purple-700",
    revision: "bg-amber-50 text-amber-700", completed: "bg-green-50 text-green-700",
    cancelled: "bg-gray-100 text-gray-600", refunded: "bg-red-50 text-red-700",
    disputed: "bg-red-50 text-red-700",
  };
  return <span className={`inline-block px-2 py-0.5 rounded-full text-xs font-medium ${styles[status] || 'bg-gray-100 text-gray-600'}`}>{status?.replace(/_/g, ' ')}</span>;
}