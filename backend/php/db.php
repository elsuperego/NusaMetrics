<?php
class DB {
  private static ?PDO $pdo = null;

  public static function pdo(): PDO {
    if (self::$pdo === null) {
      $dsn = 'mysql:host=' . DB_HOST . ';port=' . DB_PORT . 
             ';dbname=' . DB_NAME . ';charset=' . DB_CHARSET;
      self::$pdo = new PDO($dsn, DB_USER, DB_PASS, [
        PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
        PDO::ATTR_EMULATE_PREPARES => false,
      ]);
    }
    return self::$pdo;
  }

  public static function fetchOne(string $sql, array $params = []): ?array {
    $stmt = self::pdo()->prepare($sql);
    $stmt->execute($params);
    return $stmt->fetch() ?: null;
  }

  public static function fetchAll(string $sql, array $params = []): array {
    $stmt = self::pdo()->prepare($sql);
    $stmt->execute($params);
    return $stmt->fetchAll();
  }

  public static function exec(string $sql, array $params = []): int {
    $stmt = self::pdo()->prepare($sql);
    $stmt->execute($params);
    return $stmt->rowCount();
  }

  public static function execute(string $sql, array $params = []): int {
    self::exec($sql, $params);
    return (int) self::lastInsertId();
  }

  public static function lastInsertId(): string {
    return self::pdo()->lastInsertId();
  }
}