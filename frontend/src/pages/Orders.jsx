import React, { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import { base44 } from "@/api/base44Client";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Package, Clock, Loader2 } from "lucide-react";
import moment from "moment";

export default function Orders() {
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState("active");

  useEffect(() => { loadOrders(); }, []);

  const loadOrders = async () => {
    try {
      const u = await base44.auth.me();
      const o = await base44.entities.Order.filter({ buyer_id: u.id }, '-created_date', 50);
      setOrders(o);
    } catch {} finally { setLoading(false); }
  };

  const active = orders.filter(o => !["completed","cancelled","refunded"].includes(o.status));
  const completed = orders.filter(o => o.status === "completed");
  const cancelled = orders.filter(o => ["cancelled","refunded"].includes(o.status));
  const filtered = tab === "active" ? active : tab === "completed" ? completed : cancelled;

  if (loading) return <div className="flex items-center justify-center py-20"><Loader2 className="w-8 h-8 animate-spin text-primary" /></div>;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">My Orders</h1>
        <p className="text-gray-500 mt-1">Track and manage your orders</p>
      </div>

      <Tabs value={tab} onValueChange={setTab}>
        <TabsList>
          <TabsTrigger value="active">Active ({active.length})</TabsTrigger>
          <TabsTrigger value="completed">Completed ({completed.length})</TabsTrigger>
          <TabsTrigger value="cancelled">Cancelled ({cancelled.length})</TabsTrigger>
        </TabsList>
      </Tabs>

      {filtered.length === 0 ? (
        <div className="text-center py-16 bg-white rounded-xl border">
          <Package className="w-12 h-12 text-gray-300 mx-auto mb-3" />
          <h3 className="font-medium text-gray-900 mb-1">No {tab} orders</h3>
          <p className="text-gray-500 text-sm mb-4">{tab === "active" ? "Browse services to place your first order" : ""}</p>
          {tab === "active" && <Link to="/"><Button>Browse Services</Button></Link>}
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map(order => (
            <Link key={order.id} to={`/orders/${order.id}`}>
              <div className="bg-white rounded-xl border p-5 hover:shadow-md transition-shadow">
                <div className="flex items-start justify-between">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 mb-1">
                      <span className="text-xs text-gray-400 font-mono">{order.order_number}</span>
                      <StatusBadge status={order.status} />
                    </div>
                    <h3 className="font-medium text-gray-900 truncate">{order.gig_title}</h3>
                    <div className="flex items-center gap-3 mt-2 text-xs text-gray-500">
                      <span className="flex items-center gap-1"><Clock className="w-3 h-3" /> {moment(order.created_date).fromNow()}</span>
                      {order.due_date && <span>Due: {moment(order.due_date).format("MMM D, YYYY")}</span>}
                    </div>
                  </div>
                  <div className="text-right ml-4">
                    <div className="text-lg font-bold text-gray-900">${order.total_amount?.toFixed(2)}</div>
                    <div className="text-xs text-gray-400 capitalize">{order.package_type}</div>
                  </div>
                </div>
              </div>
            </Link>
          ))}
        </div>
      )}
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