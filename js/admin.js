// Admin Panel Logic - Content Management System
// Content is published to shared cloud storage so every device can see it.

const ADMIN_PASSWORD = "change-me-123"; // ⚠️ CHANGE THIS PASSWORD!
let isLoggedIn = false;
let contentData = {
  blog: { posts: [], media: [] },
  events: [],
  gallery: [],
  social: [],
};
let saving = false;

document.addEventListener("DOMContentLoaded", function () {
  const loginContainer = document.getElementById("login-container");
  const adminPanel = document.getElementById("admin-panel");

  if (sessionStorage.getItem("adminLoggedIn") === "true") {
    isLoggedIn = true;
    loginContainer.style.display = "none";
    adminPanel.style.display = "block";
    loadAllData();
  } else {
    isLoggedIn = false;
    loginContainer.style.display = "block";
    adminPanel.style.display = "none";
  }

  const passwordInput = document.getElementById("password");
  if (passwordInput) {
    passwordInput.focus();
    passwordInput.addEventListener("keypress", function (e) {
      if (e.key === "Enter") login();
    });
  }

  if (typeof setupImagePicker === "function") setupImagePicker();
  updateCloudStatus();
});

function login() {
  const passwordInput = document.getElementById("password");
  const password = passwordInput.value;

  if (password === ADMIN_PASSWORD) {
    isLoggedIn = true;
    sessionStorage.setItem("adminLoggedIn", "true");
    document.getElementById("login-container").style.display = "none";
    document.getElementById("admin-panel").style.display = "block";
    loadAllData();
    showSuccess("Login successful!");
  } else {
    alert("Incorrect password. Try again.");
    passwordInput.value = "";
    passwordInput.focus();
  }
}

function logout() {
  if (confirm("Are you sure you want to logout?")) {
    isLoggedIn = false;
    sessionStorage.removeItem("adminLoggedIn");
    document.getElementById("login-container").style.display = "block";
    document.getElementById("admin-panel").style.display = "none";
    document.getElementById("password").value = "";
    document.getElementById("password").focus();
  }
}

function checkAuth() {
  if (!isLoggedIn) {
    alert("Please login first.");
    return false;
  }
  return true;
}

function switchTab(tabName) {
  document.querySelectorAll(".tab-content").forEach((tab) => {
    tab.classList.remove("active");
  });
  document.querySelectorAll(".tab-btn").forEach((btn) => {
    btn.classList.remove("active");
  });
  document.getElementById(tabName).classList.add("active");
  if (event && event.target) event.target.classList.add("active");
}

function showSuccess(message) {
  const successMsg = document.getElementById("success-message");
  successMsg.textContent = message;
  successMsg.classList.add("show");
  setTimeout(() => successMsg.classList.remove("show"), 3500);
}

function showError(message) {
  alert(message);
}

function updateCloudStatus() {
  const el = document.getElementById("cloud-status");
  const binIdBox = document.getElementById("cloud-bin-id");
  if (binIdBox) {
    binIdBox.textContent =
      CONTENT_CONFIG && CONTENT_CONFIG.binId
        ? CONTENT_CONFIG.binId
        : "Not set yet";
  }
  if (!el || !window.ContentStore) return;

  if (ContentStore.canWriteCloud()) {
    el.className = "cloud-status ok";
    el.innerHTML =
      "<strong>Cloud sync is ON.</strong> New content is shared with every device that opens the site.<br>" +
      "Bin ID: <code>" +
      CONTENT_CONFIG.binId +
      "</code>";
  } else if (ContentStore.isCloudConfigured()) {
    el.className = "cloud-status warn";
    el.innerHTML =
      "<strong>Bin ID is set but masterKey is missing.</strong> Visitors may read content, but admin cannot publish. Add masterKey in <code>js/content-config.js</code>.";
  } else {
    el.className = "cloud-status warn";
    el.innerHTML =
      "<strong>Cloud sync is OFF.</strong> Content currently stays on this browser only. " +
      "Add your JSONBin <code>masterKey</code> in <code>js/content-config.js</code>, then click <em>Set up cloud sync</em>.";
  }
}

