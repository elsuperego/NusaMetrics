-- Applied conditionally and verified by backend/migrate.php on MySQL and MariaDB.
ALTER TABLE users ADD COLUMN owner_id INT UNSIGNED NULL DEFAULT NULL;
ALTER TABLE users ADD INDEX idx_users_owner_id (owner_id);
ALTER TABLE users ADD CONSTRAINT fk_users_owner FOREIGN KEY (owner_id) REFERENCES users(id)
    ON DELETE RESTRICT ON UPDATE CASCADE;
