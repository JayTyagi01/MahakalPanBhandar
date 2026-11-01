import { WishlistList } from "@/components/wishlist-list";
import { getProducts } from "@/lib/store";

export const dynamic = "force-dynamic";

export default async function WishlistPage() {
  return <WishlistList products={await getProducts()} />;
}
