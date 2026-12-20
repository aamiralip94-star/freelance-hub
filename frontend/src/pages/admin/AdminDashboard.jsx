import React, { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import { base44 } from "@/api/base44Client";
import { Users, ShoppingBag, DollarSign, Package, TrendingUp, Star, AlertTriangle, ArrowUpRight, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { consolePath } from "@/config/routes";
import moment from "moment";

export default function AdminDashboard() {
  const [stats, setStats] = useState({});
  const [recentOrders, setRecentOrders] = useState([]);
  const [recentUsers, setRecentUsers] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => { loadStats(); }, []);

  const loadStats = async () => {
    try {
      const [users, gigs, orders, transactions, disputes, withdrawals] = await Promise.all([
        base44.entities.User.list('-created_date', 50),
        base44.entities.Gig.list('-created_date', 50),
        base44.entities.Order.list('-created_date', 50),
        base44.entities.Transaction.filter({ status: "completed" }, '-created_date', 50),
        base44.entities.Dispute.filter({ status: "open" }, '-created_date', 10),
        base44.entities.Withdrawal.filter({ status: "pending" }, '-created_date', 10),
      ]);

      const totalRevenue = transactions.filter(t => t.type === "commission").reduce((sum, t) => sum + (t.amount || 0), 0);
      const totalOrderValue = orders.filter(o => o.status === "completed").reduce((sum, o) => sum + (o.total_amount || 0), 0);

      setStats({
        totalUsers: users.length,
        totalGigs: gigs.length,
        totalOrders: orders.length,
        totalRevenue,
        totalOrderValue,
        activeOrders: orders.filter(o => !["completed","cancelled","refunded"].includes(o.status)).length,
        openDisputes: disputes.length,
        pendingWithdrawals: withdrawals.length,
        newUsersToday: users.filter(u => moment(u.created_date).isSame(moment(), 'day')).length,
      });

      setRecentOrders(orders.slice(0, 5));
      setRecentUsers(users.slice(0, 5));
    } catch {} finally { setLoading(false); }
  };

  if (loading) return <div className="flex items-center justify-center py-20"><Loader2 className="w-8 h-8 animate-spin text-primary" /></div>;

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold text-gray-900">Admin Dashboard</h1>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: "Total Users", value: stats.totalUsers, icon: Users, color: "text-blue-600 bg-blue-50", to: consolePath("users") },
          { label: "Total Orders", value: stats.totalOrders, icon: ShoppingBag, color: "text-green-600 bg-green-50", to: consolePath("orders") },
          { label: "Platform Revenue", value: `$${stats.totalRevenue?.toFixed(2) || '0.00'}`, icon: DollarSign, color: "text-purple-600 bg-purple-50", to: consolePath("finance") },
          { label: "Active Gigs", value: stats.totalGigs, icon: Package, color: "text-orange-600 bg-orange-50", to: consolePath("gigs") },
        ].map(s => (
          <Link key={s.label} to={s.to} className="bg-white rounded-xl border p-5 hover:shadow-md transition-shadow">
            <div className={`w-10 h-10 rounded-lg flex items-center justify-center ${s.color} mb-3`}><s.icon className="w-5 h-5" /></div>
            <div className="text-2xl font-bold text-gray-900">{s.value}</div>
            <div className="text-sm text-gray-500">{s.label}</div>
          </Link>
        ))}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-yellow-50 border border-yellow-200 rounded-xl p-5">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-2xl font-bold text-yellow-800">{stats.activeOrders}</p>
              <p className="text-sm text-yellow-700">Active Orders</p>
            </div>
            <ShoppingBag className="w-8 h-8 text-yellow-400" />
          </div>
        </div>
        <div className="bg-red-50 border border-red-200 rounded-xl p-5">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-2xl font-bold text-red-800">{stats.openDisputes}</p>
              <p className="text-sm text-red-700">Open Disputes</p>
            </div>
            <AlertTriangle className="w-8 h-8 text-red-400" />
          </div>
        </div>
        <div className="bg-blue-50 border border-blue-200 rounded-xl p-5">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-2xl font-bold text-blue-800">{stats.pendingWithdrawals}</p>
              <p className="text-sm text-blue-700">Pending Withdrawals</p>
            </div>
            <ArrowUpRight className="w-8 h-8 text-blue-400" />
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white rounded-xl border p-6">
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-semibold text-gray-900">Recent Orders</h2>
            <Link to={consolePath("orders")}><Button variant="ghost" size="sm">View All</Button></Link>
          </div>
          <div className="space-y-3">
            {recentOrders.map(o => (
              <div key={o.id} className="flex items-center justify-between p-3 rounded-lg hover:bg-gray-50">
                <div>
                  <p className="text-sm font-medium text-gray-900">{o.order_number}</p>
                  <p className="text-xs text-gray-500">{o.gig_title}</p>
                </div>
                <div className="text-right">
                  <p className="text-sm font-semibold">${o.total_amount?.toFixed(2)}</p>
                  <StatusBadge status={o.status} />
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="bg-white rounded-xl border p-6">
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-semibold text-gray-900">New Users</h2>
            <Link to={consolePath("users")}><Button variant="ghost" size="sm">View All</Button></Link>
          </div>
          <div className="space-y-3">
            {recentUsers.map(u => (
              <div key={u.id} className="flex items-center justify-between p-3 rounded-lg hover:bg-gray-50">
                <div className="flex items-center gap-3">
                  <div className="w-8 h-8 bg-gray-100 rounded-full flex items-center justify-center text-sm font-medium text-gray-600">
                    {u.full_name?.charAt(0)?.toUpperCase() || u.email?.charAt(0)?.toUpperCase()}
                  </div>
                  <div>
                    <p className="text-sm font-medium text-gray-900">{u.full_name || "User"}</p>
                    <p className="text-xs text-gray-500">{u.email}</p>
                  </div>
                </div>
                <span className="text-xs text-gray-400">{moment(u.created_date).fromNow()}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

function StatusBadge({ status }) {
  const styles = { pending: "bg-yellow-50 text-yellow-700", in_progress: "bg-blue-50 text-blue-700", delivered: "bg-purple-50 text-purple-700", completed: "bg-green-50 text-green-700", cancelled: "bg-gray-100 text-gray-600", disputed: "bg-red-50 text-red-700" };
  return <span className={`inline-block px-2 py-0.5 rounded-full text-xs font-medium ${styles[status] || 'bg-gray-100 text-gray-600'}`}>{status?.replace(/_/g, ' ')}</span>;
}