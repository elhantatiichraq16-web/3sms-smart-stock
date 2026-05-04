// ── Config Supabase (remplace par tes vraies valeurs) ──────────────────
const SUPABASE_URL      = 'https://gaohrhmvmggnqvjzfble.supabase.co';
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Imdhb2hyaG12bWdnbnF2anpmYmxlIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzYwNzkzNDAsImV4cCI6MjA5MTY1NTM0MH0.rrHlrhJidRewNroPMKJWp2JOlT_nrum2n6-g_3cGKDw';

const { createClient } = supabase;
const db = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

// ── Démo data (utilisé si Supabase pas encore configuré) ───────────────
const DEMO_MODE = SUPABASE_URL.includes('XXXX');

const DEMO_STOCK = [
  { nom: 'Batterie Li-Ion 12V',   stock: 45, seuil: 20, ventes_jour: 3.5 },
  { nom: 'Solvant nettoyant',     stock:  8, seuil: 15, ventes_jour: 1.2 },
  { nom: 'Peinture carrosserie',  stock: 12, seuil: 10, ventes_jour: 0.8 },
  { nom: 'Composant PCB ESP32',   stock: 100,seuil: 50, ventes_jour: 8.0 },
  { nom: 'Câble alimentation 5V', stock: 30, seuil: 25, ventes_jour: 2.1 },
];

const DEMO_MESURES = Array.from({ length: 20 }, (_, i) => ({
  temperature: +(20 + Math.sin(i * 0.5) * 4).toFixed(1),
  humidite:    +(45 + Math.cos(i * 0.4) * 12).toFixed(1),
  created_at:  new Date(Date.now() - (19 - i) * 30000).toISOString(),
}));

const DEMO_ALERTES = [
  { type: 'iot_temperature', niveau: 'critical', message: 'Température hors seuil : 27.3°C (max 25°C)', created_at: new Date().toISOString() },
  { type: 'stock',           niveau: 'warning',  message: 'Stock critique : Solvant nettoyant (8 unités restantes, 6 jours)', created_at: new Date(Date.now()-120000).toISOString() },
];

// ── Init ───────────────────────────────────────────────────────────────
let iotChart = null;

async function init() {
  await Promise.all([loadStock(), loadIoT(), loadAlertes()]);
  setInterval(() => Promise.all([loadStock(), loadIoT(), loadAlertes()]), 15000);
}

// ── Stock ──────────────────────────────────────────────────────────────
async function loadStock() {
  let produits = DEMO_STOCK;

  if (!DEMO_MODE) {
    const { data } = await db.from('produits').select('*').order('nom');
    if (data) produits = data;
  }

  const alertes = produits.filter(p => p.stock <= p.seuil).length;
  document.getElementById('kpi-alertes-stock').textContent = alertes;

  const tbody = document.getElementById('tbody-stock');
  tbody.innerHTML = produits.map(p => {
    const jours = p.ventes_jour > 0 ? Math.floor(p.stock / p.ventes_jour) : '∞';
    const ratio  = p.stock / p.seuil;
    const tag = ratio <= 1
      ? '<span class="tag tag-critical">Critique</span>'
      : ratio <= 1.5
      ? '<span class="tag tag-warning">Attention</span>'
      : '<span class="tag tag-ok">OK</span>';
    return `<tr>
      <td>${p.nom}</td>
      <td><strong>${p.stock}</strong></td>
      <td>${p.seuil}</td>
      <td>${jours}j</td>
      <td>${tag}</td>
    </tr>`;
  }).join('');
}

// ── IoT ───────────────────────────────────────────────────────────────
async function loadIoT() {
  let mesures = DEMO_MESURES;

  if (!DEMO_MODE) {
    const { data } = await db
      .from('mesures_iot')
      .select('temperature, humidite, created_at')
      .order('created_at', { ascending: false })
      .limit(20);
    if (data) mesures = data.reverse();
  }

  const last = mesures[mesures.length - 1];
  if (last) {
    document.getElementById('kpi-temp').textContent = last.temperature + '°C';
    document.getElementById('kpi-hum').textContent  = (last.humidite ?? last.humidity) + '%';

    const tempOk = last.temperature >= 15 && last.temperature <= 25;
    const humOk  = (last.humidite ?? last.humidity) >= 30 && (last.humidite ?? last.humidity) <= 60;
    const badge  = document.getElementById('status-badge');
    if (tempOk && humOk) {
      badge.className = 'badge badge-ok';
      badge.textContent = '● Système OK';
    } else {
      badge.className = 'badge badge-alert';
      badge.textContent = '● ALERTE ACTIVE';
    }
  }

  const labels = mesures.map((_, i) => `T-${mesures.length - 1 - i}min`);
  const temps  = mesures.map(m => m.temperature);
  const hums   = mesures.map(m => m.humidite ?? m.humidity);

  if (iotChart) {
    iotChart.data.labels           = labels;
    iotChart.data.datasets[0].data = temps;
    iotChart.data.datasets[1].data = hums;
    iotChart.update();
    return;
  }

  const ctx = document.getElementById('chart-iot').getContext('2d');
  iotChart = new Chart(ctx, {
    type: 'line',
    data: {
      labels,
      datasets: [
        { label: 'Température (°C)', data: temps, borderColor: '#f87171', backgroundColor: 'rgba(248,113,113,0.1)', tension: 0.4, fill: true },
        { label: 'Humidité (%)',     data: hums,  borderColor: '#38bdf8', backgroundColor: 'rgba(56,189,248,0.1)',  tension: 0.4, fill: true },
      ]
    },
    options: {
      responsive: true,
      plugins: { legend: { labels: { color: '#94a3b8' } } },
      scales: {
        x: { ticks: { color: '#64748b' }, grid: { color: '#1e293b' } },
        y: { ticks: { color: '#64748b' }, grid: { color: '#334155' } }
      }
    }
  });
}

// ── Alertes ───────────────────────────────────────────────────────────
async function loadAlertes() {
  let alertes = DEMO_ALERTES;

  if (!DEMO_MODE) {
    const { data } = await db
      .from('alertes')
      .select('*')
      .eq('traitee', false)
      .order('created_at', { ascending: false });
    if (data) alertes = data;
  }

  const icons = { critical: '🚨', warning: '⚠️', info: 'ℹ️' };
  const el = document.getElementById('alertes-list');

  if (!alertes.length) {
    el.innerHTML = '<p class="no-alertes">✅ Aucune alerte active</p>';
    return;
  }

  el.innerHTML = alertes.map(a => `
    <div class="alerte-item alerte-${a.niveau}">
      <span class="alerte-icon">${icons[a.niveau] || '⚠️'}</span>
      <div>
        <div class="alerte-msg">${a.message}</div>
        <div class="alerte-time">${new Date(a.created_at).toLocaleString('fr-FR')}</div>
      </div>
    </div>
  `).join('');
}

init();
