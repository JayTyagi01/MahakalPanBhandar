"use client";

import { useEffect, useMemo, useState } from "react";
import Image from "next/image";
import type { FormEvent } from "react";
import type { Order, Product } from "@/lib/catalog";
import { categories, initialProducts } from "@/lib/catalog";
import { Icon } from "@/components/ui-icon";

type Dashboard = { orders: Order[]; products: Product[] };
type Status = Order["status"];
type Section = "overview" | "orders" | "products";
type ProductDraft = Omit<Product, "id" | "slug">;
const statuses: Status[] = ["pending", "confirmed", "packed", "shipped", "delivered", "cancelled"];
const imageOptions = [...new Map(initialProducts.map((product) => [product.image, product])).values()];
const emptyProduct: ProductDraft = {
  name: "",
  category: categories[0].slug,
  categoryLabel: categories[0].name,
  description: "",
  price: 50,
  weight: "Pack of 5",
  image: initialProducts[0].image,
  badge: "",
  featured: false,
  stock: 0,
};

const money = (amount: number) => `₹${amount.toLocaleString("en-IN")}`;
const date = (value: string) => new Date(value).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });

function statusLabel(status: Status) {
  return status.charAt(0).toUpperCase() + status.slice(1);
}

export default function AdminPage() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [dashboard, setDashboard] = useState<Dashboard | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [section, setSection] = useState<Section>("overview");
  const [saving, setSaving] = useState("");
  const [orderSearch, setOrderSearch] = useState("");
  const [orderFilter, setOrderFilter] = useState<"all" | Status>("all");
  const [productSearch, setProductSearch] = useState("");
  const [selectedOrder, setSelectedOrder] = useState<Order | null>(null);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [productDraft, setProductDraft] = useState<ProductDraft>(emptyProduct);
  const [productModalOpen, setProductModalOpen] = useState(false);

  async function loadDashboard() {
    try {
      const response = await fetch("/api/admin", { cache: "no-store" });
      const data = await response.json() as Dashboard & { error?: string };
      if (!response.ok) {
        setDashboard(null);
        setError(response.status === 401 ? "" : data.error || "We couldn’t open the dashboard.");
      } else {
        setDashboard(data);
        setError("");
      }
    } catch {
      setError("We couldn’t connect to the shop dashboard.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }

  useEffect(() => {
    const timer = window.setTimeout(() => { void loadDashboard(); }, 0);
    return () => window.clearTimeout(timer);
  }, []);

  async function signIn(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setSaving("login");
    try {
      const response = await fetch("/api/admin/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      const data = await response.json() as { error?: string };
      if (!response.ok) throw new Error(data.error || "We couldn’t sign you in.");
      setPassword("");
      await loadDashboard();
    } catch (loginError) {
      setError(loginError instanceof Error ? loginError.message : "We couldn’t sign you in.");
    } finally {
      setSaving("");
    }
  }

  async function updateOrder(id: string, status: Status) {
    setError("");
    setSaving(id);
    try {
      const response = await fetch("/api/admin", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "order-status", id, status }),
      });
      const data = await response.json() as { order?: Order; error?: string };
      if (!response.ok || !data.order) throw new Error(data.error || "The order status could not be updated.");
      setSelectedOrder(data.order);
      await loadDashboard();
    } catch (updateError) {
      setError(updateError instanceof Error ? updateError.message : "The order status could not be updated.");
    } finally {
      setSaving("");
    }
  }

  async function saveProduct(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    const id = editingProduct?.id;
    setSaving(id || "new-product");
    try {
      const response = await fetch("/api/admin", {
        method: id ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(id
          ? { action: "product", id, product: productDraft }
          : { action: "product", product: productDraft }),
      });
      const data = await response.json() as { error?: string };
      if (!response.ok) throw new Error(data.error || "The product could not be saved.");
      setProductModalOpen(false);
      await loadDashboard();
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : "The product could not be saved.");
    } finally {
      setSaving("");
    }
  }

  async function removeProduct(product: Product) {
    if (!window.confirm(`Remove "${product.name}" from your products?`)) return;
    setError("");
    setSaving(product.id);
    try {
      const response = await fetch("/api/admin", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: product.id }),
      });
      const data = await response.json() as { error?: string };
      if (!response.ok) throw new Error(data.error || "The product could not be removed.");
      await loadDashboard();
    } catch (removeError) {
      setError(removeError instanceof Error ? removeError.message : "The product could not be removed.");
    } finally {
      setSaving("");
    }
  }

  async function signOut() {
    setError("");
    try {
      const response = await fetch("/api/admin/logout", { method: "POST" });
      const data = await response.json() as { error?: string };
      if (!response.ok) throw new Error(data.error || "We couldn’t sign out.");
      setDashboard(null);
      setSection("overview");
    } catch (logoutError) {
      setError(logoutError instanceof Error ? logoutError.message : "We couldn’t sign out.");
    }
  }

  const filteredOrders = useMemo(() => (dashboard?.orders ?? []).filter((order) => {
    const query = orderSearch.trim().toLowerCase();
    const matchesSearch = !query || [order.id, order.customer.name, order.customer.phone, order.customer.email]
      .some((value) => value.toLowerCase().includes(query));
    return matchesSearch && (orderFilter === "all" || order.status === orderFilter);
  }), [dashboard?.orders, orderFilter, orderSearch]);

  const filteredProducts = useMemo(() => (dashboard?.products ?? []).filter((product) => {
    const query = productSearch.trim().toLowerCase();
    return !query || [product.name, product.categoryLabel, product.id].some((value) => value.toLowerCase().includes(query));
  }), [dashboard?.products, productSearch]);

  if (loading && !dashboard) return <div className="admin-shell"><div className="admin-loading-state">Opening your workspace…</div></div>;

  if (!dashboard) return (
    <div className="admin-shell admin-login-shell">
      <form className="admin-login-card" onSubmit={signIn}>
        <div className="admin-login-mark"><Icon name="flower" size={25} /></div>
        <span className="admin-kicker">Mahakal Pan Bhandar · Store admin</span>
        <h1>Welcome back.</h1>
        <p>Sign in to manage your orders and product catalogue.</p>
        <label>Email address<input required type="email" autoComplete="username" value={email} onChange={(event) => setEmail(event.target.value)} placeholder="you@yourshop.com" /></label>
        <label>Password<input required type="password" minLength={12} maxLength={256} autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} placeholder="Your password" /></label>
        {error && <p className="admin-alert" role="alert">{error}</p>}
        <button className="admin-primary-button" disabled={saving === "login"}>{saving === "login" ? "Signing in…" : "Sign in to dashboard"} <Icon name="arrowUpRight" size={16} /></button>
        <small>Admin access is restricted to addresses in <code>ADMIN_EMAILS</code>.</small>
      </form>
    </div>
  );

  const openOrders = dashboard.orders.filter((order) => !["delivered", "cancelled"].includes(order.status)).length;
  const revenue = dashboard.orders.filter((order) => order.status !== "cancelled").reduce((sum, order) => sum + order.total, 0);
  const lowStock = dashboard.products.filter((product) => product.stock < 5);

  function startProductEdit(product?: Product) {
    setError("");
    setEditingProduct(product ?? null);
    setProductDraft(product ? {
      name: product.name,
      category: product.category,
      categoryLabel: product.categoryLabel,
      description: product.description,
      price: product.price,
      weight: product.weight,
      image: product.image,
      badge: product.badge ?? "",
      featured: product.featured,
      stock: product.stock,
    } : { ...emptyProduct });
    setProductModalOpen(true);
  }

  return (
    <div className="admin-shell">
      <aside className="admin-sidebar">
        <a className="admin-brand" href="/admin"><span><Icon name="flower" size={22} /></span><strong>mahakal<small>STORE ADMIN</small></strong></a>
        <div className="admin-sidebar-label">WORKSPACE</div>
        <nav className="admin-nav" aria-label="Admin sections">
          <button className={section === "overview" ? "is-current" : ""} onClick={() => setSection("overview")}><Icon name="flower" size={17} /> Overview</button>
          <button className={section === "orders" ? "is-current" : ""} onClick={() => setSection("orders")}><Icon name="package" size={17} /> Orders <span>{openOrders}</span></button>
          <button className={section === "products" ? "is-current" : ""} onClick={() => setSection("products")}><Icon name="bag" size={17} /> Products</button>
        </nav>
        <div className="admin-sidebar-bottom">
          <div className="admin-online"><i /> Store is online</div>
          <a href="/" target="_blank" rel="noreferrer">View storefront <Icon name="arrowUpRight" size={14} /></a>
          <button onClick={signOut}><Icon name="arrowLeft" size={15} /> Sign out</button>
        </div>
      </aside>

      <main className="admin-main">
        <header className="admin-topbar">
          <div><span className="admin-kicker">Store operations</span><strong>{section === "overview" ? "Overview" : section === "orders" ? "Orders" : "Products"}</strong></div>
          <div className="admin-top-actions">
            <span className="admin-date">{new Date().toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short" })}</span>
            <button className="admin-icon-button" aria-label="Refresh dashboard" disabled={refreshing} onClick={() => { setRefreshing(true); void loadDashboard(); }}><Icon name="refresh" size={17} /></button>
            <div className="admin-avatar" title="Store administrator">M</div>
          </div>
        </header>

        <div className="admin-content">
          {error && !selectedOrder && !productModalOpen && <p className="admin-alert admin-page-alert" role="alert">{error}</p>}
          {section === "overview" && (
            <>
              <div className="admin-welcome">
                <div><span className="admin-kicker">YOUR SHOP AT A GLANCE</span><h1>Good morning, Mahakal.</h1><p>A quick look at how your store is doing today.</p></div>
                <button className="admin-primary-button" onClick={() => { setSection("products"); startProductEdit(); }}><Icon name="plus" size={16} /> Add product</button>
              </div>
              <section className="admin-stat-grid" aria-label="Store metrics">
                <article><span className="admin-stat-icon admin-stat-icon--olive"><Icon name="package" size={18} /></span><small>OPEN ORDERS</small><strong>{openOrders}</strong><em>{dashboard.orders.length} orders all time</em></article>
                <article><span className="admin-stat-icon admin-stat-icon--gold"><Icon name="bag" size={18} /></span><small>PRODUCTS</small><strong>{dashboard.products.length}</strong><em>{lowStock.length ? `${lowStock.length} need restocking` : "Stock levels look good"}</em></article>
                <article><span className="admin-stat-icon admin-stat-icon--rose"><Icon name="sparkles" size={18} /></span><small>ORDER VALUE</small><strong>{money(revenue)}</strong><em>Excluding cancelled orders</em></article>
                <article><span className="admin-stat-icon admin-stat-icon--blue"><Icon name="truck" size={18} /></span><small>TO DISPATCH</small><strong>{dashboard.orders.filter((order) => ["confirmed", "packed"].includes(order.status)).length}</strong><em>Confirmed or packed</em></article>
              </section>

              <div className="admin-overview-grid">
                <section className="admin-panel admin-recent-panel">
                  <div className="admin-panel-heading"><div><h2>Recent orders</h2><p>Stay on top of incoming orders.</p></div><button className="admin-text-button" onClick={() => setSection("orders")}>All orders <Icon name="arrowUpRight" size={14} /></button></div>
                  <div className="admin-order-list">
                    {dashboard.orders.slice(0, 5).map((order) => <button className="admin-order-row" key={order.id} onClick={() => { setError(""); setSelectedOrder(order); }}>
                      <span className="admin-order-avatar">{order.customer.name.trim().charAt(0).toUpperCase()}</span>
                      <span className="admin-order-person"><strong>{order.customer.name}</strong><small>{order.id} · {date(order.createdAt)}</small></span>
                      <span className={`admin-status admin-status--${order.status}`}>{statusLabel(order.status)}</span>
                      <strong className="admin-order-total">{money(order.total)}</strong>
                    </button>)}
                    {!dashboard.orders.length && <div className="admin-empty">Your new orders will appear here.</div>}
                  </div>
                </section>
                <section className="admin-panel admin-stock-panel">
                  <div className="admin-panel-heading"><div><h2>Stock watch</h2><p>Products with fewer than 5 left.</p></div><button className="admin-round-icon" aria-label="View products" onClick={() => setSection("products")}><Icon name="arrowUpRight" size={15} /></button></div>
                  {lowStock.length ? <div className="admin-stock-list">{lowStock.slice(0, 5).map((product) => <div className="admin-stock-row" key={product.id}>
                    <Image src={product.image} alt="" width={42} height={42} /><span><strong>{product.name}</strong><small>{product.categoryLabel}</small></span><b className={product.stock === 0 ? "is-out" : ""}>{product.stock === 0 ? "Out" : `${product.stock} left`}</b>
                  </div>)}</div> : <div className="admin-stock-clear"><span><Icon name="check" size={17} /></span><strong>All stocked up</strong><small>No products are running low right now.</small></div>}
                </section>
              </div>
            </>
          )}

          {section === "orders" && (
            <>
              <div className="admin-page-heading"><div><span className="admin-kicker">FULFILMENT</span><h1>Order management</h1><p>Review every order and keep its status up to date.</p></div><span className="admin-total-count">{dashboard.orders.length} total</span></div>
              <section className="admin-panel admin-data-panel">
                <div className="admin-list-toolbar">
                  <label className="admin-search"><Icon name="search" size={16} /><input value={orderSearch} onChange={(event) => setOrderSearch(event.target.value)} placeholder="Search order, customer or phone" /></label>
                  <select aria-label="Filter orders by status" value={orderFilter} onChange={(event) => setOrderFilter(event.target.value as "all" | Status)}><option value="all">All statuses</option>{statuses.map((status) => <option value={status} key={status}>{statusLabel(status)}</option>)}</select>
                </div>
                <div className="admin-table-scroll"><table className="admin-data-table"><thead><tr><th>ORDER</th><th>CUSTOMER</th><th>DATE</th><th>ITEMS</th><th>TOTAL</th><th>STATUS</th><th /></tr></thead><tbody>
                  {filteredOrders.map((order) => <tr key={order.id}>
                    <td><strong className="admin-order-code">{order.id}</strong></td>
                    <td><strong>{order.customer.name}</strong><small>{order.customer.phone}</small></td>
                    <td>{date(order.createdAt)}</td>
                    <td>{order.items.reduce((sum, item) => sum + item.quantity, 0)} items</td>
                    <td><strong>{money(order.total)}</strong></td>
                    <td><span className={`admin-status admin-status--${order.status}`}>{statusLabel(order.status)}</span></td>
                    <td><button className="admin-row-action" onClick={() => { setError(""); setSelectedOrder(order); }}>View details <Icon name="arrowUpRight" size={13} /></button></td>
                  </tr>)}
                  {!filteredOrders.length && <tr><td className="admin-table-empty" colSpan={7}>No orders match those filters.</td></tr>}
                </tbody></table></div>
              </section>
            </>
          )}

          {section === "products" && (
            <>
              <div className="admin-page-heading"><div><span className="admin-kicker">CATALOGUE</span><h1>Products</h1><p>Add new products, update details and keep stock accurate.</p></div><button className="admin-primary-button" onClick={() => startProductEdit()}><Icon name="plus" size={16} /> Add product</button></div>
              <section className="admin-panel admin-products-panel">
                <div className="admin-list-toolbar"><label className="admin-search"><Icon name="search" size={16} /><input value={productSearch} onChange={(event) => setProductSearch(event.target.value)} placeholder="Find a product" /></label><span className="admin-result-count">{filteredProducts.length} products</span></div>
                <div className="admin-product-grid">
                  {filteredProducts.map((product) => <article className="admin-product-card" key={product.id}>
                    <div className="admin-product-photo"><Image src={product.image} alt={product.name} fill sizes="(max-width: 700px) 90vw, (max-width: 1100px) 45vw, 260px" /><span className={product.stock < 5 ? "admin-product-stock is-low" : "admin-product-stock"}>{product.stock < 5 ? product.stock === 0 ? "Out of stock" : "Low stock" : "In stock"}</span><button aria-label={`Edit ${product.name}`} className="admin-product-edit" onClick={() => startProductEdit(product)}><Icon name="edit" size={15} /></button></div>
                    <div className="admin-product-info"><span>{product.categoryLabel}{product.featured ? " · Featured" : ""}</span><h2>{product.name}</h2><p>{product.weight}</p>
                      <div className="admin-product-meta"><strong>{money(product.price)}</strong><small>{product.stock} in stock</small></div>
                      <div className="admin-product-actions"><button onClick={() => startProductEdit(product)}><Icon name="edit" size={14} /> Edit details</button><button aria-label={`Remove ${product.name}`} disabled={saving === product.id} onClick={() => void removeProduct(product)}><Icon name="trash" size={14} /> Remove</button></div>
                    </div>
                  </article>)}
                  {!filteredProducts.length && <div className="admin-empty admin-product-empty">No products match your search.</div>}
                </div>
              </section>
            </>
          )}
        </div>
      </main>

      {selectedOrder && <div className="admin-modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setSelectedOrder(null); }}>
        <section className="admin-modal admin-order-modal" role="dialog" aria-modal="true" aria-labelledby="order-modal-title">
          <div className="admin-modal-header"><div><span className="admin-kicker">ORDER DETAILS</span><h2 id="order-modal-title">{selectedOrder.id}</h2></div><button className="admin-icon-button" aria-label="Close order details" onClick={() => setSelectedOrder(null)}><Icon name="close" size={18} /></button></div>
          <div className="admin-order-detail-customer"><span className="admin-order-avatar">{selectedOrder.customer.name.trim().charAt(0).toUpperCase()}</span><div><strong>{selectedOrder.customer.name}</strong><small>{selectedOrder.customer.phone} · {selectedOrder.customer.email}</small></div></div>
          <div className="admin-order-address"><small>DELIVER TO</small><p>{selectedOrder.customer.address}<br />{selectedOrder.customer.city}, {selectedOrder.customer.pincode}</p></div>
          <div className="admin-detail-items"><span className="admin-detail-label">ITEMS · {selectedOrder.items.reduce((sum, item) => sum + item.quantity, 0)}</span>
            {selectedOrder.items.map((item) => <div className="admin-detail-item" key={`${item.productId}-${item.name}`}><Image src={item.image} alt="" width={42} height={42} /><span><strong>{item.name}</strong><small>{item.quantity} × {money(item.price)}</small></span><b>{money(item.quantity * item.price)}</b></div>)}
          </div>
          <div className="admin-order-summary"><span>Subtotal <b>{money(selectedOrder.subtotal)}</b></span><span>Delivery <b>{selectedOrder.shipping ? money(selectedOrder.shipping) : "Free"}</b></span><strong>Total <b>{money(selectedOrder.total)}</b></strong></div>
          {error && <p className="admin-alert" role="alert">{error}</p>}
          <div className="admin-order-modal-footer"><label>UPDATE STATUS<select className={`admin-status-select admin-status--${selectedOrder.status}`} value={selectedOrder.status} disabled={saving === selectedOrder.id} onChange={(event) => void updateOrder(selectedOrder.id, event.target.value as Status)}>{statuses.map((status) => <option value={status} key={status}>{statusLabel(status)}</option>)}</select></label><span>Cash on delivery · {date(selectedOrder.createdAt)}</span></div>
        </section>
      </div>}

      {productModalOpen && <div className="admin-modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget && !saving) setProductModalOpen(false); }}>
        <form className="admin-modal admin-product-modal" onSubmit={(event) => void saveProduct(event)}>
          <div className="admin-modal-header"><div><span className="admin-kicker">{editingProduct ? "UPDATE CATALOGUE" : "NEW CATALOGUE ITEM"}</span><h2>{editingProduct ? "Edit product" : "Add a product"}</h2></div><button type="button" className="admin-icon-button" aria-label="Close product form" onClick={() => setProductModalOpen(false)}><Icon name="close" size={18} /></button></div>
          <div className="admin-product-form-grid">
            <label className="admin-field-wide">Product name<input required minLength={2} maxLength={160} value={productDraft.name} onChange={(event) => setProductDraft({ ...productDraft, name: event.target.value })} placeholder="e.g. Rose Gulkand Paan" /></label>
            <label>Category<select value={productDraft.category} onChange={(event) => { const selected = categories.find((item) => item.slug === event.target.value); if (selected) setProductDraft({ ...productDraft, category: selected.slug, categoryLabel: selected.name }); }}>{categories.map((category) => <option key={category.slug} value={category.slug}>{category.name}</option>)}</select></label>
            <label>Weight / pack<input required maxLength={80} value={productDraft.weight} onChange={(event) => setProductDraft({ ...productDraft, weight: event.target.value })} placeholder="Pack of 5" /></label>
            <label>Price (₹)<input type="number" min="1" max="100000" required value={productDraft.price} onChange={(event) => setProductDraft({ ...productDraft, price: Number(event.target.value) })} /></label>
            <label>Stock quantity<input type="number" min="0" max="100000" required value={productDraft.stock} onChange={(event) => setProductDraft({ ...productDraft, stock: Number(event.target.value) })} /></label>
            <label className="admin-field-wide">Product photo<select value={productDraft.image} onChange={(event) => setProductDraft({ ...productDraft, image: event.target.value })}>{imageOptions.map((product) => <option key={product.image} value={product.image}>{product.name}</option>)}</select></label>
            <label className="admin-field-wide">Description<textarea required minLength={5} maxLength={2000} rows={3} value={productDraft.description} onChange={(event) => setProductDraft({ ...productDraft, description: event.target.value })} placeholder="Describe what makes this product special." /></label>
            <label className="admin-field-wide">Badge (optional)<input maxLength={100} value={productDraft.badge} onChange={(event) => setProductDraft({ ...productDraft, badge: event.target.value })} placeholder="Bestseller, Premium…" /></label>
            <label className="admin-featured-toggle"><input type="checkbox" checked={productDraft.featured} onChange={(event) => setProductDraft({ ...productDraft, featured: event.target.checked })} /><span>Feature this product in the shop</span></label>
          </div>
          {error && <p className="admin-alert" role="alert">{error}</p>}
          <div className="admin-modal-actions"><button type="button" className="admin-secondary-button" onClick={() => setProductModalOpen(false)}>Cancel</button><button className="admin-primary-button" disabled={saving === (editingProduct?.id || "new-product")}>{saving === (editingProduct?.id || "new-product") ? "Saving…" : editingProduct ? "Save changes" : "Add product"}</button></div>
        </form>
      </div>}
    </div>
  );
}
