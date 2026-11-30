ALTER TABLE products
  ADD INDEX idx_products_category (category),
  ADD CONSTRAINT fk_products_category FOREIGN KEY (category) REFERENCES product_categories(slug)
    ON UPDATE CASCADE ON DELETE RESTRICT;
