import React, { useMemo, useState } from "react";
import { loadStripe } from "@stripe/stripe-js";
import { Elements, PaymentElement, useStripe, useElements } from "@stripe/react-stripe-js";
import { Button } from "@/components/ui/button";
import { Loader2 } from "lucide-react";

function PaymentFormInner({ onSuccess, buttonLabel, disabled }) {
  const stripe = useStripe();
  const elements = useElements();
  const [processing, setProcessing] = useState(false);
  const [error, setError] = useState("");

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!stripe || !elements || processing || disabled) return;
    setProcessing(true);
    setError("");
    try {
      const { error: stripeError, paymentIntent } = await stripe.confirmPayment({
        elements,
        redirect: "if_required",
      });
      if (stripeError) {
        setError(stripeError.message || "Payment failed");
        return;
      }
      if (paymentIntent?.status === "succeeded") {
        await onSuccess(paymentIntent.id);
      } else {
        setError(paymentIntent?.status === "processing" ? "Payment is processing. Do not pay again; your order will update after confirmation." : "Payment was not completed. Check the payment status before retrying.");
      }
    } catch (err) {
      setError(err.message || "Payment failed");
    } finally {
      setProcessing(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <PaymentElement />
      {error && <p className="text-sm text-red-600">{error}</p>}
      <Button type="submit" className="w-full h-11" disabled={!stripe || processing || disabled}>
        {processing ? <><Loader2 className="w-4 h-4 mr-2 animate-spin" />Processing...</> : buttonLabel}
      </Button>
    </form>
  );
}

export default function StripePaymentForm({ clientSecret, publishableKey, onSuccess, buttonLabel, disabled }) {
  const stripePromise = useMemo(
    () => (publishableKey ? loadStripe(publishableKey) : null),
    [publishableKey]
  );

  if (!clientSecret || !publishableKey || !stripePromise) {
    return <p className="text-sm text-red-600">Payment system is not configured. Contact support.</p>;
  }

  return (
    <Elements stripe={stripePromise} options={{ clientSecret }}>
      <PaymentFormInner onSuccess={onSuccess} buttonLabel={buttonLabel} disabled={disabled} />
    </Elements>
  );
}
