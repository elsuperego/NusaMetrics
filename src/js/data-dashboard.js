/**
 * Data Dashboard Layer — Mock data & utility functions untuk NusaMetrics
 * Mirip KoyoUMKM: 5-10 UMKM dengan sektor, lokasi, skor, faktor, rekomendasi
 */

const FACTOR_KEYS = ['ins', 'ldi', 'weq', 'ov', 'ops', 'ect'];
const FACTOR_LABELS = {
  ins: 'Sumber Daya (INS)',
  ldi: 'Kepemimpinan (LDI)',
  weq: 'Proses (WEQ)',
  ov: 'Budaya (OV)',
  ops: 'Inovasi (OPS)',
  ect: 'Eksternal (ECT)'
};
const FACTOR_CODES = {
  ins: 'INS',
  ldi: 'LDI',
  weq: 'WEQ',
  ov: 'OV',
  ops: 'OPS',
  ect: 'ECT'
};
const FACTOR_COLORS = {
  ins: '#EF4444',   // red
  ldi: '#3B82F6',   // blue
  weq: '#14B8A6',   // teal
  ov: '#14B8A6',    // teal
  ops: '#3B82F6',   // blue
  ect: '#EF4444'    // red
};

const SECTORS = [
  'Fashion',
  'Makanan & Minuman',
  'Perdagangan Ritel',
  'Jasa',
  'Kreatif',
  'Teknologi',
  'Pertanian',
  'Manufaktur'
];

const LOCATIONS = [
  'Sumatera Utara',
  'DKI Jakarta',
  'Jawa Barat',
  'Jawa Tengah',
  'Jawa Timur',
  'DI Yogyakarta',
  'Bali',
  'Sulawesi Selatan'
];

// Rekomendasi per faktor lemah (skor < 3.0)
const FACTOR_RECOMMENDATIONS = {
  ins: {
    title: 'Sumber Daya',
    action: 'Tingkatkan kapasitas modal, peralatan, dan tenaga kerja melalui akses pendanaan dan pelatihan.',
    priority: 'Tinggi'
  },
  ldi: {
    title: 'Kepemimpinan',
    action: 'Kembangkan kemampuan manajerial pemilik/manajer via mentoring dan pengambilan keputusan berbasis data.',
    priority: 'Tinggi'
  },
  weq: {
    title: 'Proses',
    action: 'Standarisasi SOP, otomatisasi tugas repetitif, dan pengukuran KPI operasional harian.',
    priority: 'Sedang'
  },
  ov: {
    title: 'Budaya',
    action: 'Bangun nilai bersama, sistem penghargaan, dan komunikasi terbuka antar tim.',
    priority: 'Sedang'
  },
  ops: {
    title: 'Inovasi',
    action: 'Alokasikan budget R&D, adakan ideathon berkala, dan uji coba produk/layanan baru.',
    priority: 'Sedang'
  },
  ect: {
    title: 'Eksternal',
    action: 'Perluas jaringan pasar, kerjasama B2B, dan ikut pameran/komunitas industri.',
    priority: 'Tinggi'
  }
};

// Kategori kesehatan berdasarkan skor komposit (0-1) → skala 0-5
function getHealthCategory(avgScore) {
  if (avgScore >= 4.0) return { label: 'Sangat Sehat (Best Practice)', color: '#10B981', class: 'status-excellent' };
  if (avgScore >= 3.0) return { label: 'Sehat (Perlu Perhatian)', color: '#F59E0B', class: 'status-good' };
  if (avgScore >= 2.0) return { label: 'Cukup Sehat (Perlu Intervensi)', color: '#EF4444', class: 'status-warning' };
  return { label: 'Kurang Sehat (Prioritas Intervensi)', color: '#B91C1C', class: 'status-critical' };
}

