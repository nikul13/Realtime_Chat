const mongoose = require("mongoose");

const MessageSchema = new mongoose.Schema(
  {
    type: {
      type: String,
      enum: ["text", "image", "audio", "video", "document"],
      required: true,
    },

    roomId: String,   // 👈 for 1-to-1
    groupId: String,  // 👈 for groups

    text: String,

    name: String,
    socketId: String,

    imageUrl: String,
    audioUrl: String,
    fileUrl: String,

    fileName: String,
    fileSize: Number,
  },
  { timestamps: true }
);

module.exports = mongoose.model("Message", MessageSchema);
