CREATE TABLE users (
  id TEXT PRIMARY KEY NOT NULL,
  name TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('owner', 'seller')),
  active INTEGER NOT NULL CHECK (typeof(active) = 'integer' AND active IN (0, 1)),
  password_hash TEXT NOT NULL
);

CREATE TABLE categories (
  id TEXT PRIMARY KEY NOT NULL,
  name TEXT NOT NULL,
  expiry_alert_days INTEGER NOT NULL CHECK (typeof(expiry_alert_days) = 'integer' AND expiry_alert_days >= 0)
);

CREATE TABLE products (
  id TEXT PRIMARY KEY NOT NULL,
  name TEXT NOT NULL,
  category_id TEXT NOT NULL REFERENCES categories(id) ON DELETE RESTRICT,
  price_cents INTEGER NOT NULL CHECK (typeof(price_cents) = 'integer' AND price_cents >= 0),
  cost_cents INTEGER NOT NULL CHECK (typeof(cost_cents) = 'integer' AND cost_cents >= 0),
  min_stock INTEGER NOT NULL CHECK (typeof(min_stock) = 'integer' AND min_stock >= 0),
  is_favorite INTEGER NOT NULL CHECK (typeof(is_favorite) = 'integer' AND is_favorite IN (0, 1)),
  active INTEGER NOT NULL CHECK (typeof(active) = 'integer' AND active IN (0, 1))
);

CREATE TABLE product_presentations (
  id TEXT PRIMARY KEY NOT NULL,
  product_id TEXT NOT NULL REFERENCES products(id) ON DELETE RESTRICT,
  name TEXT NOT NULL,
  units_per_presentation INTEGER NOT NULL CHECK (typeof(units_per_presentation) = 'integer' AND units_per_presentation >= 2),
  price_cents INTEGER NOT NULL CHECK (typeof(price_cents) = 'integer' AND price_cents >= 0),
  active INTEGER NOT NULL CHECK (typeof(active) = 'integer' AND active IN (0, 1))
);

CREATE TABLE combos (
  id TEXT PRIMARY KEY NOT NULL,
  name TEXT NOT NULL,
  price_cents INTEGER NOT NULL CHECK (typeof(price_cents) = 'integer' AND price_cents >= 0),
  active INTEGER NOT NULL CHECK (typeof(active) = 'integer' AND active IN (0, 1))
);

CREATE TABLE combo_components (
  combo_id TEXT NOT NULL REFERENCES combos(id) ON DELETE CASCADE,
  component_index INTEGER NOT NULL CHECK (typeof(component_index) = 'integer' AND component_index >= 0),
  product_id TEXT NOT NULL REFERENCES products(id) ON DELETE RESTRICT,
  quantity INTEGER NOT NULL CHECK (typeof(quantity) = 'integer' AND quantity > 0),
  PRIMARY KEY (combo_id, component_index)
);

CREATE TABLE product_images (
  id TEXT PRIMARY KEY NOT NULL,
  product_id TEXT NOT NULL REFERENCES products(id) ON DELETE RESTRICT,
  mime_type TEXT NOT NULL CHECK (mime_type = 'image/jpeg'),
  data BLOB NOT NULL CHECK (typeof(data) = 'blob'),
  created_at TEXT NOT NULL
);

