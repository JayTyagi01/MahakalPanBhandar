"use client";

import Link from "next/link";
import type { Product } from "@/lib/catalog";
import { ProductCard, useWishlist } from "@/components/storefront";
import { Icon } from "@/components/ui-icon";

export function WishlistList({ products }: { products: Product[] }) {
  const { ids, loading, error } = useWishlist();
  const saved = products.filter((product) => ids.includes(product.id));
  return <div className="account-page content-width">
    <div className="breadcrumbs"><Link href="/account">My account</Link><span>/</span><span>Wishlist</span></div>
    <div className="page-heading"><span className="eyebrow">Saved for a little later</span><h1>Your wishlist.</h1><p>All the lovely things you’ve had your eye on.</p></div>
    {loading ? <div className="loading-state">Gathering your saved favourites…</div>
      : error ? <p className="form-error" role="alert">{error}</p>
      : saved.length ? <div className="product-grid product-grid--shop">{saved.map((product, index) => <ProductCard key={product.id} product={product} index={index} />)}</div>
      : <div className="empty-account wishlist-empty"><Icon name="heart" size={32} /><h3>Nothing saved just yet.</h3><p>Tap the little heart on anything you love, and we’ll keep it here.</p><Link href="/shop" className="button button--wine">Find a favourite <Icon name="arrowUpRight" size={17} /></Link></div>}
  </div>;
}
