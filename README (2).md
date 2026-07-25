# 🌡️ Monitor IoT — Sensor de Temperatura y Humedad

Sistema de monitoreo ambiental en tiempo real con ESP32, DHT11, Node.js, React y PostgreSQL desplegado en Railway.

## ¿Qué hace esta aplicación?

Pusiste un sensor físico en un cuarto y ahora puedes ver la temperatura y humedad desde cualquier celular o computadora en el mundo, en tiempo real, sin recargar la página. Cada lectura se guarda permanentemente en una base de datos.

## Flujo completo

```
Sensor DHT11 (mide el ambiente)
        ↓ cada 2 segundos
ESP32 (lo manda por WiFi)
        ↓
HiveMQ Cloud (broker MQTT)
        ↓
Backend Node.js en Railway
        ↓              ↓
  PostgreSQL      Frontend React
  (historial)     (dashboard)
```

---

## PASO 1 — Instalar programas en tu PC

### 1.1 — VS Code
1. Ve a https://code.visualstudio.com
2. Descarga e instala
3. En la pantalla de tareas adicionales marca TODAS las casillas

### 1.2 — Node.js
1. Ve a https://nodejs.org
2. Descarga el botón LTS
3. Instala todo por defecto

### 1.3 — Python
1. Ve a https://www.python.org/downloads
2. Abre el instalador
3. ⚠️ IMPORTANTE: marca la casilla **"Add Python to PATH"** antes de instalar
4. Clic en Install Now

### 1.4 — Git
1. Ve a https://git-scm.com/download/win
2. Instala todo por defecto

### 1.5 — Arduino IDE
1. Ve a https://www.arduino.cc/en/software
2. Descarga Arduino IDE 2 para Windows
3. Instala todo por defecto

### 1.6 — Verificar instalaciones

Presiona `Windows + R` → escribe `cmd` → Enter. Ejecuta uno por uno:

```
node --version
npm --version
python --version
git --version
```

Cada uno debe mostrar un número de versión. Si alguno da error, reinstala ese programa.

---

## PASO 2 — Crear cuentas en internet

### 2.1 — GitHub
1. Ve a https://github.com
2. Clic en Sign up
3. Crea cuenta con tu email y confirma

### 2.2 — HiveMQ (broker MQTT gratuito)
1. Ve a https://www.hivemq.com/mqtt-cloud-broker
2. Clic en Start Free
3. Regístrate y confirma el email
4. Al entrar verás tu Cluster URL, algo como:
```
b73cc4b9xxxx.s1.eu.hivemq.cloud
```
5. Cópiala en el Bloc de notas — la necesitarás varias veces
6. Ve a la pestaña **Access Management**
7. Clic en **Add credentials**
   - Usuario: `parking`
   - Contraseña: `Parking123!`
8. Guardar

### 2.3 — Railway
1. Ve a https://railway.app
2. Clic en **Login with GitHub**
3. Autoriza Railway

---

## PASO 3 — Conectar el sensor al ESP32

```
DHT11          ESP32
──────────────────────
VCC    →→→    3.3V
DATA   →→→    GPIO 4
GND    →→→    GND
```

Si tu DHT11 tiene 4 pines, el tercero no se conecta a nada (NC = No Connect).

---

## PASO 4 — Configurar Arduino IDE para ESP32

### 4.1 — Agregar soporte ESP32
1. Abre Arduino IDE
2. Ve a `Archivo → Preferencias`
3. En **"URLs adicionales para el gestor de placas"** pega:
```
https://raw.githubusercontent.com/espressif/arduino-esp32/gh-pages/package_esp32_index.json
```
4. OK
5. Ve a `Herramientas → Gestor de placas`
6. Busca `esp32`
7. Instala **"esp32 by Espressif Systems"** — tarda varios minutos

### 4.2 — Instalar librerías
Ve a `Herramientas → Administrar bibliotecas` e instala:

- `DHT sensor library` de Adafruit → cuando pregunte dependencias clic en **Install All**
- `PubSubClient` de Nick O'Leary

---

## PASO 5 — Programar el ESP32

En Arduino IDE → `Archivo → Nuevo` → borra todo → pega este código:

