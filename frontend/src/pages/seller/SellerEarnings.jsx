import React, { useState, useEffect } from "react";
import { base44 } from "@/api/base44Client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Wallet, DollarSign, Lock, TrendingUp, ArrowUpRight, Loader2 } from "lucide-react";
import { useToast } from "@/components/ui/use-toast";
import moment from "moment";

export default function SellerEarnings() {
  const [wallet, setWallet] = useState(null);
  const [transactions, setTransactions] = useState([]);
  const [withdrawals, setWithdrawals] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showWithdraw, setShowWithdraw] = useState(false);
  const [withdrawAmount, setWithdrawAmount] = useState("");
  const [withdrawMethod, setWithdrawMethod] = useState("bank_transfer");
  const [accountDetails, setAccountDetails] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const { toast } = useToast();

  useEffect(() => { loadData(); }, []);

  const loadData = async () => {
    try {
      const u = await base44.auth.me();
      const w = await base44.entities.Wallet.filter({ user_id: u.id });
      if (w.length > 0) setWallet(w[0]);
      else setWallet(await base44.entities.Wallet.create({ user_id: u.id }));
      const t = await base44.entities.Transaction.filter({ user_id: u.id }, '-created_date', 30);
      setTransactions(t);
      const wd = await base44.entities.Withdrawal.filter({ user_id: u.id }, '-created_date', 20);
      setWithdrawals(wd);
    } catch {} finally { setLoading(false); }
  };

  const handleWithdraw = async () => {
    const amount = parseFloat(withdrawAmount);
    if (isNaN(amount) || amount <= 0) { toast({ title: "Enter a valid amount", variant: "destructive" }); return; }
    if (!accountDetails.trim()) { toast({ title: "Enter account details", variant: "destructive" }); return; }
    setSubmitting(true);
    try {
      await base44.api.requestWithdrawal({ amount, method: withdrawMethod, account_details: accountDetails });
      toast({ title: "Withdrawal requested! Pending admin approval." });
      setShowWithdraw(false);
      setWithdrawAmount("");
      setAccountDetails("");
      loadData();
    } catch (err) { toast({ title: "Error", description: err.message, variant: "destructive" }); } finally { setSubmitting(false); }
  };

  if (loading) return <div className="flex items-center justify-center py-20"><Loader2 className="w-8 h-8 animate-spin text-primary" /></div>;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-gray-900">Earnings</h1>
        <Button onClick={() => setShowWithdraw(true)} disabled={(wallet?.available_balance || 0) <= 0}>
          <ArrowUpRight className="w-4 h-4 mr-2" /> Withdraw
        </Button>
      </div>

      <Button variant="outline" onClick={async()=>{try{const result=await base44.api.onboardStripeSeller();window.location.assign(result.url);}catch(err){toast({title:'Payout setup unavailable',description:err.message,variant:'destructive'});}}}>Set up verified Stripe payouts</Button>
      <p className="text-xs text-gray-500">Country eligibility applies. Pakistan sellers require the approved bank payout route; do not enter card numbers.</p>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: "Available", value: wallet?.available_balance || 0, icon: Wallet, color: "text-green-600 bg-green-50" },
          { label: "In Escrow", value: wallet?.escrow_balance || 0, icon: Lock, color: "text-yellow-600 bg-yellow-50" },
          { label: "Total Earned", value: wallet?.total_earned || 0, icon: TrendingUp, color: "text-blue-600 bg-blue-50" },
          { label: "Withdrawn", value: wallet?.total_withdrawn || 0, icon: DollarSign, color: "text-purple-600 bg-purple-50" },
        ].map(s => (
          <div key={s.label} className="bg-white rounded-xl border p-5">
            <div className={`w-10 h-10 rounded-lg flex items-center justify-center ${s.color} mb-3`}><s.icon className="w-5 h-5" /></div>
            <div className="text-2xl font-bold text-gray-900">${s.value.toFixed(2)}</div>
            <div className="text-sm text-gray-500">{s.label}</div>
          </div>
        ))}
      </div>

      {withdrawals.length > 0 && (
        <div className="bg-white rounded-xl border">
          <div className="p-5 border-b"><h2 className="font-semibold text-gray-900">Withdrawal History</h2></div>
          <div className="divide-y">
            {withdrawals.map(w => (
              <div key={w.id} className="p-4 flex items-center justify-between">
                <div>
                  <p className="text-sm font-medium capitalize">{w.method?.replace(/_/g, ' ')}</p>
                  <p className="text-xs text-gray-400">{moment(w.created_date).format("MMM D, YYYY")}</p>
                </div>
                <div className="text-right">
                  <p className="font-semibold">${w.amount?.toFixed(2)}</p>
                  <WithdrawalStatus status={w.status} />
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="bg-white rounded-xl border">
        <div className="p-5 border-b"><h2 className="font-semibold text-gray-900">Transaction History</h2></div>
        {transactions.length === 0 ? (
          <div className="p-12 text-center"><Wallet className="w-12 h-12 text-gray-300 mx-auto mb-3" /><p className="text-gray-500 text-sm">No transactions yet</p></div>
        ) : (
          <div className="divide-y">
            {transactions.map(tx => {
              const isCredit = ["escrow_release", "deposit"].includes(tx.type);
              return (
                <div key={tx.id} className="p-4 flex items-center justify-between hover:bg-gray-50">
                  <div>
                    <p className="text-sm font-medium">{tx.description || tx.type.replace(/_/g, ' ')}</p>
                    <p className="text-xs text-gray-400">{moment(tx.created_date).format("MMM D, YYYY h:mm A")}</p>
                  </div>
                  <div className="text-right">
                    <p className={`text-sm font-semibold ${isCredit ? 'text-green-600' : 'text-red-600'}`}>{isCredit ? '+' : '-'}${tx.amount?.toFixed(2)}</p>
                    <p className={`text-xs capitalize ${tx.status === 'completed' ? 'text-green-500' : 'text-yellow-500'}`}>{tx.status}</p>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <Dialog open={showWithdraw} onOpenChange={setShowWithdraw}>
        <DialogContent>
          <DialogHeader><DialogTitle>Withdraw Funds</DialogTitle></DialogHeader>
          <div className="space-y-4">
            <p className="text-sm text-gray-500">Available: <span className="font-semibold text-gray-900">${wallet?.available_balance?.toFixed(2)}</span></p>
            <div>
              <label className="text-sm font-medium block mb-1">Amount ($)</label>
              <Input type="number" min="1" max={wallet?.available_balance || 0} value={withdrawAmount} onChange={(e) => setWithdrawAmount(e.target.value)} />
            </div>
            <div>
              <label className="text-sm font-medium block mb-1">Method</label>
              <Select value={withdrawMethod} onValueChange={setWithdrawMethod}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="bank_transfer">Bank Transfer</SelectItem>
                  <SelectItem value="paypal">PayPal</SelectItem>
                  <SelectItem value="wise">Wise</SelectItem>
                  <SelectItem value="jazzcash">JazzCash</SelectItem>
                  <SelectItem value="easypaisa">EasyPaisa</SelectItem>
                  <SelectItem value="manual">Manual</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div>
              <label className="text-sm font-medium block mb-1">Account Details</label>
              <Textarea value={accountDetails} onChange={(e) => setAccountDetails(e.target.value)} placeholder="Bank account / PayPal email / JazzCash number..." rows={3} />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowWithdraw(false)}>Cancel</Button>
            <Button onClick={handleWithdraw} disabled={submitting}>
              {submitting ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : null}Request Withdrawal
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function WithdrawalStatus({ status }) {
  const styles = { pending: "bg-yellow-50 text-yellow-700", completed: "bg-green-50 text-green-700", rejected: "bg-red-50 text-red-700" };
  return <span className={`inline-block px-2 py-0.5 rounded-full text-xs font-medium ${styles[status] || 'bg-gray-100 text-gray-600'}`}>{status}</span>;
}
