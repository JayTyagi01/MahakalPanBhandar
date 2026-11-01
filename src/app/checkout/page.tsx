"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { orderItemsFromCart, saveLocalOrder, useStorefront } from "@/components/storefront";
import type { Order } from "@/lib/catalog";
import { Icon } from "@/components/ui-icon";

export default function CheckoutPage() {
  const { cart, cartTotal, cartCount, clearCart, setLastOrder } = useStorefront();
  const router = useRouter();
  const [form, setForm] = useState({ name: "", phone: "", email: "", address: "", city: "", pincode: "" });
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const shipping = cartTotal >= 499 ? 0 : cartTotal ? 40 : 0;
  const update = (field: keyof typeof form, value: string) => setForm((current) => ({ ...current, [field]: value }));

  async function submitOrder(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setSubmitting(true);
    try {
      const response = await fetch("/api/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...form, items: orderItemsFromCart(cart) }),
      });
      const data = await response.json() as { order?: Order; error?: string };
      if (!response.ok || !data.order) throw new Error(data.error || "We couldn’t place your order. Please try again.");
      setLastOrder(data.order);
      saveLocalOrder(data.order);
      clearCart();
      router.push(`/order-confirmation?id=${encodeURIComponent(data.order.id)}`);
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : "We couldn’t place your order. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  if (!cart.length) return <div className="checkout-empty content-width"><div className="page-heading"><span className="eyebrow">One last little step</span><h1>Checkout.</h1><p>Your bag is empty at the moment.</p></div><Link className="button button--wine" href="/shop">Find something lovely <Icon name="arrowUpRight" size={17} /></Link></div>;

  return (
    <div className="checkout-page content-width">
      <div className="page-heading"><span className="eyebrow">A few details, then it’s yours</span><h1>Let’s get it to you.</h1><p>Complete your delivery details. You’ll pay in cash when your order arrives.</p></div>
      <div className="checkout-layout">
        <form className="checkout-card checkout-form" onSubmit={submitOrder}>
          <h2>Delivery details</h2><p>Where should we send your Mahakal favourites?</p>
          <label>Your name<input required minLength={2} maxLength={100} value={form.name} onChange={(event) => update("name", event.target.value)} autoComplete="name" placeholder="The name on your door" /></label>
          <label>Mobile number<input required inputMode="numeric" pattern="[6-9][0-9]{9}" maxLength={10} value={form.phone} onChange={(event) => update("phone", event.target.value.replace(/\D/g, "").slice(0, 10))} autoComplete="tel" placeholder="10-digit Indian number" /></label>
          <label>Email<input required type="email" maxLength={254} value={form.email} onChange={(event) => update("email", event.target.value)} autoComplete="email" placeholder="For your order updates" /></label>
          <label>Delivery address<textarea required minLength={8} maxLength={300} value={form.address} onChange={(event) => update("address", event.target.value)} autoComplete="street-address" placeholder="House, street, area and any helpful directions" /></label>
          <div className="form-two-col"><label>City<input required minLength={2} maxLength={80} value={form.city} onChange={(event) => update("city", event.target.value)} autoComplete="address-level2" placeholder="Your city" /></label><label>PIN code<input required inputMode="numeric" pattern="[0-9]{6}" maxLength={6} value={form.pincode} onChange={(event) => update("pincode", event.target.value.replace(/\D/g, "").slice(0, 6))} autoComplete="postal-code" placeholder="6-digit PIN" /></label></div>
          <div className="cod-note"><Icon name="bag" size={20} /><div><strong>Cash on delivery</strong><small>Pay in cash when your order arrives. No online payment needed.</small></div><span className="cod-selected"><Icon name="check" size={13} /></span></div>
          {error && <p className="form-error" role="alert">{error}</p>}
          <button type="submit" className="button button--wine checkout-submit" disabled={submitting}>{submitting ? "Placing your order…" : "Place COD order · ₹" + (cartTotal + shipping)} <Icon name="arrowUpRight" size={17} /></button>
          <small className="terms-note">By placing your order, you agree to our delivery and return policies.</small>
        </form>
        <aside className="checkout-card checkout-order-summary"><h2>Your order</h2><p>A little tradition, on its way.</p>
          <div className="checkout-mini-items">{cart.map(({ product, quantity }) => <div key={product.id}><span>{quantity} × {product.name}</span><strong>₹{product.price * quantity}</strong></div>)}</div>
          <div className="checkout-summary"><div><span>Subtotal · {cartCount} items</span><span>₹{cartTotal}</span></div><div><span>Delivery</span><span>{shipping ? `₹${shipping}` : "On us"}</span></div>{cartTotal < 499 && <small>Add ₹{499 - cartTotal} more for complimentary delivery.</small>}<div className="checkout-total"><strong>Total due on delivery</strong><strong>₹{cartTotal + shipping}</strong></div></div>
          <Link href="/cart" className="text-link checkout-edit"><Icon name="arrowLeft" size={14} /> Edit your bag</Link>
        </aside>
      </div>
    </div>
  );
}
