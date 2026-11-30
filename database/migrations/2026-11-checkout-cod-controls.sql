ALTER TABLE product_categories
  ADD COLUMN cod_available TINYINT(1) NOT NULL DEFAULT 1;

ALTER TABLE products
  ADD COLUMN cod_available TINYINT(1) NOT NULL DEFAULT 1;

CREATE TABLE checkout_sessions (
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

CREATE TABLE checkout_session_items (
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
