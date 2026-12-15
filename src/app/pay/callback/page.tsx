"use client";

import { Suspense, useEffect, useMemo } from "react";
import { useSearchParams } from "next/navigation";
import { CheckCircle2, ArrowLeft } from "lucide-react";

function PayCallbackContent() {
  const searchParams = useSearchParams();
  const txId = searchParams.get("tx_id") || "";
  const orderId = searchParams.get("order_id") || "";
  const amount = searchParams.get("amount") || "";
  const status = searchParams.get("status") || "check";
  const provider = searchParams.get("provider") || "";
  const rzpPaymentId = searchParams.get("razorpay_payment_id") || "";
  const rzpOrderId = searchParams.get("razorpay_order_id") || "";
  const rzpSignature = searchParams.get("razorpay_signature") || "";
  const returnScheme = searchParams.get("return_scheme") || "lotus11";
  const rawReturnUrl = searchParams.get("return_url") || "";

  const isWebReturn = (() => {
    if (!rawReturnUrl) return false;
    try {
      const parsed = new URL(rawReturnUrl);
      return (
        parsed.protocol === "https:" ||
        (parsed.protocol === "http:" &&
          (parsed.hostname === "localhost" || parsed.hostname === "127.0.0.1"))
      );
    } catch {
      return false;
    }
  })();

  const appCallbackUrl = useMemo(() => {
    const appendExtra = (params: URLSearchParams) => {
      if (txId) params.set("tx_id", txId);
      if (orderId) params.set("order_id", orderId);
      if (amount) params.set("amount", amount);
      if (provider) params.set("provider", provider);
      if (rzpPaymentId) params.set("razorpay_payment_id", rzpPaymentId);
      if (rzpOrderId) params.set("razorpay_order_id", rzpOrderId);
      if (rzpSignature) params.set("razorpay_signature", rzpSignature);
      params.set("status", status);
    };

    if (isWebReturn) {
      const target = new URL(rawReturnUrl);
      appendExtra(target.searchParams);
      return target.toString();
    }
    const params = new URLSearchParams();
    appendExtra(params);
    return `${returnScheme}://payment-callback?${params.toString()}`;
  }, [
    txId,
    orderId,
    amount,
    provider,
    rzpPaymentId,
    rzpOrderId,
    rzpSignature,
    status,
    returnScheme,
    isWebReturn,
    rawReturnUrl,
  ]);

  useEffect(() => {
    window.location.href = appCallbackUrl;
  }, [appCallbackUrl]);

  return (
    <div className="min-h-screen flex items-center justify-center px-4">
      <div className="glass-card max-w-md w-full p-8 text-center space-y-6">
        <div className="w-14 h-14 mx-auto rounded-full bg-emerald-500/10 border border-emerald-400/30 flex items-center justify-center">
          <CheckCircle2 className="w-7 h-7 text-emerald-400" />
        </div>

        <div className="space-y-2">
          <h1 className="text-xl font-bold text-white">Payment Processed</h1>
          <p className="text-sm text-white/60">
            {isWebReturn
              ? "Redirecting you back to the website to verify your payment automatically..."
              : "Redirecting you back to the app to verify your payment automatically..."}
          </p>
        </div>

        <a
          href={appCallbackUrl}
          className="btn-glass w-full justify-center bg-cyan-400 text-black border-cyan-400 hover:bg-cyan-300 inline-flex items-center gap-2"
        >
          <ArrowLeft className="w-4 h-4" />
          {isWebReturn ? "Return to Website" : "Return to App"}
        </a>
      </div>
    </div>
  );
}

export default function PayCallbackPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center text-white/60">
          Redirecting...
        </div>
      }
    >
      <PayCallbackContent />
    </Suspense>
  );
}
