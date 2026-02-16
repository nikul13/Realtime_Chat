const express = require("express");
const router = express.Router();
const upload = require("../middleware/upload");
const Message = require("../models/Message");

router.post("/upload", upload.single("file"), async (req, res) => {
  try {
    const { roomId, groupId, name, socketId } = req.body;

    if (!req.file) {
      return res.status(400).json({ error: "No file uploaded" });
    }

    /* ================= DETECT FILE TYPE ================= */

    let finalType = "document";

    if (req.file.mimetype.startsWith("image/")) {
      finalType = "image";
    } else if (req.file.mimetype.startsWith("video/")) {
      finalType = "video";
    } else if (req.file.mimetype.startsWith("audio/")) {
      finalType = "audio";
    }

    /* ================= BUILD FILE URL ================= */

    // Extract folder name (images/videos/audio/docs)
    const folderName = req.file.destination.split("uploads/")[1];

    const fileUrl = `http://localhost:9000/uploads/${folderName}/${req.file.filename}`;

    /* ================= CREATE MESSAGE ================= */

    const msg = await Message.create({
      type: finalType,
      roomId: roomId || undefined,
      groupId: groupId || undefined,
      name,
      socketId,
      fileName: req.file.originalname,
      fileSize: req.file.size,

      // Save only correct field
      imageUrl: finalType === "image" ? fileUrl : undefined,
      audioUrl: finalType === "audio" ? fileUrl : undefined,
      fileUrl:
        finalType === "video" || finalType === "document"
          ? fileUrl
          : undefined,
    });

    /* ================= EMIT TO ROOM ================= */

    const targetRoom = roomId || groupId;

    if (targetRoom) {
      req.app.get("io").to(targetRoom).emit("message", msg);
    }

    return res.json({ success: true, message: msg });

  } catch (err) {
    console.error("❌ Upload error:", err);
    return res.status(500).json({ error: "Upload failed" });
  }
});

module.exports = router;