```cpp
#include <DHT.h>
#include <WiFi.h>
#include <PubSubClient.h>
#include <WiFiClientSecure.h>

#define DHTPIN  4
#define DHTTYPE DHT11

// ⚠️ Cambia estos 3 datos con los tuyos
const char* ssid        = "NOMBRE_DE_TU_WIFI";
const char* password    = "CONTRASEÑA_DE_TU_WIFI";
const char* mqtt_server = "TU_HOST.hivemq.cloud";

const int   mqtt_port = 8883;
const char* mqtt_user = "parking";
const char* mqtt_pass = "Parking123!";

DHT              dht(DHTPIN, DHTTYPE);
WiFiClientSecure espClient;
PubSubClient     client(espClient);

void setup() {
  Serial.begin(115200);
  dht.begin();
  espClient.setInsecure();

  WiFi.begin(ssid, password);
  Serial.print("Conectando WiFi");
  while (WiFi.status() != WL_CONNECTED) {
    delay(500);
    Serial.print(".");
  }
  Serial.println("\n✅ WiFi conectado! IP: " + WiFi.localIP().toString());
  client.setServer(mqtt_server, mqtt_port);
}

void loop() {
  if (!client.connected()) {
    Serial.print("Conectando MQTT...");
    if (client.connect("ESP32_DHT11", mqtt_user, mqtt_pass)) {
      Serial.println(" ✅ Conectado!");
    } else {
      Serial.println(" ❌ Error: " + String(client.state()));
      delay(5000);
      return;
    }
  }
  client.loop();

  float humedad     = dht.readHumidity();
  float temperatura = dht.readTemperature();

  if (isnan(temperatura) || isnan(humedad)) {
    Serial.println("⚠️ Error leyendo sensor");
    delay(2000);
    return;
  }

  String json = "{\"temperatura\":" + String(temperatura, 1) +
                ",\"humedad\":"     + String(humedad, 1)     + "}";

  client.publish("sensor/dht11", json.c_str());
  Serial.println("📤 Enviado: " + json);

  delay(2000);
}
```

### Subir al ESP32
1. Conecta el ESP32 por USB
2. `Herramientas → Placa → esp32 → ESP32 Dev Module`
3. `Herramientas → Puerto` → selecciona el COM que aparece
4. Clic en la flecha →
5. Espera "Subida correcta"

### Verificar que funciona
`Herramientas → Monitor Serie` → velocidad `115200` → presiona RESET en el ESP32

Debes ver:
```
✅ WiFi conectado!
✅ Conectado!
📤 Enviado: {"temperatura":25.0,"humedad":60.0}
```

---

## PASO 6 — Crear el Backend

### 6.1 — Crear carpetas y proyecto

Abre un cmd (Windows + R → cmd → Enter):

```
cd Desktop
mkdir proyecto-iot
cd proyecto-iot
mkdir parking-backend
cd parking-backend
npm init -y
npm install express mqtt socket.io cors pg
```

### 6.2 — Abrir en VS Code

```
code .
```

### 6.3 — Crear index.js

En VS Code → ícono nuevo archivo → `index.js` → Enter → pega este código → guarda con `Ctrl + S`:

```javascript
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

// Base de datos PostgreSQL
// DATABASE_URL la pone Railway automáticamente
const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: { rejectUnauthorized: false }
});

// Crear tabla si no existe
pool.query(`
  CREATE TABLE IF NOT EXISTS sensores (
    id          SERIAL PRIMARY KEY,
    temperatura FLOAT,
    humedad     FLOAT,
    timestamp   TIMESTAMPTZ DEFAULT NOW()
  )
`).then(() => console.log('✅ Tabla sensores lista'))
  .catch(err => console.error('❌ Error creando tabla:', err.message));

// MQTT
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

    await pool.query(
      'INSERT INTO sensores (temperatura, humedad) VALUES ($1, $2)',
      [data.temperatura, data.humedad]
    );

    io.emit('nuevo_dato', data);
    console.log(`📥 Guardado → Temp: ${data.temperatura}°C | Humedad: ${data.humedad}%`);
  } catch (e) {
    console.error('❌ Error procesando mensaje:', e.message);
  }
});

// Rutas API
app.get('/api/estado',    (req, res) => res.json(ultimoDato));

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

const PORT = process.env.PORT || 3001;
server.listen(PORT, () => {
  console.log('🚀 Backend corriendo en puerto ' + PORT);
});
```

### 6.4 — Crear .gitignore

Nuevo archivo → `.gitignore` → pega → `Ctrl + S`:

```
node_modules/
.env
```

---

## PASO 7 — Subir el Backend a GitHub y Railway

### 7.1 — Subir a GitHub

En el cmd dentro de `parking-backend`:

```
git init
git add .
git commit -m "backend inicial"
```

Ve a https://github.com/new:
- Repository name: `parking-backend`
- Public
- Sin inicializar nada
- Clic en Create repository

GitHub te muestra comandos. Ejecuta estos (cambia TU_USUARIO):

```
git remote add origin https://github.com/TU_USUARIO/parking-backend.git
git branch -M main
git push -u origin main
```

> Si pide contraseña, necesitas un token: GitHub → tu foto → Settings → Developer settings → Personal access tokens → Tokens (classic) → Generate new token → marca "repo" → Generate → copia ese token y úsalo como contraseña.

### 7.2 — Publicar en Railway