async function persistContent(successMessage) {
  if (!window.ContentStore) {
    showError("ContentStore failed to load. Check that content-store.js is included.");
    return false;
  }
  if (saving) return false;
  saving = true;
  try {
    await ContentStore.saveAll(contentData);
    showSuccess(successMessage || "Saved and published to all devices!");
    updateCloudStatus();
    return true;
  } catch (err) {
    // Still keep local cache so work is not lost on this device
    ContentStore.setCached(contentData);
    showError(
      (err && err.message ? err.message : "Save failed") +
        "\n\nYour change is kept on this device, but other phones/laptops will not see it until cloud sync is set up."
    );
    updateCloudStatus();
    return false;
  } finally {
    saving = false;
  }
}

async function loadAllData() {
  if (!window.ContentStore) {
    showError("ContentStore failed to load.");
    return;
  }
  try {
    contentData = await ContentStore.loadDynamic(true);
    renderAllLists();
    updateCloudStatus();
  } catch (err) {
    showError("Could not load content: " + (err.message || err));
  }
}

function renderAllLists() {
  loadBlogList();
  loadEventsList();
  loadGalleryList();
  loadSocialList();
}

async function setupCloudSync() {
  if (!checkAuth()) return;
  if (!window.ContentStore) return;

  if (!CONTENT_CONFIG.masterKey || !String(CONTENT_CONFIG.masterKey).trim()) {
    showError(
      "Open js/content-config.js and paste your JSONBin Master Key into masterKey first.\n\nGet it free at https://jsonbin.io/app/api-keys"
    );
    return;
  }

  if (CONTENT_CONFIG.binId && String(CONTENT_CONFIG.binId).trim()) {
    const republish = confirm(
      "A Bin ID is already set (" +
        CONTENT_CONFIG.binId +
        ").\n\nClick OK to re-publish this device's content to that bin.\nClick Cancel to create a brand new bin."
    );
    if (republish) {
      await persistContent("Published to existing cloud bin!");
      return;
    }
  }

  try {
    const seed =
      ContentStore.getCached() ||
      contentData ||
      ContentStore.migrateLegacyLocalStorage();
    const result = await ContentStore.createCloudBin(seed);
    contentData = result.data;

    const binIdBox = document.getElementById("cloud-bin-id");
    if (binIdBox) binIdBox.textContent = result.binId;

    alert(
      "Cloud bin created!\n\n" +
        "1. Open js/content-config.js\n" +
        "2. Set binId to:\n" +
        result.binId +
        "\n" +
        "3. Upload/redeploy the updated content-config.js with your website\n\n" +
        "After that, every phone and laptop will see admin updates automatically."
    );
    renderAllLists();
    updateCloudStatus();
    showSuccess("Cloud sync created. Save the Bin ID into content-config.js");
  } catch (err) {
    showError(err.message || String(err));
  }
}

// ============ BLOG POSTS ============
async function addBlogPost(event) {
  if (!checkAuth()) return;
  event.preventDefault();

  contentData.blog.posts.push({
    slug: document.getElementById("blog-slug").value,
    title: document.getElementById("blog-title").value,
    date: document.getElementById("blog-date").value,
    excerpt: document.getElementById("blog-excerpt").value,
    content: document.getElementById("blog-content").value,
  });

  event.target.reset();
  loadBlogList();
  await persistContent("Blog post published to all devices!");
}

function loadBlogList() {
  const blogItems = document.getElementById("blog-items");
  const posts = contentData.blog.posts || [];

  if (posts.length === 0) {
    blogItems.innerHTML =
      '<div class="empty-state">No blog posts yet. Add one above!</div>';
    return;
  }

  blogItems.innerHTML = posts
    .map(
      (post, index) => `
      <div class="item-card">
        <div class="item-info">
          <h3 class="item-title">${escapeHtml(post.title)}</h3>
          <div class="item-meta">📅 ${escapeHtml(post.date)}</div>
          <div class="item-meta">🔗 ${escapeHtml(post.slug)}</div>
          <p class="item-preview">${escapeHtml(post.excerpt)}</p>
        </div>
        <div class="item-actions">
          <button class="btn-edit" onclick="editBlogPost(${index})">Edit</button>
          <button class="btn-danger" onclick="deleteBlogPost(${index})">Delete</button>
        </div>
      </div>`
    )
    .join("");
}

