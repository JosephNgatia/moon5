const express = require("express");
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');
const bodyParser = require('body-parser');
const http = require("http");
const socketIo = require("socket.io");
const { Server } = require("socket.io");
const multer = require("multer");
const path = require("path");
const cors = require("cors");

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  cors: {
    origin: "*",
    methods: ["GET", "POST"]
  }
});
const socketLogic = require("./socketLogic");
socketLogic(io); // activate socket logic

const PORT = process.env.PORT || 3010;

// ✅ MongoDB Setup
mongoose.connect("mongodb://127.0.0.1:27017/ghostchat", {
  useNewUrlParser: true,
  useUnifiedTopology: true
}).then(() => console.log("✅ MongoDB connected"));

// ✅ User Schema
const userSchema = new mongoose.Schema({
  username: { type: String, unique: true },
  password: String,
  avatar: String
});
const User = mongoose.models.User || mongoose.model("User", userSchema);

// ✅ Message Schema
const messageSchema = new mongoose.Schema({
  from: String,
  to: String,
  text: String,
  timestamp: { type: Date, default: Date.now }
});
const Message = mongoose.models.Message || mongoose.model("Message", messageSchema);

// ✅ Middlewares
app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, "public")));

// ✅ Upload config
const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, "public/uploads"),
  filename: (req, file, cb) => cb(null, Date.now() + path.extname(file.originalname))
});
const upload = multer({ storage });

// ✅ Signup Route
app.post("/api/signup", upload.single("profilePic"), async (req, res) => {
  const { username, password } = req.body;
  const avatar = req.file ? "/uploads/" + req.file.filename : "";
  try {
    const existing = await User.findOne({ username });
    if (existing) return res.json({ success: false, message: "Username already exists." });

    const hashed = await bcrypt.hash(password, 10);
    await User.create({ username, password: hashed, avatar });
    res.json({ success: true });
  } catch (err) {
    res.json({ success: false, message: "Signup error." });
  }
});

// ✅ Login Route
app.post("/api/login", async (req, res) => {
  const { username, password } = req.body;
  try {
    const user = await User.findOne({ username });
    if (!user) return res.status(401).json({ error: "User not found" });

    const match = await bcrypt.compare(password, user.password);
    if (!match) return res.status(401).json({ error: "Invalid password" });

    res.json({ success: true });
  } catch {
    res.status(500).json({ error: "Login failed" });
  }
});

// ✅ HTML Routes
app.get("/", (req, res) => res.sendFile(path.join(__dirname, "public", "login.html")));
app.get("/dashboard.html", (req, res) => res.sendFile(path.join(__dirname, "public", "dashboard.html")));
app.get("/chat.html", (req, res) => res.sendFile(path.join(__dirname, "public", "chat.html")));
app.get("/api/users", async (req, res) => {
  const { exclude } = req.query;
  try {
    const users = await User.find(
      exclude ? { username: { $ne: exclude } } : {},
      "username avatar"
    );
    res.json({ success: true, users });
  } catch {
    res.status(500).json({ success: false, message: "Failed to fetch users" });
  }
});

// ✅ Chat History API
app.get("/api/messages", async (req, res) => {
  const { user1, user2 } = req.query;
  try {
    const messages = await Message.find({
      $or: [
        { from: user1, to: user2 },
        { from: user2, to: user1 }
      ]
    }).sort({ timestamp: 1 });
    res.json({ success: true, messages });
  } catch {
    res.status(500).json({ success: false, message: "Failed to fetch messages" });
  }
});

// ✅ Socket.io
io.on("connection", (socket) => {
  console.log("🔌 A user connected:", socket.id);

  socket.on("chat:message", async (data) => {
    const { from, to, text } = data;
    const message = new Message({ from, to, text });
    await message.save();
    io.emit("chat:message", message); // broadcast to all (optionally filter by room)
  });

  socket.on("call:outgoing", (data) => {
    console.log("📞 Outgoing call:", data);
    socket.broadcast.emit("incoming:call", data);
  });

  socket.on("call:declined", (data) => {
    console.log("❌ Call declined by:", data);
    io.emit("call:declined", data);
  });

  socket.on("call:started", (data) => {
    console.log("✅ Call accepted:", data);
    io.emit("call:started", data);
  });

  socket.on("webrtc:offer", (data) => {
    socket.broadcast.emit("webrtc:offer", data);
  });

  socket.on("webrtc:answer", (data) => {
    socket.broadcast.emit("webrtc:answer", data);
  });

  socket.on("webrtc:ice-candidate", (data) => {
    socket.broadcast.emit("webrtc:ice-candidate", data);
  });

  socket.on("disconnect", () => {
    console.log("🔌 A user disconnected:", socket.id);
  });
});

// ✅ Start server
server.listen(PORT, () => {
  console.log(`🚀 Server running at http://localhost:${PORT}`);
});
