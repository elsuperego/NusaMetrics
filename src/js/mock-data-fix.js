  function loadMockData() {
    if (mockDataLoaded) return;
    
    // Pakai data dari DashboardData (sudah di-enrich)
    const data = DashboardData.ENRICHED_UMKM.map(u => ({
      ...u,
      id: u.id,
      nama: u.name,
      lokasi: u.location,
      sektor: u.sector,
      skor: Math.round(u.avgScore * 20),
      scoreOn5: u.avgScore,
      composite: Math.round(u.avgScore * 20),
      category: u.category,
      faktor: u.weakFactor ? `Terendah: ${u.weakFactor.label} (${formatNumber(u.weakFactor.score)}/5)` : '-',
      rek: u.recommendation ? `${u.recommendation.factorLabel} — ${u.recommendation.action}` : '-',
      submitted_at: u.lastEvaluation
    }));
    AppState.umkmData = data;
    AppState.filteredData = [...data];
    AppState.listStatus = 'ready';
    AppState.currentPage = 1;

    // Proteksi: Hanya set mock user jika belum ada data dari backend (mySummary)
    if (!AppState.mySummary || !AppState.mySummary.umkm) {
        currentUserUMKM = data.find(u => u.sector === 'Makanan & Minuman') || data[0];
        AppState.currentUser = {
            umkm_name: currentUserUMKM.name,
            lokasi: currentUserUMKM.location,
            sektor: currentUserUMKM.sector,
            omzet: currentUserUMKM.omzet,
            role: 'owner'
        };

        // Mock mySummary untuk fallback
        const factors = currentUserUMKM.factors;
        AppState.mySummary = {
            umkm: {
                umkm_name: currentUserUMKM.name,
                lokasi: currentUserUMKM.location,
                sektor: currentUserUMKM.sector
            },
            latest: {
                score_on_5: currentUserUMKM.avgScore,
                health_category: currentUserUMKM.category.label,
                submitted_at: new Date().toISOString()
            },
            aggregate: {
                avg_ins: factors.ins,
                avg_ldi: factors.ldi,
                avg_weq: factors.weq,
                avg_ov: factors.ov,
                avg_ops: factors.ops,
                avg_ect: factors.ect,
                avg_score: currentUserUMKM.avgScore
            },
            counts: { total: 1 },
            members: [AppState.currentUser]
        };
        AppState.mySummaryStatus = 'ready';
        AppState.mySummaryError = null;
    }

    // Dashboard stats dari mock data
    const stats = DashboardData.computeDashboardStats(data);
    AppState.dashboardStats = {
      total_umkm: stats.total,
      total_valid: stats.total,
      sehat_count: stats.excellent + stats.needAttention,
      avg_score_pct: Math.round(stats.avgScore * 20),
      best_score: Math.max(...data.map(d => d.avgScore * 20)),
      worst_score: Math.min(...data.map(d => d.avgScore * 20))
    };
    AppState.factorAverages = DashboardData.computeFactorAverages(data);
    AppState.categoryCounts = Object.entries(DashboardData.computeCategoryCounts(data)).map(([health_category, count]) => ({ health_category, count }));
    AppState.statsStatus = 'ready';

    // Rebuild category menus dari mock data
    rebuildCategoryMenus();
    mockDataLoaded = true;
  }