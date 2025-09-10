// socketLogic.js
const Message = require("./models/Message"); // Make sure this path matches your project

const connectedUsers = {}; // { username: socket.id }

module.exports = (io) => {
  io.on("connection", (socket) => {
    console.log("🔌 User connected:", socket.id);

    // ✅ Register user with socket ID
    socket.on("register", (username) => {
      connectedUsers[username] = socket.id;
      console.log(`✅ Registered ${username} -> ${socket.id}`);
    });

    // ✅ Real-time message handling
    socket.on("message", async ({ from, to, text }) => {
      const message = new Message({ from, to, text, timestamp: new Date() });
      await message.save();

      const toSocket = connectedUsers[to];
      if (toSocket) {
        io.to(toSocket).emit("message", { from, text, timestamp: message.timestamp });
      }

      // Optional: echo back to sender (if needed)
      const fromSocket = connectedUsers[from];
      if (fromSocket && fromSocket !== toSocket) {
        io.to(fromSocket).emit("message", { from, text, timestamp: message.timestamp });
      }
    });

    // ✅ Chat history request
    socket.on("chat:history", async ({ from, to }) => {
      try {
        const history = await Message.find({
          $or: [
            { from, to },
            { from: to, to: from }
          ]
        }).sort({ timestamp: 1 });

        socket.emit("chat:history", history);
      } catch (err) {
        console.error("❌ Error fetching history:", err);
        socket.emit("chat:history", []);
      }
    });

    // ✅ WebRTC Call Signaling
    socket.on("call:outgoing", (data) => {
      const toSocket = connectedUsers[data.to];
      if (toSocket) io.to(toSocket).emit("incoming:call", data);
    });

    socket.on("call:declined", (data) => {
      const toSocket = connectedUsers[data.from];
      if (toSocket) io.to(toSocket).emit("call:declined", data);
    });

    socket.on("call:started", (data) => {
      const toSocket = connectedUsers[data.to];
      if (toSocket) io.to(toSocket).emit("call:started", data);
    });

    socket.on("webrtc:offer", (data) => {
      const toSocket = connectedUsers[data.to];
      if (toSocket) io.to(toSocket).emit("webrtc:offer", data);
    });

    socket.on("webrtc:answer", (data) => {
      const toSocket = connectedUsers[data.to];
      if (toSocket) io.to(toSocket).emit("webrtc:answer", data);
    });

    socket.on("webrtc:ice-candidate", (data) => {
      const toSocket = connectedUsers[data.to];
      if (toSocket) io.to(toSocket).emit("webrtc:ice-candidate", data);
    });
socket.on("typing", ({ from, to }) => {
  const toSocket = connectedUsers[to];
  if (toSocket) {
    io.to(toSocket).emit("typing", { from });
  }
});
socket.on("call:accept", ({ from, to }) => {
  const toSocket = connectedUsers[to];
  if (toSocket) {
    io.to(toSocket).emit("call:accepted", { from, to });
  }
});

    // ✅ Disconnect cleanup
    socket.on("disconnect", () => {
      for (let user in connectedUsers) {
        if (connectedUsers[user] === socket.id) {
          delete connectedUsers[user];
          console.log(`❌ Disconnected: ${user}`);
          break;
        }
      }
    });
  });
};