1. Ve a https://railway.app
2. Clic en **New Project**
3. Clic en **Deploy from GitHub repo**
4. Selecciona `parking-backend`
5. Espera que termine el deploy

### 7.3 — Agregar PostgreSQL

Dentro del mismo proyecto en Railway:
1. Clic en **New** (el botón + dentro del proyecto)
2. Clic en **Database**
3. Clic en **Add PostgreSQL**
4. Railway crea la base de datos

### 7.4 — ⚠️ Agregar DATABASE_URL al backend (paso crítico)

Railway NO conecta la base de datos automáticamente. Hay que hacerlo manual:

1. Clic en el servicio **Postgres**
2. Pestaña **Variables**
3. Copia el valor de `DATABASE_URL`
4. Clic en el servicio **parking-backend**
5. Pestaña **Variables**
6. Clic en **New Variable**
7. Nombre: `DATABASE_URL`
8. Valor: pega la URL que copiaste
9. Clic en **Add**

Railway reinicia el backend automáticamente.

### 7.5 — Agregar variables de HiveMQ

En el servicio backend → Variables → agrega estas:

| Variable | Valor |
|---|---|
| `HIVEMQ_HOST` | tu host de HiveMQ (ej: `b73cc4b9xxxx.s1.eu.hivemq.cloud`) |
| `MQTT_USER` | `parking` |
| `MQTT_PASS` | `Parking123!` |

### 7.6 — Obtener la URL del backend

1. Servicio backend → **Settings** → **Networking** → **Generate Domain**
2. Copia la URL, algo como:
```
parking-backend-production-xxxx.up.railway.app
```

Guárdala en el Bloc de notas.

### 7.7 — Verificar en los logs

Servicio backend → **Deployments** → deployment activo → logs. Debes ver:

```
✅ Tabla sensores lista
✅ Conectado al broker MQTT
📥 Guardado → Temp: 25.0°C | Humedad: 60.0%
```

---

## PASO 8 — Crear el Frontend

### 8.1 — Crear el proyecto

Abre un cmd nuevo:

```
cd Desktop\proyecto-iot
npm create vite@latest parking-frontend -- --template react
cd parking-frontend
npm install
npm install socket.io-client axios recharts
code .
```

### 8.2 — Editar App.jsx

En VS Code → carpeta `src` → `App.jsx` → `Ctrl + A` → `Supr` → pega esto → `Ctrl + S`:

```jsx
import { useEffect, useState } from 'react'
import { io } from 'socket.io-client'
import axios from 'axios'
import {
  LineChart, Line, XAxis, YAxis,
  Tooltip, ResponsiveContainer, Legend
} from 'recharts'

// ⚠️ Pon aquí la URL de tu backend en Railway
const BACKEND = 'https://parking-backend-production-xxxx.up.railway.app'

const socket = io(BACKEND)
const API    = BACKEND + '/api'

export default function App() {
  const [dato,      setDato]      = useState({ temperatura: '--', humedad: '--' })
  const [historial, setHistorial] = useState([])

  useEffect(() => {
    axios.get(`${API}/estado`)
      .then(r => setDato(r.data))
      .catch(() => console.log('Esperando datos...'))

    axios.get(`${API}/historial`)
      .then(r => {
        setHistorial(r.data.reverse().map(h => ({
          ...h,
          hora: new Date(h.timestamp).toLocaleTimeString()
        })))
      })
      .catch(() => console.log('Sin historial aún'))

    socket.on('nuevo_dato', (data) => {
      setDato(data)
      setHistorial(prev => [...prev, {
        ...data,
        hora: new Date(data.timestamp).toLocaleTimeString()
      }].slice(-20))
    })

    return () => socket.off('nuevo_dato')
  }, [])

  return (
    <div style={{
      background: '#0f172a', minHeight: '100vh',
      padding: '20px', color: 'white', fontFamily: 'sans-serif'
    }}>

      <h1 style={{ textAlign: 'center', marginBottom: '30px', fontSize: '24px' }}>
        🌡️ Monitor IoT — Sensor de Ambiente
      </h1>

      <div style={{ display: 'flex', gap: '16px', marginBottom: '30px' }}>
        <div style={{
          flex: 1, background: '#1e293b', borderRadius: '16px',
          padding: '24px', textAlign: 'center'
        }}>
          <p style={{ color: '#94a3b8', marginBottom: '8px' }}>🌡️ Temperatura</p>
          <p style={{ fontSize: '52px', fontWeight: 'bold', color: '#f97316', margin: 0 }}>
            {dato.temperatura}°C
          </p>
        </div>
        <div style={{
          flex: 1, background: '#1e293b', borderRadius: '16px',
          padding: '24px', textAlign: 'center'
        }}>
          <p style={{ color: '#94a3b8', marginBottom: '8px' }}>💧 Humedad</p>
          <p style={{ fontSize: '52px', fontWeight: 'bold', color: '#38bdf8', margin: 0 }}>
            {dato.humedad}%
          </p>
        </div>
      </div>

      <div style={{
        background: '#1e293b', borderRadius: '16px',
        padding: '20px', marginBottom: '24px'
      }}>
        <h2 style={{ marginBottom: '16px', color: '#94a3b8' }}>
          📈 Historial en tiempo real
        </h2>
        <ResponsiveContainer width="100%" height={220}>
          <LineChart data={historial}>
            <XAxis dataKey="hora" tick={{ fill: '#64748b', fontSize: 10 }} />
            <YAxis tick={{ fill: '#64748b', fontSize: 10 }} />
            <Tooltip contentStyle={{
              background: '#0f172a', border: 'none', borderRadius: '8px'
            }} />
            <Legend />
            <Line type="monotone" dataKey="temperatura"
              stroke="#f97316" dot={false} name="Temp °C" />
            <Line type="monotone" dataKey="humedad"
              stroke="#38bdf8" dot={false} name="Humedad %" />
          </LineChart>
        </ResponsiveContainer>
      </div>

      <h2 style={{ marginBottom: '12px', color: '#94a3b8' }}>
        🗂️ Últimas lecturas
      </h2>
      <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
        {[...historial].reverse().slice(0, 10).map((h, i) => (
          <div key={i} style={{
            background: '#1e293b', borderRadius: '10px', padding: '12px',
            display: 'flex', justifyContent: 'space-between', alignItems: 'center'
          }}>
            <span>
              🌡️ <strong style={{ color: '#f97316' }}>{h.temperatura}°C</strong>
              &nbsp;&nbsp;
              💧 <strong style={{ color: '#38bdf8' }}>{h.humedad}%</strong>
            </span>
            <span style={{ color: '#64748b', fontSize: '12px' }}>{h.hora}</span>
          </div>
        ))}
      </div>

    </div>
  )
}
```

