"use client";

import Link from "next/link";
import Image from "next/image";
import { useEffect, useState } from "react";
import type { Product } from "@/lib/catalog";
import { useStorefront } from "@/components/storefront";
import { Icon } from "@/components/ui-icon";

export function ProductDetails({ product }: { product: Product }) {
  const [quantity, setQuantity] = useState(1);
  const { cart, addToCart, changeQuantity, ageConfirmed, requestAgeConfirmation } = useStorefront();
  const cartQuantity = cart.find((line) => line.product.id === product.id)?.quantity ?? 0;
  const maxQuantity = Math.min(20, product.stock);
  useEffect(() => {
    if (product.ageRestricted && !ageConfirmed) requestAgeConfirmation(product);
  }, [ageConfirmed, product, requestAgeConfirmation]);
  return (
    <div className="product-detail content-width">
      <div className="breadcrumbs"><Link href="/">Home</Link><span>/</span><Link href="/shop">Shop</Link><span>/</span><span>{product.name}</span></div>
      <div className="product-detail-grid">
        <div className="product-detail-image"><Image src={product.image} alt={product.name} width={760} height={540} loading="eager" /><span><Icon name="leaf" size={15} /> Made with care</span></div>
        <div className="product-detail-copy">
          <span className="eyebrow">{product.categoryLabel} · {product.weight}</span><h1>{product.name}</h1>
          <div className="rating-line"><span aria-label="5 out of 5 stars"><Icon name="star" size={14} /><Icon name="star" size={14} /><Icon name="star" size={14} /><Icon name="star" size={14} /><Icon name="star" size={14} /></span> Made fresh in small batches</div>
          <strong className="detail-price">₹{product.price}</strong><p className="detail-desc">{product.description} Prepared with carefully selected ingredients and packed to arrive fresh at your door.</p>
          <div className="detail-availability"><span /> {product.stock > 0 ? `${product.stock} packs ready to go` : "Currently out of stock"}</div>
          <div className="purchase-row">{cartQuantity > 0
            ? <div className="quantity-picker">
              <button type="button" onClick={() => changeQuantity(product.id, cartQuantity - 1)} aria-label={cartQuantity === 1 ? `Remove ${product.name} from bag` : `Decrease ${product.name} quantity`}><Icon name="minus" size={15} /></button>
              <span aria-live="polite">{cartQuantity}</span>
              <button type="button" onClick={() => changeQuantity(product.id, cartQuantity + 1)} disabled={cartQuantity >= maxQuantity} aria-label={`Increase ${product.name} quantity`}><Icon name="plus" size={15} /></button>
            </div>
            : <>
              <div className="quantity-picker">
                <button type="button" onClick={() => setQuantity(Math.max(1, quantity - 1))} aria-label="Decrease quantity"><Icon name="minus" size={15} /></button>
                <span>{quantity}</span>
                <button type="button" onClick={() => setQuantity(Math.min(maxQuantity, quantity + 1))} disabled={quantity >= maxQuantity} aria-label="Increase quantity"><Icon name="plus" size={15} /></button>
              </div>
              <button className="button button--wine purchase-button" disabled={!product.stock} onClick={() => addToCart(product, quantity)}>Add to bag — ₹{product.price * quantity}</button>
            </>}
          </div>
          <div className="payment-note"><Icon name="bag" size={22} /><div><strong>Choose how you pay</strong><small>Cash on delivery, Razorpay and UPI at checkout.</small></div></div>
          <div className="detail-accordion"><details open><summary>A little more about it</summary><p>{product.description} Our paan is prepared fresh with attention to the little details that make every bite feel special.</p></details><details><summary>Delivery &amp; freshness</summary><p>We carefully pack every order for delivery across India. Estimated delivery is 3–7 business days.</p></details></div>
          <Link href="/shop" className="text-link">← Back to all the good stuff</Link>
        </div>
      </div>
    </div>
  );
}
