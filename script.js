// ELFYNNOO Portfolio — interactive features
// Google Sheets setup: deploy a Google Apps Script as a Web App, then paste its URL below.
// Leave the value empty until the endpoint is ready. The form will explain this to visitors.
const GOOGLE_SHEETS_ENDPOINT = "";

const yearElement = document.getElementById("year");
if (yearElement) yearElement.textContent = new Date().getFullYear();

const menuToggle = document.getElementById("menuToggle");
const navLinks = document.getElementById("navLinks");

if (menuToggle && navLinks) {
  menuToggle.addEventListener("click", () => {
    const isOpen = navLinks.classList.toggle("open");
    menuToggle.setAttribute("aria-expanded", String(isOpen));
    menuToggle.setAttribute("aria-label", isOpen ? "Close navigation" : "Open navigation");
  });

  navLinks.querySelectorAll("a").forEach((link) => {
    link.addEventListener("click", () => {
      navLinks.classList.remove("open");
      menuToggle.setAttribute("aria-expanded", "false");
      menuToggle.setAttribute("aria-label", "Open navigation");
    });
  });
}

// Highlight the navigation item for the section currently in view.
const sections = document.querySelectorAll("main section[id]");
const navItems = document.querySelectorAll(".nav-links a");
if ("IntersectionObserver" in window && sections.length && navItems.length) {
  const observer = new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      if (!entry.isIntersecting) return;
      navItems.forEach((item) => {
        const active = item.getAttribute("href") === `#${entry.target.id}`;
        item.classList.toggle("active", active);
      });
    });
  }, { rootMargin: "-25% 0px -60% 0px", threshold: 0 });
  sections.forEach((section) => observer.observe(section));
}

// Contact form: submits to the configured Google Apps Script endpoint.
const contactForm = document.getElementById("contactForm");
const formFeedback = document.getElementById("formFeedback");
if (contactForm) {
  contactForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (!contactForm.reportValidity()) return;

    if (!GOOGLE_SHEETS_ENDPOINT) {
      formFeedback.textContent = "The contact form is designed for Google Sheets. Add your Apps Script Web App URL in script.js to activate submissions.";
      return;
    }

    const submitButton = contactForm.querySelector("button[type='submit']");
    const originalText = submitButton.innerHTML;
    submitButton.disabled = true;
    submitButton.textContent = "Sending...";
    formFeedback.textContent = "";

    const formData = Object.fromEntries(new FormData(contactForm).entries());
    try {
      await fetch(GOOGLE_SHEETS_ENDPOINT, {
        method: "POST",
        mode: "no-cors",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...formData, submittedAt: new Date().toISOString() })
      });
      formFeedback.textContent = "Your message has been submitted. Thank you for reaching out!";
      contactForm.reset();
    } catch (error) {
      formFeedback.textContent = "Sorry, the message could not be sent. Please contact me by email instead.";
    } finally {
      submitButton.disabled = false;
      submitButton.innerHTML = originalText;
    }
  });
}


/* Portfolio Editor: files are kept in IndexedDB; text records in localStorage.
   This is a local browser editor, not a public upload service. */
