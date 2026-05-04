/*
 * Script de création des 2 workflows Fusion AI
 * Smart Stock & Storage Monitoring System
 * Run: node create_graphs.js
 */
const https = require('https');

const EMAIL    = 'elhantatiichraq16@gmail.com';
const PASSWORD = 'Ichraq@2001';

function req(method, path, body, cookie) {
  return new Promise((resolve, reject) => {
    const bodyStr = body ? JSON.stringify(body) : null;
    const headers = { 'Content-Type': 'application/json', Cookie: cookie || '' };
    if (bodyStr) headers['Content-Length'] = Buffer.byteLength(bodyStr);
    const r = https.request(
      { hostname: 'fusion-ai-api.medifus.dev', port: 443, path, method, headers },
      res => {
        let d = '';
        res.on('data', c => d += c);
        res.on('end', () => {
          const setCookie = res.headers['set-cookie'];
          resolve({ status: res.statusCode, body: d, cookie: setCookie });
        });
      }
    );
    r.on('error', reject);
    if (bodyStr) r.write(bodyStr);
    r.end();
  });
}

// ── Noeud helpers ──────────────────────────────────────────────────────
function makeNode(id, type, label, name, x, y, params = {}, extra = {}) {
  return {
    id, type,
    position: { x, y },
    width: 64, height: 64,
    data: {
      name, label,
      description: extra.description || '',
      showRunningStatus: true,
      _morphing: false,
      inputs:  { input: { label: 'Input' } },
      outputs: {
        success: { label: 'Success', isConnectable: null },
        error:   { label: 'Error',   isConnectable: null }
      },
      parameters: params,
      defaultOutput: null,
      ...extra
    },
    inputs: null, outputs: null
  };
}

function makeTrigger(id, label, name, x, y, params = {}) {
  return {
    id, type: 'trigger',
    position: { x, y },
    width: 64, height: 64,
    data: {
      name, label,
      description: '',
      showRunningStatus: true,
      _morphing: false,
      inputs: {},
      outputs: { success: { label: 'Success', isConnectable: null } },
      parameters: params,
      defaultOutput: null
    },
    inputs: null, outputs: null
  };
}

function makeIfElse(id, x, y, condition) {
  return {
    id, type: 'utility',
    position: { x, y },
    width: 64, height: 64,
    data: {
      name: 'if-else', label: 'If-Else',
      description: 'Conditional branching',
      showRunningStatus: true,
      _morphing: false,
      inputs:  { input: { label: 'Input' } },
      outputs: {
        true:  { label: 'True',  isConnectable: null },
        false: { label: 'False', isConnectable: null }
      },
      parameters: { condition },
      defaultOutput: null
    },
    inputs: null, outputs: null
  };
}

function makeLog(id, x, y, label = 'Log') {
  return {
    id, type: 'display',
    position: { x, y },
    width: 64, height: 64,
    data: {
      name: 'log', label,
      description: 'Display log output',
      showRunningStatus: false,
      _morphing: false,
      inputs:  { input: { label: 'Input' } },
      outputs: {},
      parameters: {},
      defaultOutput: null
    },
    inputs: null, outputs: null
  };
}

function conn(id, source, target, srcHandle = 'success', tgtHandle = 'input') {
  return { type: 'custom', id, source, target, sourceHandle: srcHandle, targetHandle: tgtHandle, data: {} };
}

