import React, { useState, useEffect } from "react";
import { useNavigate, useSearchParams, Link } from "react-router-dom";
import { base44 } from "@/api/base44Client";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Shield, CreditCard, Wallet, Loader2, CheckCircle, ArrowLeft } from "lucide-react";
import { useToast } from "@/components/ui/use-toast";
import { ROUTES } from "@/config/routes";
import StripePaymentForm from "@/components/StripePaymentForm";

export default function Checkout() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { toast } = useToast();
  const gigId = searchParams.get("gig");
  const invoiceId=searchParams.get("invoice");
  const [invoice,setInvoice]=useState(null);
  const [feeRate,setFeeRate]=useState(0.05);
  const packageType = searchParams.get("package") || "basic";

  const [gig, setGig] = useState(null);
  const [user, setUser] = useState(null);
  const [wallet, setWallet] = useState(null);
  const [loading, setLoading] = useState(true);
  const [processing, setProcessing] = useState(false);
  const [success, setSuccess] = useState(false);
  const [payMethod, setPayMethod] = useState("card");
  const [stripeConfig, setStripeConfig] = useState(null);
  const [clientSecret, setClientSecret] = useState(null);
  const [intentLoading, setIntentLoading] = useState(false);
  const [paypalEnabled,setPaypalEnabled]=useState(false);

  useEffect(() => { loadData(); }, []);

  useEffect(() => {
    if (payMethod === "card" && gig && stripeConfig?.enabled && !clientSecret) {
      initStripeIntent();
    }
  }, [payMethod, gig, stripeConfig]);

  const loadData = async () => {
    try {
      const u = await base44.auth.me();
      if(searchParams.get('paypal_return')&&searchParams.get('token')){
        const result=await base44.api.capturePayPalOrder(searchParams.get('token'));navigate('/orders/'+result.id,{replace:true});return;
      }
      const paypal=await base44.api.getPayPalConfig();setPaypalEnabled(paypal.enabled);
      setUser(u);
      const inv=invoiceId?await base44.entities.Invoice.get(invoiceId):null;
      if(inv){if(inv.buyer_id!==u.id||inv.status!=='accepted')throw new Error('Invoice must be accepted and unpaid');setInvoice(inv);}
      const settings=await base44.entities.PlatformSettings.filter({key:'service_fee_rate'});if(settings[0])setFeeRate(Number(settings[0].value));
      const g = await base44.entities.Gig.get(inv?.gig_id||gigId);
      setGig(g);
      const w = await base44.entities.Wallet.filter({ user_id: u.id });
      setWallet(w[0] || { available_balance: 0 });
      try {
        const cfg = await base44.api.getStripeConfig();
        setStripeConfig(cfg);
        if (cfg.enabled&&!invoiceId) setPayMethod("card");
        else setPayMethod("wallet");
      } catch {
        setPayMethod("wallet");
      }
    } catch(err) { toast({title:"Checkout unavailable",description:err.message,variant:"destructive"});navigate("/"); } finally { setLoading(false); }
  };

  const initStripeIntent = async () => {
    if (!gig || clientSecret || intentLoading) return;
    setIntentLoading(true);
    try {
      const intent = await base44.api.createOrderIntent({ gigId: gig.id, packageType, invoiceId });
      setClientSecret(intent.clientSecret);
    } catch (err) {
      toast({ title: "Payment setup failed", description: err.message, variant: "destructive" });
    } finally { setIntentLoading(false); }
  };

  const pkg = invoice ? {price:invoice.price}:gig?.packages?.[packageType] || {};
  const serviceFee = invoice ? invoice.service_fee : Math.round((pkg.price || 0) * feeRate * 100) / 100;
  const total = (pkg.price || 0) + serviceFee;
  const hasBalance = (wallet?.available_balance || 0) >= total;

  const handleWalletPay = async () => {
    if (!hasBalance) {
      toast({ title: "Insufficient balance", description: "Add funds to your wallet first.", variant: "destructive" });
      return;
    }
    setProcessing(true);
    try {
      const order = invoiceId ? await base44.api.payInvoiceWallet(invoiceId) : await base44.api.checkout({ gigId: gig.id, packageType, paymentMethod: "wallet" });
      setSuccess(true);
      setTimeout(() => navigate(`/orders/${order.id}`), 2000);
    } catch (err) {
      toast({ title: "Payment failed", description: err.message, variant: "destructive" });
    } finally { setProcessing(false); }
  };

  const handlePayPal = async()=>{
    if(processing)return;setProcessing(true);
    try{const result=await base44.api.createPayPalOrder({gigId:gig.id,packageType,invoiceId});if(result.approvalUrl)window.location.assign(result.approvalUrl);else throw new Error('PayPal order needs reconciliation; check your orders before retrying');}catch(err){toast({title:'PayPal checkout unavailable',description:err.message,variant:'destructive'});setProcessing(false);}
  };
  const handleStripeSuccess = async (paymentIntentId) => {
    setProcessing(true);
    try {
      const order = await base44.api.confirmOrderPayment({ paymentIntentId, gigId: gig.id, packageType });
      setSuccess(true);
      setTimeout(() => navigate(`/orders/${order.id}`), 2000);
    } catch (err) {
      toast({ title: "Order failed", description: err.message, variant: "destructive" });
    } finally { setProcessing(false); }
  };

  if (loading) return <div className="flex items-center justify-center py-32"><Loader2 className="w-8 h-8 animate-spin text-primary" /></div>;

  if (success) {
    return (
      <div className="max-w-md mx-auto py-20 text-center">
        <CheckCircle className="w-16 h-16 text-green-500 mx-auto mb-4" />
        <h1 className="text-2xl font-bold mb-2">Payment Successful!</h1>
        <p className="text-gray-500">Redirecting to your order...</p>
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-8">
      <Link to={`/gig/${gigId}`} className="inline-flex items-center text-sm text-gray-500 hover:text-primary mb-6">
        <ArrowLeft className="w-4 h-4 mr-1" /> Back to gig
      </Link>

      <h1 className="text-2xl font-bold mb-6">Checkout</h1>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card>
          <CardHeader><CardTitle className="text-lg">Order Summary</CardTitle></CardHeader>
          <CardContent className="space-y-4">
            <div className="flex gap-3">
              <div className="w-20 h-14 bg-gray-100 rounded-lg overflow-hidden flex-shrink-0">
                {gig?.images?.[0] ? <img src={gig.images[0]} alt="" className="w-full h-full object-cover" /> : null}
              </div>
              <div>
                <p className="font-medium text-sm">{invoice?.title||gig?.title}</p>
                <p className="text-xs text-gray-500 capitalize">{packageType} package</p>
              </div>
            </div>
            <div className="space-y-2 text-sm border-t pt-4">
              <div className="flex justify-between"><span className="text-gray-500">Package Price</span><span>${pkg.price?.toFixed(2)}</span></div>
              <div className="flex justify-between"><span className="text-gray-500">Service Fee</span><span>${serviceFee.toFixed(2)}</span></div>
              <div className="flex justify-between text-lg font-bold border-t pt-2"><span>Total</span><span>${total.toFixed(2)}</span></div>
            </div>
            <div className="flex items-center gap-2 text-xs text-gray-500 bg-gray-50 rounded-lg p-3">
              <Shield className="w-4 h-4 text-green-500" />
              <span>Payment protected by escrow. Funds released to seller only when you approve delivery.</span>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle className="text-lg">Payment Method</CardTitle></CardHeader>
          <CardContent>
            {paypalEnabled&&!clientSecret&&<Button className="w-full mb-4" variant="outline" disabled={processing} onClick={handlePayPal}>Pay ${total.toFixed(2)} with PayPal</Button>}
            <Tabs value={payMethod} onValueChange={(v) => { setPayMethod(v); if (v === "card") setClientSecret(null); }}>
              <TabsList className="w-full grid grid-cols-2 mb-4">
                <TabsTrigger value="card" disabled={!stripeConfig?.enabled}>
                  <CreditCard className="w-4 h-4 mr-2" /> Card
                </TabsTrigger>
                <TabsTrigger value="wallet" disabled={!!invoiceId&&!!clientSecret}>
                  <Wallet className="w-4 h-4 mr-2" /> Wallet
                </TabsTrigger>
              </TabsList>

              <TabsContent value="card" className="space-y-4">
                {intentLoading ? (
                  <div className="flex justify-center py-8"><Loader2 className="w-6 h-6 animate-spin text-primary" /></div>
                ) : (
                  <StripePaymentForm
                    clientSecret={clientSecret}
                    publishableKey={stripeConfig?.publishableKey}
                    onSuccess={handleStripeSuccess}
                    buttonLabel={`Pay $${total.toFixed(2)} with Card`}
                    disabled={processing}
                  />
                )}
                <p className="text-xs text-center text-gray-400">Secure payment powered by Stripe</p>
              </TabsContent>

              <TabsContent value="wallet" className="space-y-4">
                <div className="bg-gray-50 rounded-lg p-4">
                  <p className="text-sm text-gray-500">Your wallet balance</p>
                  <p className="text-2xl font-bold">${(wallet?.available_balance || 0).toFixed(2)}</p>
                  {!hasBalance && (
                    <p className="text-sm text-red-600 mt-2">
                      Need ${(total - (wallet?.available_balance || 0)).toFixed(2)} more.{" "}
                      <Link to={ROUTES.wallet} className="underline font-medium">Add funds</Link>
                    </p>
                  )}
                </div>
                <Button className="w-full h-12 text-base" onClick={handleWalletPay} disabled={processing || !hasBalance}>
                  {processing ? <><Loader2 className="w-4 h-4 mr-2 animate-spin" />Processing...</> : `Pay $${total.toFixed(2)} from Wallet`}
                </Button>
              </TabsContent>
            </Tabs>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