async function deleteBlogPost(index) {
  if (!checkAuth()) return;
  if (!confirm("Are you sure you want to delete this blog post?")) return;
  contentData.blog.posts.splice(index, 1);
  loadBlogList();
  await persistContent("Blog post deleted!");
}

async function editBlogPost(index) {
  if (!checkAuth()) return;
  const post = contentData.blog.posts[index];
  document.getElementById("blog-title").value = post.title;
  document.getElementById("blog-slug").value = post.slug;
  document.getElementById("blog-date").value = post.date;
  document.getElementById("blog-excerpt").value = post.excerpt;
  document.getElementById("blog-content").value = post.content;
  contentData.blog.posts.splice(index, 1);
  loadBlogList();
  await persistContent("Post loaded for editing. Save the form to publish changes.");
  document.getElementById("blog-title").focus();
  document.querySelector("#blog form").scrollIntoView({ behavior: "smooth" });
}

// ============ EVENTS ============
async function addEvent(event) {
  if (!checkAuth()) return;
  event.preventDefault();

  const title = document.getElementById("event-title").value;
  const outcomesStr = document.getElementById("event-outcomes").value;
  const outcomes = outcomesStr
    .split(",")
    .map((o) => o.trim())
    .filter((o) => o);

  contentData.events.push({
    id: title.toLowerCase().replace(/\s+/g, "-").substring(0, 20),
    title,
    category: document.getElementById("event-category").value,
    start: document.getElementById("event-datetime").value,
    age: document.getElementById("event-age").value,
    materials: document.getElementById("event-materials").value,
    outcomes,
    description: document.getElementById("event-description").value,
  });

  event.target.reset();
  loadEventsList();
  await persistContent("Event published to all devices!");
}

function loadEventsList() {
  const eventsItems = document.getElementById("events-items");
  const eventsData = contentData.events || [];

  if (eventsData.length === 0) {
    eventsItems.innerHTML =
      '<div class="empty-state">No events yet. Add one above!</div>';
    return;
  }

  eventsItems.innerHTML = eventsData
    .map((evt, index) => {
      const formattedDate = new Date(evt.start).toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      });
      return `
      <div class="item-card">
        <div class="item-info">
          <h3 class="item-title">${escapeHtml(evt.title)}</h3>
          <div class="item-meta">📅 ${escapeHtml(formattedDate)}</div>
          <div class="item-meta">👥 Age: ${escapeHtml(evt.age)}</div>
          <div class="item-meta">📌 ${escapeHtml(evt.category)}</div>
          <p class="item-preview">${escapeHtml(evt.description)}</p>
        </div>
        <div class="item-actions">
          <button class="btn-edit" onclick="editEvent(${index})">Edit</button>
          <button class="btn-danger" onclick="deleteEvent(${index})">Delete</button>
        </div>
      </div>`;
    })
    .join("");
}

async function deleteEvent(index) {
  if (!checkAuth()) return;
  if (!confirm("Are you sure you want to delete this event?")) return;
  contentData.events.splice(index, 1);
  loadEventsList();
  await persistContent("Event deleted!");
}

async function editEvent(index) {
  if (!checkAuth()) return;
  const evt = contentData.events[index];
  document.getElementById("event-title").value = evt.title;
  document.getElementById("event-category").value = evt.category;
  document.getElementById("event-datetime").value = evt.start;
  document.getElementById("event-age").value = evt.age;
  document.getElementById("event-materials").value = evt.materials;
  document.getElementById("event-description").value = evt.description;
  document.getElementById("event-outcomes").value = (evt.outcomes || []).join(
    ", "
  );
  contentData.events.splice(index, 1);
  loadEventsList();
  await persistContent("Event loaded for editing. Save the form to publish changes.");
  document.getElementById("event-title").focus();
  document.querySelector("#events form").scrollIntoView({ behavior: "smooth" });
}

