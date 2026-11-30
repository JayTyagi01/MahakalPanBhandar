"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { orderItemsFromCart, saveLocalOrder, useStorefront } from "@/components/storefront";
import type { Order } from "@/lib/catalog";
import { Icon } from "@/components/ui-icon";

type PaymentMethod = Order["paymentMethod"];
type CheckoutSession = { provider: "razorpay"; sessionId: string; keyId: string; gatewayOrderId: string; amount: number; currency: string };
type PaymentAvailability = { razorpay: boolean; upi: boolean };
type RazorpayResult = { razorpay_order_id: string; razorpay_payment_id: string; razorpay_signature: string };
type RazorpayInstance = {
  open: () => void;
  on: (event: "payment.failed", handler: (response: { error?: { description?: string } }) => void) => void;
};
type RazorpayConstructor = new (options: Record<string, unknown>) => RazorpayInstance;

declare global {
  interface Window {
    Razorpay?: RazorpayConstructor;
  }
}

function loadRazorpay() {
  if (window.Razorpay) return Promise.resolve();
  return new Promise<void>((resolve, reject) => {
    const script = document.createElement("script");
    script.src = "https://checkout.razorpay.com/v1/checkout.js";
    script.onload = () => resolve();
    script.onerror = () => reject(new Error("Razorpay checkout could not be loaded. Please try again."));
    document.body.appendChild(script);
  });
}