// ══════════════════════════════════════════════════════════════════════
// GRAPH 1 — Smart Stock & Replenishment
// ══════════════════════════════════════════════════════════════════════
const STOCK_GRAPH = {
  name: 'Smart Stock — Replenishment (Supply Chain IA)',
  variables: {
    SUPABASE_URL:      'https://XXXX.supabase.co',
    BACKEND_URL:       'http://localhost:3000',
    SEUIL_JOURS_ALERTE: '7'
  },
  secrets: {
    SUPABASE_KEY: '',
    OPENAI_KEY:   ''
  },
  nodes: [
    // 1. Webhook trigger (reçoit les données stock)
    makeTrigger('stock-trigger', 'Webhook — Données Stock', 'webhook', 80, 200, {
      method: 'POST',
      path: '/webhook/stock-check'
    }),

    // 2. Function — Calcul consommation + détection seuil
    makeNode('stock-calc', 'action', 'Calcul Stock & Seuil', 'function', 240, 200, {
      code: `// Calcul des jours restants et détection de seuil critique
const produits = input.body?.produits || input.produits || [];

const alertes = produits.map(p => {
  const joursRestants = p.ventes_jour > 0
    ? Math.floor(p.stock / p.ventes_jour)
    : 999;
  const sousSeuilCritique = p.stock <= p.seuil;
  const seuilJours = parseInt(variables.SEUIL_JOURS_ALERTE || '7');
  const joursAlerte = joursRestants <= seuilJours;

  return {
    ...p,
    joursRestants,
    sousSeuilCritique,
    joursAlerte,
    enAlerte: sousSeuilCritique || joursAlerte
  };
}).filter(p => p.enAlerte);

return { alertes, total: alertes.length, timestamp: new Date().toISOString() };`
    }),

    // 3. If-Else — Y a-t-il des produits en alerte ?
    makeIfElse('stock-ifelse', 400, 200, 'input.total > 0'),

    // 4. OpenAI LLM — Analyse IA + recommandation
    makeNode('stock-llm', 'agent-llm', 'Analyse IA — Risque Stock', 'openai-llm', 570, 130, {
      model: 'gpt-4o-mini',
      temperature: 0.3,
      systemPrompt: `Tu es un expert en gestion de stock pour le secteur automobile.
Analyse les produits en alerte et fournis pour chacun :
- niveau_risque: "faible" | "moyen" | "critique"
- quantite_recommandee: nombre entier
- justification: explication courte

Réponds UNIQUEMENT en JSON valide: { "analyses": [ { "id": "...", "nom": "...", "niveau_risque": "...", "quantite_recommandee": 0, "justification": "..." } ] }`,
      userPrompt: `Produits en alerte stock:
{{JSON.stringify(input.alertes, null, 2)}}`,
      outputFormat: 'json'
    }),

    // 5. Function — Insérer commandes dans Supabase
    makeNode('stock-supabase', 'action', 'Créer Commandes — Supabase', 'function', 750, 130, {
      code: `// Insertion des commandes dans Supabase
const analyses = input.analyses || [];
const results  = [];

for (const analyse of analyses) {
  const res = await fetch(\`\${variables.SUPABASE_URL}/rest/v1/commandes\`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'apikey': secrets.SUPABASE_KEY,
      'Authorization': \`Bearer \${secrets.SUPABASE_KEY}\`,
      'Prefer': 'return=representation'
    },
    body: JSON.stringify({
      produit_id:        analyse.id,
      quantite:          analyse.quantite_recommandee,
      statut:            'en_attente',
      niveau_risque:     analyse.niveau_risque,
      recommandation:    analyse.justification
    })
  });
  const data = await res.json();
  results.push(data);
}

return { commandes_creees: results.length, commandes: results };`
    }),

    // 6. Slack — Notification alerte stock
    makeNode('stock-slack', 'action', 'Notification Slack — Stock', 'slack', 750, 280, {
      channel: '#alertes',
      message: `⚠️ *Alerte Stock — Smart Stock System*

*{{input.total}} produit(s) en rupture critique*

{{input.alertes.map(p => \`• *\${p.nom}* : \${p.stock} unités restantes (\${p.joursRestants} jours)\`).join('\\n')}}

🤖 Analyse IA en cours...`,
      token: ''
    }),

    // 7. Log résultat
    makeLog('stock-log-ok',  950, 130, 'Log — Commandes créées'),
    makeLog('stock-log-nok', 570, 330, 'Log — Stock OK'),
  ],
  connections: [
    conn('c-s1',  'stock-trigger',  'stock-calc'),
    conn('c-s2',  'stock-calc',     'stock-ifelse'),
    conn('c-s3a', 'stock-ifelse',   'stock-llm',      'true',  'input'),
    conn('c-s3b', 'stock-ifelse',   'stock-log-nok',  'false', 'input'),
    conn('c-s4',  'stock-llm',      'stock-supabase'),
    conn('c-s5',  'stock-calc',     'stock-slack',    'success', 'input'),
    conn('c-s6',  'stock-supabase', 'stock-log-ok'),
  ]
};

