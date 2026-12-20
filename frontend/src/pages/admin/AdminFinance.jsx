import React, { useState, useEffect } from "react";
import { base44 } from "@/api/base44Client";
import { DollarSign, TrendingUp, ShoppingBag, ArrowUpRight, Loader2 } from "lucide-react";
import moment from "moment";

export default function AdminFinance() {
  const [transactions, setTransactions] = useState([]);
  const [stats, setStats] = useState({});
  const [loading, setLoading] = useState(true);

  useEffect(() => { loadData(); }, []);

  const loadData = async () => {
    try {
      const txs = await base44.entities.Transaction.list('-created_date', 50);
      setTransactions(txs);
      const commission = txs.filter(t => t.type === "commission" && t.status === "completed").reduce((s, t) => s + (t.amount || 0), 0);
      const totalPayments = txs.filter(t => t.type === "payment" && t.status === "completed").reduce((s, t) => s + (t.amount || 0), 0);
      const totalWithdrawals = txs.filter(t => t.type === "withdrawal").reduce((s, t) => s + (t.amount || 0), 0);
      setStats({ commission, totalPayments, totalWithdrawals, totalTx: txs.length });
    } catch {} finally { setLoading(false); }
  };

  if (loading) return <div className="flex items-center justify-center py-20"><Loader2 className="w-8 h-8 animate-spin text-primary" /></div>;

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold text-gray-900">Finance Overview</h1>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: "Total Revenue", value: `$${stats.commission?.toFixed(2) || '0.00'}`, icon: DollarSign, color: "text-green-600 bg-green-50" },
          { label: "Total Payments", value: `$${stats.totalPayments?.toFixed(2) || '0.00'}`, icon: TrendingUp, color: "text-blue-600 bg-blue-50" },
          { label: "Withdrawals", value: `$${stats.totalWithdrawals?.toFixed(2) || '0.00'}`, icon: ArrowUpRight, color: "text-purple-600 bg-purple-50" },
          { label: "Transactions", value: stats.totalTx, icon: ShoppingBag, color: "text-orange-600 bg-orange-50" },
        ].map(s => (
          <div key={s.label} className="bg-white rounded-xl border p-5">
            <div className={`w-10 h-10 rounded-lg flex items-center justify-center ${s.color} mb-3`}><s.icon className="w-5 h-5" /></div>
            <div className="text-2xl font-bold text-gray-900">{s.value}</div>
            <div className="text-sm text-gray-500">{s.label}</div>
          </div>
        ))}
      </div>

      <div className="bg-white rounded-xl border">
        <div className="p-5 border-b"><h2 className="font-semibold text-gray-900">All Transactions</h2></div>
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead><tr className="border-b bg-gray-50">
              <th className="text-left px-4 py-3 text-xs font-medium text-gray-500 uppercase">Type</th>
              <th className="text-left px-4 py-3 text-xs font-medium text-gray-500 uppercase">Amount</th>
              <th className="text-left px-4 py-3 text-xs font-medium text-gray-500 uppercase">Status</th>
              <th className="text-left px-4 py-3 text-xs font-medium text-gray-500 uppercase">Description</th>
              <th className="text-left px-4 py-3 text-xs font-medium text-gray-500 uppercase">Date</th>
            </tr></thead>
            <tbody className="divide-y">
              {transactions.map(tx => (
                <tr key={tx.id} className="hover:bg-gray-50">
                  <td className="px-4 py-3"><span className="px-2 py-0.5 bg-gray-100 rounded-full text-xs font-medium capitalize">{tx.type?.replace(/_/g, ' ')}</span></td>
                  <td className="px-4 py-3 text-sm font-medium">${tx.amount?.toFixed(2)}</td>
                  <td className="px-4 py-3"><span className={`px-2 py-0.5 rounded-full text-xs font-medium ${tx.status === 'completed' ? 'bg-green-50 text-green-700' : 'bg-yellow-50 text-yellow-700'}`}>{tx.status}</span></td>
                  <td className="px-4 py-3 text-sm text-gray-500 truncate max-w-xs">{tx.description}</td>
                  <td className="px-4 py-3 text-sm text-gray-500">{moment(tx.created_date).format("MMM D h:mm A")}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}