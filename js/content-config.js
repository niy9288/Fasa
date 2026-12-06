// Shared content cloud config (JSONBin.io)
// One-time setup so admin changes appear on every device:
// 1. Create a free account at https://jsonbin.io
// 2. Copy your Master Key from https://jsonbin.io/app/api-keys
// 3. Paste it below as masterKey
// 4. Open admin.html → log in → click "Set up cloud sync"
// 5. Copy the Bin ID it shows into binId below, then re-upload this file with your site

const CONTENT_CONFIG = {
  // Required after setup — public Bin ID (safe to share; used by every visitor)
  binId: "",

  // Required for admin writes — keep private when possible (same risk level as admin password)
  masterKey: "$2a$10$ZSMyRvQFv/mW.68Vzph4/.WqBiWNPil1F4lYOUmOa9hzk9EFpnnsi",

  // Optional: read-only Access Key from JSONBin (bins.read = true).
  // If empty and the bin is private, masterKey is used for reads too.
  readAccessKey: "",

  apiBase: "https://api.jsonbin.io/v3",
};
