const express  = require('express');
const mqtt     = require('mqtt');
const { Server } = require('socket.io');
const http     = require('http');
const cors     = require('cors');
const { Pool } = require('pg');

const app    = express();
const server = http.createServer(app);
const io     = new Server(server, { cors: { origin: '*' } });

app.use(cors());
app.use(express.json());

// ─── Base de datos PostgreSQL ────────────────────────────
// DATABASE_URL la pone Railway automáticamente, no tienes que cambiar nada aquí
const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: { rejectUnauthorized: false } // necesario en Railway
});

// Crear la tabla si no existe
pool.query(`
  CREATE TABLE IF NOT EXISTS sensores (
    id          SERIAL PRIMARY KEY,
    temperatura FLOAT,
    humedad     FLOAT,
    timestamp   TIMESTAMPTZ DEFAULT NOW()
  )
`).then(() => console.log('✅ Tabla sensores lista'))
  .catch(err => console.error('❌ Error creando tabla:', err.message));

// ─── MQTT ────────────────────────────────────────────────
// ⚠️ Cambia esto por tu host de HiveMQ
const HIVEMQ_HOST = process.env.HIVEMQ_HOST || 'TU_HOST.hivemq.cloud';

let ultimoDato = { temperatura: '--', humedad: '--', timestamp: null };

const mqttClient = mqtt.connect(`mqtts://${HIVEMQ_HOST}`, {
  port: 8883,
  username: process.env.MQTT_USER || 'parking',
  password: process.env.MQTT_PASS || 'Parking123!',
  rejectUnauthorized: false
});

mqttClient.on('connect', () => {
  console.log('✅ Conectado al broker MQTT');
  mqttClient.subscribe('sensor/#');
});

mqttClient.on('error', err => {
  console.error('❌ Error MQTT:', err.message);
});

mqttClient.on('message', async (topic, message) => {
  try {
    const data     = JSON.parse(message.toString());
    data.timestamp = new Date().toISOString();
    ultimoDato     = data;

    // Guardar en PostgreSQL
    await pool.query(
      'INSERT INTO sensores (temperatura, humedad) VALUES ($1, $2)',
      [data.temperatura, data.humedad]
    );

    // Enviar al navegador en tiempo real
    io.emit('nuevo_dato', data);

    console.log(`📥 Guardado → Temp: ${data.temperatura}°C | Humedad: ${data.humedad}%`);
  } catch (e) {
    console.error('❌ Error procesando mensaje:', e.message);
  }
});

// ─── Rutas API ───────────────────────────────────────────
app.get('/api/estado', (req, res) => {
  res.json(ultimoDato);
});

app.get('/api/historial', async (req, res) => {
  try {
    const result = await pool.query(
      'SELECT * FROM sensores ORDER BY timestamp DESC LIMIT 100'
    );
    res.json(result.rows);
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// ─── Iniciar servidor ────────────────────────────────────
const PORT = process.env.PORT || 3001;
server.listen(PORT, () => {
  console.log('🚀 Backend corriendo en puerto ' + PORT);
});