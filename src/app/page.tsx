import Link from "next/link";
import Image from "next/image";
import { getProducts } from "@/lib/store";
import { getCategories } from "@/lib/store";
import { ProductCard, SectionTitle } from "@/components/storefront";
import { Icon } from "@/components/ui-icon";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const [allProducts, categories] = await Promise.all([getProducts(), getCategories()]);
  const products = allProducts.filter((product) => product.featured);
  return (
    <>
      <section className="hero">
        <div className="hero-copy">
          <span className="hero-label"><Icon name="sparkles" size={14} /> A taste of something timeless</span>
          <h1>The divine taste<br />of <em>tradition.</em></h1>
          <p>Freshly folded with love. Rooted in ritual. Made for sharing a little joy, one paan at a time.</p>
          <Link className="button button--wine" href="/shop">Discover the collection <Icon name="arrowUpRight" size={17} /></Link>
          <div className="hero-promise"><Icon name="leaf" size={15} /> Thoughtfully made&nbsp;&nbsp; · &nbsp;&nbsp;Always a little special</div>
        </div>
        <div className="hero-photo">
          <Image src="/exported-images/hero-paan/hero-paan.webp" alt="Freshly prepared paan served on a festive brass platter" width={1064} height={680} priority />
          <div className="photo-caption"><Icon name="sparkles" size={21} /><div><strong>Tradition, served fresh.</strong><small>Our signature paan, made with care.</small></div></div>
        </div>
        <Icon name="sparkles" className="hero-deco hero-deco--one" size={25} /><Icon name="sparkles" className="hero-deco hero-deco--two" size={15} />
      </section>

      <section className="category-section content-width" id="categories">
        <SectionTitle eyebrow="Find your favourite" title="A little something for everyone" description="A thoughtful mix of old favourites and new little discoveries." />
        <div className="category-grid">
          {categories.map((category, index) => (
            <Link href={`/shop?category=${category.slug}`} className="category-card" key={category.slug}>
              <span className={`category-image category-image--${index}`}><Image src={category.image} alt="" width={260} height={260} /></span>
              <strong>{category.name}</strong><Icon name="arrowUpRight" className="category-arrow" size={15} />
            </Link>
          ))}
        </div>
      </section>

      <section className="featured-section">
        <div className="content-width">
          <div className="featured-heading"><SectionTitle eyebrow="Loved around the table" title="The good stuff" description="Fresh favourites, folded and packed with a little extra love." /><Link href="/shop" className="text-link">Shop everything <Icon name="arrowUpRight" size={14} /></Link></div>
          <div className="product-grid">
            {products.map((product, index) => <ProductCard key={product.id} product={product} index={index} />)}
          </div>
        </div>
      </section>

      <section className="gift-banner content-width" id="our-story">
        <div className="gift-copy"><span className="eyebrow eyebrow--light">For the people you love</span><h2>Make a moment<br />of the everyday.</h2><p>Little celebrations deserve a lovely little box. Bring home a gift that feels like being remembered.</p><Link className="button button--light" href="/shop?category=gift-packs">Find a thoughtful gift <Icon name="arrowUpRight" size={17} /></Link></div>
        <div className="gift-photo"><Image src="/exported-images/gift-box/gift-box.webp" alt="A festive Mahakal gift box ready to share" width={760} height={540} /></div>
        <div className="gift-note"><span><Icon name="sparkles" size={17} /></span> Wrapped with warmth<br /><span><Icon name="sparkles" size={17} /></span> Made to be shared</div>
      </section>

      <section className="story-strip content-width">
        <span className="story-ornament"><Icon name="flower" size={25} /></span>
        <div><span className="eyebrow">From our hands to yours</span><h2>Some things just taste like home.</h2><p>At Mahakal, we believe the best flavours are the ones that bring people closer. Each paan is a small celebration of the recipes, rituals and hands that have kept this tradition alive.</p></div>
        <Link href="/shop" className="text-link">A little more about us <Icon name="arrowUpRight" size={14} /></Link>
      </section>
    </>
  );
}
