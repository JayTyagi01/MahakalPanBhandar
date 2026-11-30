"use client";

import Image from "next/image";
import Link from "next/link";
import { useMemo, useSyncExternalStore } from "react";
import { accountSnapshot, subscribeToOrders, useStorefront } from "@/components/storefront";
import type { Order } from "@/lib/catalog";
import { Icon } from "@/components/ui-icon";

export default function OrderConfirmationPage() {
  const { lastOrder } = useStorefront();
  const snapshot = useSyncExternalStore(subscribeToOrders, accountSnapshot, () => "loading");
  const data = useMemo(() => {
    if (snapshot === "loading") return { order: null as Order | null, loading: true };
    try {
      const state = JSON.parse(snapshot) as { orders: Order[]; orderId: string };
      const id = state.orderId;
      return { order: (lastOrder?.id === id ? lastOrder : null) ?? state.orders.find((order) => order.id === id) ?? null, loading: false };
    } catch {
      return { order: null, loading: false };
    }
  }, [lastOrder, snapshot]);

  if (data.loading) return <div className="loading-state content-width">Gathering your order details…</div>;
  if (!data.order) return <div className="order-confirmation content-width"><div className="empty-state"><Icon name="package" size={32} /><h1>Your order details aren’t on this device.</h1><p>Use your order reference and phone number to track it.</p><Link className="button button--wine" href="/track-order">Track an order <Icon name="arrowUpRight" size={17} /></Link></div></div>;

  const { order } = data;
  const paymentDescription = order.paymentMethod === "cod"
    ? "Cash on delivery"
    : order.paymentMethod === "upi" ? "UPI" : "Razorpay";
  const paymentMessage = order.paymentStatus === "paid"
    ? `Payment received via ${paymentDescription}.`
    : order.paymentMethod === "cod" ? `Pay ₹${order.total} in cash when it arrives.` : "Payment is awaiting confirmation.";
  return (
    <div className="order-confirmation content-width">
      <div className="confirmation-hero"><span className="confirmation-icon"><Icon name="circleCheck" size={31} /></span><span className="eyebrow">A little joy is on its way</span><h1>Thank you, {order.customer.name}.</h1><p>Your order has been placed with love. We’ll call to confirm it shortly.</p><span className="confirmation-order-number">Order reference&nbsp; <strong>{order.id}</strong></span></div>
      <div className="confirmation-layout">
        <section className="confirmation-card"><div className="confirmation-card-heading"><h2>Your order</h2><span className="status-pill status-pill--pending">Pending confirmation</span></div>
          {order.items.map((item) => <div className="confirmation-item" key={item.productId}><Image src={item.image} alt={item.name} width={78} height={66} /><div><strong>{item.name}</strong><span>{item.quantity} × ₹{item.price}</span></div><b>₹{item.quantity * item.price}</b></div>)}
          <div className="checkout-summary"><div><span>Subtotal</span><span>₹{order.subtotal}</span></div><div><span>Delivery</span><span>{order.shipping ? `₹${order.shipping}` : "On us"}</span></div><div className="checkout-total"><strong>Order total</strong><strong>₹{order.total}</strong></div></div>
        </section>
        <aside className="confirmation-card"><h2>On its way to</h2><p className="confirmation-address">{order.customer.name}<br />{order.customer.address}<br />{order.customer.city}, {order.customer.pincode}</p><div className="cod-note"><Icon name="bag" size={20} /><div><strong>{paymentDescription}</strong><small>{paymentMessage}</small></div></div><div className="delivery-estimate"><Icon name="truck" size={19} /><div><strong>A little patience, a little tradition.</strong><small>Our team will call to confirm your order and delivery details.</small></div></div></aside>
      </div>
      <div className="confirmation-actions"><Link href="/shop" className="button button--wine">Keep exploring <Icon name="arrowUpRight" size={17} /></Link><Link href="/account/orders" className="text-link">View your orders <Icon name="arrowUpRight" size={14} /></Link></div>
    </div>
  );
}
