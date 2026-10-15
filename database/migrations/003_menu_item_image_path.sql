-- Add optional local image references without changing existing menu rows.
ALTER TABLE Menu_Items
  ADD COLUMN image_path VARCHAR(255) NULL AFTER category;
