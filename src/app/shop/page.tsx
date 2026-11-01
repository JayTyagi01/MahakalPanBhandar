import { getProducts } from "@/lib/store";
import { ShopListing } from "@/components/shop-listing";
import { categories } from "@/lib/catalog";

export const dynamic = "force-dynamic";

export default async function ShopPage() {
  return <ShopListing products={await getProducts()} categories={categories} />;
}
