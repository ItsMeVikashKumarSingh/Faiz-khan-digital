"use client";

import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import Script from "next/script";
import { Loader2, ShieldCheck, ArrowLeft, CreditCard } from "lucide-react";

declare global {
  interface Window {
    Cashfree?: (config: { mode: "production" | "sandbox" }) => {
      checkout: (options: {
        paymentSessionId: string;
        redirectTarget?: "_self" | "_blank" | "_top" | "_modal";
      }) => Promise<{
        error?: { message?: string };
        redirect?: boolean;
        paymentDetails?: { paymentMessage?: string };
      }>;
    };
  }
}

function PayCheckoutContent() {
  const searchParams = useSearchParams();
  const paymentSessionId = searchParams.get("payment_session_id") || "";
  const orderId = searchParams.get("order_id") || "";
  const txId = searchParams.get("tx_id") || "";
  const amount = searchParams.get("amount") || "";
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

  const [sdkLoaded, setSdkLoaded] = useState(false);
  const [statusText, setStatusText] = useState("Initializing secure payment gateway...");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [showReturnButton, setShowReturnButton] = useState(false);
  const launchedRef = useRef(false);

  const buildAppCallbackUrl = useCallback(
    (status: string) => {
      if (isWebReturn) {
        const target = new URL(rawReturnUrl);
        if (txId) target.searchParams.set("tx_id", txId);
        if (orderId) target.searchParams.set("order_id", orderId);
        if (amount) target.searchParams.set("amount", amount);
        target.searchParams.set("status", status);
        return target.toString();
      }
      const params = new URLSearchParams();
      if (txId) params.set("tx_id", txId);
      if (orderId) params.set("order_id", orderId);
      if (amount) params.set("amount", amount);
      params.set("status", status);
      return `${returnScheme}://payment-callback?${params.toString()}`;
    },
    [txId, orderId, amount, returnScheme, isWebReturn, rawReturnUrl]
  );

  const redirectToApp = useCallback(
    (status: string) => {
      const appUrl = buildAppCallbackUrl(status);
      setShowReturnButton(true);
      setStatusText(isWebReturn ? "Redirecting back to website..." : "Redirecting back to app...");
      window.location.href = appUrl;
    },
    [buildAppCallbackUrl, isWebReturn]
  );

  const launchCheckout = useCallback(async () => {
    if (!paymentSessionId) {
      setErrorMsg("Missing payment session ID.");
      return;
    }
    if (!window.Cashfree) {
      setErrorMsg("Payment SDK is still loading. Please try again.");
      return;
    }

    setErrorMsg(null);
    setStatusText("Opening Cashfree checkout...");

    try {
      const cashfree = window.Cashfree({ mode: "production" });
      const result = await cashfree.checkout({
        paymentSessionId,
        redirectTarget: "_modal",
      });

      if (result?.error) {
        setStatusText("Payment cancelled or interrupted. Returning to app...");
        redirectToApp("cancelled");
      } else if (result?.paymentDetails) {
        setStatusText("Payment completed! Verifying with app...");
        redirectToApp("completed");
      } else if (result?.redirect) {
        setStatusText("Redirecting to payment provider...");
      } else {
        redirectToApp("completed");
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Failed to launch checkout";
      setErrorMsg(msg);
      setShowReturnButton(true);
    }
  }, [paymentSessionId, redirectToApp]);

  useEffect(() => {
    if (window.Cashfree) {
      setSdkLoaded(true);
    }
  }, []);

  useEffect(() => {
    if (sdkLoaded && paymentSessionId && !launchedRef.current) {
      launchedRef.current = true;
      launchCheckout();
    }
  }, [sdkLoaded, paymentSessionId, launchCheckout]);

  if (!paymentSessionId) {
    return (
      <div className="min-h-screen flex items-center justify-center px-4">
        <div className="glass-card max-w-md w-full p-8 text-center space-y-4">
          <h1 className="text-xl font-bold text-white">Invalid Payment Request</h1>
          <p className="text-white/60 text-sm">
            No payment session was provided. Please initiate the payment from the app.
          </p>
          <a
            href={buildAppCallbackUrl("cancelled")}
            className="btn-glass inline-flex items-center justify-center gap-2 w-full"
          >
            <ArrowLeft className="w-4 h-4" /> Return to App
          </a>
        </div>
      </div>
    );
  }

  return (
    <>
      <Script
        src="https://sdk.cashfree.com/js/v3/cashfree.js"
        strategy="afterInteractive"
        onLoad={() => setSdkLoaded(true)}
        onError={() => setErrorMsg("Failed to load payment gateway script.")}
      />
      <div className="min-h-screen flex items-center justify-center px-4">
        <div className="glass-card max-w-md w-full p-8 text-center space-y-6">
          <div className="w-14 h-14 mx-auto rounded-full bg-cyan-500/10 border border-cyan-400/30 flex items-center justify-center">
            <ShieldCheck className="w-7 h-7 text-cyan-400" />
          </div>

          <div className="space-y-1">
            <h1 className="text-xl font-bold text-white">Secure Checkout</h1>
            {amount && (
              <p className="text-2xl font-bold text-cyan-400">₹{amount}</p>
            )}
            <p className="text-sm text-white/60">{statusText}</p>
          </div>

          {!errorMsg && !showReturnButton && (
            <div className="flex justify-center py-2">
              <Loader2 className="w-6 h-6 animate-spin text-cyan-400" />
            </div>
          )}

          {errorMsg && (
            <div className="p-3 rounded-lg bg-red-500/10 border border-red-500/30 text-red-300 text-sm">
              {errorMsg}
            </div>
          )}

          <div className="space-y-3 pt-2">
            <button
              type="button"
              onClick={launchCheckout}
              disabled={!sdkLoaded}
              className="btn-glass w-full justify-center bg-cyan-400 text-black border-cyan-400 hover:bg-cyan-300 disabled:opacity-50 inline-flex items-center gap-2"
            >
              <CreditCard className="w-4 h-4" />
              {sdkLoaded ? "Open Payment Window" : "Loading Gateway..."}
            </button>

            <a
              href={buildAppCallbackUrl("completed")}
              className="btn-glass w-full justify-center inline-flex items-center gap-2 text-white/80"
            >
              <ArrowLeft className="w-4 h-4" />
              {isWebReturn ? "Return to Website" : "Return to App"}
            </a>
          </div>

          {orderId && (
            <p className="text-xs text-white/40 break-all">Order: {orderId}</p>
          )}
        </div>
      </div>
    </>
  );
}

export default function PayPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center">
          <Loader2 className="w-8 h-8 animate-spin text-cyan-400" />
        </div>
      }
    >
      <PayCheckoutContent />
    </Suspense>
  );
}