// ============ GALLERY ============
async function addGalleryItem(event) {
  if (!checkAuth()) return;
  event.preventDefault();

  let image = document.getElementById("gallery-image").value.trim();
  if (image.startsWith("data:image") && window.ContentStore) {
    try {
      image = await ContentStore.compressImageDataUrl(image, 1000, 0.7);
    } catch (e) {
      /* keep original */
    }
  }

  contentData.gallery.push({
    id: document
      .getElementById("gallery-title")
      .value.toLowerCase()
      .replace(/\s+/g, "-")
      .substring(0, 20),
    title: document.getElementById("gallery-title").value,
    artist: document.getElementById("gallery-artist").value,
    category: document.getElementById("gallery-category").value,
    medium: document.getElementById("gallery-medium").value,
    story: document.getElementById("gallery-story").value,
    image,
  });

  event.target.reset();
  loadGalleryList();
  await persistContent("Gallery item published to all devices!");
}

function loadGalleryList() {
  const galleryItems = document.getElementById("gallery-items");
  const galleryData = contentData.gallery || [];

  if (galleryData.length === 0) {
    galleryItems.innerHTML =
      '<div class="empty-state">No gallery items yet. Add one above!</div>';
    return;
  }

  galleryItems.innerHTML = galleryData
    .map(
      (item, index) => `
      <div class="item-card">
        <div class="item-info">
          <h3 class="item-title">${escapeHtml(item.title)}</h3>
          <div class="item-meta">👤 ${escapeHtml(item.artist)}</div>
          <div class="item-meta">📂 ${escapeHtml(item.category)}</div>
          <div class="item-meta">🎨 ${escapeHtml(item.medium)}</div>
          <p class="item-preview">${escapeHtml(item.story)}</p>
        </div>
        <div class="item-actions">
          <button class="btn-edit" onclick="editGalleryItem(${index})">Edit</button>
          <button class="btn-danger" onclick="deleteGalleryItem(${index})">Delete</button>
        </div>
      </div>`
    )
    .join("");
}

async function deleteGalleryItem(index) {
  if (!checkAuth()) return;
  if (!confirm("Are you sure you want to delete this gallery item?")) return;
  contentData.gallery.splice(index, 1);
  loadGalleryList();
  await persistContent("Gallery item deleted!");
}

async function editGalleryItem(index) {
  if (!checkAuth()) return;
  const item = contentData.gallery[index];
  document.getElementById("gallery-title").value = item.title;
  document.getElementById("gallery-artist").value = item.artist;
  document.getElementById("gallery-category").value = item.category;
  document.getElementById("gallery-medium").value = item.medium;
  document.getElementById("gallery-story").value = item.story;
  document.getElementById("gallery-image").value = item.image;
  contentData.gallery.splice(index, 1);
  loadGalleryList();
  await persistContent("Gallery item loaded for editing. Save the form to publish changes.");
  document.getElementById("gallery-title").focus();
  document.querySelector("#gallery form").scrollIntoView({ behavior: "smooth" });
}

// ============ SOCIAL MEDIA ============
async function addSocialMedia(event) {
  if (!checkAuth()) return;
  event.preventDefault();

  contentData.social.push({
    type: document.getElementById("social-type").value,
    title: document.getElementById("social-title").value,
    description: document.getElementById("social-description").value,
    url: document.getElementById("social-url").value,
    date: document.getElementById("social-date").value,
  });

  event.target.reset();
  loadSocialList();
  await persistContent("Social post published to all devices!");
}

