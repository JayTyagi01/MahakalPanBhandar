"use client";

import { useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import type { Product } from "@/lib/catalog";
import { ProductCard } from "@/components/storefront";
import { Icon } from "@/components/ui-icon";

type Category = { slug: string; name: string; image: string };

export function ShopListing({ products, categories }: { products: Product[]; categories: Category[] }) {
  const searchParams = useSearchParams();
  const initialCategory = searchParams.get("category") ?? "all";
  const initialSearch = searchParams.get("search") ?? "";
  return <ShopListingContent key={`${initialCategory}:${initialSearch}`} products={products} categories={categories} initialCategory={initialCategory} initialSearch={initialSearch} />;
}

function ShopListingContent({ products, categories, initialCategory, initialSearch }: { products: Product[]; categories: Category[]; initialCategory: string; initialSearch: string }) {
  const [category, setCategory] = useState(initialCategory);
  const [sort, setSort] = useState("featured");
  const [search, setSearch] = useState(initialSearch);
  const filtered = useMemo(() => {
    const matches = products.filter((product) =>
      (category === "all" || product.category === category)
      && `${product.name} ${product.description}`.toLowerCase().includes(search.toLowerCase()));
    return [...matches].sort((a, b) => sort === "price-low" ? a.price - b.price
      : sort === "price-high" ? b.price - a.price : Number(b.featured) - Number(a.featured));
  }, [products, category, sort, search]);

  return (
    <div className="shop-page content-width">
      <div className="shop-intro"><span className="eyebrow">A little tradition, a lot of love</span><h1>Find your new favourite.</h1><p>Fresh paan, joyful flavours and thoughtful gifts — made for your moments.</p></div>
      <div className="shop-layout">
        <aside className="shop-sidebar" aria-label="Product categories">
          <div className="shop-sidebar-heading"><span>Shop by collection</span><Icon name="flower" className="shop-sidebar-mark" size={17} /></div>
          <div className="shop-category-list">
            <button type="button" className={category === "all" ? "is-active" : ""} onClick={() => setCategory("all")}>Everything <span>{products.length}</span></button>
            {categories.map((item) => <button type="button" key={item.slug} className={category === item.slug ? "is-active" : ""} onClick={() => setCategory(item.slug)}>{item.name}<span>{products.filter((product) => product.category === item.slug).length}</span></button>)}
          </div>
          <div className="shop-sidebar-note"><Icon name="sparkles" size={17} /><p><strong>Made fresh, sent with care.</strong><small>Thoughtfully packed for your doorstep.</small></p></div>
        </aside>
        <div className="shop-main">
          <div className="shop-toolbar">
            <label className="search-field"><Icon name="search" size={18} /><input aria-label="Search products" placeholder="Find something lovely…" value={search} onChange={(event) => setSearch(event.target.value)} /></label>
            <label className="sort-field"><span>Sort by</span><select aria-label="Sort products" value={sort} onChange={(event) => setSort(event.target.value)}><option value="featured">Featured</option><option value="price-low">Price: Low to high</option><option value="price-high">Price: High to low</option></select></label>
          </div>
          <div className="shop-result-count"><span>{filtered.length} {filtered.length === 1 ? "favourite" : "favourites"}</span><span>Made for sharing a little joy</span></div>
          {filtered.length ? <div className="product-grid product-grid--shop">{filtered.map((product, index) => <ProductCard product={product} index={index} key={product.id} />)}</div>
            : <div className="empty-state"><Icon name="flower" size={32} /><h2>Nothing on this shelf just yet.</h2><p>Try a different search or category.</p><button className="button button--wine" onClick={() => { setCategory("all"); setSearch(""); }}>See everything</button></div>}
        </div>
      </div>
    </div>
  );
}
