CREATE TABLE cws_platform_customers (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  planning_id TEXT UNIQUE,
  material_id TEXT UNIQUE,
  weld_id TEXT UNIQUE,
  version INTEGER NOT NULL CHECK(version>=1),
  updated_at TEXT NOT NULL,
  actor TEXT NOT NULL,
  reason TEXT NOT NULL
);
CREATE TABLE cws_platform_customer_history (
  customer_id TEXT NOT NULL REFERENCES cws_platform_customers(id),
  version INTEGER NOT NULL,
  name TEXT NOT NULL,
  planning_id TEXT,
  material_id TEXT,
  weld_id TEXT,
  updated_at TEXT NOT NULL,
  actor TEXT NOT NULL,
  reason TEXT NOT NULL,
  PRIMARY KEY(customer_id,version)
);
CREATE TRIGGER cws_platform_customer_created AFTER INSERT ON cws_platform_customers
BEGIN
  INSERT INTO cws_platform_customer_history VALUES
    (NEW.id,NEW.version,NEW.name,NEW.planning_id,NEW.material_id,NEW.weld_id,NEW.updated_at,NEW.actor,NEW.reason);
END;
CREATE TRIGGER cws_platform_customer_updated AFTER UPDATE ON cws_platform_customers
BEGIN
  INSERT INTO cws_platform_customer_history VALUES
    (NEW.id,NEW.version,NEW.name,NEW.planning_id,NEW.material_id,NEW.weld_id,NEW.updated_at,NEW.actor,NEW.reason);
END;
CREATE TRIGGER cws_platform_customer_keep_history BEFORE DELETE ON cws_platform_customer_history
BEGIN SELECT RAISE(ABORT,'PLATFORM_CUSTOMER_HISTORY_IMMUTABLE'); END;
CREATE TRIGGER cws_platform_customer_freeze_history BEFORE UPDATE ON cws_platform_customer_history
BEGIN SELECT RAISE(ABORT,'PLATFORM_CUSTOMER_HISTORY_IMMUTABLE'); END;