CREATE TABLE lots (
  id TEXT PRIMARY KEY NOT NULL,
  product_id TEXT NOT NULL REFERENCES products(id) ON DELETE RESTRICT,
  expiry_date TEXT NOT NULL CHECK (expiry_date GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
  unit_cost_cents INTEGER NOT NULL CHECK (typeof(unit_cost_cents) = 'integer' AND unit_cost_cents >= 0),
  received_at TEXT NOT NULL
);

CREATE TABLE sales (
  id TEXT PRIMARY KEY NOT NULL,
  cash_session_id TEXT NOT NULL REFERENCES cash_sessions(id) ON DELETE RESTRICT,
  seller_id TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  total_cents INTEGER NOT NULL CHECK (typeof(total_cents) = 'integer' AND total_cents >= 0),
  payment_type TEXT NOT NULL CHECK (payment_type IN ('cash', 'qr')),
  received_cents INTEGER,
  change_cents INTEGER,
  receipt_confirmed INTEGER,
  created_at TEXT NOT NULL,
  CHECK (
    (payment_type = 'cash'
      AND typeof(received_cents) = 'integer' AND received_cents >= 0
      AND typeof(change_cents) = 'integer' AND change_cents >= 0
      AND receipt_confirmed IS NULL)
    OR
    (payment_type = 'qr'
      AND received_cents IS NULL AND change_cents IS NULL
      AND receipt_confirmed = 1)
  )
);

CREATE TABLE stock_movements (
  id TEXT PRIMARY KEY NOT NULL,
  product_id TEXT NOT NULL REFERENCES products(id) ON DELETE RESTRICT,
  lot_id TEXT NOT NULL REFERENCES lots(id) ON DELETE RESTRICT,
  occurred_at TEXT NOT NULL,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  type TEXT NOT NULL CHECK (type IN ('receipt', 'sale', 'waste', 'adjustment')),
  quantity INTEGER,
  sale_id TEXT REFERENCES sales(id) ON DELETE RESTRICT,
  delta INTEGER,
  reason TEXT,
  loss_cents INTEGER,
  CHECK (
    (type = 'receipt'
      AND typeof(quantity) = 'integer' AND quantity > 0
      AND sale_id IS NULL AND delta IS NULL AND reason IS NULL AND loss_cents IS NULL)
    OR
    (type = 'sale'
      AND typeof(quantity) = 'integer' AND quantity > 0
      AND sale_id IS NOT NULL AND delta IS NULL AND reason IS NULL AND loss_cents IS NULL)
    OR
    (type = 'waste'
      AND typeof(quantity) = 'integer' AND quantity > 0
      AND sale_id IS NULL AND delta IS NULL
      AND reason IN ('expired', 'broken', 'other')
      AND typeof(loss_cents) = 'integer' AND loss_cents >= 0)
    OR
    (type = 'adjustment'
      AND quantity IS NULL AND sale_id IS NULL
      AND typeof(delta) = 'integer' AND delta <> 0
      AND length(trim(reason)) > 0 AND loss_cents IS NULL)
  )
);

CREATE TABLE sale_lines (
  sale_id TEXT NOT NULL REFERENCES sales(id) ON DELETE CASCADE,
  line_index INTEGER NOT NULL CHECK (typeof(line_index) = 'integer' AND line_index >= 0),
  type TEXT NOT NULL CHECK (type IN ('product', 'presentation', 'combo')),
  product_id TEXT REFERENCES products(id) ON DELETE RESTRICT,
  lot_id TEXT REFERENCES lots(id) ON DELETE RESTRICT,
  presentation_id TEXT REFERENCES product_presentations(id) ON DELETE RESTRICT,
  combo_id TEXT REFERENCES combos(id) ON DELETE RESTRICT,
  quantity INTEGER NOT NULL CHECK (typeof(quantity) = 'integer' AND quantity > 0),
  units_per_presentation INTEGER,
  unit_price_cents INTEGER NOT NULL CHECK (typeof(unit_price_cents) = 'integer' AND unit_price_cents >= 0),
  unit_cost_cents INTEGER,
  PRIMARY KEY (sale_id, line_index),
  CHECK (
    (type = 'product'
      AND product_id IS NOT NULL AND lot_id IS NOT NULL
      AND presentation_id IS NULL AND combo_id IS NULL AND units_per_presentation IS NULL
      AND typeof(unit_cost_cents) = 'integer' AND unit_cost_cents >= 0)
    OR
    (type = 'presentation'
      AND product_id IS NOT NULL AND lot_id IS NULL
      AND presentation_id IS NOT NULL AND combo_id IS NULL
      AND typeof(units_per_presentation) = 'integer' AND units_per_presentation >= 2
      AND unit_cost_cents IS NULL)
    OR
    (type = 'combo'
      AND product_id IS NULL AND lot_id IS NULL AND presentation_id IS NULL
      AND combo_id IS NOT NULL AND units_per_presentation IS NULL AND unit_cost_cents IS NULL)
  )
);

CREATE TABLE sale_line_components (
  sale_id TEXT NOT NULL,
  line_index INTEGER NOT NULL,
  component_index INTEGER NOT NULL CHECK (typeof(component_index) = 'integer' AND component_index >= 0),
  product_id TEXT NOT NULL REFERENCES products(id) ON DELETE RESTRICT,
  quantity INTEGER NOT NULL CHECK (typeof(quantity) = 'integer' AND quantity > 0),
  PRIMARY KEY (sale_id, line_index, component_index),
  FOREIGN KEY (sale_id, line_index) REFERENCES sale_lines(sale_id, line_index) ON DELETE CASCADE
);

CREATE TABLE sale_line_movements (
  sale_id TEXT NOT NULL,
  line_index INTEGER NOT NULL,
  movement_id TEXT NOT NULL REFERENCES stock_movements(id) ON DELETE RESTRICT,
  PRIMARY KEY (sale_id, line_index, movement_id),
  FOREIGN KEY (sale_id, line_index) REFERENCES sale_lines(sale_id, line_index) ON DELETE RESTRICT
);

CREATE TABLE cash_sessions (
  id TEXT PRIMARY KEY NOT NULL,
  seller_id TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  opened_at TEXT NOT NULL,
  opening_float_cents INTEGER NOT NULL CHECK (typeof(opening_float_cents) = 'integer' AND opening_float_cents >= 0),
  closed_at TEXT,
  counted_cents INTEGER,
  expected_cents INTEGER,
  difference_cents INTEGER,
  explanation TEXT,
  CHECK (
    (closed_at IS NULL AND counted_cents IS NULL AND expected_cents IS NULL AND difference_cents IS NULL AND explanation IS NULL)
    OR
    (closed_at IS NOT NULL
      AND typeof(counted_cents) = 'integer' AND counted_cents >= 0
      AND typeof(expected_cents) = 'integer' AND expected_cents >= 0
      AND typeof(difference_cents) = 'integer' AND difference_cents = counted_cents - expected_cents
      AND typeof(explanation) = 'text'
      AND (difference_cents = 0 OR length(trim(explanation)) > 0))
  )
);

CREATE TABLE cash_expenses (
  id TEXT PRIMARY KEY NOT NULL,
  cash_session_id TEXT NOT NULL REFERENCES cash_sessions(id) ON DELETE RESTRICT,
  amount_cents INTEGER NOT NULL CHECK (typeof(amount_cents) = 'integer' AND amount_cents > 0),
  description TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE settings (
  id TEXT PRIMARY KEY NOT NULL,
  value_json TEXT NOT NULL CHECK (json_valid(value_json))
);

CREATE TABLE suppliers (
  id TEXT PRIMARY KEY NOT NULL,
  name TEXT NOT NULL,
  phone TEXT NOT NULL,
  order_channel TEXT NOT NULL,
  notes TEXT NOT NULL,
  active INTEGER NOT NULL CHECK (typeof(active) = 'integer' AND active IN (0, 1))
);

CREATE TABLE purchases (
  id TEXT PRIMARY KEY NOT NULL,
  supplier_id TEXT NOT NULL REFERENCES suppliers(id) ON DELETE RESTRICT,
  payment_term TEXT NOT NULL CHECK (payment_term IN ('cash', 'credit')),
  due_date TEXT CHECK (due_date IS NULL OR due_date GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
  total_cents INTEGER NOT NULL CHECK (typeof(total_cents) = 'integer' AND total_cents >= 0),
  paid_cents INTEGER NOT NULL CHECK (typeof(paid_cents) = 'integer' AND paid_cents >= 0 AND paid_cents <= total_cents),
  notes TEXT NOT NULL,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  created_at TEXT NOT NULL,
  CHECK ((payment_term = 'cash' AND due_date IS NULL) OR (payment_term = 'credit' AND due_date IS NOT NULL))
);

CREATE TABLE purchase_lines (
  purchase_id TEXT NOT NULL REFERENCES purchases(id) ON DELETE CASCADE,
  line_index INTEGER NOT NULL CHECK (typeof(line_index) = 'integer' AND line_index >= 0),
  product_id TEXT NOT NULL REFERENCES products(id) ON DELETE RESTRICT,
  lot_id TEXT NOT NULL REFERENCES lots(id) ON DELETE RESTRICT,
  quantity INTEGER NOT NULL CHECK (typeof(quantity) = 'integer' AND quantity > 0),
  unit_cost_cents INTEGER NOT NULL CHECK (typeof(unit_cost_cents) = 'integer' AND unit_cost_cents >= 0),
  expiry_date TEXT NOT NULL CHECK (expiry_date GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
  PRIMARY KEY (purchase_id, line_index)
);

CREATE TABLE supplier_payments (
  id TEXT PRIMARY KEY NOT NULL,
  purchase_id TEXT NOT NULL REFERENCES purchases(id) ON DELETE RESTRICT,
  supplier_id TEXT NOT NULL REFERENCES suppliers(id) ON DELETE RESTRICT,
  amount_cents INTEGER NOT NULL CHECK (typeof(amount_cents) = 'integer' AND amount_cents > 0),
  note TEXT NOT NULL,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  paid_at TEXT NOT NULL
);

CREATE INDEX lots_product_expiry_idx ON lots(product_id, expiry_date);
CREATE INDEX stock_movements_product_time_idx ON stock_movements(product_id, occurred_at);
CREATE INDEX product_images_product_id_idx ON product_images(product_id);
CREATE INDEX sales_created_at_idx ON sales(created_at);
CREATE INDEX sales_cash_session_idx ON sales(cash_session_id);
CREATE INDEX cash_expenses_session_idx ON cash_expenses(cash_session_id);
