"use client";

import Link from "next/link";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useMemo, useState, useSyncExternalStore } from "react";
import type { Order, OrderItem, Product } from "@/lib/catalog";
import { Icon } from "@/components/ui-icon";

type CartLine = { product: Product; quantity: number };
type CustomerIdentity = { email: string; name: string; role: "customer" };
type StorefrontContextValue = {
  cart: CartLine[];
  lastOrder: Order | null;
  customer: CustomerIdentity | null;
  ageConfirmed: boolean;
  refreshCustomer: () => Promise<void>;
  setLastOrder: (order: Order) => void;
  addToCart: (product: Product, quantity?: number) => void;
  requestAgeConfirmation: (product: Product) => void;
  changeQuantity: (id: string, quantity: number) => void;
  removeFromCart: (id: string) => void;
  clearCart: () => void;
  cartCount: number;
  cartTotal: number;
};
const StorefrontContext = createContext<StorefrontContextValue | null>(null);
const cartKey = "mahakal-cart";
const cartListeners = new Set<() => void>();
const ageListeners = new Set<() => void>();
const wishlistListeners = new Set<() => void>();
let savedWishlist: string[] = [];
let wishlistLoaded = false;
let wishlistLoad: Promise<void> | null = null;
let wishlistError = "";

function cartSnapshot() {
  return typeof window === "undefined" ? "[]" : localStorage.getItem(cartKey) ?? "[]";
}

function subscribeToCart(callback: () => void) {
  cartListeners.add(callback);
  window.addEventListener("storage", callback);
  return () => {
    cartListeners.delete(callback);
    window.removeEventListener("storage", callback);
  };
}

function ageSnapshot() {
  return typeof window !== "undefined" && sessionStorage.getItem("mahakal-age-confirmed") === "yes";
}

function subscribeToAge(callback: () => void) {
  ageListeners.add(callback);
  window.addEventListener("storage", callback);
  return () => {
    ageListeners.delete(callback);
    window.removeEventListener("storage", callback);
  };
}

function confirmStoredAge() {
  sessionStorage.setItem("mahakal-age-confirmed", "yes");
  ageListeners.forEach((listener) => listener());
}

function updateStoredCart(update: (current: CartLine[]) => CartLine[]) {
  let current: CartLine[] = [];
  try {
    const stored: unknown = JSON.parse(cartSnapshot());
    if (Array.isArray(stored)) current = stored as CartLine[];
  } catch {
    localStorage.removeItem(cartKey);
  }
  localStorage.setItem(cartKey, JSON.stringify(update(current)));
  cartListeners.forEach((listener) => listener());
}

function subscribeToWishlist(callback: () => void) {
  wishlistListeners.add(callback);
  return () => {
    wishlistListeners.delete(callback);
  };
}

function wishlistSnapshot() {
  return JSON.stringify(savedWishlist);
}

function notifyWishlist() {
  wishlistListeners.forEach((listener) => listener());
}

function loadWishlist() {
  if (wishlistLoaded || wishlistLoad || typeof window === "undefined") return;
  wishlistLoad = fetch("/api/wishlist", { cache: "no-store" })
    .then(async (response) => {
      if (response.status === 401) {
        savedWishlist = [];
        return;
      }
      const data = await response.json() as { ids?: unknown; error?: string };
      if (!response.ok || !Array.isArray(data.ids) || !data.ids.every((id) => typeof id === "string")) {
        throw new Error(data.error || "We couldn’t load your saved favourites.");
      }
      savedWishlist = data.ids;
      wishlistError = "";
    })
    .catch((error: unknown) => {
      console.error("Could not load the saved wishlist.", error);
      wishlistError = error instanceof Error ? error.message : "We couldn’t load your saved favourites.";
    })
    .finally(() => {
      wishlistLoaded = true;
      wishlistLoad = null;
      notifyWishlist();
    });
}