// ══════════════════════════════════════════════════════════════════════
// GRAPH 2 — Smart IoT Storage Monitoring
// ══════════════════════════════════════════════════════════════════════
const IOT_GRAPH = {
  name: 'Smart IoT — Storage Monitoring ESP32',
  variables: {
    SUPABASE_URL: 'https://XXXX.supabase.co',
    TEMP_MIN: '15', TEMP_MAX: '25',
    HUM_MIN:  '30', HUM_MAX:  '60'
  },
  secrets: {
    SUPABASE_KEY: '',
    OPENAI_KEY:   ''
  },
  nodes: [
    // 1. Webhook — reçoit les données ESP32
    makeTrigger('iot-trigger', 'Webhook — Données ESP32', 'webhook', 80, 220, {
      method: 'POST',
      path: '/webhook/iot-sensor'
    }),

    // 2. Function — Parser + vérifier seuils
    makeNode('iot-parse', 'action', 'Parser & Vérifier Seuils', 'function', 240, 220, {
      code: `// Lecture et validation des données capteurs ESP32
const body = input.body || input;

const temperature = parseFloat(body.temperature);
const humidite    = parseFloat(body.humidity || body.humidite);
const pression    = parseFloat(body.pressure || body.pression);

const TEMP_MIN = parseFloat(variables.TEMP_MIN);
const TEMP_MAX = parseFloat(variables.TEMP_MAX);
const HUM_MIN  = parseFloat(variables.HUM_MIN);
const HUM_MAX  = parseFloat(variables.HUM_MAX);

const tempOk = temperature >= TEMP_MIN && temperature <= TEMP_MAX;
const humOk  = humidite >= HUM_MIN && humidite <= HUM_MAX;
const ok     = tempOk && humOk;

const problemes = [];
if (!tempOk) problemes.push(\`Température \${temperature}°C hors seuil [\${TEMP_MIN}-\${TEMP_MAX}°C]\`);
if (!humOk)  problemes.push(\`Humidité \${humidite}% hors seuil [\${HUM_MIN}-\${HUM_MAX}%]\`);

return { temperature, humidite, pression, ok, problemes, timestamp: new Date().toISOString() };`
    }),

    // 3. If-Else — Conditions hors seuil ?
    makeIfElse('iot-ifelse', 410, 220, '!input.ok'),

    // 4. Function — Stocker mesure dans Supabase (toujours)
    makeNode('iot-store', 'action', 'Stocker Mesure — Supabase', 'function', 240, 370, {
      code: `// Insertion de la mesure dans Supabase
const res = await fetch(\`\${variables.SUPABASE_URL}/rest/v1/mesures_iot\`, {
  method: 'POST',
  headers: {
    'Content-Type': 'application/json',
    'apikey': secrets.SUPABASE_KEY,
    'Authorization': \`Bearer \${secrets.SUPABASE_KEY}\`,
    'Prefer': 'return=representation'
  },
  body: JSON.stringify({
    temperature: input.temperature,
    humidite:    input.humidite,
    pression:    input.pression,
    alerte:      !input.ok,
    status:      input.ok ? 'normal' : 'alerte'
  })
});
const data = await res.json();
return { ...input, mesure_id: data[0]?.id };`
    }),

    // 5. OpenAI LLM — Diagnostic conditions (si alerte)
    makeNode('iot-llm', 'agent-llm', 'Diagnostic IA — Conditions', 'openai-llm', 590, 130, {
      model: 'gpt-4o-mini',
      temperature: 0.2,
      systemPrompt: `Tu es un expert en gestion d'entrepôt de pièces automobiles.
Analyse les conditions de stockage et donne :
- urgence: "faible" | "moyen" | "critique"
- diagnostic: description du problème
- action_immediate: action à faire maintenant
- risques: risques pour les matières sensibles

Réponds UNIQUEMENT en JSON: { "urgence": "...", "diagnostic": "...", "action_immediate": "...", "risques": "..." }`,
      userPrompt: `Relevé capteurs:
- Température: {{input.temperature}}°C (seuil: {{variables.TEMP_MIN}}-{{variables.TEMP_MAX}}°C)
- Humidité: {{input.humidite}}% (seuil: {{variables.HUM_MIN}}-{{variables.HUM_MAX}}%)
- Pression: {{input.pression}} hPa
- Problèmes: {{input.problemes.join(', ')}}`,
      outputFormat: 'json'
    }),

    // 6. Function — Créer alerte Supabase
    makeNode('iot-alerte-db', 'action', 'Créer Alerte — Supabase', 'function', 780, 130, {
      code: `// Insertion de l'alerte dans Supabase
const res = await fetch(\`\${variables.SUPABASE_URL}/rest/v1/alertes\`, {
  method: 'POST',
  headers: {
    'Content-Type': 'application/json',
    'apikey': secrets.SUPABASE_KEY,
    'Authorization': \`Bearer \${secrets.SUPABASE_KEY}\`,
    'Prefer': 'return=representation'
  },
  body: JSON.stringify({
    type:    'iot_conditions',
    niveau:  input.urgence || 'warning',
    message: \`\${input.diagnostic} — Action: \${input.action_immediate}\`,
    traitee: false
  })
});
const data = await res.json();
return { ...input, alerte_id: data[0]?.id };`
    }),

    // 7. Slack — Notification responsable
    makeNode('iot-slack', 'action', 'Notification Slack — IoT', 'slack', 980, 130, {
      channel: '#alertes',
      message: `🚨 *ALERTE ENTREPÔT — Smart IoT Monitor*

🌡️ Température : *{{input.temperature}}°C*
💧 Humidité : *{{input.humidite}}%*
📊 Pression : {{input.pression}} hPa

⚠️ *Problèmes détectés :*
{{input.problemes.join('\\n')}}

🤖 *Diagnostic IA :* {{input.diagnostic}}
⚡ *Action immédiate :* {{input.action_immediate}}
🔴 *Urgence :* {{input.urgence?.toUpperCase()}}`,
      token: ''
    }),

    // 8. Logs
    makeLog('iot-log-alerte', 1180, 130, 'Log — Alerte IoT envoyée'),
    makeLog('iot-log-ok',     590,  340, 'Log — Conditions normales'),
  ],
  connections: [
    conn('c-i1',  'iot-trigger', 'iot-parse'),
    conn('c-i2',  'iot-parse',   'iot-store'),
    conn('c-i3',  'iot-parse',   'iot-ifelse'),
    conn('c-i4a', 'iot-ifelse',  'iot-llm',       'true',  'input'),
    conn('c-i4b', 'iot-ifelse',  'iot-log-ok',    'false', 'input'),
    conn('c-i5',  'iot-llm',     'iot-alerte-db'),
    conn('c-i6',  'iot-alerte-db','iot-slack'),
    conn('c-i7',  'iot-slack',   'iot-log-alerte'),
  ]
};

