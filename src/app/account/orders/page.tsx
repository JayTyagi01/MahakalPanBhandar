"use client";

import Link from "next/link";
import { useAccountData } from "@/components/account-data";
import { Icon } from "@/components/ui-icon";

export default function MyOrdersPage() {
  const { data, loading, error } = useAccountData();

  return <div className="account-page content-width">
    <div className="breadcrumbs"><Link href="/account">My account</Link><span>/</span><span>My orders</span></div>
    <div className="page-heading"><span className="eyebrow">The little things you’ve ordered</span><h1>My orders.</h1><p>Follow each order from our hands to your home.</p></div>
    <div className="account-layout"><nav className="account-menu"><Link href="/account">My account <Icon name="arrowUpRight" size={14} /></Link><Link className="account-menu-active" href="/account/orders">My orders <Icon name="arrowUpRight" size={14} /></Link><Link href="/wishlist">Wishlist <Icon name="heart" size={15} /></Link><Link href="/track-order">Track an order <Icon name="arrowUpRight" size={14} /></Link></nav>
      <section className="account-orders">
        {loading ? <div className="loading-state">Gathering your order details…</div>
          : error ? <p className="form-error" role="alert">{error}</p>
            : data?.orders.length ? data.orders.map((order) => <article className="account-order" key={order.id}>
              <div className="order-topline"><div><span className="order-label">Order reference</span><strong>{order.id}</strong></div><span className={`status-pill status-pill--${order.status}`}>{order.status}</span></div>
              <div className="order-items-list">{order.items.map((item) => <span key={item.productId}>{item.quantity} &times; {item.name}</span>)}</div>
              <div className="order-bottomline"><span>{new Date(order.createdAt).toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric" })} - {order.paymentStatus === "paid" ? "Paid online" : order.paymentMethod === "cod" ? "Cash on delivery" : "Payment pending"}</span><strong>₹{order.total}</strong></div>
              <p className="order-delivery">Delivering to {order.customer.city}, {order.customer.pincode}</p>
              <Link href={`/order-confirmation?id=${encodeURIComponent(order.id)}`} className="text-link">View order details <Icon name="arrowUpRight" size={14} /></Link>
            </article>)
              : <div className="empty-account"><Icon name="heart" size={30} /><h3>{data ? "Your order story starts here." : "Sign in to find your orders."}</h3><p>{data ? "When you find something you love, we’ll keep your orders together here." : "Your order history will be waiting here once you sign in."}</p><Link href={data ? "/shop" : "/login"} className="text-link">{data ? "Explore the collection" : "Sign in"} <Icon name="arrowUpRight" size={14} /></Link></div>}
      </section>
    </div>
  </div>;
}