// Hitung skor rata-rata 6 faktor
function calcAvgScore(factors) {
  const vals = FACTOR_KEYS.map(k => factors[k] ?? 0).filter(v => v > 0);
  if (!vals.length) return 0;
  return vals.reduce((a, b) => a + b, 0) / vals.length;
}

// Hitung total skor (6-30)
function calcTotalScore(factors) {
  return FACTOR_KEYS.reduce((sum, k) => sum + (factors[k] || 0), 0);
}

// Cari faktor terendah (prioritas perbaikan)
function getWeakestFactor(factors) {
  let minKey = null, minVal = 6;
  for (const k of FACTOR_KEYS) {
    const v = factors[k];
    if (v !== undefined && v !== null && v < minVal) {
      minVal = v;
      minKey = k;
    }
  }
  return minKey;
}

// Cari faktor tertinggi (kekuatan)
function getStrongestFactor(factors) {
  let maxKey = null, maxVal = 0;
  for (const k of FACTOR_KEYS) {
    const v = factors[k];
    if (v !== undefined && v !== null && v > maxVal) {
      maxVal = v;
      maxKey = k;
    }
  }
  return maxKey;
}

// Generate rekomendasi otomatis berdasarkan faktor terendah
function generateRecommendation(umkm) {
  const weakKey = getWeakestFactor(umkm.factors);
  if (!weakKey) return null;
  const rec = FACTOR_RECOMMENDATIONS[weakKey];
  return {
    umkmId: umkm.id,
    umkmName: umkm.name,
    factor: FACTOR_CODES[weakKey],
    factorLabel: FACTOR_LABELS[weakKey],
    score: umkm.factors[weakKey],
    action: rec.action,
    priority: rec.priority
  };
}

// Mock Data UMKM — mirip KoyoUMKM
const MOCK_UMKM_DATA = [
  {
    id: 'UMKM001',
    name: 'Kedai Kopi',
    location: 'Sumatera Utara',
    sector: 'Fashion',
    omzet: 1200000000,
    factors: { ins: 4.5, ldi: 4.2, weq: 4.0, ov: 4.3, ops: 4.1, ect: 4.5 },
    respondents: 1,
    lastEvaluation: '2026-11-15',
    status: 'validated'
  },
  {
    id: 'UMKM002',
    name: 'Nasgor',
    location: 'Sumatera Utara',
    sector: 'Makanan & Minuman',
    omzet: 800000000,
    factors: { ins: 2.5, ldi: 2.8, weq: 2.5, ov: 2.7, ops: 2.9, ect: 2.0 },
    respondents: 2,
    lastEvaluation: '2026-11-10',
    status: 'validated'
  },
  {
    id: 'UMKM003',
    name: 'Bakso Coboy',
    location: 'Sumatera Utara',
    sector: 'Makanan & Minuman',
    omzet: 650000000,
    factors: { ins: 2.8, ldi: 2.5, weq: 2.3, ov: 2.6, ops: 2.17, ect: 2.4 },
    respondents: 1,
    lastEvaluation: '2026-11-05',
    status: 'validated'
  },
  {
    id: 'UMKM004',
    name: 'Mie Goreng',
    location: 'Sumatera Utara',
    sector: 'Makanan & Minuman',
    omzet: 500000000,
    factors: { ins: 2.2, ldi: 2.4, weq: 2.5, ov: 2.3, ops: 2.6, ect: 2.0 },
    respondents: 1,
    lastEvaluation: '2026-10-28',
    status: 'validated'
  },
  {
    id: 'UMKM005',
    name: 'Warung Teknologi',
    location: 'DKI Jakarta',
    sector: 'Teknologi',
    omzet: 2500000000,
    factors: { ins: 3.8, ldi: 4.0, weq: 3.5, ov: 3.7, ops: 4.2, ect: 3.9 },
    respondents: 3,
    lastEvaluation: '2026-11-20',
    status: 'validated'
  },
  {
    id: 'UMKM006',
    name: 'Butik Kreatif',
    location: 'Jawa Barat',
    sector: 'Kreatif',
    omzet: 1800000000,
    factors: { ins: 3.2, ldi: 3.5, weq: 3.0, ov: 3.8, ops: 3.6, ect: 3.1 },
    respondents: 2,
    lastEvaluation: '2026-11-12',
    status: 'validated'
  },
  {
    id: 'UMKM007',
    name: 'Tani Makmur',
    location: 'Jawa Tengah',
    sector: 'Pertanian',
    omzet: 900000000,
    factors: { ins: 2.8, ldi: 3.0, weq: 2.7, ov: 3.2, ops: 2.5, ect: 2.9 },
    respondents: 1,
    lastEvaluation: '2026-10-30',
    status: 'validated'
  },
  {
    id: 'UMKM008',
    name: 'Jasa Digital Nusantara',
    location: 'DI Yogyakarta',
    sector: 'Jasa',
    omzet: 3200000000,
    factors: { ins: 4.0, ldi: 4.2, weq: 3.8, ov: 4.0, ops: 3.9, ect: 4.1 },
    respondents: 4,
    lastEvaluation: '2026-11-22',
    status: 'validated'
  }
];

