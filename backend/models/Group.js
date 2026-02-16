const mongoose = require("mongoose");

const groupSchema = new mongoose.Schema(
  {
    groupId: { type: String, unique: true },
    name: String,
    members: [String],      // ✅ usernames
    createdBy: String,      // ✅ username
  },
  { timestamps: true }
);

module.exports = mongoose.model("Group", groupSchema);
