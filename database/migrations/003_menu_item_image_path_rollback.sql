-- Removes image references only. Back up uploads before rollback; image files are not deleted here.
ALTER TABLE Menu_Items
  DROP COLUMN image_path;
