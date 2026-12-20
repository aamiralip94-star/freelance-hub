import React, { useState, useEffect } from "react";
import { base44 } from "@/api/base44Client";
import { Input } from "@/components/ui/input";
import { Search, Loader2, ArrowDownRight, ArrowUpRight } from "lucide-react";
import moment from "moment";

export default function AdminTransactions() {
  const [transactions, setTransactions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [filterType, setFilterType] = useState("all");

  useEffect(() => { loadTransactions(); }, []);

  const loadTransactions = async () => {
    try { const t = await base44.entities.Transaction.list('-created_date', 100); setTransactions(t); } catch {} finally { setLoading(false); }
  };

  const types = ["all", "payment", "escrow_lock", "escrow_release", "commission", "withdrawal", "refund", "deposit", "fee"];

  const filtered = transactions.filter(t => {
    if (filterType !== "all" && t.type !== filterType) return false;
    if (!search.trim()) return true;
    return t.description?.toLowerCase().includes(search.toLowerCase()) || t.user_id?.toLowerCase().includes(search.toLowerCase());
  });

  if (loading) return <div className="flex items-center justify-center py-20"><Loader2 className="w-8 h-8 animate-spin text-primary" /></div>;

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold text-gray-900">All Transactions</h1>

      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
          <Input placeholder="Search transactions..." value={search} onChange={e => setSearch(e.target.value)} className="pl-9" />
        </div>
        <select value={filterType} onChange={e => setFilterType(e.target.value)} className="border rounded-lg px-3 py-2 text-sm bg-white">
          {types.map(t => <option key={t} value={t}>{t === "all" ? "All Types" : t.replace(/_/g, ' ')}</option>)}
        </select>
      </div>

      <div className="bg-white rounded-xl border overflow-x-auto">
        <table className="w-full">
          <thead><tr className="border-b bg-gray-50">
            <th className="text-left px-4 py-3 text-xs font-medium text-gray-500 uppercase">Type</th>
            <th className="text-left px-4 py-3 text-xs font-medium text-gray-500 uppercase">Amount</th>
            <th className="text-left px-4 py-3 text-xs font-medium text-gray-500 uppercase">Status</th>
            <th className="text-left px-4 py-3 text-xs font-medium text-gray-500 uppercase">Description</th>
            <th className="text-left px-4 py-3 text-xs font-medium text-gray-500 uppercase">User</th>
            <th className="text-left px-4 py-3 text-xs font-medium text-gray-500 uppercase">Date</th>
          </tr></thead>
          <tbody className="divide-y">
            {filtered.map(tx => (
              <tr key={tx.id} className="hover:bg-gray-50">
                <td className="px-4 py-3">
                  <span className="flex items-center gap-2 text-sm capitalize">
                    {["withdrawal", "refund", "fee"].includes(tx.type) ? <ArrowDownRight className="w-3.5 h-3.5 text-red-500" /> : <ArrowUpRight className="w-3.5 h-3.5 text-green-500" />}
                    {tx.type?.replace(/_/g, ' ')}
                  </span>
                </td>
                <td className="px-4 py-3 text-sm font-medium">${tx.amount?.toFixed(2)}</td>
                <td className="px-4 py-3"><span className={`px-2 py-0.5 rounded-full text-xs font-medium ${tx.status === 'completed' ? 'bg-green-50 text-green-700' : tx.status === 'pending' ? 'bg-yellow-50 text-yellow-700' : 'bg-red-50 text-red-700'}`}>{tx.status}</span></td>
                <td className="px-4 py-3 text-sm text-gray-500 truncate max-w-xs">{tx.description}</td>
                <td className="px-4 py-3 text-xs font-mono text-gray-400">{tx.user_id?.slice(0, 12)}...</td>
                <td className="px-4 py-3 text-sm text-gray-500">{moment(tx.created_date).format("MMM D, h:mm A")}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {filtered.length === 0 && <p className="p-8 text-center text-gray-500">No transactions found</p>}
      </div>
    </div>
  );
}