// Enrich mock data dengan computed fields
function enrichUMKMData(raw) {
  return raw.map(u => {
    const avg = calcAvgScore(u.factors);
    const total = calcTotalScore(u.factors);
    const category = getHealthCategory(avg);
    const weakKey = getWeakestFactor(u.factors);
    const strongKey = getStrongestFactor(u.factors);
    const rec = generateRecommendation(u);
    return {
      ...u,
      avgScore: Math.round(avg * 100) / 100,
      totalScore: total,
      category,
      weakFactor: weakKey ? { key: weakKey, label: FACTOR_LABELS[weakKey], code: FACTOR_CODES[weakKey], score: u.factors[weakKey] } : null,
      strongFactor: strongKey ? { key: strongKey, label: FACTOR_LABELS[strongKey], code: FACTOR_CODES[strongKey], score: u.factors[strongKey] } : null,
      recommendation: rec
    };
  });
}

// Dataset ter-enrich
const ENRICHED_UMKM = enrichUMKMData(MOCK_UMKM_DATA);

// Utility: filter by sector
function filterBySector(data, sector) {
  if (!sector || sector === 'semua') return data;
  return data.filter(u => u.sector === sector);
}

// Utility: search
function searchUMKM(data, query) {
  if (!query) return data;
  const q = query.toLowerCase();
  return data.filter(u =>
    u.name.toLowerCase().includes(q) ||
    u.location.toLowerCase().includes(q) ||
    u.sector.toLowerCase().includes(q) ||
    u.id.toLowerCase().includes(q)
  );
}

// Utility: sort
function sortUMKM(data, field, dir = 'desc') {
  return [...data].sort((a, b) => {
    let av = a[field], bv = b[field];
    if (typeof av === 'string') av = av.toLowerCase();
    if (typeof bv === 'string') bv = bv.toLowerCase();
    if (av < bv) return dir === 'asc' ? -1 : 1;
    if (av > bv) return dir === 'asc' ? 1 : -1;
    return 0;
  });
}

// Pagination
function paginate(data, page, pageSize) {
  const start = (page - 1) * pageSize;
  return data.slice(start, start + pageSize);
}

