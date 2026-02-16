const mongoose = require("mongoose");

const userSchema = new mongoose.Schema(
  {
    username: { type: String, required: true },
    usernameLower: { type: String, unique: true },
    socketId: String,
    online: { type: Boolean, default: false },
  },
  { timestamps: true }
);

// ✅ AUTO SET lowercase username
userSchema.pre("save", function () {
  if (this.username) {
    this.usernameLower = this.username.toLowerCase();
  }
});

module.exports = mongoose.model("User", userSchema);