function loadSocialList() {
  const socialItems = document.getElementById("social-items");
  const socialData = contentData.social || [];

  if (socialData.length === 0) {
    socialItems.innerHTML =
      '<div class="empty-state">No social media posts yet. Add one above!</div>';
    return;
  }

  const icons = {
    youtube: "▶",
    instagram: "📷",
    tiktok: "🎵",
    facebook: "📘",
    twitter: "🐦",
    social: "📱",
  };

  socialItems.innerHTML = socialData
    .map((post, index) => {
      const icon = icons[post.type] || "📱";
      return `
      <div class="item-card">
        <div class="item-info">
          <h3 class="item-title">${icon} ${escapeHtml(post.title)}</h3>
          <div class="item-meta">📅 ${escapeHtml(post.date)}</div>
          <div class="item-meta">🔗 ${escapeHtml(post.url)}</div>
          <p class="item-preview">${escapeHtml(post.description || "")}</p>
        </div>
        <div class="item-actions">
          <button class="btn-edit" onclick="editSocialMedia(${index})">Edit</button>
          <button class="btn-danger" onclick="deleteSocialMedia(${index})">Delete</button>
        </div>
      </div>`;
    })
    .join("");
}

async function deleteSocialMedia(index) {
  if (!checkAuth()) return;
  if (!confirm("Are you sure you want to delete this social post?")) return;
  contentData.social.splice(index, 1);
  loadSocialList();
  await persistContent("Social post deleted!");
}

async function editSocialMedia(index) {
  if (!checkAuth()) return;
  const post = contentData.social[index];
  document.getElementById("social-title").value = post.title;
  document.getElementById("social-type").value = post.type;
  document.getElementById("social-url").value = post.url;
  document.getElementById("social-date").value = post.date;
  document.getElementById("social-description").value = post.description || "";
  contentData.social.splice(index, 1);
  loadSocialList();
  await persistContent("Social post loaded for editing. Save the form to publish changes.");
  document.getElementById("social-title").focus();
  document.querySelector("#social form").scrollIntoView({ behavior: "smooth" });
}