// Stats agregat
function computeDashboardStats(data) {
  const validated = data.filter(u => u.status === 'validated');
  const total = validated.length;
  const avgScore = total ? validated.reduce((s, u) => s + u.avgScore, 0) / total : 0;
  const excellent = validated.filter(u => u.avgScore >= 4.0).length;
  const needAttention = validated.filter(u => u.avgScore < 3.0).length;

  // Sector distribution
  const sectorCounts = {};
  validated.forEach(u => { sectorCounts[u.sector] = (sectorCounts[u.sector] || 0) + 1; });

  // Critical sector (lowest avg)
  const sectorAvgs = {};
  validated.forEach(u => {
    if (!sectorAvgs[u.sector]) sectorAvgs[u.sector] = [];
    sectorAvgs[u.sector].push(u.avgScore);
  });
  let criticalSector = '-', lowestAvg = 5;
  for (const [sect, scores] of Object.entries(sectorAvgs)) {
    const avg = scores.reduce((a, b) => a + b, 0) / scores.length;
    if (avg < lowestAvg) { lowestAvg = avg; criticalSector = sect; }
  }

  return {
    total,
    avgScore: Math.round(avgScore * 100) / 100,
    excellent,
    needAttention,
    sectorCounts,
    criticalSector,
    criticalSectorAvg: Math.round(lowestAvg * 100) / 100
  };
}

// Factor averages across all UMKM
function computeFactorAverages(data) {
  const validated = data.filter(u => u.status === 'validated');
  const avgs = {};
  for (const k of FACTOR_KEYS) {
    const vals = validated.map(u => u.factors[k]).filter(v => v !== undefined && v !== null);
    avgs[k] = vals.length ? Math.round((vals.reduce((a, b) => a + b, 0) / vals.length) * 100) / 100 : 0;
  }
  return avgs;
}

// Category counts
function computeCategoryCounts(data) {
  const validated = data.filter(u => u.status === 'validated');
  const counts = {
    'Sangat Sehat': 0,
    'Sehat': 0,
    'Cukup Sehat': 0,
    'Kurang Sehat': 0
  };
  validated.forEach(u => {
    const cat = u.category.label.split(' ')[0]; // "Sangat Sehat", "Sehat", etc.
    if (cat === 'Sangat') counts['Sangat Sehat']++;
    else if (cat === 'Sehat' && !u.category.label.includes('Cukup') && !u.category.label.includes('Kurang')) counts['Sehat']++;
    else if (cat === 'Cukup') counts['Cukup Sehat']++;
    else if (cat === 'Kurang') counts['Kurang Sehat']++;
  });
  return counts;
}

// Percentile rank untuk user UMKM
function getPercentileRank(userAvg, allData) {
  const validated = allData.filter(u => u.status === 'validated');
  const scores = validated.map(u => u.avgScore).sort((a, b) => a - b);
  const below = scores.filter(s => s < userAvg).length;
  return Math.round((below / scores.length) * 100);
}

// Rank dalam sektor
function getSectorRank(userUMKM, allData) {
  const sectorData = allData.filter(u => u.sector === userUMKM.sector && u.status === 'validated');
  const sorted = sectorData.sort((a, b) => b.avgScore - a.avgScore);
  const idx = sorted.findIndex(u => u.id === userUMKM.id);
  return idx >= 0 ? idx + 1 : null;
}

// Best in sector
function getSectorBest(userUMKM, allData) {
  const sectorData = allData.filter(u => u.sector === userUMKM.sector && u.status === 'validated');
  if (!sectorData.length) return null;
  return sectorData.reduce((best, u) => u.avgScore > best.avgScore ? u : best, sectorData[0]);
}

// Export for modules
window.DashboardData = {
  FACTOR_KEYS,
  FACTOR_LABELS,
  FACTOR_CODES,
  FACTOR_COLORS,
  SECTORS,
  LOCATIONS,
  FACTOR_RECOMMENDATIONS,
  MOCK_UMKM_DATA,
  ENRICHED_UMKM,
  getHealthCategory,
  calcAvgScore,
  calcTotalScore,
  getWeakestFactor,
  getStrongestFactor,
  generateRecommendation,
  filterBySector,
  searchUMKM,
  sortUMKM,
  paginate,
  computeDashboardStats,
  computeFactorAverages,
  computeCategoryCounts,
  getPercentileRank,
  getSectorRank,
  getSectorBest,
  enrichUMKMData
};