-- ============================================================================
-- 01_schema.sql — NexaUMKM PostgreSQL Database Schema
-- ============================================================================

CREATE TABLE IF NOT EXISTS sektor (
    sektor_id   SERIAL PRIMARY KEY,
    nama_sektor VARCHAR(40) NOT NULL UNIQUE
);

CREATE TABLE IF NOT EXISTS umkm (
    id_umkm     VARCHAR(10) PRIMARY KEY,
    nama_umkm   VARCHAR(80) NOT NULL,
    sektor_id   INT NOT NULL REFERENCES sektor(sektor_id) ON DELETE RESTRICT,
    kota        VARCHAR(40) NOT NULL,
    CONSTRAINT chk_umkm_id_format CHECK (id_umkm ~ '^UMKM[0-9]{3}$')
);

CREATE TABLE IF NOT EXISTS survei (
    survei_id       SERIAL PRIMARY KEY,
    id_umkm         VARCHAR(10) NOT NULL REFERENCES umkm(id_umkm) ON DELETE CASCADE,
    tanggal         DATE NOT NULL DEFAULT CURRENT_DATE,
    sumber_daya     SMALLINT NOT NULL CHECK (sumber_daya BETWEEN 1 AND 5),
    budaya          SMALLINT NOT NULL CHECK (budaya BETWEEN 1 AND 5),
    kepemimpinan    SMALLINT NOT NULL CHECK (kepemimpinan BETWEEN 1 AND 5),
    proses          SMALLINT NOT NULL CHECK (proses BETWEEN 1 AND 5),
    inovasi         SMALLINT NOT NULL CHECK (inovasi BETWEEN 1 AND 5),
    kinerja         SMALLINT NOT NULL CHECK (kinerja BETWEEN 1 AND 5),
    total_skor      SMALLINT GENERATED ALWAYS AS (
        sumber_daya + budaya + kepemimpinan + proses + inovasi + kinerja
    ) STORED
);

CREATE TABLE IF NOT EXISTS prediksi_log (
    log_id          SERIAL PRIMARY KEY,
    id_umkm         VARCHAR(10),
    total_skor      SMALLINT NOT NULL,
    status          VARCHAR(20) NOT NULL,
    sumber          VARCHAR(10) NOT NULL CHECK (sumber IN ('webhook', 'schedule')),
    dibuat_pada     TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Indexing for relational performance
CREATE INDEX IF NOT EXISTS idx_umkm_sektor_id ON umkm(sektor_id);
CREATE INDEX IF NOT EXISTS idx_survei_id_umkm ON survei(id_umkm);
CREATE INDEX IF NOT EXISTS idx_survei_tanggal ON survei(tanggal);
CREATE INDEX IF NOT EXISTS idx_prediksi_log_id_umkm ON prediksi_log(id_umkm);
CREATE INDEX IF NOT EXISTS idx_prediksi_log_dibuat ON prediksi_log(dibuat_pada);
