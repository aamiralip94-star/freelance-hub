import React, { useState, useEffect } from "react";
import { base44 } from "@/api/base44Client";
import { Button } from "@/components/ui/button";
import { CheckCircle, X, Loader2 } from "lucide-react";
import { useToast } from "@/components/ui/use-toast";
import moment from "moment";

export default function AdminWithdrawals() {
  const [withdrawals, setWithdrawals] = useState([]);
  const [loading, setLoading] = useState(true);
  const { toast } = useToast();

  useEffect(() => { loadWithdrawals(); }, []);

  const loadWithdrawals = async () => {
    try { const w = await base44.entities.Withdrawal.list('-created_date', 50); setWithdrawals(w); } catch {} finally { setLoading(false); }
  };

  const handleApprove = async (w) => {
    try {
      await base44.api.approveWithdrawal(w.id);
      toast({ title: "Withdrawal approved" });
      loadWithdrawals();
    } catch (err) { toast({ title: "Error", description: err.message, variant: "destructive" }); }
  };

  const handleReconcile=async(w)=>{
    const reference=window.prompt(w.method==='stripe'?'Paid Stripe payout ID (po_...)':'Bank transfer settlement reference (only after confirming receipt)');
    if(!reference)return;
    try{await base44.api.reconcileWithdrawal(w.id,{reference,payoutId:reference});toast({title:'Settlement recorded'});loadWithdrawals();}catch(err){toast({title:'Cannot settle',description:err.message,variant:'destructive'});}
  };
  const handleReject = async (w) => {
    try {
      await base44.api.rejectWithdrawal(w.id, "Rejected by admin");
      toast({ title: "Withdrawal rejected, funds returned" });
      loadWithdrawals();
    } catch (err) { toast({ title: "Error", description: err.message, variant: "destructive" }); }
  };

  if (loading) return <div className="flex items-center justify-center py-20"><Loader2 className="w-8 h-8 animate-spin text-primary" /></div>;

  const pending = withdrawals.filter(w => w.status === "pending");

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold text-gray-900">Withdrawals</h1>

      {pending.length > 0 && (
        <div className="bg-white rounded-xl border">
          <div className="p-5 border-b"><h2 className="font-semibold text-gray-900">Pending Approval ({pending.length})</h2></div>
          <div className="divide-y">
            {pending.map(w => (
              <div key={w.id} className="p-4 flex items-center justify-between flex-wrap gap-3">
                <div>
                  <p className="text-sm font-medium capitalize">{w.method?.replace(/_/g, ' ')}</p>
                  <p className="text-xs text-gray-500">{w.account_details}</p>
                  <p className="text-xs text-gray-400">{moment(w.created_date).format("MMM D, YYYY")}</p>
                </div>
                <div className="flex items-center gap-3">
                  <div className="text-right mr-2">
                    <p className="font-semibold">${w.amount?.toFixed(2)}</p>
                    <p className="text-xs text-gray-500">Net: ${w.net_amount?.toFixed(2)}</p>
                  </div>
                  <Button size="sm" onClick={() => handleApprove(w)}><CheckCircle className="w-4 h-4 mr-1" /> Approve</Button>
                  <Button size="sm" variant="destructive" onClick={() => handleReject(w)}><X className="w-4 h-4 mr-1" /> Reject</Button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="bg-white rounded-xl border">
        <div className="p-5 border-b"><h2 className="font-semibold text-gray-900">All Withdrawals</h2></div>
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead><tr className="border-b bg-gray-50">
              <th className="text-left px-4 py-3 text-xs font-medium text-gray-500 uppercase">Details</th>
              <th className="text-left px-4 py-3 text-xs font-medium text-gray-500 uppercase">Amount</th>
              <th className="text-left px-4 py-3 text-xs font-medium text-gray-500 uppercase">Method</th>
              <th className="text-left px-4 py-3 text-xs font-medium text-gray-500 uppercase">Status</th>
              <th className="text-left px-4 py-3 text-xs font-medium text-gray-500 uppercase">Date</th>
            </tr></thead>
            <tbody className="divide-y">
              {withdrawals.map(w => (
                <tr key={w.id} className="hover:bg-gray-50">
                  <td className="px-4 py-3 text-sm max-w-xs truncate">{w.account_details || w.user_id?.slice(0, 12)}</td>
                  <td className="px-4 py-3 text-sm font-medium">${w.amount?.toFixed(2)}</td>
                  <td className="px-4 py-3 text-sm capitalize">{w.method?.replace(/_/g, ' ')}</td>
                  <td className="px-4 py-3"><WithdrawalStatus status={w.status} />{w.status==="processing"&&<div className="mt-2"><p className="text-xs text-gray-500">{w.provider_status}</p><Button size="sm" variant="outline" onClick={()=>handleReconcile(w)}>Verify settlement</Button></div>}</td>
                  <td className="px-4 py-3 text-sm text-gray-500">{moment(w.created_date).format("MMM D, YYYY")}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

function WithdrawalStatus({ status }) {
  const styles = { pending: "bg-yellow-50 text-yellow-700", completed: "bg-green-50 text-green-700", rejected: "bg-red-50 text-red-700" };
  return <span className={`inline-block px-2 py-0.5 rounded-full text-xs font-medium ${styles[status] || 'bg-gray-100 text-gray-600'}`}>{status}</span>;
}