export default function CheckoutPage() {
  const { cart, cartTotal, cartCount, clearCart, setLastOrder, ageConfirmed, requestAgeConfirmation } = useStorefront();
  const router = useRouter();
  const [form, setForm] = useState({ name: "", phone: "", email: "", address: "", city: "", pincode: "" });
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("cod");
  const [paymentAvailability, setPaymentAvailability] = useState<PaymentAvailability>({ razorpay: false, upi: false });
  const shipping = cartTotal >= 499 ? 0 : cartTotal ? 40 : 0;
  const total = cartTotal + shipping;
  const restrictedProduct = cart.find((line) => line.product.ageRestricted)?.product;
  const codUnavailableProduct = cart.find(({ product }) => product.codAvailable === false || product.categoryCodAvailable === false)?.product;
  const codAvailable = !codUnavailableProduct;
  const selectedPaymentMethod = !codAvailable && paymentMethod === "cod" ? "razorpay" : paymentMethod;
  const update = (field: keyof typeof form, value: string) => setForm((current) => ({ ...current, [field]: value }));

  useEffect(() => {
    let active = true;
    void fetch("/api/payments/methods", { cache: "no-store" })
      .then(async (response) => {
        const data = await response.json() as PaymentAvailability;
        if (!response.ok) throw new Error("Payment methods could not be loaded.");
        if (active) setPaymentAvailability(data);
      })
      .catch((loadError: unknown) => {
        console.error("Could not load online payment availability.", loadError);
      });
    return () => { active = false; };
  }, []);

  function finishOrder(order: Order) {
    setLastOrder(order);
    saveLocalOrder(order);
    clearCart();
    router.push(`/order-confirmation?id=${encodeURIComponent(order.id)}`);
  }

  async function abandonCheckout(sessionId: string) {
    try {
      const response = await fetch("/api/payments/abandon", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ checkoutSessionId: sessionId }),
      });
      const data = await response.json() as { order?: Order; released?: boolean; error?: string };
      if (!response.ok) throw new Error(data.error || "The payment status could not be confirmed.");
      if (data.order) {
        finishOrder(data.order);
      } else if (data.released) {
        setError("Payment was closed without confirmation. No order was placed; you can try again.");
      }
    } catch (closeError) {
      setError(closeError instanceof Error ? closeError.message : "The payment status could not be confirmed.");
    } finally {
      setSubmitting(false);
    }
  }

  async function submitOrder(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    if (restrictedProduct && !ageConfirmed) {
      requestAgeConfirmation(restrictedProduct);
      return;
    }
    if (selectedPaymentMethod === "cod" && !codAvailable) {
      setError("Cash on delivery is unavailable for one or more items in your bag. Choose Razorpay or remove those items.");
      return;
    }
    if (selectedPaymentMethod !== "cod" && !paymentAvailability.razorpay) {
      setError("Online payments are not available right now. Please contact the shop before placing this order.");
      return;
    }
    setSubmitting(true);
    let checkoutOpen = false;
    try {
      if (selectedPaymentMethod === "razorpay" || selectedPaymentMethod === "upi") {
        await loadRazorpay();
        if (!window.Razorpay) throw new Error("Razorpay checkout could not be started.");
      }
      const response = await fetch("/api/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...form,
          items: orderItemsFromCart(cart),
          paymentMethod: selectedPaymentMethod,
          ageConfirmed,
        }),
      });
      const data = await response.json() as { order?: Order; checkout?: CheckoutSession; error?: string };
      if (!response.ok) throw new Error(data.error || "We couldn’t place your order. Please try again.");
      if (selectedPaymentMethod === "cod") {
        if (!data.order) throw new Error("The shop did not return your COD order.");
        finishOrder(data.order);
        return;
      }
      if (!data.checkout) throw new Error("The payment provider did not return a checkout session.");
      if (!window.Razorpay) throw new Error("Razorpay checkout could not be started.");
      const checkout = data.checkout;
      let verificationStarted = false;
      let modalDismissed = false;
      const razorpay = new window.Razorpay({
        key: checkout.keyId,
        amount: checkout.amount,
        currency: checkout.currency,
        name: "Mahakal Pan Bhandar",
        description: `Checkout ${checkout.sessionId.slice(0, 8).toUpperCase()}`,
        order_id: checkout.gatewayOrderId,
        prefill: { name: form.name, email: form.email, contact: `+91${form.phone}` },
        method: selectedPaymentMethod === "upi" ? "upi" : undefined,
        theme: { color: "#293d23" },
        handler: async (result: RazorpayResult) => {
          verificationStarted = true;
          try {
            const verifyResponse = await fetch("/api/payments/verify", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                provider: "razorpay",
                checkoutSessionId: checkout.sessionId,
                gatewayOrderId: result.razorpay_order_id,
                paymentId: result.razorpay_payment_id,
                signature: result.razorpay_signature,
              }),
            });
            const verified = await verifyResponse.json() as { order?: Order; error?: string };
            if (!verifyResponse.ok || !verified.order) throw new Error(verified.error || "We couldn’t verify your payment.");
            finishOrder(verified.order);
          } catch (verifyError) {
            setError(verifyError instanceof Error ? verifyError.message : "We couldn’t verify your payment.");
            if (modalDismissed) void abandonCheckout(checkout.sessionId);
            else setSubmitting(false);
          }
        },
        modal: {
          ondismiss: () => {
            modalDismissed = true;
            if (!verificationStarted) void abandonCheckout(checkout.sessionId);
          },
        },
      });
      checkoutOpen = true;
      razorpay.on("payment.failed", (failure) => {
        setError(failure.error?.description || "Payment was not completed. Please try again.");
        setSubmitting(false);
      });
      razorpay.open();
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : "We couldn’t place your order. Please try again.");
    } finally {
      if (!checkoutOpen) setSubmitting(false);
    }
  }

  if (!cart.length) return <div className="checkout-empty content-width"><div className="page-heading"><span className="eyebrow">One last little step</span><h1>Checkout.</h1><p>Your bag is empty at the moment.</p></div><Link className="button button--wine" href="/shop">Find something lovely <Icon name="arrowUpRight" size={17} /></Link></div>;

  return (
    <div className="checkout-page content-width">
      <div className="page-heading"><span className="eyebrow">A few details, then it’s yours</span><h1>Let’s get it to you.</h1><p>Complete your delivery details, then choose how you’d like to pay.</p></div>
      <div className="checkout-layout">
        <form className="checkout-card checkout-form" onSubmit={submitOrder}>
          <h2>Delivery details</h2><p>Where should we send your Mahakal favourites?</p>
          <label>Your name<input required minLength={2} maxLength={100} value={form.name} onChange={(event) => update("name", event.target.value)} autoComplete="name" placeholder="The name on your door" /></label>
          <label>Mobile number<input required inputMode="numeric" pattern="[6-9][0-9]{9}" maxLength={10} value={form.phone} onChange={(event) => update("phone", event.target.value.replace(/\D/g, "").slice(0, 10))} autoComplete="tel" placeholder="10-digit Indian number" /></label>
          <label>Email<input required type="email" maxLength={254} value={form.email} onChange={(event) => update("email", event.target.value)} autoComplete="email" placeholder="For your order updates" /></label>
          <label>Delivery address<textarea required minLength={8} maxLength={300} value={form.address} onChange={(event) => update("address", event.target.value)} autoComplete="street-address" placeholder="House, street, area and any helpful directions" /></label>
          <div className="form-two-col"><label>City<input required minLength={2} maxLength={80} value={form.city} onChange={(event) => update("city", event.target.value)} autoComplete="address-level2" placeholder="Your city" /></label><label>PIN code<input required inputMode="numeric" pattern="[0-9]{6}" maxLength={6} value={form.pincode} onChange={(event) => update("pincode", event.target.value.replace(/\D/g, "").slice(0, 6))} autoComplete="postal-code" placeholder="6-digit PIN" /></label></div>
          <fieldset className="payment-methods">
            <legend>Payment method</legend>
            <label className={`payment-method${selectedPaymentMethod === "cod" ? " is-selected" : ""}`}>
              <input type="radio" name="paymentMethod" value="cod" checked={selectedPaymentMethod === "cod"} disabled={!codAvailable} onChange={() => setPaymentMethod("cod")} />
              <Icon name="bag" size={19} /><span><strong>Cash on delivery</strong><small>{codAvailable ? "Pay when your order arrives." : "Unavailable because at least one item requires online payment."}</small></span>
            </label>
            <label className={`payment-method${selectedPaymentMethod === "razorpay" ? " is-selected" : ""}${!paymentAvailability.razorpay ? " is-unavailable" : ""}`}>
              <input type="radio" name="paymentMethod" value="razorpay" checked={selectedPaymentMethod === "razorpay"} disabled={!paymentAvailability.razorpay} onChange={() => setPaymentMethod("razorpay")} />
              <Icon name="shield" size={19} /><span><strong>Razorpay</strong><small>Cards, net banking, wallets and UPI.</small>{!paymentAvailability.razorpay && <small className="payment-method-note">Add Razorpay keys to enable.</small>}</span>
            </label>
            <label className={`payment-method${selectedPaymentMethod === "upi" ? " is-selected" : ""}${!paymentAvailability.upi ? " is-unavailable" : ""}`}>
              <input type="radio" name="paymentMethod" value="upi" checked={selectedPaymentMethod === "upi"} disabled={!paymentAvailability.upi} onChange={() => setPaymentMethod("upi")} />
              <Icon name="qrCode" size={19} /><span><strong>UPI</strong><small>Pay using a UPI app through Razorpay.</small>{!paymentAvailability.upi && <small className="payment-method-note">Enable Razorpay to accept UPI.</small>}</span>
            </label>
          </fieldset>
          {codUnavailableProduct && <p className="payment-method-note" role="status">Cash on delivery is turned off for {codUnavailableProduct.name} or its category. Choose Razorpay/UPI to continue.</p>}
          {!codAvailable && !paymentAvailability.razorpay && <p className="form-error" role="alert">This bag requires online payment, but Razorpay is not configured. Please contact the shop.</p>}
          {error && <p className="form-error" role="alert">{error}</p>}
          <button type="submit" className="button button--wine checkout-submit" disabled={submitting || (!codAvailable && !paymentAvailability.razorpay)}>{submitting ? "Preparing checkout…" : selectedPaymentMethod === "cod" ? `Place COD order · ₹${total}` : `Pay securely · ₹${total}`} <Icon name="arrowUpRight" size={17} /></button>
          <small className="terms-note">By placing your order, you agree to our delivery and return policies.</small>
        </form>
        <aside className="checkout-card checkout-order-summary"><h2>Your order</h2><p>A little tradition, on its way.</p>
          <div className="checkout-mini-items">{cart.map(({ product, quantity }) => <div key={product.id}><span>{quantity} × {product.name}</span><strong>₹{product.price * quantity}</strong></div>)}</div>
          <div className="checkout-summary"><div><span>Subtotal · {cartCount} items</span><span>₹{cartTotal}</span></div><div><span>Delivery</span><span>{shipping ? `₹${shipping}` : "On us"}</span></div>{cartTotal < 499 && <small>Add ₹{499 - cartTotal} more for complimentary delivery.</small>}<div className="checkout-total"><strong>Order total</strong><strong>₹{total}</strong></div></div>
          <Link href="/cart" className="text-link checkout-edit"><Icon name="arrowLeft" size={14} /> Edit your bag</Link>
        </aside>
      </div>
    </div>
  );
}
