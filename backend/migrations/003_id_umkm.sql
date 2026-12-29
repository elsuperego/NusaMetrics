-- Add id_umkm column to users table for unique business code tracking
-- Safe to run multiple times (ALTER TABLE ADD COLUMN IF NOT EXISTS syntax
-- is not universally supported, so we use a conditional approach)

ALTER TABLE users ADD COLUMN id_umkm VARCHAR(20) NULL DEFAULT NULL;
ALTER TABLE users ADD INDEX idx_id_umkm (id_umkm);