(() => {
  const $ = (id) => document.getElementById(id);
  const DB_NAME = "elfynnooPortfolioDB";
  const STORE = "media";
  const TEXT_KEY = "elfynnooPortfolioContent";
  const state = { projects: [], experiences: [], staticMedia: {}, profileView: { zoom: 100, x: 50, y: 50 }, editingProject: null, editingExperience: null, profileFile: null, projectFile: null };
  const editor = $("portfolioEditor");
  if (!editor) return;

  const openDB = () => new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  const mediaSet = async (key, file) => {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, "readwrite");
      tx.objectStore(STORE).put(file, key);
      tx.oncomplete = () => { db.close(); resolve(); };
      tx.onerror = () => { db.close(); reject(tx.error); };
    });
  };
  const mediaGet = async (key) => {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, "readonly");
      const req = tx.objectStore(STORE).get(key);
      req.onsuccess = () => { db.close(); resolve(req.result || null); };
      req.onerror = () => { db.close(); reject(req.error); };
    });
  };
  const mediaDelete = async (key) => {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, "readwrite");
      tx.objectStore(STORE).delete(key);
      tx.oncomplete = () => { db.close(); resolve(); };
      tx.onerror = () => { db.close(); reject(tx.error); };
    });
  };
  const loadText = () => {
    try {
      const saved = JSON.parse(localStorage.getItem(TEXT_KEY) || "{}");
      state.projects = Array.isArray(saved.projects) ? saved.projects : [];
      state.experiences = Array.isArray(saved.experiences) ? saved.experiences : [];
      state.staticMedia = saved.staticMedia && typeof saved.staticMedia === "object" ? saved.staticMedia : {};
      if (saved.profileView) state.profileView = { ...state.profileView, ...saved.profileView };
    } catch { state.projects = []; state.experiences = []; state.staticMedia = {}; }
  };
  const saveText = () => localStorage.setItem(TEXT_KEY, JSON.stringify({
    projects: state.projects, experiences: state.experiences, staticMedia: state.staticMedia, profileView: state.profileView
  }));
  const status = (message) => { $("editorStatus").textContent = message; };
  const safe = (value) => String(value || "").replace(/[&<>"']/g, c => ({
    "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;"
  })[c]);

  // File validation: extension AND MIME type must match a supported format.
  const EXT = { image: ["jpg", "jpeg", "png", "webp"], video: ["mp4", "webm"] };
  const ACCEPT = { image: ".jpg,.jpeg,.png,.webp", video: ".mp4,.webm" };
  const fileKind = (file) => {
    const ext = (file.name.split(".").pop() || "").toLowerCase();
    return Object.keys(EXT).find(k => EXT[k].includes(ext) && file.type.startsWith(k + "/")) || null;
  };

  $("openEditor").addEventListener("click", () => { editor.hidden = false; document.body.classList.add("editor-opened"); });
  const closeEditor = () => { editor.hidden = true; document.body.classList.remove("editor-opened"); };
  $("closeEditor").addEventListener("click", closeEditor);
  $("editorBackdrop").addEventListener("click", closeEditor);
  document.addEventListener("keydown", e => { if (e.key === "Escape" && !editor.hidden) closeEditor(); });

  document.querySelectorAll(".editor-tab").forEach(tab => tab.addEventListener("click", () => {
    document.querySelectorAll(".editor-tab").forEach(t => t.classList.toggle("active", t === tab));
    document.querySelectorAll(".editor-page").forEach(page => page.classList.toggle("active", page.dataset.page === tab.dataset.tab));
    status("");
  }));

  const previewFile = (file, target) => {
    target.replaceChildren();
    if (!file) { target.textContent = "No file selected"; return; }
    const url = URL.createObjectURL(file);
    const node = file.type.startsWith("video/") ? document.createElement("video") : document.createElement("img");
    node.src = url;
    if (node.tagName === "VIDEO") { node.controls = true; node.muted = true; }
    node.alt = "Selected media preview";
    target.append(node);
  };
  $("profileUpload").addEventListener("change", e => {
    const file = e.target.files[0] || null;
    if (file && fileKind(file) !== "image") {
      status("Unsupported format. Use JPG, JPEG, PNG, or WebP."); e.target.value = ""; state.profileFile = null;
      $("profilePreview").textContent = "No new image selected"; return;
    }
    state.profileFile = file; previewFile(file, $("profilePreview")); status("");
  });
  $("saveProfile").addEventListener("click", async () => {
    if (!state.profileFile) { status("Choose a profile image first."); return; }
    if (fileKind(state.profileFile) !== "image") { status("Please choose a JPG, JPEG, PNG, or WebP image."); return; }
    try {
      await mediaSet("profile", state.profileFile);
      await renderProfile();
      state.profileFile = null; $("profileUpload").value = "";
      $("profilePreview").textContent = "Profile photo saved.";
      status("Profile photo saved in this browser.");
    } catch { status("Could not save the image. Try a smaller file."); }
  });
  const applyProfileView = () => {
    const { zoom, x, y } = state.profileView, img = $("profileImage");
    img.style.objectPosition = `${x}% ${y}%`; img.style.transformOrigin = `${x}% ${y}%`; img.style.transform = `scale(${zoom / 100})`;
    $("profileZoom").value = zoom; $("profileX").value = x; $("profileY").value = y;
  };
  [["profileZoom", "zoom"], ["profileX", "x"], ["profileY", "y"]].forEach(([id, key]) => $(id).addEventListener("input", () => {
    state.profileView[key] = Number($(id).value); applyProfileView(); saveText();
  }));
  $("removeProfile").addEventListener("click", async () => {
    if (!confirm("Remove the profile photo and go back to the placeholder?")) return;
    await mediaDelete("profile");
    const img = $("profileImage"); img.hidden = true; img.removeAttribute("src");
    $("portraitPlaceholder").hidden = false; state.profileView = { zoom: 100, x: 50, y: 50 }; applyProfileView(); saveText();
    $("profilePreview").textContent = "No new image selected"; status("Profile photo removed.");
  });
  async function renderProfile() {
    applyProfileView();
    const file = await mediaGet("profile");
    if (!file) return;
    const img = $("profileImage");
    if (img.dataset.url) URL.revokeObjectURL(img.dataset.url);
    img.dataset.url = URL.createObjectURL(file);
    img.src = img.dataset.url;
    img.hidden = false;
    $("portraitPlaceholder").hidden = true;
  }

  $("projectMediaType").addEventListener("change", () => {
    $("projectFile").accept = ACCEPT[$("projectMediaType").value];
    state.projectFile = null; $("projectFile").value = "";
    $("projectPreview").textContent = "Media preview will appear here";
  });
  $("projectFile").addEventListener("change", e => {
    const file = e.target.files[0] || null, want = $("projectMediaType").value;
    if (file && fileKind(file) !== want) {
      status(`Unsupported file. Allowed: ${ACCEPT[want].replaceAll(".", "").replaceAll(",", ", ").toUpperCase()}.`);
      e.target.value = ""; state.projectFile = null; $("projectPreview").textContent = "Media preview will appear here"; return;
    }
    state.projectFile = file; previewFile(file, $("projectPreview")); status("");
  });
  function resetProjectForm() {
    state.editingProject = null; state.projectFile = null;
    $("projectEditorForm").reset(); $("projectPreview").textContent = "Media preview will appear here";
    $("projectFormTitle").textContent = "Add a project"; $("saveProject").textContent = "Add Project";
    $("cancelProjectEdit").hidden = true;
    $("projectFile").required = true;
  }
  $("cancelProjectEdit").addEventListener("click", resetProjectForm);
  $("projectEditorForm").addEventListener("submit", async e => {
    e.preventDefault();
    const type = $("projectMediaType").value;
    if (state.projectFile && fileKind(state.projectFile) !== type) {
      status("The selected file does not match the media type."); return;
    }
    const id = state.editingProject || `project-${Date.now()}`;
    try {
      if (state.projectFile) await mediaSet(id, state.projectFile);
      else if (!state.editingProject) { status("Choose an image or video first."); return; }
      const old = state.projects.find(p => p.id === id);
      state.projects = state.projects.filter(p => p.id !== id);
      state.projects.push({ id, title: $("projectTitle").value.trim(), category: $("projectCategory").value.trim().toUpperCase(),
        description: $("projectDescription").value.trim(), type, mediaName: state.projectFile?.name || old?.mediaName || "" });
      saveText(); await renderProjects(); resetProjectForm();
      status("Project saved.");
    } catch { status("Could not save this media. Try a smaller file."); }
  });
  async function renderProjects() {
    const list = $("managedProjects"); list.replaceChildren();
    const grid = document.querySelector(".project-grid");
    grid.querySelectorAll("[data-added-project]").forEach(n => n.remove());
    if (!state.projects.length) list.innerHTML = '<p class="editor-help">No added projects yet.</p>';
    for (const p of state.projects) {
      const row = document.createElement("div"); row.className = "managed-row";
      row.innerHTML = `<span><strong>${safe(p.title)}</strong><small>${safe(p.category)} · ${safe(p.mediaName)}</small></span><span><button type="button" data-edit="${safe(p.id)}">Edit</button><button type="button" data-delete="${safe(p.id)}">Delete</button></span>`;
      list.append(row);
      const card = document.createElement("article"); card.className = "project-card"; card.dataset.addedProject = p.id;
      const media = document.createElement("div"); media.className = "project-media";
      const file = await mediaGet(p.id);
      if (file) {
        const url = URL.createObjectURL(file);
        if (p.type === "video") { const v = document.createElement("video"); v.src = url; v.controls = true; media.append(v); }
        else { const img = document.createElement("img"); img.src = url; img.alt = p.title; media.append(img); }
      } else media.textContent = "Media unavailable";
      const info = document.createElement("div"); info.className = "project-info";
      info.innerHTML = `<p class="project-category">${safe(p.category)}</p><h3>${safe(p.title)}</h3><p>${safe(p.description)}</p><span class="project-number">+</span>`;
      card.append(media, info); grid.append(card);
    }
    list.querySelectorAll("[data-edit]").forEach(btn => btn.addEventListener("click", () => {
      const p = state.projects.find(x => x.id === btn.dataset.edit); if (!p) return;
      state.editingProject = p.id; $("projectTitle").value = p.title; $("projectCategory").value = p.category;
      $("projectDescription").value = p.description; $("projectMediaType").value = p.type;
      $("projectFile").accept = ACCEPT[p.type]; $("projectFile").required = false;
      $("projectFormTitle").textContent = "Edit project"; $("saveProject").textContent = "Save Changes";
      $("cancelProjectEdit").hidden = false; $("projectPreview").textContent = `Current media: ${p.mediaName}. Choose a new file to replace it.`;
      document.querySelector('[data-tab="projects"]').click();
    }));
    list.querySelectorAll("[data-delete]").forEach(btn => btn.addEventListener("click", async () => {
      if (!confirm("Delete this project? This cannot be undone.")) return;
      const id = btn.dataset.delete; state.projects = state.projects.filter(x => x.id !== id);
      await mediaDelete(id); saveText(); await renderProjects(); status("Project deleted.");
    }));
  }

  function resetExperienceForm() {
    state.editingExperience = null; $("experienceEditorForm").reset();
    $("experienceFormTitle").textContent = "Add experience"; $("saveExperience").textContent = "Add Experience";
    $("cancelExperienceEdit").hidden = true;
  }
  $("cancelExperienceEdit").addEventListener("click", resetExperienceForm);
  $("experienceEditorForm").addEventListener("submit", e => {
    e.preventDefault();
    const id = state.editingExperience || `experience-${Date.now()}`;
    const at = state.experiences.findIndex(x => x.id === id), rest = state.experiences.filter(x => x.id !== id);
    state.experiences = rest; state.experiences.splice(at < 0 ? rest.length : at, 0, { id, company: $("experienceCompany").value.trim(), role: $("experienceRole").value.trim(),
      period: $("experiencePeriod").value.trim(), description: $("experienceDescription").value.trim(), category: $("experienceCategory").value });
    saveText(); renderExperiences(); resetExperienceForm(); status("Experience saved.");
  });
  function renderExperiences() {
    const list = $("managedExperiences"); list.replaceChildren();
    document.querySelectorAll("[data-added-experience]").forEach(n => n.remove());
    if (!state.experiences.length) list.innerHTML = '<p class="editor-help">No added experiences yet.</p>';
    const LABEL = { animation: "Animation & Multimedia", other: "Other Work Experience", organization: "Organization Experience" };
    state.experiences.forEach((x, i) => {
      const cat = LABEL[x.category] ? x.category : "animation";
      const row = document.createElement("div"); row.className = "managed-row";
      row.innerHTML = `<span><strong>${safe(x.company)}</strong><small>${safe(x.role)} · ${safe(x.period)} · ${LABEL[cat]}</small></span><span><button type="button" class="move-btn" data-up-exp="${i}" aria-label="Move up">↑</button><button type="button" class="move-btn" data-down-exp="${i}" aria-label="Move down">↓</button><button type="button" data-edit-exp="${safe(x.id)}">Edit</button><button type="button" data-delete-exp="${safe(x.id)}">Delete</button></span>`;
      list.append(row);
      const bullets = x.description.split(/\n+/).filter(Boolean).map(line => `<li>${safe(line)}</li>`).join("");
      const head = `<div class="entry-top"><div><h3>${safe(x.company)}</h3><p class="entry-role">${safe(x.role)}</p></div><span class="date-pill">${safe(x.period)}</span></div>${bullets ? `<ul>${bullets}</ul>` : ""}`;
      const article = document.createElement("article"); article.dataset.addedExperience = x.id;
      if (cat === "animation") {
        article.className = "timeline-item";
        article.innerHTML = `<div class="timeline-marker"></div><div class="timeline-content panel">${head}<span class="entry-type">ADDED EXPERIENCE</span></div>`;
        document.querySelector(".timeline").append(article);
      } else {
        article.className = "other-job panel"; article.innerHTML = head;
        document.querySelector(cat === "other" ? ".other-experience" : ".org-experience").append(article);
      }
    });
    const move = (i, d) => { const k = i + d; if (k < 0 || k >= state.experiences.length) return; [state.experiences[i], state.experiences[k]] = [state.experiences[k], state.experiences[i]]; saveText(); renderExperiences(); };
    list.querySelectorAll("[data-up-exp]").forEach(btn => btn.addEventListener("click", () => move(Number(btn.dataset.upExp), -1)));
    list.querySelectorAll("[data-down-exp]").forEach(btn => btn.addEventListener("click", () => move(Number(btn.dataset.downExp), 1)));
    list.querySelectorAll("[data-edit-exp]").forEach(btn => btn.addEventListener("click", () => {
      const x = state.experiences.find(v => v.id === btn.dataset.editExp); if (!x) return;
      state.editingExperience = x.id; $("experienceCompany").value = x.company; $("experienceRole").value = x.role;
      $("experiencePeriod").value = x.period; $("experienceDescription").value = x.description; $("experienceCategory").value = LABEL[x.category] ? x.category : "animation";
      $("experienceFormTitle").textContent = "Edit experience"; $("saveExperience").textContent = "Save Changes";
      $("cancelExperienceEdit").hidden = false; document.querySelector('[data-tab="experience"]').click();
    }));
    list.querySelectorAll("[data-delete-exp]").forEach(btn => btn.addEventListener("click", () => {
      if (!confirm("Delete this experience? This cannot be undone.")) return;
      state.experiences = state.experiences.filter(x => x.id !== btn.dataset.deleteExp);
      saveText(); renderExperiences(); status("Experience deleted.");
    }));
  }

  // Attach media to the three project cards already present in the original HTML.
  async function renderStaticProjectMedia() {
    const cards = [...document.querySelectorAll(".project-grid > .project-card:not([data-added-project])")];
    for (let index = 0; index < cards.length; index++) {
      const card = cards[index];
      const key = `existing-project-${index + 1}`;
      const mediaBox = card.querySelector(".project-media");
      const info = card.querySelector(".project-info");
      if (!mediaBox || !info) continue;
      let controls = info.querySelector(".existing-media-controls");
      if (!controls) {
        controls = document.createElement("div");
        controls.className = "existing-media-controls";
        controls.innerHTML = `<label class="file-picker">Add / Replace Media<input type="file" accept="${ACCEPT.image},${ACCEPT.video}"></label><button type="button" class="button button-ghost remove-media">Remove media</button>`;
        mediaBox.dataset.original = mediaBox.dataset.original || mediaBox.innerHTML;
        info.append(controls);
        controls.querySelector(".remove-media").addEventListener("click", async () => {
          if (!state.staticMedia[key] || !confirm("Remove the media from this project card?")) return;
          await mediaDelete(key); delete state.staticMedia[key]; saveText();
          mediaBox.innerHTML = mediaBox.dataset.original; mediaBox.classList.add("media-placeholder"); status("Media removed.");
        });
        const input = controls.querySelector("input");
        input.addEventListener("change", async () => {
          const file = input.files[0];
          if (!file) return;
          const kind = fileKind(file);
          if (!kind) {
            status("Unsupported format. Use JPG, JPEG, PNG, WebP, MP4, or WebM."); input.value = ""; return;
          }
          try {
            await mediaSet(key, file);
            state.staticMedia[key] = { type: kind, name: file.name };
            saveText(); await renderStaticProjectMedia();
            status(`Media for Project ${index + 1} saved.`);
          } catch { status("Could not save this file. Try a smaller file."); }
        });
      }
      const saved = state.staticMedia[key];
      if (saved) {
        const file = await mediaGet(key);
        if (file) {
          mediaBox.replaceChildren();
          const url = URL.createObjectURL(file);
          if (saved.type === "video") {
            const video = document.createElement("video"); video.src = url; video.controls = true; mediaBox.append(video);
          } else {
            const img = document.createElement("img"); img.src = url; img.alt = card.querySelector("h3")?.textContent || "Project media"; mediaBox.append(img);
          }
          mediaBox.classList.remove("media-placeholder");
        }
      }
    }
  }

  loadText();
  renderStaticProjectMedia().catch(() => status("Could not load media for existing projects."));
  renderProfile().catch(() => status("Profile storage could not be opened."));
  renderProjects().catch(() => status("Project storage could not be opened."));
  renderExperiences();
})();