// ============ EXPORT / IMPORT ============
function exportData() {
  if (!checkAuth()) return;
  const allData = {
    ...contentData,
    exportDate: new Date().toISOString(),
  };
  const dataStr = JSON.stringify(allData, null, 2);
  const dataBlob = new Blob([dataStr], { type: "application/json" });
  const url = URL.createObjectURL(dataBlob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `fasa-content-backup-${new Date().toISOString().split("T")[0]}.json`;
  link.click();
  showSuccess("Data exported!");
}

function importData() {
  if (!checkAuth()) return;
  const input = document.createElement("input");
  input.type = "file";
  input.accept = ".json";
  input.onchange = (e) => {
    const file = e.target.files[0];
    const reader = new FileReader();
    reader.onload = async (event) => {
      try {
        const data = JSON.parse(event.target.result);
        if (!(data.blog && data.events && data.gallery && data.social)) {
          alert("Invalid backup file format.");
          return;
        }
        contentData = ContentStore.normalize(data);
        renderAllLists();
        await persistContent("Data imported and published!");
      } catch (error) {
        alert("Error reading file: " + error.message);
      }
    };
    reader.readAsText(file);
  };
  input.click();
}

function escapeHtml(value) {
  return String(value == null ? "" : value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

// ============ IMAGE PICKER ============
let _pickedImage = null;

function setupImagePicker() {
  const openBtn = document.getElementById("open-image-picker");
  const modal = document.getElementById("image-picker-modal");
  const closeBtn = document.getElementById("close-image-picker");
  const cancelBtn = document.getElementById("cancel-image-picker");
  const confirmBtn = document.getElementById("confirm-image-picker");
  const dropArea = document.getElementById("drop-area");
  const fileInput = document.getElementById("image-file-input");

  if (!openBtn || !modal || !dropArea || !fileInput) return;

  openBtn.addEventListener("click", openImagePicker);
  closeBtn && closeBtn.addEventListener("click", closeImagePicker);
  cancelBtn && cancelBtn.addEventListener("click", closeImagePicker);
  confirmBtn && confirmBtn.addEventListener("click", confirmImageSelection);

  const localUploadBtn = document.getElementById("upload-image-local");
  const localFileInput = document.getElementById("gallery-image-local-input");
  if (localUploadBtn && localFileInput) {
    localUploadBtn.addEventListener("click", () => localFileInput.click());
    localFileInput.addEventListener("change", async (e) => {
      const f = e.target.files && e.target.files[0];
      if (!f) return;
      if (!f.type || !f.type.startsWith("image/")) {
        alert("Please select an image file.");
        return;
      }
      const reader = new FileReader();
      reader.onload = async function (ev) {
        let dataUrl = ev.target.result;
        if (window.ContentStore) {
          try {
            dataUrl = await ContentStore.compressImageDataUrl(dataUrl, 1000, 0.7);
          } catch (err) {
            /* keep original */
          }
        }
        const galleryInput = document.getElementById("gallery-image");
        if (galleryInput) {
          galleryInput.value = dataUrl;
          showSuccess("Image selected from device.");
        }
      };
      reader.onerror = function () {
        alert("Error reading file.");
      };
      reader.readAsDataURL(f);
    });
  }

  dropArea.addEventListener("click", () => fileInput.click());

  ["dragenter", "dragover"].forEach((ev) => {
    dropArea.addEventListener(ev, (e) => {
      e.preventDefault();
      e.stopPropagation();
      dropArea.style.borderColor = "#2d8a57";
    });
  });

  ["dragleave", "drop"].forEach((ev) => {
    dropArea.addEventListener(ev, (e) => {
      e.preventDefault();
      e.stopPropagation();
      dropArea.style.borderColor = "#ddd";
    });
  });

  dropArea.addEventListener("drop", (e) => {
    const files = e.dataTransfer && e.dataTransfer.files;
    if (files && files.length) handleFile(files[0]);
  });

  fileInput.addEventListener("change", (e) => {
    const f = e.target.files && e.target.files[0];
    if (f) handleFile(f);
  });
}

function openImagePicker() {
  const modal = document.getElementById("image-picker-modal");
  if (!modal) return;
  modal.classList.add("show");
  modal.setAttribute("aria-hidden", "false");
  _pickedImage = null;
  const preview = document.getElementById("image-preview");
  if (preview) preview.style.display = "none";
}

function closeImagePicker() {
  const modal = document.getElementById("image-picker-modal");
  if (!modal) return;
  modal.classList.remove("show");
  modal.setAttribute("aria-hidden", "true");
  _pickedImage = null;
}

function handleFile(file) {
  if (!file) return;
  if (!file.type || !file.type.startsWith("image/")) {
    alert("Please select an image file.");
    return;
  }
  const reader = new FileReader();
  reader.onload = async function (ev) {
    let dataUrl = ev.target.result;
    if (window.ContentStore) {
      try {
        dataUrl = await ContentStore.compressImageDataUrl(dataUrl, 1000, 0.7);
      } catch (err) {
        /* keep original */
      }
    }
    _pickedImage = {
      name: file.name,
      size: file.size,
      type: file.type,
      dataUrl,
    };
    updateImagePreview(_pickedImage);
  };
  reader.onerror = function () {
    alert("Error reading file.");
  };
  reader.readAsDataURL(file);
}

function updateImagePreview(img) {
  const preview = document.getElementById("image-preview");
  const imgEl = document.getElementById("image-preview-img");
  const nameEl = document.getElementById("image-preview-name");
  const sizeEl = document.getElementById("image-preview-size");
  if (!img || !preview || !imgEl) return;
  imgEl.src = img.dataUrl;
  nameEl.textContent = img.name || "Selected image";
  sizeEl.textContent = img.size ? `${Math.round(img.size / 1024)} KB` : "";
  preview.style.display = "flex";
}

function confirmImageSelection() {
  if (!_pickedImage || !_pickedImage.dataUrl) {
    alert("No image selected.");
    return;
  }
  const galleryInput = document.getElementById("gallery-image");
  if (!galleryInput) return;
  galleryInput.value = _pickedImage.dataUrl;
  closeImagePicker();
}
