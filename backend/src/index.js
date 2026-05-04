/*
 * Smart Stock & Storage Monitoring System
 * Backend API REST — Node.js / Express
 * Base de données : Supabase (PostgreSQL)
 */

const express    = require('express');
const cors       = require('cors');
const { createClient } = require('@supabase/supabase-js');
require('dotenv').config();

const app  = express();
const PORT = process.env.PORT || 3000;

// ── Supabase ──────────────────────────────────────────────────────────
const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_ANON_KEY
);

app.use(cors());
app.use(express.json());

// ═══════════════════════════════════════════════════════════════════════
// ROUTES — STOCK
// ═══════════════════════════════════════════════════════════════════════

// GET /api/stock — liste tous les produits
app.get('/api/stock', async (req, res) => {
  const { data, error } = await supabase
    .from('produits')
    .select('*')
    .order('nom');
  if (error) return res.status(500).json({ error: error.message });
  res.json(data);
});

// GET /api/stock/alertes — produits sous seuil critique
app.get('/api/stock/alertes', async (req, res) => {
  const { data, error } = await supabase
    .from('produits')
    .select('*')
    .filter('stock', 'lte', supabase.rpc('get_seuil'));
  if (error) return res.status(500).json({ error: error.message });
  res.json(data);
});

// POST /api/stock/commande — créer une commande fournisseur
app.post('/api/stock/commande', async (req, res) => {
  const { produit_id, quantite, fournisseur } = req.body;
  const { data, error } = await supabase
    .from('commandes')
    .insert([{ produit_id, quantite, fournisseur, statut: 'en_attente' }])
    .select()
    .single();
  if (error) return res.status(500).json({ error: error.message });
  res.status(201).json(data);
});

// PATCH /api/stock/commande/:id — valider ou annuler une commande
app.patch('/api/stock/commande/:id', async (req, res) => {
  const { statut } = req.body;  // 'validee' | 'annulee'
  const { data, error } = await supabase
    .from('commandes')
    .update({ statut })
    .eq('id', req.params.id)
    .select()
    .single();
  if (error) return res.status(500).json({ error: error.message });
  res.json(data);
});

// ═══════════════════════════════════════════════════════════════════════
// ROUTES — IoT
// ═══════════════════════════════════════════════════════════════════════

// POST /api/iot/mesure — reçoit les données ESP32
app.post('/api/iot/mesure', async (req, res) => {
  const { temperature, humidity, pressure, alert } = req.body;

  const { data, error } = await supabase
    .from('mesures_iot')
    .insert([{
      temperature,
      humidite: humidity,
      pression: pressure,
      alerte: alert,
      status: alert ? 'alerte' : 'normal'
    }])
    .select()
    .single();

  if (error) return res.status(500).json({ error: error.message });
  res.status(201).json(data);
});

// GET /api/iot/mesures — historique des mesures
app.get('/api/iot/mesures', async (req, res) => {
  const limit = parseInt(req.query.limit) || 100;
  const { data, error } = await supabase
    .from('mesures_iot')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(limit);
  if (error) return res.status(500).json({ error: error.message });
  res.json(data);
});

// GET /api/iot/alertes — alertes non traitées
app.get('/api/iot/alertes', async (req, res) => {
  const { data, error } = await supabase
    .from('alertes')
    .select('*')
    .eq('traitee', false)
    .order('created_at', { ascending: false });
  if (error) return res.status(500).json({ error: error.message });
  res.json(data);
});

// PATCH /api/iot/alerte/:id/acquitter — acquitter une alerte
app.patch('/api/iot/alerte/:id/acquitter', async (req, res) => {
  const { data, error } = await supabase
    .from('alertes')
    .update({ traitee: true })
    .eq('id', req.params.id)
    .select()
    .single();
  if (error) return res.status(500).json({ error: error.message });
  res.json(data);
});

// ═══════════════════════════════════════════════════════════════════════
app.listen(PORT, () => {
  console.log(`[API] Serveur démarré sur http://localhost:${PORT}`);
});
