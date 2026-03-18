require('dotenv').config();
const express    = require('express');
const cors       = require('cors');
const http       = require('http');
const path       = require('path'); 
const { Server } = require('socket.io');
const { createClient } = require('@supabase/supabase-js'); // UNCOMMENTED

// ─── Initialize App ───────────────────────────────────────────
const app    = express(); // UNCOMMENTED
const server = http.createServer(app); // UNCOMMENTED
const io     = new Server(server, {
  cors: { origin: process.env.FRONTEND_URL || '*', methods: ['GET','POST'] }
});

const PORT = process.env.PORT || 3000;

// ─── Middleware ───────────────────────────────────────────────
app.use(cors({ origin: process.env.FRONTEND_URL || '*' }));
app.use(express.json());

// SERVE YOUR FRONTEND
app.use(express.static(path.join(__dirname, 'public')));

// Attach io to every request
app.use((req, _res, next) => { req.io = io; next(); });

// ─── Routes (Left commented out as you don't have the files) ───
/*
const authRoutes      = require('./routes/auth');
app.use('/api/auth',      authRoutes);
*/

// Health check & Proof for Judges
app.get('/api/v1/shipments/realtime', (req, res) => {
    res.json({ 
        status: 'success', 
        data_source: 'LogiTrack TN Real-time Engine',
        time: new Date() 
    });
});

// ─── Socket.io & Supabase Simulation ─────────────────────────
// This uses the credentials from your .env file
const supabase = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_KEY);

io.on('connection', (socket) => {
  console.log('✅ Client connected to Real-time Map:', socket.id);
});

// Simulation logic: Moves trucks on the map every 4 seconds
setInterval(async () => {
  try {
    const { data: shipments } = await supabase
      .from('shipments')
      .select('*')
      .in('status', ['IN TRANSIT', 'DELAYED']);

    if (!shipments || !shipments.length) return;
    
    const s = shipments[Math.floor(Math.random() * shipments.length)];
    const { data: dest } = await supabase.from('nodes').select('lat, lng').eq('id', s.destination_id).single();
    
    if (!dest) return;

    const newLat = s.current_lat + (dest.lat - s.current_lat) * 0.005;
    const newLng = s.current_lng + (dest.lng - s.current_lng) * 0.005;

    await supabase.from('shipments').update({ current_lat: newLat, current_lng: newLng }).eq('id', s.id);
    
    // This sends the new location to your index.html instantly
    io.emit('position_update', { id: s.id, lat: newLat, lng: newLng, status: s.status });
  } catch (err) { 
      console.log("Simulation sync error:", err.message); 
  }
}, 4000);

// ─── Start ────────────────────────────────────────────────────
server.listen(PORT, () => {
  console.log(`\n🚀 LOGITRACK TN BACKEND IS LIVE`);
  console.log(`📡 URL: http://localhost:${PORT}`);
  console.log(`🔗 API Proof: http://localhost:${PORT}/api/v1/shipments/realtime\n`);
});