CREATE TABLE IF NOT EXISTS product_categories (
  slug VARCHAR(100) PRIMARY KEY,
  name VARCHAR(120) NOT NULL UNIQUE,
  image VARCHAR(255) NOT NULL,
  image_data MEDIUMBLOB NULL,
  image_mime_type VARCHAR(50) NULL,
  sort_order INT UNSIGNED NOT NULL DEFAULT 0,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT IGNORE INTO product_categories (slug, name, image, sort_order) VALUES
  ('classic-paan','Classic Paan','/exported-images/cat-classic/cat-classic.webp',1),
  ('special-paan','Special Paan','/exported-images/cat-special/cat-special.webp',2),
  ('flavoured-paan','Flavoured Paan','/exported-images/cat-flavoured/cat-flavoured.webp',3),
  ('mukhwas','Mouth Fresheners','/exported-images/cat-mukhwas/cat-mukhwas.webp',4),
  ('accessories','Paan Accessories','/exported-images/cat-accessories/cat-accessories.webp',5),
  ('gift-packs','Gift Packs','/exported-images/cat-gifts/cat-gifts.webp',6);

ALTER TABLE products
  ADD COLUMN age_restricted TINYINT(1) NOT NULL DEFAULT 0,
  ADD COLUMN image_data MEDIUMBLOB NULL,
  ADD COLUMN image_mime_type VARCHAR(50) NULL;

ALTER TABLE orders
  MODIFY COLUMN payment_method ENUM('cod','razorpay','upi') NOT NULL DEFAULT 'cod',
  ADD COLUMN payment_status ENUM('not_required','pending','paid','failed') NOT NULL DEFAULT 'not_required',
  ADD COLUMN payment_provider ENUM('razorpay') NULL,
  ADD COLUMN provider_order_id VARCHAR(100) NULL,
  ADD COLUMN provider_payment_id VARCHAR(100) NULL,
  ADD INDEX idx_orders_provider_order (payment_provider, provider_order_id);
