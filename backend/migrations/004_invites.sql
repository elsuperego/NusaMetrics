-- Applied by backend/migrate.php on MySQL and MariaDB.
-- Tabel kode undangan NUSA-XXXXX: owner bikin, pegawai gabung.
CREATE TABLE IF NOT EXISTS `invites` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `owner_id` INT UNSIGNED NOT NULL,
  `invite_code` VARCHAR(16) NOT NULL,
  `invited_email` VARCHAR(180) NULL DEFAULT NULL,
  `status` ENUM('aktif','terpakai','kedaluwarsa') NOT NULL DEFAULT 'aktif',
  `expires_at` DATETIME NOT NULL,
  `used_at` DATETIME NULL DEFAULT NULL,
  `used_by` INT UNSIGNED NULL DEFAULT NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_invite_code` (`invite_code`),
  KEY `idx_invites_owner` (`owner_id`),
  KEY `idx_invites_status` (`status`),
  CONSTRAINT `fk_invites_owner` FOREIGN KEY (`owner_id`) REFERENCES `users` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
