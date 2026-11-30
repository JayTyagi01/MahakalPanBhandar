"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useAccountData } from "@/components/account-data";
import { refreshWishlist, useStorefront } from "@/components/storefront";
import { Icon } from "@/components/ui-icon";

const money = (value: number) => new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(value);

export default function AccountPage() {
  const { data, loading, error } = useAccountData();
  const { refreshCustomer } = useStorefront();
  const router = useRouter();
  const [signingOut, setSigningOut] = useState(false);
  const recentOrders = data?.orders.slice(0, 2) ?? [];

  async function signOut() {
    setSigningOut(true);
    try {
      const response = await fetch("/api/auth/logout", { method: "POST" });
      if (!response.ok) throw new Error("We couldn’t sign you out right now.");
      refreshWishlist();
      await refreshCustomer();
      router.push("/login");
    } catch (logoutError) {
      console.error("Could not sign out.", logoutError);
      setSigningOut(false);
    }
  }

  return (
    <div className="account-page content-width">
      <div className="page-heading"><span className="eyebrow">A little place for you</span><h1>Hello, {data?.identity.name.split(" ")[0] || "friend"}.</h1><p>All your Mahakal favourites and orders, together in one place.</p></div>
      <div className="account-layout">
        <nav className="account-menu"><Link className="account-menu-active" href="/account">My account <Icon name="arrowUpRight" size={14} /></Link><Link href="/account/orders">My orders <Icon name="arrowUpRight" size={14} /></Link><Link href="/wishlist">Wishlist <Icon name="heart" size={15} /></Link><Link href="/track-order">Track an order <Icon name="arrowUpRight" size={14} /></Link>{data ? <button type="button" onClick={() => void signOut()} disabled={signingOut}>{signingOut ? "Signing out…" : "Sign out"} <Icon name="arrowUpRight" size={14} /></button> : <Link href="/login">Sign in / register <Icon name="arrowUpRight" size={14} /></Link>}</nav>
        <section className="account-dashboard">
          {!data && !loading && <div className="account-welcome-card"><div className="account-avatar"><Icon name="user" size={23} /></div><div><span className="eyebrow">A warm welcome</span><h2>Welcome, friend.</h2><p>Sign in with your email to see your profile, orders and saved favourites.</p></div><Link href="/login" className="button button--outline">Sign in or register <Icon name="arrowUpRight" size={14} /></Link></div>}
          {data && <div className="account-welcome-card"><div className="account-avatar"><Icon name="user" size={23} /></div><div><span className="eyebrow">A warm welcome</span><h2>{data.identity.name}</h2><p>{data.identity.email}</p></div><button className="button button--outline" type="button" onClick={() => void signOut()} disabled={signingOut}>{signingOut ? "Signing out…" : "Sign out"} <Icon name="arrowUpRight" size={14} /></button></div>}
          <div className="account-stat-grid"><Link href="/account/orders"><span>Orders placed</span><strong>{data?.orders.length ?? "—"}</strong><small>See your order history <Icon name="arrowUpRight" size={12} /></small></Link><Link href="/wishlist"><span>Saved favourites</span><strong><Icon name="heart" size={21} /></strong><small>Things you’ve had your eye on <Icon name="arrowUpRight" size={12} /></small></Link></div>
          <div className="account-orders-heading"><div><span className="eyebrow">A little history</span><h2>Your recent orders</h2></div><Link href="/account/orders" className="text-link">See all <Icon name="arrowUpRight" size={14} /></Link></div>
          {loading ? <div className="loading-state">Gathering your order details…</div>
            : error ? <p className="form-error" role="alert">{error}</p>
              : recentOrders.length ? recentOrders.map((order) => <article className="account-order" key={order.id}>
                <div className="order-topline"><div><span className="order-label">Order reference</span><strong>{order.id}</strong></div><span className={`status-pill status-pill--${order.status}`}>{order.status}</span></div>
                <div className="order-items-list">{order.items.map((item) => <span key={item.productId}>{item.quantity} &times; {item.name}</span>)}</div>
                <div className="order-bottomline"><span>{new Date(order.createdAt).toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric" })} - {order.paymentStatus === "paid" ? "Paid online" : order.paymentMethod === "cod" ? "Cash on delivery" : "Payment pending"}</span><strong>{money(order.total)}</strong></div>
              </article>)
                : data ? <div className="empty-account"><Icon name="heart" size={30} /><h3>No orders here just yet.</h3><p>When you find something you love, we’ll keep the order details here.</p><Link href="/shop" className="text-link">Explore all the good stuff <Icon name="arrowUpRight" size={14} /></Link></div>
                  : <div className="empty-account"><Icon name="heart" size={30} /><h3>Your order story starts here.</h3><p>Sign in to find your order history here.</p><Link href="/login" className="text-link">Sign in <Icon name="arrowUpRight" size={14} /></Link></div>}
        </section>
      </div>
    </div>
  );
}
