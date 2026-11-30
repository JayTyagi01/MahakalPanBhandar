"use client";

import Link from "next/link";
import { useState } from "react";
import type { Order } from "@/lib/catalog";
import { Icon } from "@/components/ui-icon";

type TrackedOrder = Pick<Order, "id" | "status" | "createdAt" | "total" | "paymentMethod" | "paymentStatus"> & { items: { name: string; quantity: number }[]; city: string; pincode: string };
const progress: Order["status"][] = ["pending", "confirmed", "packed", "shipped", "delivered"];

function paymentSummary(order: TrackedOrder) {
  const method = order.paymentMethod === "cod" ? "COD"
    : order.paymentMethod === "upi" ? "UPI" : "Razorpay";
  return order.paymentStatus === "paid" ? `Paid - ${method}`
    : order.paymentMethod === "cod" ? method : "Payment pending";
}

export default function TrackOrderPage() {
  const [reference, setReference] = useState("");
  const [phone, setPhone] = useState("");
  const [order, setOrder] = useState<TrackedOrder | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function track(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setOrder(null);
    setLoading(true);
    try {
      const response = await fetch("/api/orders/lookup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reference, phone }),
      });
      const data = await response.json() as { order?: TrackedOrder; error?: string };
      if (!response.ok || !data.order) throw new Error(data.error || "We couldn’t find that order.");
      setOrder(data.order);
    } catch (trackError) {
      setError(trackError instanceof Error ? trackError.message : "We couldn’t find that order.");
    } finally {
      setLoading(false);
    }
  }

  return <div className="track-page content-width">
    <div className="page-heading"><span className="eyebrow">We’ll find it for you</span><h1>Track your order.</h1><p>Enter your order reference and the mobile number used at checkout.</p></div>
    <div className="track-layout">
      <form className="checkout-card track-form" onSubmit={track}><h2>A little look at where it’s headed.</h2><p>Your reference is in your order confirmation.</p><label>Order reference<input required value={reference} onChange={(event) => setReference(event.target.value.toUpperCase())} placeholder="For example, MKABC12345" /></label><label>Mobile number<input required inputMode="numeric" pattern="[6-9][0-9]{9}" maxLength={10} value={phone} onChange={(event) => setPhone(event.target.value.replace(/\D/g, "").slice(0, 10))} placeholder="10-digit Indian number" /></label>{error && <p className="form-error" role="alert">{error}</p>}<button className="button button--wine checkout-submit" disabled={loading}>{loading ? "Looking for your order…" : "Find my order"} <Icon name="arrowUpRight" size={17} /></button><span className="track-signin">Placed it on this device? <Link href="/account/orders">See your orders <Icon name="arrowUpRight" size={13} /></Link></span></form>
      <aside className="track-help-card"><span className="track-help-icon"><Icon name="package" size={24} /></span><span className="eyebrow">We’re here for you</span><h2>Good things take a little journey.</h2><p>We’ll keep an eye on your order and make sure it reaches you safely. Need a hand? We’re always happy to help.</p><Link href="/contact" className="text-link">Talk to our team <Icon name="arrowUpRight" size={14} /></Link></aside>
    </div>
    {order && <section className="track-result"><div className="track-result-heading"><div><span className="eyebrow">Your order is on its way through</span><h2>{order.id}</h2><small>Placed {new Date(order.createdAt).toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric" })}</small></div><strong>₹{order.total} · {paymentSummary(order)}</strong></div>
      <div className="order-progress">{progress.map((status, index) => { const current = progress.indexOf(order.status); const done = order.status !== "cancelled" && index <= current; return <div className={`progress-step${done ? " is-done" : ""}`} key={status}><span>{done ? <Icon name="check" size={14} /> : index + 1}</span><small>{status}</small></div>; })}</div>
      {order.status === "cancelled" && <p className="cancelled-note">This order was cancelled. Contact our team if you need a hand.</p>}
      <div className="track-result-items">{order.items.map((item) => <span key={item.name}>{item.quantity} × {item.name}</span>)}</div><p className="order-delivery">Delivering to {order.city}, {order.pincode}</p>
    </section>}
  </div>;
}
