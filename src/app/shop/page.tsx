import { getCategories, getProducts } from "@/lib/store";
import { ShopListing } from "@/components/shop-listing";

export const dynamic = "force-dynamic";

export default async function ShopPage() {
  const [products, categories] = await Promise.all([getProducts(), getCategories()]);
  return <ShopListing products={products} categories={categories} />;
}
