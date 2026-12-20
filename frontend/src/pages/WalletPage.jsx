import React, { useState, useEffect } from "react";
import { base44 } from "@/api/base44Client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Wallet, ArrowUpRight, ArrowDownLeft, Lock, DollarSign, Loader2, Plus, CreditCard } from "lucide-react";
import { useToast } from "@/components/ui/use-toast";
import StripePaymentForm from "@/components/StripePaymentForm";
import moment from "moment";
import {CustomerWithdrawal} from "@/pages/PlatformTools";

export default function WalletPage() {
  const [wallet, setWallet] = useState(null);
  const [transactions, setTransactions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showDeposit, setShowDeposit] = useState(false);
  const [depositAmount, setDepositAmount] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [stripeConfig, setStripeConfig] = useState(null);
  const [clientSecret, setClientSecret] = useState(null);
  const [paymentStep, setPaymentStep] = useState("amount");
  const { toast } = useToast();

  useEffect(() => { loadData(); }, []);

  const loadData = async () => {
    try {
      const u = await base44.auth.me();
      const w = await base44.entities.Wallet.filter({ user_id: u.id });
      if (w.length > 0) setWallet(w[0]);
      else setWallet(await base44.entities.Wallet.create({ user_id: u.id }));
      const t = await base44.entities.Transaction.filter({ user_id: u.id }, '-created_date', 50);
      setTransactions(t);
      try {
        const cfg = await base44.api.getStripeConfig();
        setStripeConfig(cfg);
      } catch {}
    } catch {} finally { setLoading(false); }
  };

  const resetDepositDialog = () => {
    setShowDeposit(false);
    setDepositAmount("");
    setClientSecret(null);
    setPaymentStep("amount");
  };

  const handleStartDeposit = async () => {
    const amount = parseFloat(depositAmount);
    if (isNaN(amount) || amount < 1) {
      toast({ title: "Enter valid amount", description: "Minimum $1.00", variant: "destructive" });
      return;
    }
    if (!stripeConfig?.enabled) {
      toast({ title: "Payments unavailable", description: "Stripe is not configured. The owner must configure backend payment credentials.", variant: "destructive" });
      return;
    }
    setSubmitting(true);
    try {
      const intent = await base44.api.createDepositIntent(amount);
      setClientSecret(intent.clientSecret);
      setPaymentStep("pay");
    } catch (err) {
      toast({ title: "Error", description: err.message, variant: "destructive" });
    } finally { setSubmitting(false); }
  };

  const handlePaymentSuccess = async (paymentIntentId) => {
    try {
      await base44.api.confirmDeposit(paymentIntentId);
      toast({ title: "Payment successful", description: "Funds added to your wallet." });
      resetDepositDialog();
      loadData();
    } catch (err) {
      toast({ title: "Error", description: err.message, variant: "destructive" });
    }
  };

  if (loading) return <div className="flex items-center justify-center py-20"><Loader2 className="w-8 h-8 animate-spin text-primary" /></div>;

  const txIcons = { payment: ArrowUpRight, escrow_lock: Lock, escrow_release: ArrowDownLeft, commission: DollarSign, withdrawal: ArrowUpRight, refund: ArrowDownLeft, deposit: ArrowDownLeft, fee: DollarSign };
  const txColors = { payment: "text-red-500", escrow_lock: "text-yellow-500", escrow_release: "text-green-500", commission: "text-orange-500", withdrawal: "text-blue-500", refund: "text-green-500", deposit: "text-green-500", fee: "text-red-500" };

  return (
    <div className="space-y-6">
      <CustomerWithdrawal />
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-gray-900">Wallet</h1>
        <Button onClick={() => setShowDeposit(true)}><Plus className="w-4 h-4 mr-2" /> Add Funds</Button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: "Available", value: wallet?.available_balance || 0, icon: Wallet, color: "text-green-600 bg-green-50" },
          { label: "Pending", value: wallet?.pending_balance || 0, icon: DollarSign, color: "text-yellow-600 bg-yellow-50" },
          { label: "In Escrow", value: wallet?.escrow_balance || 0, icon: Lock, color: "text-blue-600 bg-blue-50" },
          { label: "Total Spent", value: wallet?.total_spent || 0, icon: ArrowUpRight, color: "text-purple-600 bg-purple-50" },
        ].map(s => (
          <div key={s.label} className="bg-white rounded-xl border p-5">
            <div className={`w-10 h-10 rounded-lg flex items-center justify-center ${s.color} mb-3`}><s.icon className="w-5 h-5" /></div>
            <div className="text-2xl font-bold text-gray-900">${s.value.toFixed(2)}</div>
            <div className="text-sm text-gray-500">{s.label}</div>
          </div>
        ))}
      </div>

      <div className="bg-white rounded-xl border">
        <div className="p-5 border-b"><h2 className="font-semibold text-gray-900">Transaction History</h2></div>
        {transactions.length === 0 ? (
          <div className="p-12 text-center"><Wallet className="w-12 h-12 text-gray-300 mx-auto mb-3" /><p className="text-gray-500 text-sm">No transactions yet</p></div>
        ) : (
          <div className="divide-y">
            {transactions.map(tx => {
              const Icon = txIcons[tx.type] || DollarSign;
              const color = txColors[tx.type] || "text-gray-500";
              const isCredit = ["escrow_release", "refund", "deposit"].includes(tx.type);
              return (
                <div key={tx.id} className="p-4 flex items-center justify-between hover:bg-gray-50">
                  <div className="flex items-center gap-3">
                    <div className={`w-9 h-9 rounded-full bg-gray-50 flex items-center justify-center ${color}`}><Icon className="w-4 h-4" /></div>
                    <div>
                      <p className="text-sm font-medium text-gray-900">{tx.description || tx.type.replace(/_/g, ' ')}</p>
                      <p className="text-xs text-gray-400">{moment(tx.created_date).format("MMM D, YYYY h:mm A")}</p>
                    </div>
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

      <Dialog open={showDeposit} onOpenChange={(open) => { if (!open) resetDepositDialog(); else setShowDeposit(true); }}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <CreditCard className="w-5 h-5" /> Add Funds via Stripe
            </DialogTitle>
          </DialogHeader>
          {paymentStep === "amount" ? (
            <>
              <p className="text-sm text-gray-500">Pay securely with card. Funds are credited after payment confirmation.</p>
              <Input type="number" min="1" max="10000" step="0.01" placeholder="Amount in USD" value={depositAmount} onChange={(e) => setDepositAmount(e.target.value)} />
              <DialogFooter>
                <Button variant="outline" onClick={resetDepositDialog}>Cancel</Button>
                <Button onClick={handleStartDeposit} disabled={submitting}>
                  {submitting ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : null}Continue to Payment
                </Button>
              </DialogFooter>
            </>
          ) : (
            <>
              <p className="text-sm text-gray-600">Pay <strong>${parseFloat(depositAmount).toFixed(2)}</strong> with your card</p>
              <StripePaymentForm
                clientSecret={clientSecret}
                publishableKey={stripeConfig?.publishableKey}
                onSuccess={handlePaymentSuccess}
                buttonLabel={`Pay $${parseFloat(depositAmount).toFixed(2)}`}
              />
              <Button variant="ghost" size="sm" onClick={() => { setPaymentStep("amount"); setClientSecret(null); }}>Change amount</Button>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
