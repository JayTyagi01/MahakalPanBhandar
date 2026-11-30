"use client";

import Image from "next/image";
import Link from "next/link";
import { useStorefront } from "@/components/storefront";
import { Icon } from "@/components/ui-icon";

export default function CartPage() {
  const { cart, changeQuantity, removeFromCart, cartTotal, cartCount } = useStorefront();
  const shipping = cartTotal >= 499 ? 0 : cartTotal ? 40 : 0;

  return (
    <div className="cart-page content-width">
      <div className="page-heading"><span className="eyebrow">Almost yours</span><h1>Your little bag.</h1><p>{cartCount ? `${cartCount} lovely ${cartCount === 1 ? "thing" : "things"} picked out just for you.` : "A little something special is waiting to be picked."}</p></div>
      {!cart.length ? <div className="empty-state"><Icon name="bag" size={32} /><h2>Your bag is taking a little breather.</h2><p>Have a look around and add something lovely.</p><Link className="button button--wine" href="/shop">Explore the collection <Icon name="arrowUpRight" size={17} /></Link></div> : (
        <div className="cart-layout">
          <section className="cart-items"><div className="cart-col-head"><span>Your selection</span><span>{cartCount} items</span></div>
            {cart.map(({ product, quantity }) => <article className="cart-line" key={product.id}><Image src={product.image} alt={product.name} width={110} height={88} /><div className="cart-line-info"><Link href={`/products/${product.slug}`}>{product.name}</Link><span>{product.weight} · ₹{product.price} each</span><button className="remove-link" onClick={() => removeFromCart(product.id)}>Remove</button></div><div className="cart-line-end"><strong>₹{product.price * quantity}</strong><div className="quantity-picker quantity-picker--small"><button onClick={() => changeQuantity(product.id, quantity - 1)} aria-label="Decrease quantity"><Icon name="minus" size={13} /></button><span>{quantity}</span><button disabled={quantity >= Math.min(20, product.stock)} onClick={() => changeQuantity(product.id, quantity + 1)} aria-label="Increase quantity"><Icon name="plus" size={13} /></button></div></div></article>)}
            <Link href="/shop" className="text-link"><Icon name="arrowLeft" size={14} /> Keep looking around</Link>
          </section>
          <aside className="checkout-card cart-summary">
            <h2>A lovely little summary.</h2><p>Your choices, all together.</p>
            <div className="checkout-summary"><div><span>Subtotal · {cartCount} items</span><span>₹{cartTotal}</span></div><div><span>Delivery</span><span>{shipping ? `₹${shipping}` : "On us"}</span></div>{cartTotal < 499 && <small>Add ₹{499 - cartTotal} more for complimentary delivery.</small>}<div className="checkout-total"><strong>Total</strong><strong>₹{cartTotal + shipping}</strong></div></div>
            <div className="cod-note"><Icon name="bag" size={20} /><div><strong>Secure checkout</strong><small>Cash on delivery and configured online payment options are available at checkout.</small></div></div>
            <Link href="/checkout" className="button button--wine checkout-submit">Continue to checkout <Icon name="arrowUpRight" size={17} /></Link>
            <small className="terms-note">Choose an available payment method on the next step.</small>
          </aside>
        </div>
      )}
    </div>
  );
}
