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
    Razorpay?: new (options: {
      key: string;
      amount: number;
      currency: string;
      name: string;
      description?: string;
      order_id: string;
      prefill?: {
        name?: string;
        contact?: string;
        email?: string;
      };
      theme?: { color?: string };
      handler: (response: {
        razorpay_payment_id: string;
        razorpay_order_id: string;
        razorpay_signature: string;
      }) => void;
      modal?: {
        ondismiss?: () => void;
      };
    }) => {
      open: () => void;
      on: (event: string, cb: (response: { error?: { description?: string } }) => void) => void;
    };
  }
}

function PayCheckoutContent() {
  const searchParams = useSearchParams();
  const paymentSessionId = searchParams.get("payment_session_id") || "";
  const razorpayKey =
    searchParams.get("key") ||
    searchParams.get("razorpay_key") ||
    searchParams.get("razorpay_key_id") ||
    "";
  const explicitProvider = (searchParams.get("provider") || "").toUpperCase();
  const envParam = (searchParams.get("env") || "PROD").toUpperCase();
  const cashfreeMode: "production" | "sandbox" = envParam === "SANDBOX" ? "sandbox" : "production";
  const orderId = searchParams.get("order_id") || searchParams.get("razorpay_order_id") || "";
  const txId = searchParams.get("tx_id") || "";
  const amount = searchParams.get("amount") || "";
  const customerName = searchParams.get("name") || "";
  const customerPhone = searchParams.get("phone") || "";
  const customerEmail = searchParams.get("email") || "";
  const returnScheme = searchParams.get("return_scheme") || "lotus11";
  const rawReturnUrl = searchParams.get("return_url") || "";

  const isRazorpay =
    explicitProvider === "RAZORPAY" ||
    (!paymentSessionId && (razorpayKey.startsWith("rzp_") || Boolean(razorpayKey)));
  const activeProvider = isRazorpay ? "RAZORPAY" : "CASHFREE";
  const hasValidGatewayParams = isRazorpay
    ? Boolean(razorpayKey && orderId)
    : Boolean(paymentSessionId);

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

  const [cashfreeSdkLoaded, setCashfreeSdkLoaded] = useState(false);
  const [razorpaySdkLoaded, setRazorpaySdkLoaded] = useState(false);
  const [statusText, setStatusText] = useState("Initializing secure payment gateway...");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [showReturnButton, setShowReturnButton] = useState(false);
  const launchedRef = useRef(false);

  const sdkLoaded = isRazorpay ? razorpaySdkLoaded : cashfreeSdkLoaded;

  const buildAppCallbackUrl = useCallback(
    (status: string, extraParams?: Record<string, string>) => {
      if (isWebReturn) {
        const target = new URL(rawReturnUrl);
        if (txId) target.searchParams.set("tx_id", txId);
        if (orderId) target.searchParams.set("order_id", orderId);
        if (amount) target.searchParams.set("amount", amount);
        target.searchParams.set("provider", activeProvider);
        target.searchParams.set("status", status);
        if (extraParams) {
          for (const [k, v] of Object.entries(extraParams)) {
            if (v) target.searchParams.set(k, v);
          }
        }
        return target.toString();
      }
      const params = new URLSearchParams();
      if (txId) params.set("tx_id", txId);
      if (orderId) params.set("order_id", orderId);
      if (amount) params.set("amount", amount);
      params.set("provider", activeProvider);
      params.set("status", status);
      if (extraParams) {
        for (const [k, v] of Object.entries(extraParams)) {
          if (v) params.set(k, v);
        }
      }
      return `${returnScheme}://payment-callback?${params.toString()}`;
    },
    [txId, orderId, amount, activeProvider, returnScheme, isWebReturn, rawReturnUrl]
  );

  const redirectToApp = useCallback(
    (status: string, extraParams?: Record<string, string>) => {
      const appUrl = buildAppCallbackUrl(status, extraParams);
      setShowReturnButton(true);
      setStatusText(isWebReturn ? "Redirecting back to website..." : "Redirecting back to app...");
      window.location.href = appUrl;
    },
    [buildAppCallbackUrl, isWebReturn]
  );

  const launchCheckout = useCallback(async () => {
    if (!hasValidGatewayParams) {
      setErrorMsg("Missing payment gateway parameters.");
      return;
    }

    if (isRazorpay) {
      if (!window.Razorpay) {
        setErrorMsg("Razorpay SDK is still loading. Please try again.");
        return;
      }

      setErrorMsg(null);
      setStatusText("Opening Razorpay checkout...");

      try {
        const numericAmount = Number(amount);
        const amountPaise = Number.isFinite(numericAmount) && numericAmount > 0
          ? Math.round(numericAmount * 100)
          : 100;

        const rzp = new window.Razorpay({
          key: razorpayKey,
          amount: amountPaise,
          currency: "INR",
          name: "Faiz Khan Digital",
          description: orderId ? `Order ${orderId}` : "Digital Services Payment",
          order_id: orderId,
          prefill: {
            ...(customerName ? { name: customerName } : {}),
            ...(customerPhone ? { contact: customerPhone } : {}),
            ...(customerEmail ? { email: customerEmail } : {}),
          },
          theme: { color: "#06b6d4" },
          handler: (response) => {
            setStatusText("Payment completed! Verifying...");
            redirectToApp("completed", {
              razorpay_payment_id: response.razorpay_payment_id,
              razorpay_order_id: response.razorpay_order_id || orderId,
              razorpay_signature: response.razorpay_signature,
            });
          },
          modal: {
            ondismiss: () => {
              setStatusText("Payment cancelled. Returning...");
              redirectToApp("cancelled");
            },
          },
        });

        rzp.on("payment.failed", (resp) => {
          const desc = resp?.error?.description || "Payment failed or cancelled.";
          setErrorMsg(desc);
          setStatusText("Payment failed. Returning...");
          redirectToApp("cancelled");
        });

        rzp.open();
      } catch (err) {
        const msg = err instanceof Error ? err.message : "Failed to launch Razorpay checkout";
        setErrorMsg(msg);
        setShowReturnButton(true);
      }
      return;
    }

    if (!window.Cashfree) {
      setErrorMsg("Payment SDK is still loading. Please try again.");
      return;
    }

    setErrorMsg(null);
    setStatusText("Opening Cashfree checkout...");

    try {
      const cashfree = window.Cashfree({ mode: cashfreeMode });
      const result = await cashfree.checkout({
        paymentSessionId,
        redirectTarget: "_modal",
      });

      if (result?.error) {
        setStatusText("Payment cancelled or interrupted. Returning...");
        redirectToApp("cancelled");
      } else if (result?.paymentDetails) {
        setStatusText("Payment completed! Verifying...");
        redirectToApp("completed");
      } else if (result?.redirect) {
        setStatusText("Redirecting to payment provider...");
      } else {
        setStatusText("Checking payment status...");
        redirectToApp("check");
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Failed to launch checkout";
      setErrorMsg(msg);
      setShowReturnButton(true);
    }
  }, [
    hasValidGatewayParams,
    isRazorpay,
    razorpayKey,
    amount,
    orderId,
    customerName,
    customerPhone,
    customerEmail,
    paymentSessionId,
    cashfreeMode,
    redirectToApp,
  ]);

  const handleSdkReady = useCallback(() => {
    if (isRazorpay) {
      setRazorpaySdkLoaded(true);
    } else {
      setCashfreeSdkLoaded(true);
    }
    if (hasValidGatewayParams && !launchedRef.current) {
      launchedRef.current = true;
      void launchCheckout();
    }
  }, [isRazorpay, hasValidGatewayParams, launchCheckout]);

  useEffect(() => {
    const alreadyLoaded = isRazorpay ? Boolean(window.Razorpay) : Boolean(window.Cashfree);
    if (!alreadyLoaded || !hasValidGatewayParams || launchedRef.current) return;
    const timer = window.setTimeout(() => {
      handleSdkReady();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [isRazorpay, hasValidGatewayParams, handleSdkReady]);

  if (!hasValidGatewayParams) {
    return (
      <div className="min-h-screen flex items-center justify-center px-4">
        <div className="glass-card max-w-md w-full p-8 text-center space-y-4">
          <h1 className="text-xl font-bold text-white">Invalid Payment Request</h1>
          <p className="text-white/60 text-sm">
            No valid payment session or order details were provided. Please initiate the payment again.
          </p>
          <a
            href={buildAppCallbackUrl("cancelled")}
            className="btn-glass inline-flex items-center justify-center gap-2 w-full"
          >
            <ArrowLeft className="w-4 h-4" />
            {isWebReturn ? "Return to Website" : "Return to App"}
          </a>
        </div>
      </div>
    );
  }

  return (
    <>
      {isRazorpay ? (
        <Script
          src="https://checkout.razorpay.com/v1/checkout.js"
          strategy="afterInteractive"
          onReady={handleSdkReady}
          onError={() => setErrorMsg("Failed to load Razorpay checkout script.")}
        />
      ) : (
        <Script
          src="https://sdk.cashfree.com/js/v3/cashfree.js"
          strategy="afterInteractive"
          onReady={handleSdkReady}
          onError={() => setErrorMsg("Failed to load Cashfree payment script.")}
        />
      )}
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
              href={buildAppCallbackUrl("check")}
              className="btn-glass w-full justify-center inline-flex items-center gap-2 text-white/80"
            >
              <ArrowLeft className="w-4 h-4" />
              {isWebReturn ? "Return to Website" : "Return to App"}
            </a>
          </div>

          {orderId && (
            <p className="text-xs text-white/40 break-all">
              Order: {orderId} ({activeProvider})
            </p>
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
