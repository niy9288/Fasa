// Shared content store — cloud (JSONBin) first so every device sees the same content.
// Static data/*.json files remain the built-in seed. Admin-added items live in the cloud.

(function (global) {
  const EMPTY = {
    blog: { posts: [], media: [] },
    events: [],
    gallery: [],
    social: [],
  };

  const CACHE_KEY = "palm_tree_content_cache";
  let memoryCache = null;
  let loadPromise = null;

  function cfg() {
    return global.CONTENT_CONFIG || {};
  }

  function isCloudConfigured() {
    const c = cfg();
    return Boolean(c.binId && String(c.binId).trim());
  }

  function canWriteCloud() {
    const c = cfg();
    return Boolean(isCloudConfigured() && c.masterKey && String(c.masterKey).trim());
  }

  function clone(data) {
    return JSON.parse(JSON.stringify(data || EMPTY));
  }

  function normalize(data) {
    const d = data && typeof data === "object" ? data : {};
    return {
      blog: {
        posts: Array.isArray(d.blog?.posts) ? d.blog.posts : [],
        media: Array.isArray(d.blog?.media) ? d.blog.media : [],
      },
      events: Array.isArray(d.events) ? d.events : [],
      gallery: Array.isArray(d.gallery) ? d.gallery : [],
      social: Array.isArray(d.social) ? d.social : [],
    };
  }

  function readLocalCache() {
    try {
      const raw = localStorage.getItem(CACHE_KEY);
      if (!raw) return null;
      return normalize(JSON.parse(raw));
    } catch (e) {
      return null;
    }
  }

  function writeLocalCache(data) {
    try {
      localStorage.setItem(CACHE_KEY, JSON.stringify(normalize(data)));
    } catch (e) {
      console.warn("Could not cache content locally:", e.message);
    }
  }

  function syncLegacyKeys(data) {
    const payload = normalize(data);
    try {
      localStorage.setItem("blog_data", JSON.stringify(payload.blog));
      localStorage.setItem("events_data", JSON.stringify(payload.events));
      localStorage.setItem("gallery_data", JSON.stringify(payload.gallery));
      localStorage.setItem("social_data", JSON.stringify(payload.social));
    } catch (e) {
      /* ignore quota */
    }
  }

  function migrateLegacyLocalStorage() {
    const out = clone(EMPTY);
    try {
      const blog = localStorage.getItem("blog_data");
      if (blog) {
        const parsed = JSON.parse(blog);
        if (parsed && typeof parsed === "object") {
          out.blog.posts = Array.isArray(parsed.posts) ? parsed.posts : [];
          out.blog.media = Array.isArray(parsed.media) ? parsed.media : [];
        }
      }
      const events = localStorage.getItem("events_data");
      if (events) {
        const parsed = JSON.parse(events);
        if (Array.isArray(parsed)) out.events = parsed;
      }
      const gallery = localStorage.getItem("gallery_data");
      if (gallery) {
        const parsed = JSON.parse(gallery);
        if (Array.isArray(parsed)) out.gallery = parsed;
      }
      const social = localStorage.getItem("social_data");
      if (social) {
        const parsed = JSON.parse(social);
        if (Array.isArray(parsed)) out.social = parsed;
      }
    } catch (e) {
      console.warn("Legacy localStorage migration failed", e);
    }
    return out;
  }

  async function fetchJson(path) {
    const res = await fetch(path, { cache: "no-store" });
    if (!res.ok) throw new Error("Failed to load " + path);
    return res.json();
  }

  async function loadStaticFiles() {
    const [blog, events, gallery] = await Promise.all([
      fetchJson("data/blog.json").catch(() => ({ posts: [], media: [] })),
      fetchJson("data/events.json").catch(() => []),
      fetchJson("data/gallery.json").catch(() => []),
    ]);

    let social = [];
    try {
      social = await fetchJson("data/social.json");
      if (!Array.isArray(social)) social = [];
    } catch (e) {
      social = [];
    }

    const blogObj = Array.isArray(blog)
      ? {
          posts: blog.filter((p) => !p.type || p.type === "post"),
          media: blog.filter((p) => p.type === "youtube" || p.type === "social"),
        }
      : {
          posts: Array.isArray(blog.posts) ? blog.posts : [],
          media: Array.isArray(blog.media) ? blog.media : [],
        };

    return normalize({
      blog: blogObj,
      events: Array.isArray(events) ? events : [],
      gallery: Array.isArray(gallery) ? gallery : [],
      social,
    });
  }

  function authHeaders(forWrite) {
    const c = cfg();
    const headers = { Accept: "application/json" };
    if (forWrite) {
      headers["Content-Type"] = "application/json";
      headers["X-Master-Key"] = c.masterKey;
      headers["X-Bin-Versioning"] = "false";
    } else if (c.readAccessKey && String(c.readAccessKey).trim()) {
      headers["X-Access-Key"] = c.readAccessKey;
    } else if (c.masterKey && String(c.masterKey).trim()) {
      headers["X-Master-Key"] = c.masterKey;
    }
    return headers;
  }

  async function loadDynamicFromCloud() {
    const c = cfg();
    // Use meta=false query so public pages can read without custom headers / CORS issues
    const url = `${c.apiBase}/b/${encodeURIComponent(c.binId)}/latest?meta=false`;
    const headers = authHeaders(false);
    const res = await fetch(url, {
      method: "GET",
      headers,
      cache: "no-store",
    });
    if (!res.ok) {
      const text = await res.text().catch(() => "");
      throw new Error("Cloud read failed (" + res.status + "): " + text);
    }
    const data = await res.json();
    return normalize(data.record ? data.record : data);
  }

  async function saveToCloud(data) {
    if (!canWriteCloud()) {
      throw new Error(
        "Cloud sync is not configured. Add binId and masterKey in js/content-config.js"
      );
    }
    const c = cfg();
    const payload = normalize(data);
    const res = await fetch(`${c.apiBase}/b/${encodeURIComponent(c.binId)}`, {
      method: "PUT",
      headers: authHeaders(true),
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      const text = await res.text().catch(() => "");
      throw new Error("Cloud save failed (" + res.status + "): " + text);
    }
    memoryCache = payload;
    writeLocalCache(payload);
    syncLegacyKeys(payload);
    return payload;
  }

  async function createCloudBin(seedData) {
    const c = cfg();
    if (!c.masterKey || !String(c.masterKey).trim()) {
      throw new Error("Add your JSONBin masterKey in js/content-config.js first.");
    }
    const payload = normalize(seedData || EMPTY);
    const res = await fetch(`${c.apiBase}/b`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Master-Key": c.masterKey,
        "X-Bin-Private": "false",
        "X-Bin-Name": "palm-tree-library-content",
      },
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      const text = await res.text().catch(() => "");
      throw new Error("Could not create cloud bin (" + res.status + "): " + text);
    }
    const json = await res.json();
    const id = json?.metadata?.id;
    if (!id) throw new Error("Cloud bin created but no ID was returned.");
    c.binId = id;
    memoryCache = payload;
    writeLocalCache(payload);
    syncLegacyKeys(payload);
    return { binId: id, data: payload };
  }

  function itemKey(item, fallbackIndex) {
    if (!item || typeof item !== "object") return "i:" + fallbackIndex;
    return (
      item.id ||
      item.slug ||
      (item.url && item.title ? item.url + "|" + item.title : null) ||
      item.url ||
      item.title ||
      item.image ||
      "i:" + fallbackIndex
    );
  }

  function mergeUnique(baseList, extraList) {
    const result = Array.isArray(baseList) ? [...baseList] : [];
    const seen = new Set(result.map((item, i) => itemKey(item, i)));
    (extraList || []).forEach((item, i) => {
      const key = itemKey(item, i);
      if (!seen.has(key)) {
        seen.add(key);
        result.push(item);
      }
    });
    return result;
  }

  // Dynamic/admin-only content (what admin edits)
  async function loadDynamic(forceRefresh) {
    if (!forceRefresh && memoryCache) return clone(memoryCache);
    if (!forceRefresh && loadPromise) return loadPromise;

    loadPromise = (async () => {
      let dynamic = null;

      if (isCloudConfigured()) {
        try {
          dynamic = await loadDynamicFromCloud();
        } catch (e) {
          console.warn("Cloud content unavailable, using local cache:", e.message);
          dynamic = readLocalCache() || migrateLegacyLocalStorage();
        }
      } else {
        dynamic = readLocalCache() || migrateLegacyLocalStorage();
      }

      memoryCache = normalize(dynamic || EMPTY);
      syncLegacyKeys(memoryCache);
      return clone(memoryCache);
    })();

    try {
      return await loadPromise;
    } finally {
      loadPromise = null;
    }
  }

  // Full content for public pages: static seed + cloud/admin items
  async function loadAll(forceRefresh) {
    const [staticData, dynamic] = await Promise.all([
      loadStaticFiles(),
      loadDynamic(forceRefresh),
    ]);

    const socialAsMedia = (dynamic.social || []).map((s) => ({
      type: s.type || "social",
      title: s.title,
      description: s.description,
      url: s.url,
      date: s.date,
      platform: s.platform,
    }));

    return {
      blog: {
        posts: mergeUnique(staticData.blog.posts, dynamic.blog.posts),
        media: mergeUnique(
          staticData.blog.media,
          mergeUnique(dynamic.blog.media, socialAsMedia)
        ),
      },
      events: mergeUnique(staticData.events, dynamic.events),
      gallery: mergeUnique(staticData.gallery, dynamic.gallery),
      social: mergeUnique(staticData.social, dynamic.social),
    };
  }

  async function saveAll(data) {
    const payload = normalize(data);
    memoryCache = payload;
    writeLocalCache(payload);
    syncLegacyKeys(payload);

    if (canWriteCloud()) {
      await saveToCloud(payload);
      return payload;
    }

    if (!isCloudConfigured()) {
      throw new Error(
        "Saved on this device only. Set up cloud sync so phones and other laptops can see new content."
      );
    }

    throw new Error(
      "Missing masterKey in js/content-config.js — cannot publish to the cloud."
    );
  }

  function getCached() {
    return memoryCache ? clone(memoryCache) : null;
  }

  function setCached(data) {
    memoryCache = normalize(data);
    writeLocalCache(memoryCache);
    syncLegacyKeys(memoryCache);
  }

  function compressImageDataUrl(dataUrl, maxWidth, quality) {
    maxWidth = maxWidth || 1000;
    quality = quality || 0.72;
    return new Promise((resolve, reject) => {
      if (
        !dataUrl ||
        typeof dataUrl !== "string" ||
        !dataUrl.startsWith("data:image")
      ) {
        resolve(dataUrl);
        return;
      }
      const img = new Image();
      img.onload = function () {
        const scale = Math.min(1, maxWidth / img.width);
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement("canvas");
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext("2d");
        ctx.drawImage(img, 0, 0, w, h);
        try {
          resolve(canvas.toDataURL("image/jpeg", quality));
        } catch (e) {
          resolve(dataUrl);
        }
      };
      img.onerror = function () {
        reject(new Error("Could not process image"));
      };
      img.src = dataUrl;
    });
  }

  global.ContentStore = {
    EMPTY,
    isCloudConfigured,
    canWriteCloud,
    loadAll,
    loadDynamic,
    saveAll,
    loadStaticFiles,
    migrateLegacyLocalStorage,
    createCloudBin,
    getCached,
    setCached,
    normalize,
    compressImageDataUrl,
  };
})(window);
