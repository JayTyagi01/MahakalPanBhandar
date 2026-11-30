CREATE TABLE IF NOT EXISTS product_categories (
  slug VARCHAR(100) PRIMARY KEY,
  name VARCHAR(120) NOT NULL UNIQUE,
  image VARCHAR(255) NOT NULL,
  image_data MEDIUMBLOB NULL,
  image_mime_type VARCHAR(50) NULL,
  cod_available TINYINT(1) NOT NULL DEFAULT 1,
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

CREATE TABLE IF NOT EXISTS products (
  id VARCHAR(100) PRIMARY KEY,
  slug VARCHAR(160) NOT NULL UNIQUE,
  name VARCHAR(160) NOT NULL,
  category VARCHAR(100) NOT NULL,
  category_label VARCHAR(120) NOT NULL,
  description TEXT NOT NULL,
  price INT UNSIGNED NOT NULL,
  weight VARCHAR(80) NOT NULL,
  image VARCHAR(255) NOT NULL,
  badge VARCHAR(100) NULL,
  featured TINYINT(1) NOT NULL DEFAULT 0,
  age_restricted TINYINT(1) NOT NULL DEFAULT 0,
  cod_available TINYINT(1) NOT NULL DEFAULT 1,
  image_data MEDIUMBLOB NULL,
  image_mime_type VARCHAR(50) NULL,
  sort_order INT UNSIGNED NOT NULL DEFAULT 0,
  stock INT UNSIGNED NOT NULL DEFAULT 0,
  INDEX idx_products_category (category),
  CONSTRAINT fk_products_category FOREIGN KEY (category) REFERENCES product_categories(slug)
    ON UPDATE CASCADE ON DELETE RESTRICT,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS customers (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  email VARCHAR(254) NOT NULL UNIQUE,
  name VARCHAR(100) NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS orders (
  id VARCHAR(30) PRIMARY KEY,
  customer_email VARCHAR(254) NOT NULL,
  customer_name VARCHAR(100) NOT NULL,
  customer_phone VARCHAR(20) NOT NULL,
  address VARCHAR(300) NOT NULL,
  city VARCHAR(80) NOT NULL,
  pincode CHAR(6) NOT NULL,
  subtotal INT UNSIGNED NOT NULL,
  shipping INT UNSIGNED NOT NULL,
  total INT UNSIGNED NOT NULL,
  payment_method ENUM('cod','razorpay','upi') NOT NULL DEFAULT 'cod',
  payment_status ENUM('not_required','pending','paid','failed') NOT NULL DEFAULT 'not_required',
  payment_provider ENUM('razorpay') NULL,
  provider_order_id VARCHAR(100) NULL,
  provider_payment_id VARCHAR(100) NULL,
  status ENUM('pending','confirmed','packed','shipped','delivered','cancelled') NOT NULL DEFAULT 'pending',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_orders_customer (customer_email, created_at),
  INDEX idx_orders_status (status, created_at),
  INDEX idx_orders_provider_order (payment_provider, provider_order_id),
  CONSTRAINT fk_orders_customer FOREIGN KEY (customer_email) REFERENCES customers(email)
    ON UPDATE CASCADE ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS order_items (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  order_id VARCHAR(30) NOT NULL,
  product_id VARCHAR(100) NOT NULL,
  product_name VARCHAR(160) NOT NULL,
  product_image VARCHAR(255) NOT NULL,
  quantity INT UNSIGNED NOT NULL,
  unit_price INT UNSIGNED NOT NULL,
  CONSTRAINT fk_order_items_order FOREIGN KEY (order_id) REFERENCES orders(id)
    ON DELETE CASCADE,
  CONSTRAINT fk_order_items_product FOREIGN KEY (product_id) REFERENCES products(id)
    ON UPDATE CASCADE ON DELETE RESTRICT,
  INDEX idx_order_items_order (order_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS checkout_sessions (
  id CHAR(36) PRIMARY KEY,
  customer_email VARCHAR(254) NOT NULL,
  customer_name VARCHAR(100) NOT NULL,
  customer_phone VARCHAR(20) NOT NULL,
  address VARCHAR(300) NOT NULL,
  city VARCHAR(80) NOT NULL,
  pincode CHAR(6) NOT NULL,
  subtotal INT UNSIGNED NOT NULL,
  shipping INT UNSIGNED NOT NULL,
  total INT UNSIGNED NOT NULL,
  payment_method ENUM('razorpay','upi') NOT NULL,
  payment_provider ENUM('razorpay') NOT NULL DEFAULT 'razorpay',
  provider_order_id VARCHAR(100) NULL UNIQUE,
  provider_payment_id VARCHAR(100) NULL,
  order_id VARCHAR(30) NULL UNIQUE,
  status ENUM('pending','completed','failed') NOT NULL DEFAULT 'pending',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_checkout_session_order FOREIGN KEY (order_id) REFERENCES orders(id)
    ON UPDATE CASCADE ON DELETE RESTRICT,
  INDEX idx_checkout_sessions_status (status, created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS checkout_session_items (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  checkout_session_id CHAR(36) NOT NULL,
  product_id VARCHAR(100) NOT NULL,
  product_name VARCHAR(160) NOT NULL,
  product_image VARCHAR(255) NOT NULL,
  quantity INT UNSIGNED NOT NULL,
  unit_price INT UNSIGNED NOT NULL,
  CONSTRAINT fk_checkout_session_items_session FOREIGN KEY (checkout_session_id) REFERENCES checkout_sessions(id)
    ON DELETE CASCADE,
  INDEX idx_checkout_session_items_session (checkout_session_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS email_verification_codes (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  email VARCHAR(254) NOT NULL,
  display_name VARCHAR(100) NULL,
  role ENUM('customer','admin') NOT NULL,
  purpose ENUM('login','signup') NOT NULL,
  code_hash CHAR(64) NOT NULL,
  attempts TINYINT UNSIGNED NOT NULL DEFAULT 0,
  expires_at DATETIME NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_email_codes_lookup (email, role, purpose, created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS email_code_rate_limits (
  email VARCHAR(254) PRIMARY KEY,
  last_requested_at DATETIME NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS auth_sessions (
  token_hash CHAR(64) PRIMARY KEY,
  email VARCHAR(254) NOT NULL,
  role ENUM('customer','admin') NOT NULL,
  expires_at DATETIME NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_auth_sessions_email (email, role, expires_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS admin_credentials (
  email VARCHAR(254) NOT NULL PRIMARY KEY,
  password_salt CHAR(32) NOT NULL,
  password_hash CHAR(128) NOT NULL,
  failed_attempts TINYINT UNSIGNED NOT NULL DEFAULT 0,
  locked_until DATETIME NULL,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS customer_wishlist (
  customer_email VARCHAR(254) NOT NULL,
  product_id VARCHAR(100) NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (customer_email, product_id),
  CONSTRAINT fk_wishlist_customer FOREIGN KEY (customer_email) REFERENCES customers(email)
    ON UPDATE CASCADE ON DELETE CASCADE,
  CONSTRAINT fk_wishlist_product FOREIGN KEY (product_id) REFERENCES products(id)
    ON UPDATE CASCADE ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT IGNORE INTO products
  (id, slug, name, category, category_label, description, price, weight, image, badge, featured, sort_order, stock)
VALUES
  ('classic-meetha-paan','classic-meetha-paan','Classic Meetha Paan','classic-paan','Classic Paan','A refreshing traditional meetha paan, folded fresh with premium ingredients.',50,'Pack of 5','/exported-images/classic-paan/classic-paan.webp','Bestseller',1,1,48),
  ('special-banarasi-paan','special-banarasi-paan','Special Banarasi Paan','special-paan','Special Paan','A rich blend of aromatic spices, gulkand and handpicked dry fruits.',80,'Pack of 5','/exported-images/special-banarasi-paan/special-banarasi-paan.webp','Customer favourite',1,2,36),
  ('chocolate-paan','chocolate-paan','Dark Chocolate Paan','flavoured-paan','Flavoured Paan','Rich cocoa notes meet our signature paan.',100,'Pack of 5','/exported-images/chocolate-paan/chocolate-paan.webp',NULL,1,3,24),
  ('kesar-paan','kesar-paan','Kesar Paan','flavoured-paan','Flavoured Paan','Royal kesar notes meet fresh betel leaves and a touch of fragrant spice.',120,'Pack of 5','/exported-images/kesar-paan/kesar-paan.webp','Premium',1,4,20),
  ('mukhwas-200g','mukhwas-200g','Saunf (200g)','mukhwas','Mouth Fresheners','An aromatic finish to every meal, freshly packed for lasting freshness.',150,'200 g','/exported-images/mukhwas/mukhwas.webp',NULL,1,5,42),
  ('mahalak-gift-box','mahalak-gift-box','Mahakal Celebration Box','gift-packs','Gift Packs','A thoughtful collection of signature flavours in our festive keepsake box.',499,'Gift box','/exported-images/gift-box/gift-box.webp','Made for gifting',1,6,16);