export function StorefrontProvider({ children }: { children: React.ReactNode }) {
  const savedCart = useSyncExternalStore(subscribeToCart, cartSnapshot, () => "[]");
  const [lastOrder, setLastOrder] = useState<Order | null>(null);
  const [customer, setCustomer] = useState<CustomerIdentity | null>(null);
  const ageConfirmed = useSyncExternalStore(subscribeToAge, ageSnapshot, () => false);
  const [agePrompt, setAgePrompt] = useState<{ product: Product; quantity: number; addAfterConfirm: boolean } | null>(null);
  const cart = useMemo(() => {
    try {
      return JSON.parse(savedCart) as CartLine[];
    } catch {
      return [];
    }
  }, [savedCart]);

  const restrictedCartProduct = cart.find((line) => line.product.ageRestricted)?.product;
  const activeAgePrompt = agePrompt ?? (!ageConfirmed && restrictedCartProduct
    ? { product: restrictedCartProduct, quantity: 0, addAfterConfirm: false }
    : null);

  const refreshCustomer = useCallback(async () => {
    try {
      const response = await fetch("/api/auth/session", { cache: "no-store" });
      const data = await response.json() as { identity?: CustomerIdentity | { role: "admin" } | null; error?: string };
      if (!response.ok) throw new Error(data.error || "We couldn’t check your sign-in status.");
      setCustomer(data.identity?.role === "customer" ? data.identity : null);
    } catch (error) {
      console.error("Could not check the customer sign-in status.", error);
      setCustomer(null);
    }
  }, []);

  useEffect(() => {
    let active = true;
    void fetch("/api/auth/session", { cache: "no-store" })
      .then(async (response) => {
        const data = await response.json() as { identity?: CustomerIdentity | { role: "admin" } | null; error?: string };
        if (!response.ok) throw new Error(data.error || "We couldn’t check your sign-in status.");
        if (active) setCustomer(data.identity?.role === "customer" ? data.identity : null);
      })
      .catch((error: unknown) => {
        if (!active) return;
        console.error("Could not check the customer sign-in status.", error);
        setCustomer(null);
      });
    return () => { active = false; };
  }, []);

  const addProductToCart = useCallback((product: Product, quantity: number) => {
    updateStoredCart((current) => {
      const maxQuantity = Math.min(20, product.stock);
      if (maxQuantity < 1) return current;
      const existing = current.find((line) => line.product.id === product.id);
      return existing
        ? current.map((line) => line.product.id === product.id
          ? { ...line, quantity: Math.min(maxQuantity, line.quantity + quantity) }
          : line)
        : [...current, { product, quantity: Math.min(maxQuantity, Math.max(1, quantity)) }];
    });
  }, []);
  const addToCart = useCallback((product: Product, quantity = 1) => {
    if (product.ageRestricted && !ageConfirmed) {
      setAgePrompt({ product, quantity, addAfterConfirm: true });
      return;
    }
    addProductToCart(product, quantity);
  }, [addProductToCart, ageConfirmed]);
  const requestAgeConfirmation = useCallback((product: Product) => {
    if (product.ageRestricted && !ageConfirmed) setAgePrompt({ product, quantity: 0, addAfterConfirm: false });
  }, [ageConfirmed]);
  const changeQuantity = useCallback((id: string, quantity: number) => updateStoredCart((current) =>
    quantity < 1 ? current.filter((line) => line.product.id !== id)
      : current.map((line) => line.product.id === id ? { ...line, quantity: Math.min(20, line.product.stock, quantity) } : line)), []);
  const removeFromCart = useCallback((id: string) => updateStoredCart((current) => current.filter((line) => line.product.id !== id)), []);
  const clearCart = useCallback(() => updateStoredCart(() => []), []);

  const value = useMemo<StorefrontContextValue>(() => ({
    cart,
    lastOrder,
    customer,
    ageConfirmed,
    refreshCustomer,
    setLastOrder,
    addToCart,
    requestAgeConfirmation,
    changeQuantity,
    removeFromCart,
    clearCart,
    cartCount: cart.reduce((total, line) => total + line.quantity, 0),
    cartTotal: cart.reduce((total, line) => total + line.product.price * line.quantity, 0),
  }), [addToCart, ageConfirmed, cart, changeQuantity, clearCart, customer, lastOrder, refreshCustomer, removeFromCart, requestAgeConfirmation]);

  function confirmAge() {
    confirmStoredAge();
    if (activeAgePrompt?.addAfterConfirm) {
      addProductToCart(activeAgePrompt.product, activeAgePrompt.quantity);
    }
    setAgePrompt(null);
  }

  return (
    <StorefrontContext.Provider value={value}>
      {children}
      {activeAgePrompt && <div className="age-gate-backdrop">
        <section className="age-gate-dialog" role="dialog" aria-modal="true" aria-labelledby="age-gate-title">
          <span className="age-gate-mark"><Icon name="shield" size={23} /></span>
          <span className="eyebrow">A quick check before you continue</span>
          <h2 id="age-gate-title">Age-restricted product</h2>
          <p><strong>{activeAgePrompt.product.name}</strong> is marked for adults. Please confirm that you are 18 years of age or older to view or add this product.</p>
          <button className="button button--wine age-gate-confirm" onClick={confirmAge}>Yes, I’m 18 or older</button>
          <button className="age-gate-decline" onClick={() => setAgePrompt(null)}>I’m under 18 — go back</button>
          <small>This is a self-declaration and does not replace legally required age verification.</small>
        </section>
      </div>}
    </StorefrontContext.Provider>
  );
}

