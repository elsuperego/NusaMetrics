-- ============================================================================
-- 02_seed.sql — NexaUMKM Initial Seed Data
-- ============================================================================

-- 1. Sektor
INSERT INTO sektor (nama_sektor) VALUES
    ('Kuliner'),
    ('Fashion'),
    ('Kriya')
ON CONFLICT (nama_sektor) DO NOTHING;

-- 2. Data Sampel UMKM (Min. 7 UMKM)
INSERT INTO umkm (id_umkm, nama_umkm, sektor_id, kota) VALUES
    ('UMKM001', 'Warung Sambal Nusantara',  1, 'Bandung'),
    ('UMKM002', 'Batik Pusaka Kencana',     2, 'Solo'),
    ('UMKM003', 'Ukiran Jati Abadi',        3, 'Jepara'),
    ('UMKM004', 'Kedai Kopi Hayam Wuruk',   1, 'Jakarta'),
    ('UMKM005', 'Tenun Songket Andalas',    2, 'Palembang'),
    ('UMKM006', 'Anyaman Bambu Kreatif',    3, 'Tasikmalaya'),
    ('UMKM007', 'Dapur Citarasa Sunda',     1, 'Bogor'),
    ('UMKM008', 'Rumah Busana Muslimah',    2, 'Yogyakarta')
ON CONFLICT (id_umkm) DO NOTHING;

-- 3. Data Sampel Riwayat Survei (Min. 10 survei)
-- Catatan: total_skor dihitung otomatis via generated column (STORED)
INSERT INTO survei (id_umkm, tanggal, sumber_daya, budaya, kepemimpinan, proses, inovasi, kinerja) VALUES
    ('UMKM001', '2026-09-15', 4, 5, 4, 4, 3, 4),
    ('UMKM001', '2026-10-15', 5, 5, 4, 5, 4, 5),
    ('UMKM002', '2026-09-20', 3, 4, 4, 3, 4, 4),
    ('UMKM002', '2026-10-22', 4, 4, 4, 4, 4, 4),
    ('UMKM003', '2026-09-25', 2, 3, 3, 3, 2, 3),
    ('UMKM003', '2026-10-28', 3, 3, 4, 3, 3, 3),
    ('UMKM004', '2026-10-02', 5, 4, 5, 4, 5, 5),
    ('UMKM005', '2026-10-05', 3, 4, 3, 4, 3, 4),
    ('UMKM006', '2026-10-10', 4, 3, 4, 3, 4, 3),
    ('UMKM007', '2026-10-12', 4, 5, 4, 4, 4, 5),
    ('UMKM007', '2026-11-01', 5, 5, 5, 4, 5, 5),
    ('UMKM008', '2026-10-18', 3, 4, 4, 3, 4, 4);
