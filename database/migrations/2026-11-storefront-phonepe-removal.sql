-- Verify this returns 0 before applying; historical PhonePe orders need separate handling.
SELECT COUNT(*) AS phonepe_orders
FROM orders
WHERE payment_method = 'phonepe' OR payment_provider = 'phonepe';

ALTER TABLE orders
  MODIFY COLUMN payment_method ENUM('cod','razorpay','upi') NOT NULL DEFAULT 'cod',
  MODIFY COLUMN payment_provider ENUM('razorpay') NULL;