export function useStorefront() {
  const value = useContext(StorefrontContext);
  if (!value) throw new Error("useStorefront must be used inside StorefrontProvider.");
  return value;
}

export function BrandMark({ compact = false }: { compact?: boolean }) {
  return (
    <Link className={`brand-mark${compact ? " brand-mark--compact" : ""}`} href="/" aria-label="Mahakal Pan Bhandar home">
      <Image src="/assets/brand-identity.png" alt="" width={148} height={39} className="brand-logo" />
    </Link>
  );
}

export function SiteHeader() {
  const { cartCount, customer } = useStorefront();
  const [menuOpen, setMenuOpen] = useState(false);
  return (
    <header className="site-header">
      <div className="topline">
        <div className="topline-inner">
          <span><Icon name="sparkles" size={13} /> Authentic taste</span><span><Icon name="truck" size={13} /> Pan India delivery</span><span><Icon name="shield" size={13} /> Secure checkout</span>
          <Link href="/track-order">Track your order <Icon name="arrowUpRight" size={14} /></Link>
        </div>
      </div>
      <div className="nav-wrap">
        <div className="nav-inner">
          <button className="mobile-menu button-plain" onClick={() => setMenuOpen(!menuOpen)} aria-label={menuOpen ? "Close navigation" : "Open navigation"} aria-expanded={menuOpen} aria-controls="site-navigation"><Icon name={menuOpen ? "close" : "menu"} size={21} /></button>
          <BrandMark />
          <nav className={`main-nav${menuOpen ? " main-nav--open" : ""}`} id="site-navigation" aria-label="Main navigation">
            <Link href="/" onClick={() => setMenuOpen(false)}>Home</Link><Link href="/shop" onClick={() => setMenuOpen(false)}>Shop</Link><Link href="/#categories" onClick={() => setMenuOpen(false)}>Categories</Link><Link href="/about" onClick={() => setMenuOpen(false)}>About us</Link><Link href="/contact" onClick={() => setMenuOpen(false)}>Contact</Link>
            <form className="header-search" action="/shop" role="search">
              <input aria-label="Search products" name="search" placeholder="Search for your favourite paan…" />
              <button type="submit" aria-label="Search"><Icon name="search" size={17} /></button>
            </form>
          </nav>
          <div className="nav-actions">
            <Link href="/wishlist" className="nav-wishlist" aria-label="Wishlist"><Icon name="heart" size={19} /><span className="nav-wishlist-label">Saved</span></Link>
            <Link href={customer ? "/account" : "/login"} className="nav-account" aria-label={customer ? "Account" : "Sign in or register"}><Icon name="user" size={19} /><span>{customer ? "Account" : "Sign in"}</span></Link>
            <Link href="/cart" className="cart-link" aria-label={`Cart with ${cartCount} items`}>
              <Icon name="bag" size={19} /><span className="cart-link-label">Bag</span><b>{cartCount}</b>
            </Link>
          </div>
        </div>
      </div>
    </header>
  );
}