// ══════════════════════════════════════════════════════════════════════
// MAIN — Login + Créer les 2 graphs
// ══════════════════════════════════════════════════════════════════════
async function main() {
  console.log('🔐 Login Fusion AI...');
  const loginRes = await req('POST', '/api/auth/signin', { email: EMAIL, password: PASSWORD }, '');
  if (loginRes.status !== 200) { console.error('❌ Login échoué:', loginRes.body); process.exit(1); }

  const cookieHeader = loginRes.cookie?.map(c => c.split(';')[0]).join('; ') || '';
  console.log('✅ Connecté !');

  for (const [name, graph] of [['STOCK', STOCK_GRAPH], ['IOT', IOT_GRAPH]]) {
    console.log(`\n📤 Création graph ${name}...`);
    const res = await req('POST', '/api/graphs', graph, cookieHeader);
    if (res.status === 200 || res.status === 201) {
      const data = JSON.parse(res.body);
      const id = data.id || data._id;
      console.log(`✅ Graph ${name} créé — ID: ${id}`);
      console.log(`   🔗 https://fusion-ai.medifus.dev/automation/${id}`);
      // Sauvegarder l'ID
      require('fs').appendFileSync('graph_ids.txt', `${name}: ${id}\n`);
    } else {
      console.error(`❌ Erreur création ${name} (${res.status}):`, res.body.substring(0, 300));
    }
  }
}

main().catch(console.error);