### 8.3 — Crear .gitignore

Nuevo archivo → `.gitignore` → pega → `Ctrl + S`:

```
node_modules/
dist/
```

---

## PASO 9 — Subir el Frontend a GitHub y Railway

### 9.1 — Subir a GitHub

En el cmd dentro de `parking-frontend`:

```
git init
git add .
git commit -m "frontend inicial"
```

Ve a https://github.com/new:
- Repository name: `parking-frontend`
- Public, sin inicializar
- Create repository

```
git remote add origin https://github.com/TU_USUARIO/parking-frontend.git
git branch -M main
git push -u origin main
```

### 9.2 — Publicar en Railway

1. Railway → **New Project**
2. **Deploy from GitHub repo** → selecciona `parking-frontend`
3. Ve a **Settings** del servicio:
   - **Build Command:** `npm run build`
   - **Start Command:** `npx serve dist -l $PORT`
4. Espera que termine
5. **Settings → Networking → Generate Domain**
6. Esa URL es tu app pública — funciona desde cualquier celular o PC

---

## Errores comunes y soluciones

### ❌ Error procesando mensaje en los logs del backend
**Causa:** falta la variable `DATABASE_URL` en el backend.
**Solución:** copiar `DATABASE_URL` del servicio Postgres y agregarla manualmente en las variables del backend. Ver Paso 7.4.

### ❌ El dashboard se actualiza solo al recargar
**Causa:** Socket.IO no conecta porque `DATABASE_URL` falta y el backend falla al procesar mensajes.
**Solución:** mismo que arriba, agregar `DATABASE_URL`.

### ❌ Puerto COM no aparece en Arduino IDE
**Causa:** falta el driver del ESP32.
**Solución:** busca en Google "CP2102 driver" o "CH340 driver" según tu modelo de ESP32 e instálalo.

### ❌ El sensor devuelve "nan"
**Causa:** el sensor no está bien conectado.
**Solución:** verifica que DATA está en GPIO 4, VCC en 3.3V y GND en GND.

---

## Estructura del proyecto

```
proyecto-iot/
├── parking-backend/
│   ├── index.js          ← servidor Node.js
│   ├── package.json
│   └── .gitignore
└── parking-frontend/
    ├── src/
    │   └── App.jsx       ← dashboard React
    ├── package.json
    └── .gitignore
```

---

## Tecnologías usadas

| Tecnología | Para qué |
|---|---|
| ESP32 | Microcontrolador con WiFi |
| DHT11 | Sensor de temperatura y humedad |
| HiveMQ Cloud | Broker MQTT gratuito |
| Node.js + Express | Backend y API REST |
| Socket.IO | Actualización en tiempo real |
| PostgreSQL | Base de datos en Railway |
| React + Recharts | Dashboard con gráficas |
| Railway | Deploy del backend, frontend y base de datos |
| GitHub | Repositorio del código |
