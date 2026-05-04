-- =====================================================
-- Smart Stock & Storage Monitoring System
-- Schéma Supabase (PostgreSQL)
-- =====================================================

-- Table : produits
CREATE TABLE produits (
  id           UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  nom          TEXT NOT NULL,
  reference    TEXT UNIQUE,
  stock        INTEGER NOT NULL DEFAULT 0,
  seuil        INTEGER NOT NULL DEFAULT 10,  -- seuil critique
  ventes_jour  NUMERIC(10,2) DEFAULT 0,       -- consommation moyenne/jour
  unite        TEXT DEFAULT 'unité',
  categorie    TEXT,
  created_at   TIMESTAMPTZ DEFAULT now(),
  updated_at   TIMESTAMPTZ DEFAULT now()
);

-- Table : commandes
CREATE TABLE commandes (
  id           UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  produit_id   UUID REFERENCES produits(id),
  quantite     INTEGER NOT NULL,
  fournisseur  TEXT,
  statut       TEXT DEFAULT 'en_attente',  -- en_attente | validee | annulee | livree
  niveau_risque TEXT,                       -- faible | moyen | critique (analyse IA)
  recommandation TEXT,                      -- texte de l'IA
  created_at   TIMESTAMPTZ DEFAULT now(),
  updated_at   TIMESTAMPTZ DEFAULT now()
);

-- Table : mesures_iot
CREATE TABLE mesures_iot (
  id           UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  temperature  NUMERIC(5,2),
  humidite     NUMERIC(5,2),
  pression     NUMERIC(7,2),
  alerte       BOOLEAN DEFAULT false,
  status       TEXT DEFAULT 'normal',  -- normal | alerte
  created_at   TIMESTAMPTZ DEFAULT now()
);

-- Table : alertes
CREATE TABLE alertes (
  id           UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  type         TEXT NOT NULL,    -- stock | iot_temperature | iot_humidite
  niveau       TEXT NOT NULL,    -- info | warning | critical
  message      TEXT,
  mesure_id    UUID REFERENCES mesures_iot(id),
  produit_id   UUID REFERENCES produits(id),
  traitee      BOOLEAN DEFAULT false,
  created_at   TIMESTAMPTZ DEFAULT now()
);

-- ── Index pour les performances ────────────────────────────────────────
CREATE INDEX idx_mesures_iot_created_at ON mesures_iot(created_at DESC);
CREATE INDEX idx_alertes_traitee        ON alertes(traitee);
CREATE INDEX idx_commandes_statut       ON commandes(statut);

-- ── Données de test ────────────────────────────────────────────────────
INSERT INTO produits (nom, reference, stock, seuil, ventes_jour, categorie) VALUES
  ('Batterie Li-Ion 12V',    'BAT-12V-001',  45,  20, 3.5,  'Électronique'),
  ('Solvant nettoyant',      'SOL-NET-002',   8,  15, 1.2,  'Chimique'),
  ('Peinture carrosserie',   'PEI-CAR-003',  12,  10, 0.8,  'Peinture'),
  ('Composant PCB ESP32',    'PCB-ESP-004',  100, 50, 8.0,  'Électronique'),
  ('Câble alimentation 5V',  'CAB-5V-005',   30,  25, 2.1,  'Câblage');

-- ── Row Level Security (RLS) ───────────────────────────────────────────
ALTER TABLE produits     ENABLE ROW LEVEL SECURITY;
ALTER TABLE commandes    ENABLE ROW LEVEL SECURITY;
ALTER TABLE mesures_iot  ENABLE ROW LEVEL SECURITY;
ALTER TABLE alertes      ENABLE ROW LEVEL SECURITY;

-- Politique lecture publique (à restreindre en production)
CREATE POLICY "Lecture publique produits"     ON produits    FOR SELECT USING (true);
CREATE POLICY "Lecture publique commandes"    ON commandes   FOR SELECT USING (true);
CREATE POLICY "Lecture publique mesures_iot"  ON mesures_iot FOR SELECT USING (true);
CREATE POLICY "Lecture publique alertes"      ON alertes     FOR SELECT USING (true);
CREATE POLICY "Insertion mesures_iot"         ON mesures_iot FOR INSERT WITH CHECK (true);
CREATE POLICY "Insertion alertes"             ON alertes     FOR INSERT WITH CHECK (true);
CREATE POLICY "Insertion commandes"           ON commandes   FOR INSERT WITH CHECK (true);
CREATE POLICY "Update commandes"              ON commandes   FOR UPDATE USING (true);
CREATE POLICY "Update alertes"                ON alertes     FOR UPDATE USING (true);
