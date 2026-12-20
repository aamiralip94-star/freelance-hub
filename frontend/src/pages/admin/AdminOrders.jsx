import React, { useState, useEffect } from "react";
import { base44 } from "@/api/base44Client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Search, Loader2 } from "lucide-react";
import moment from "moment";

export default function AdminOrders() {
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");

  useEffect(() => { loadOrders(); }, []);

  const loadOrders = async () => {
    try { const o = await base44.entities.Order.list('-created_date', 50); setOrders(o); } catch {} finally { setLoading(false); }
  };

  const filtered = orders.filter(o => !search.trim() || o.order_number?.toLowerCase().includes(search.toLowerCase()) || o.gig_title?.toLowerCase().includes(search.toLowerCase()));

  if (loading) return <div className="flex items-center justify-center py-20"><Loader2 className="w-8 h-8 animate-spin text-primary" /></div>;

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold text-gray-900">Orders</h1>
      <div className="bg-white rounded-xl border">
        <div className="p-4 border-b">
          <div className="relative max-w-md">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
            <Input placeholder="Search orders..." value={search} onChange={(e) => setSearch(e.target.value)} className="pl-9" />
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead><tr className="border-b bg-gray-50">
              <th className="text-left px-4 py-3 text-xs font-medium text-gray-500 uppercase">Order</th>
              <th className="text-left px-4 py-3 text-xs font-medium text-gray-500 uppercase">Status</th>
              <th className="text-left px-4 py-3 text-xs font-medium text-gray-500 uppercase">Total</th>
              <th className="text-left px-4 py-3 text-xs font-medium text-gray-500 uppercase">Commission</th>
              <th className="text-left px-4 py-3 text-xs font-medium text-gray-500 uppercase">Date</th>
            </tr></thead>
            <tbody className="divide-y">
              {filtered.map(o => (
                <tr key={o.id} className="hover:bg-gray-50">
                  <td className="px-4 py-3">
                    <p className="text-sm font-medium text-gray-900">{o.order_number}</p>
                    <p className="text-xs text-gray-500 truncate max-w-xs">{o.gig_title}</p>
                  </td>
                  <td className="px-4 py-3"><StatusBadge status={o.status} /></td>
                  <td className="px-4 py-3 text-sm font-medium">${o.total_amount?.toFixed(2)}</td>
                  <td className="px-4 py-3 text-sm text-green-600">${o.commission_amount?.toFixed(2)}</td>
                  <td className="px-4 py-3 text-sm text-gray-500">{moment(o.created_date).format("MMM D, YYYY")}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

function StatusBadge({ status }) {
  const styles = { pending: "bg-yellow-50 text-yellow-700", requirements_pending: "bg-orange-50 text-orange-700", in_progress: "bg-blue-50 text-blue-700", delivered: "bg-purple-50 text-purple-700", revision: "bg-amber-50 text-amber-700", completed: "bg-green-50 text-green-700", cancelled: "bg-gray-100 text-gray-600", refunded: "bg-red-50 text-red-700", disputed: "bg-red-50 text-red-700" };
  return <span className={`inline-block px-2 py-0.5 rounded-full text-xs font-medium ${styles[status] || 'bg-gray-100 text-gray-600'}`}>{status?.replace(/_/g, ' ')}</span>;
}