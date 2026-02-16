const express = require("express");
const http = require("http");
const { Server } = require("socket.io");
const fs = require("fs");
const path = require("path");
const cors = require("cors");

const connectDB = require("./db");
const Message = require("./models/Message");
const Group = require("./models/Group");
const User = require("./models/User");

const app = express();
const server = http.createServer(app);

/* ================= SOCKET.IO ================= */

const io = new Server(server, {
  cors: {
    origin: "http://localhost:3000",
    credentials: true,
  },
  maxHttpBufferSize: 1e8, // 100MB
});

app.set("io", io);

/* ================= MIDDLEWARE ================= */

app.use(cors({ origin: "http://localhost:3000", credentials: true }));
app.use(express.json({ limit: "200mb" }));
app.use(express.urlencoded({ extended: true, limit: "200mb" }));

/* ================= UPLOAD FOLDERS ================= */

const uploadRoot = path.join(__dirname, "uploads");
const folders = ["images", "videos", "audio", "docs"];

if (!fs.existsSync(uploadRoot)) fs.mkdirSync(uploadRoot);

folders.forEach((f) => {
  const dir = path.join(uploadRoot, f);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
});

/* ✅ STATIC FILE SERVING */
app.use("/uploads", express.static(uploadRoot));

/* ================= ROUTES ================= */
app.use("/api", require("./routes/upload"));

/* ================= DATABASE ================= */
connectDB();

/* ================= SOCKET EVENTS ================= */

io.on("connection", (socket) => {
  console.log("✅ Connected:", socket.id);

  /* ---------- USER JOIN ---------- */
  socket.on("join", async ({ username }) => {
    if (!username) return;

    const lower = username.toLowerCase();

    let user = await User.findOne({ usernameLower: lower });

    if (!user) {
      user = await User.create({
        username,
        usernameLower: lower,
        socketId: socket.id,
        online: true,
      });
    } else {
      user.socketId = socket.id;
      user.online = true;
      await user.save();
    }

    // 🔥 SEND FULL CLEAN LIST (NO MERGE ON FRONTEND)
    const users = await User.find({})
      .select("username online socketId")
      .sort({ username: 1 });

    io.emit("users", users);
  });

  /* ---------- JOIN ROOM ---------- */
  socket.on("join-room", (roomId) => {
    if (roomId) socket.join(roomId);
  });

  /* ---------- PRIVATE MESSAGE ---------- */
  socket.on("private-message", async ({ roomId, text, name }) => {
    if (!roomId || !text) return;

    const msg = await Message.create({
      type: "text",
      roomId,
      text,
      name,
      socketId: socket.id,
    });

    socket.join(roomId);
    io.to(roomId).emit("message", msg);
  });

  /* ---------- GROUP CREATE ---------- */
  socket.on("create-group", async ({ name, members, createdBy }) => {
    const groupId = "group_" + Date.now();

    const group = await Group.create({
      groupId,
      name,
      members: Array.from(new Set([...members, createdBy])),
      createdBy,
    });

    io.emit("group-created", group);
  });

  /* ---------- GROUP MESSAGE ---------- */
  socket.on("group-message", async ({ groupId, text, name }) => {
    if (!groupId || !text) return;

    socket.join(groupId);

    const msg = await Message.create({
      type: "text",
      groupId,
      text,
      name,
      socketId: socket.id,
    });

    io.to(groupId).emit("message", msg);
  });

  /* ---------- LOAD CHAT LIST ---------- */
  socket.on("load-chat-list", async ({ username }) => {
    const chats = await Message.find({
      roomId: { $regex: username },
    });

    const chatUsers = new Set();

    chats.forEach((m) => {
      if (!m.roomId) return;
      const [, u1, u2] = m.roomId.split("_");
      if (u1 !== username) chatUsers.add(u1);
      if (u2 !== username) chatUsers.add(u2);
    });

    const users = await User.find({
      username: { $in: [...chatUsers] },
    }).select("username online socketId");

    socket.emit("chat-list", users);
  });

  /* ---------- LOAD MESSAGES (ORDERED) ---------- */
  socket.on("load-messages", async (chatId) => {
    if (!chatId) return;

    const isGroup = chatId.startsWith("group_");

    const messages = await Message.find(
      isGroup ? { groupId: chatId } : { roomId: chatId },
    ).sort({ createdAt: 1 });

    socket.emit("chat-history", messages);
  });

  /* ---------- LOAD GROUPS ---------- */
  socket.on("load-groups", async ({ username }) => {
    if (!username) return;

    const groups = await Group.find({
      members: username,
    }).sort({ createdAt: -1 });

    socket.emit("groups-list", groups);
  });

  socket.on("call-user", async ({ toSocketId, offer }) => {
    const receiver = await User.findOne({ socketId: toSocketId, online: true });
    if (!receiver) {
      socket.emit("call-failed", { reason: "User offline" });
      return;
    }

    const caller = await User.findOne({ socketId: socket.id });

    io.to(toSocketId).emit("incoming-call", {
      fromSocketId: socket.id,
      fromUsername: caller.username,
      offer,
    });
  });

  socket.on("answer-call", ({ toSocketId, answer }) => {
    io.to(toSocketId).emit("call-answered", { answer });
  });

  socket.on("ice-candidate", ({ toSocketId, candidate }) => {
    io.to(toSocketId).emit("ice-candidate", { candidate });
  });

  socket.on("end-call", ({ toSocketId }) => {
    io.to(toSocketId).emit("call-ended");
  });

  /* ---------- DISCONNECT ---------- */
  socket.on("disconnect", async () => {
    await User.findOneAndUpdate({ socketId: socket.id }, { online: false });

    const users = await User.find({})
      .select("username online socketId")
      .sort({ username: 1 });

    io.emit("users", users);
  });
});

/* ================= START SERVER ================= */

server.listen(9000, () => {
  console.log("🚀 Server running on port 9000");
});
