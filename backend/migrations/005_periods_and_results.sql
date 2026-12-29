-- Additive migration for evaluation periods, combined period results, and invite revocation.
CREATE TABLE IF NOT EXISTS `evaluation_periods` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `owner_id` INT UNSIGNED NOT NULL,
  `period_name` VARCHAR(120) NOT NULL,
  `status` ENUM('open','published','closed') NOT NULL DEFAULT 'open',
  `min_employee_responses` TINYINT UNSIGNED NOT NULL DEFAULT 1,
  `started_at` DATETIME NULL DEFAULT NULL,
  `completed_at` DATETIME NULL DEFAULT NULL,
  `created_by` INT UNSIGNED NULL DEFAULT NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_ep_owner_period` (`owner_id`, `period_name`),
  KEY `idx_ep_owner_status` (`owner_id`, `status`),
  CONSTRAINT `fk_ep_owner` FOREIGN KEY (`owner_id`) REFERENCES `users` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `evaluation_results` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `owner_id` INT UNSIGNED NOT NULL,
  `period_id` INT UNSIGNED NOT NULL,
  `score_composite` DECIMAL(5,4) NULL DEFAULT NULL,
  `score_on_5` DECIMAL(4,2) NULL DEFAULT NULL,
  `health_category` VARCHAR(30) NULL DEFAULT NULL,
  `respondent_count` INT UNSIGNED NOT NULL DEFAULT 0,
  `status` ENUM('draft','published') NOT NULL DEFAULT 'published',
  `calculated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `published_at` DATETIME NULL DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_er_owner_period` (`owner_id`, `period_id`),
  KEY `idx_er_status` (`status`),
  CONSTRAINT `fk_er_owner` FOREIGN KEY (`owner_id`) REFERENCES `users` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `fk_er_period` FOREIGN KEY (`period_id`) REFERENCES `evaluation_periods` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `result_factor_scores` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `result_id` INT UNSIGNED NOT NULL,
  `factor_key` VARCHAR(10) NOT NULL,
  `factor_score` DECIMAL(5,4) NOT NULL,
  `respondent_count` INT UNSIGNED NOT NULL DEFAULT 0,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_rfs_result_factor` (`result_id`, `factor_key`),
  CONSTRAINT `fk_rfs_result` FOREIGN KEY (`result_id`) REFERENCES `evaluation_results` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

SET @has_period_col := (
  SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'submissions' AND COLUMN_NAME = 'period_id'
);
SET @sql_add_period := IF(
  @has_period_col = 0,
  'ALTER TABLE `submissions` ADD COLUMN `period_id` INT UNSIGNED NULL DEFAULT NULL AFTER `user_id`, ADD KEY `idx_sub_period` (`period_id`)',
  'SELECT 1'
);
PREPARE st_period FROM @sql_add_period;
EXECUTE st_period;
DEALLOCATE PREPARE st_period;

ALTER TABLE `invites`
  MODIFY COLUMN `status` ENUM('aktif','terpakai','kedaluwarsa','dicabut') NOT NULL DEFAULT 'aktif';