export function SiteFooter() {
  const { customer } = useStorefront();
  return (
    <>
      <div className="trust-strip">
        <div><Icon name="leaf" size={23} /><p><strong>Made with care</strong><small>Quality ingredients</small></p></div>
        <div><Icon name="truck" size={23} /><p><strong>Pan India delivery</strong><small>To your doorstep</small></p></div>
        <div><Icon name="bag" size={23} /><p><strong>Flexible payment</strong><small>COD, UPI and online checkout</small></p></div>
        <div><Icon name="circleHelp" size={23} /><p><strong>Here to help</strong><small>Friendly support</small></p></div>
      </div>
      <footer className="site-footer">
        <div className="footer-inner">
          <div className="footer-brand"><BrandMark compact /><p>A little tradition, wrapped in every bite.</p><span>© 2026 Mahakal Pan Bhandar</span></div>
          <div><strong>Explore</strong><Link href="/shop">Shop all</Link><Link href="/#categories">Our categories</Link><Link href="/about">Our story</Link><Link href="/contact">Help &amp; contact</Link></div>
          <div><strong>We’re here for you</strong><Link href="/track-order">Track an order</Link><Link href={customer ? "/account/orders" : "/login"}>{customer ? "My orders" : "Sign in / register"}</Link><Link href="/contact">Help &amp; FAQs</Link><a href="mailto:hello@mahakalpan.in">Email us</a></div>
          <div className="footer-note"><strong>A little joy in your inbox</strong><p>New flavours, festive boxes and a little extra sweetness.</p><a href="mailto:hello@mahakalpan.in">Say hello <Icon name="arrowUpRight" size={14} /></a></div>
        </div>
        <div className="footer-bottom"><span>Har Har Mahadev</span><span>Made fresh. Shared with love.</span></div>
      </footer>
    </>
  );
}

export function ProductCard({ product, index = 0 }: { product: Product; index?: number }) {
  const { cart, addToCart, changeQuantity } = useStorefront();
  const { isSaved, toggleSaved } = useWishlist();
  const cartQuantity = cart.find((line) => line.product.id === product.id)?.quantity ?? 0;
  const maxQuantity = Math.min(20, product.stock);
  return (
    <article className={`product-card${index % 2 ? " product-card--offset" : ""}`}>
      <Link href={`/products/${product.slug}`} className="product-card-image">
        <Image src={product.image} alt={product.name} width={760} height={540} loading={index === 0 ? "eager" : "lazy"} />
        {product.badge && <span className="product-badge">{product.badge}</span>}
      </Link>
      <button className={`wishlist-toggle${isSaved(product.id) ? " is-saved" : ""}`} onClick={() => toggleSaved(product.id)} aria-label={isSaved(product.id) ? `Remove ${product.name} from wishlist` : `Save ${product.name} to wishlist`}><Icon name="heart" size={18} /></button>
      <div className="product-card-body">
        <div className="product-meta">{product.categoryLabel} <span>·</span> {product.weight}</div>
        <Link href={`/products/${product.slug}`} className="product-name">{product.name}</Link>
        <p>{product.description}</p>
        <div className="product-card-bottom"><strong>₹{product.price}</strong>{cartQuantity > 0
          ? <div className="quantity-picker quantity-picker--card">
            <button type="button" onClick={() => changeQuantity(product.id, cartQuantity - 1)} aria-label={cartQuantity === 1 ? `Remove ${product.name} from bag` : `Decrease ${product.name} quantity`}><Icon name="minus" size={13} /></button>
            <span aria-live="polite">{cartQuantity}</span>
            <button type="button" disabled={cartQuantity >= maxQuantity} onClick={() => changeQuantity(product.id, cartQuantity + 1)} aria-label={`Increase ${product.name} quantity`}><Icon name="plus" size={13} /></button>
          </div>
          : <button className="add-button" disabled={!product.stock} onClick={() => addToCart(product)}>{product.stock ? <>Add <Icon name="plus" size={15} /></> : "Sold out"}</button>}</div>
      </div>
    </article>
  );
}

