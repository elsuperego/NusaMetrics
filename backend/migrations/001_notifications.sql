CREATE TABLE IF NOT EXISTS notifications (
    id INT UNSIGNED NOT NULL AUTO_INCREMENT,
    user_id INT UNSIGNED NOT NULL,
    submission_id INT UNSIGNED NOT NULL,
    type VARCHAR(32) NOT NULL,
    title VARCHAR(150) NOT NULL,
    message TEXT NOT NULL,
    created_at DATETIME(6) NOT NULL,
    read_at DATETIME(6) DEFAULT NULL,
    PRIMARY KEY (id),
    KEY idx_notifications_user_read_id (user_id, read_at, id),
    KEY idx_notifications_user_id (user_id, id),
    CONSTRAINT fk_notifications_user FOREIGN KEY (user_id) REFERENCES users(id)
        ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT fk_notifications_submission FOREIGN KEY (submission_id) REFERENCES submissions(id)
        ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
