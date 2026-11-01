export type Product = {
  id: string;
  slug: string;
  name: string;
  category: string;
  categoryLabel: string;
  description: string;
  price: number;
  weight: string;
  image: string;
  badge?: string;
  featured: boolean;
  stock: number;
};

export type OrderItem = {
  productId: string;
  name: string;
  image: string;
  quantity: number;
  price: number;
};

export type Order = {
  id: string;
  customer: {
    name: string;
    phone: string;
    email: string;
    address: string;
    city: string;
    pincode: string;
  };
  items: OrderItem[];
  subtotal: number;
  shipping: number;
  total: number;
  paymentMethod: "cod";
  status: "pending" | "confirmed" | "packed" | "shipped" | "delivered" | "cancelled";
  createdAt: string;
};

export const initialProducts: Product[] = [
  {
    id: "classic-meetha-paan",
    slug: "classic-meetha-paan",
    name: "Classic Meetha Paan",
    category: "classic-paan",
    categoryLabel: "Classic Paan",
    description: "A refreshing traditional meetha paan, folded fresh with premium ingredients.",
    price: 50,
    weight: "Pack of 5",
    image: "/exported-images/classic-paan/classic-paan.webp",
    badge: "Bestseller",
    featured: true,
    stock: 48,
  },
  {
    id: "special-banarasi-paan",
    slug: "special-banarasi-paan",
    name: "Special Banarasi Paan",
    category: "special-paan",
    categoryLabel: "Special Paan",
    description: "A rich blend of aromatic spices, gulkand and handpicked dry fruits.",
    price: 80,
    weight: "Pack of 5",
    image: "/exported-images/special-banarasi-paan/special-banarasi-paan.webp",
    badge: "Customer favourite",
    featured: true,
    stock: 36,
  },
  {
    id: "chocolate-paan",
    slug: "chocolate-paan",
    name: "Dark Chocolate Paan",
    category: "flavoured-paan",
    categoryLabel: "Flavoured Paan",
    description: "Rich cocoa notes meet our signature paan.",
    price: 100,
    weight: "Pack of 5",
    image: "/exported-images/chocolate-paan/chocolate-paan.webp",
    featured: true,
    stock: 24,
  },
  {
    id: "kesar-paan",
    slug: "kesar-paan",
    name: "Kesar Paan",
    category: "flavoured-paan",
    categoryLabel: "Flavoured Paan",
    description: "Royal kesar notes meet fresh betel leaves and a touch of fragrant spice.",
    price: 120,
    weight: "Pack of 5",
    image: "/exported-images/kesar-paan/kesar-paan.webp",
    badge: "Premium",
    featured: true,
    stock: 20,
  },
  {
    id: "mukhwas-200g",
    slug: "mukhwas-200g",
    name: "Saunf (200g)",
    category: "mukhwas",
    categoryLabel: "Mouth Fresheners",
    description: "An aromatic finish to every meal, freshly packed for lasting freshness.",
    price: 150,
    weight: "200 g",
    image: "/exported-images/mukhwas/mukhwas.webp",
    featured: true,
    stock: 42,
  },
  {
    id: "mahalak-gift-box",
    slug: "mahalak-gift-box",
    name: "Mahakal Celebration Box",
    category: "gift-packs",
    categoryLabel: "Gift Packs",
    description: "A thoughtful collection of signature flavours in our festive keepsake box.",
    price: 499,
    weight: "Gift box",
    image: "/exported-images/gift-box/gift-box.webp",
    badge: "Made for gifting",
    featured: true,
    stock: 16,
  },
];

export const categories = [
  { slug: "classic-paan", name: "Classic Paan", image: "/exported-images/cat-classic/cat-classic.webp" },
  { slug: "special-paan", name: "Special Paan", image: "/exported-images/cat-special/cat-special.webp" },
  { slug: "flavoured-paan", name: "Flavoured Paan", image: "/exported-images/cat-flavoured/cat-flavoured.webp" },
  { slug: "mukhwas", name: "Mouth Fresheners", image: "/exported-images/cat-mukhwas/cat-mukhwas.webp" },
  { slug: "accessories", name: "Paan Accessories", image: "/exported-images/cat-accessories/cat-accessories.webp" },
  { slug: "gift-packs", name: "Gift Packs", image: "/exported-images/cat-gifts/cat-gifts.webp" },
];