export function SectionTitle({ eyebrow, title, description, centered = true }: { eyebrow?: string; title: string; description?: string; centered?: boolean }) {
  return <div className={`section-title${centered ? " section-title--centered" : ""}`}>{eyebrow && <span className="eyebrow">{eyebrow}</span>}<h2>{title}</h2>{description && <p>{description}</p>}</div>;
}

export function saveLocalOrder(order: Order) {
  let current: Order[] = [];
  try {
    const stored: unknown = JSON.parse(localStorage.getItem("mahakal-orders") || "[]");
    if (Array.isArray(stored)) current = stored as Order[];
  } catch {
    localStorage.removeItem("mahakal-orders");
  }
  const accountOrder: Order = {
    ...order,
    customer: {
      name: "",
      phone: "",
      email: "",
      address: "",
      city: order.customer.city,
      pincode: order.customer.pincode,
    },
  };
  localStorage.setItem("mahakal-orders", JSON.stringify([accountOrder, ...current.filter((item) => item.id !== order.id)]));
  orderListeners.forEach((listener) => listener());
}

const orderListeners = new Set<() => void>();

function readOrders() {
  try {
    const stored: unknown = JSON.parse(localStorage.getItem("mahakal-orders") || "[]");
    return Array.isArray(stored) ? stored as Order[] : [];
  } catch {
    localStorage.removeItem("mahakal-orders");
    return [];
  }
}

export function subscribeToOrders(callback: () => void) {
  orderListeners.add(callback);
  window.addEventListener("storage", callback);
  window.addEventListener("popstate", callback);
  return () => {
    orderListeners.delete(callback);
    window.removeEventListener("storage", callback);
    window.removeEventListener("popstate", callback);
  };
}

export function accountSnapshot() {
  if (typeof window === "undefined") return "loading";
  return JSON.stringify({
    orders: readOrders(),
    placed: new URLSearchParams(window.location.search).get("placed") || "",
    orderId: new URLSearchParams(window.location.search).get("id") || "",
  });
}

export function useWishlist() {
  const router = useRouter();
  const saved = useSyncExternalStore(subscribeToWishlist, wishlistSnapshot, () => "[]");
  const loaded = wishlistLoaded;
  useEffect(() => {
    loadWishlist();
  }, []);
  const ids = useMemo(() => {
    try {
      const parsed: unknown = JSON.parse(saved);
      return Array.isArray(parsed) ? parsed.filter((id): id is string => typeof id === "string") : [];
    } catch {
      return [];
    }
  }, [saved]);

  async function toggleSaved(id: string) {
    if (!wishlistLoaded) await wishlistLoad;
    const removing = savedWishlist.includes(id);
    const previous = savedWishlist;
    savedWishlist = removing ? previous.filter((item) => item !== id) : [...previous, id];
    notifyWishlist();
    try {
      const response = await fetch(removing ? `/api/wishlist?productId=${encodeURIComponent(id)}` : "/api/wishlist", {
        method: removing ? "DELETE" : "POST",
        headers: removing ? undefined : { "Content-Type": "application/json" },
        body: removing ? undefined : JSON.stringify({ productId: id }),
      });
      if (response.status === 401) {
        savedWishlist = previous;
        notifyWishlist();
        router.push("/login");
        return;
      }
      const data = await response.json() as { error?: string };
      if (!response.ok) throw new Error(data.error || "We couldn’t update your wishlist.");
      wishlistError = "";
    } catch (error) {
      savedWishlist = previous;
      wishlistError = error instanceof Error ? error.message : "We couldn’t update your wishlist.";
      notifyWishlist();
      console.error("Could not update the saved wishlist.", error);
    }
  }

  return { ids, isSaved: (id: string) => ids.includes(id), toggleSaved, loading: !loaded, error: wishlistError };
}

export function refreshWishlist() {
  wishlistLoaded = false;
  savedWishlist = [];
  wishlistError = "";
  wishlistLoad = null;
  loadWishlist();
  notifyWishlist();
}

export function orderItemsFromCart(cart: CartLine[]): OrderItem[] {
  return cart.map(({ product, quantity }) => ({
    productId: product.id,
    name: product.name,
    image: product.image,
    quantity,
    price: product.price,
  }));
}
