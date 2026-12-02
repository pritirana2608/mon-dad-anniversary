(() => {
  'use strict';

  const GITHUB_CFG_KEY = 'anniversary_gh_sync_config';
  const STATIC_SESSION_KEY = 'anniversary_admin_logged_in';

  let runtimeMode = 'static'; // 'node' | 'static'
  let siteData = null;
  let galleryData = { photos: [] };

  const $ = (id) => document.getElementById(id);

  function showToast(message, isError = false) {
    const toast = $('toast');
    if (!toast) return;
    toast.textContent = message;
    toast.className = `toast ${isError ? 'err' : 'ok'}`;
    toast.hidden = false;
    setTimeout(() => {
      toast.hidden = true;
    }, 5500);
  }

  function escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text == null ? '' : String(text);
    return div.innerHTML;
  }

  async function sha256Hex(text) {
    const data = new TextEncoder().encode(text);
    const hashBuffer = await crypto.subtle.digest('SHA-256', data);
    return Array.from(new Uint8Array(hashBuffer))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }

  function randomHex(byteLength = 16) {
    const arr = new Uint8Array(byteLength);
    crypto.getRandomValues(arr);
    return Array.from(arr)
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }

  function getGithubConfig() {
    try {
      const raw = localStorage.getItem(GITHUB_CFG_KEY);
      return raw ? JSON.parse(raw) : {};
    } catch {
      return {};
    }
  }

  function saveGithubConfig(cfg) {
    localStorage.setItem(GITHUB_CFG_KEY, JSON.stringify(cfg));
    updateGithubBadge();
  }

  function detectGithubDefaults() {
    const host = window.location.hostname || '';
    const pathParts = window.location.pathname.split('/').filter(Boolean);
    if (host.endsWith('.github.io')) {
      const owner = host.replace('.github.io', '');
      const repo = pathParts.length > 0 && pathParts[0] !== 'admin.html' ? pathParts[0] : `${owner}.github.io`;
      return { owner, repo, branch: 'main' };
    }
    return { owner: '', repo: '', branch: 'main' };
  }

  function updateGithubBadge() {
    const badge = $('github-badge');
    if (!badge) return;
    const cfg = getGithubConfig();
    if (cfg.owner && cfg.repo && cfg.token) {
      badge.textContent = `Connected: ${cfg.owner}/${cfg.repo}`;
      badge.className = 'pill pill-ok';
    } else {
      badge.textContent = 'Configured નથી';
      badge.className = 'pill pill-muted';
    }
  }

  function arrayBufferToBase64(buffer) {
    const bytes = new Uint8Array(buffer);
    const chunkSize = 0x8000;
    let binary = '';
    for (let i = 0; i < bytes.length; i += chunkSize) {
      binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
    }
    return btoa(binary);
  }

  function utf8ToBase64(str) {
    const bytes = new TextEncoder().encode(str);
    return arrayBufferToBase64(bytes.buffer);
  }

  async function githubRequest(endpoint, method = 'GET', body = null) {
    const cfg = getGithubConfig();
    if (!cfg.owner || !cfg.repo || !cfg.token) {
      throw new Error('કૃપા કરીને ઉપર GitHub Username, Repository Name અને Token સાચવો.');
    }

    const url = `https://api.github.com/repos/${encodeURIComponent(cfg.owner)}/${encodeURIComponent(cfg.repo)}/contents/${endpoint}`;
    const res = await fetch(url, {
      method,
      headers: {
        Authorization: `Bearer ${cfg.token}`,
        Accept: 'application/vnd.github+json',
        'Content-Type': 'application/json'
      },
      body: body ? JSON.stringify(body) : undefined
    });

    if (!res.ok) {
      const errJson = await res.json().catch(() => ({}));
      throw new Error(errJson.message || `GitHub API Error (${res.status})`);
    }
    return res.json();
  }

  async function githubGetFileSha(repoPath, branch) {
    try {
      const data = await githubRequest(`${repoPath}?ref=${encodeURIComponent(branch)}`, 'GET');
      return data.sha || null;
    } catch {
      return null;
    }
  }

  async function githubPutFile(repoPath, base64Content, commitMessage) {
    const cfg = getGithubConfig();
    const branch = cfg.branch || 'main';
    const sha = await githubGetFileSha(repoPath, branch);
    const payload = {
      message: commitMessage,
      content: base64Content,
      branch
    };
    if (sha) payload.sha = sha;
    return githubRequest(repoPath, 'PUT', payload);
  }

  async function githubDeleteFile(repoPath, commitMessage) {
    const cfg = getGithubConfig();
    const branch = cfg.branch || 'main';
    const sha = await githubGetFileSha(repoPath, branch);
    if (!sha) return;
    return githubRequest(repoPath, 'DELETE', {
      message: commitMessage,
      sha,
      branch
    });
  }

  async function detectRuntimeMode() {
    try {
      const res = await fetch('/api/health', { cache: 'no-store' });
      if (res.ok) {
        const data = await res.json();
        if (data && data.mode === 'node') {
          runtimeMode = 'node';
          $('mode-pill').textContent = 'Node.js લોકલ સર્વર સક્રિય';
          return;
        }
      }
    } catch {
      // Static GitHub Pages mode
    }
    runtimeMode = 'static';
    $('mode-pill').textContent = 'GitHub Pages / સ્ટેટિક મોડ';
  }

  async function checkExistingSession() {
    if (runtimeMode === 'node') {
      try {
        const res = await fetch('/api/session', { cache: 'no-store' });
        if (res.ok) {
          const data = await res.json();
          if (data.authenticated) {
            await enterDashboard();
            return;
          }
        }
      } catch {
        // Not logged in
      }
    } else if (sessionStorage.getItem(STATIC_SESSION_KEY) === 'true') {
      await enterDashboard();
    }
  }

  async function verifyStaticPassword(password) {
    const res = await fetch(`data/admin-config.json?v=${Date.now()}`, { cache: 'no-store' });
    if (!res.ok) {
      throw new Error('admin-config.json મળ્યું નથી.');
    }
    const cfg = await res.json();
    const computed = await sha256Hex(`${cfg.salt}:${password}`);
    return computed === cfg.passwordHash;
  }

  async function handleLogin(e) {
    e.preventDefault();
    const password = $('admin-password').value;
    const errEl = $('login-error');
    errEl.hidden = true;

    try {
      if (runtimeMode === 'node') {
        const res = await fetch('/api/login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ password })
        });
        if (!res.ok) {
          throw new Error('ખોટો પાસવર્ડ. કૃપા કરીને ફરી પ્રયાસ કરો.');
        }
      } else {
        const ok = await verifyStaticPassword(password);
        if (!ok) {
          throw new Error('ખોટો પાસવર્ડ. કૃપા કરીને ફરી પ્રયાસ કરો.');
        }
        sessionStorage.setItem(STATIC_SESSION_KEY, 'true');
      }
      $('admin-password').value = '';
      await enterDashboard();
    } catch (err) {
      errEl.textContent = err.message;
      errEl.hidden = false;
    }
  }

  async function handleLogout() {
    if (runtimeMode === 'node') {
      await fetch('/api/logout', { method: 'POST' }).catch(() => {});
    } else {
      sessionStorage.removeItem(STATIC_SESSION_KEY);
    }
    $('dashboard-view').hidden = true;
    $('login-view').hidden = false;
  }

  async function enterDashboard() {
    $('login-view').hidden = true;
    $('dashboard-view').hidden = false;
    $('runtime-status').textContent =
      runtimeMode === 'node'
        ? 'Node.js સર્વર સાથે જોડાયેલ (સીધું ફાઇલ સેવિંગ)'
        : 'GitHub Pages મોડ (GitHub Token વડે સીધો અપલોડ)';

    const ghCard = $('github-config-card');
    if (ghCard) {
      const defaults = detectGithubDefaults();
      const saved = getGithubConfig();
      $('gh-owner').value = saved.owner || defaults.owner;
      $('gh-repo').value = saved.repo || defaults.repo;
      $('gh-branch').value = saved.branch || defaults.branch;
      $('gh-token').value = saved.token || '';
      updateGithubBadge();
    }

    await loadDashboardData();
  }

  async function loadDashboardData() {
    const [siteRes, galleryRes] = await Promise.all([
      fetch(`data/site-data.json?v=${Date.now()}`, { cache: 'no-store' }),
      fetch(`data/gallery.json?v=${Date.now()}`, { cache: 'no-store' })
    ]);
    siteData = await siteRes.json();
    galleryData = await galleryRes.json();
    populateSiteForm();
    renderAdminGallery();
  }

  function populateSiteForm() {
    if (!siteData) return;
    $('father-name').value = siteData.fatherName || '';
    $('mother-name').value = siteData.motherName || '';
    $('couple-display').value = siteData.coupleDisplayName || '';
    $('years-together').value = siteData.yearsTogether || '';
    $('date-iso').value = siteData.anniversaryDateISO || '';
    $('date-gujarati').value = siteData.anniversaryDateGujarati || '';
    $('hero-badge-input').value = siteData.heroBadge || '';
    $('hero-subtitle-input').value = siteData.heroSubtitle || '';
    $('family-message-input').value = siteData.familyMessage || '';
    $('family-signature-input').value = siteData.familySignature || '';
  }

  function renderAdminGallery() {
    const photos = Array.isArray(galleryData.photos) ? galleryData.photos : [];
    $('photo-count').textContent = String(photos.length);
    const list = $('admin-gallery-list');

    if (!photos.length) {
      list.innerHTML = '<p class="muted">હજી કોઈ ફોટો ઉમેરેલો નથી.</p>';
      return;
    }

    list.innerHTML = photos
      .map(
        (photo) => `
        <article class="admin-photo-item">
          <img src="${escapeHtml(photo.src)}" alt="${escapeHtml(photo.caption)}" loading="lazy" />
          <div class="admin-photo-meta">
            <strong>${escapeHtml(photo.caption || 'ફોટો')}</strong>
            <span>${escapeHtml([photo.category, photo.year].filter(Boolean).join(' • '))}</span>
            <div class="admin-photo-actions">
              <button type="button" class="btn-sm-hero" data-hero-src="${escapeHtml(photo.src)}">Hero બનાવો</button>
              <button type="button" class="btn-sm-danger" data-delete-id="${escapeHtml(photo.id)}">હટાવો</button>
            </div>
          </div>
        </article>`
      )
      .join('');

    list.querySelectorAll('[data-delete-id]').forEach((btn) => {
      btn.addEventListener('click', () => deletePhoto(btn.getAttribute('data-delete-id')));
    });

    list.querySelectorAll('[data-hero-src]').forEach((btn) => {
      btn.addEventListener('click', () => setHeroPhoto(btn.getAttribute('data-hero-src')));
    });
  }

  function compressImageToDataUrl(file) {
    return new Promise((resolve, reject) => {
      if (file.type === 'image/svg+xml') {
        const reader = new FileReader();
        reader.onload = () => resolve({ dataUrl: reader.result, ext: 'svg' });
        reader.onerror = reject;
        reader.readAsDataURL(file);
        return;
      }

      const reader = new FileReader();
      reader.onerror = reject;
      reader.onload = () => {
        const img = new Image();
        img.onerror = reject;
        img.onload = () => {
          const maxDim = 1600;
          let { width, height } = img;
          if (width > maxDim || height > maxDim) {
            const ratio = Math.min(maxDim / width, maxDim / height);
            width = Math.round(width * ratio);
            height = Math.round(height * ratio);
          }
          const canvas = document.createElement('canvas');
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext('2d');
          ctx.drawImage(img, 0, 0, width, height);
          const dataUrl = canvas.toDataURL('image/jpeg', 0.85);
          resolve({ dataUrl, ext: 'jpg' });
        };
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
    });
  }

  async function saveSiteDataPayload(updatedSiteData) {
    if (runtimeMode === 'node') {
      const res = await fetch('/api/site-data', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(updatedSiteData)
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || 'માહિતી સેવ કરવામાં ભૂલ આવી.');
      }
      siteData = await res.json();
    } else {
      const jsonStr = `${JSON.stringify(updatedSiteData, null, 2)}\n`;
      await githubPutFile('data/site-data.json', utf8ToBase64(jsonStr), 'Update anniversary site details');
      siteData = updatedSiteData;
    }
  }

  async function setHeroPhoto(src) {
    if (!siteData) return;
    try {
      const updated = { ...siteData, heroPhoto: src };
      await saveSiteDataPayload(updated);
      showToast('મુખ્ય Hero ફોટો અપડેટ થઈ ગયો છે!');
    } catch (err) {
      showToast(err.message, true);
    }
  }

  async function handlePhotoUpload(e) {
    e.preventDefault();
    const fileInput = $('photo-file');
    const files = Array.from(fileInput.files || []);
    if (!files.length) {
      showToast('કૃપા કરીને ઓછામાં ઓછો એક ફોટો પસંદ કરો.', true);
      return;
    }

    const caption = $('photo-caption').value.trim();
    const year = $('photo-year').value.trim();
    const category = $('photo-category').value.trim();
    const setAsHero = $('set-as-hero').checked;
    const submitBtn = $('upload-submit-btn');

    submitBtn.disabled = true;
    submitBtn.textContent = 'અપલોડ થઈ રહ્યું છે...';

    try {
      let lastUploadedSrc = null;

      for (let i = 0; i < files.length; i += 1) {
        const file = files[i];
        const { dataUrl, ext } = await compressImageToDataUrl(file);
        const itemCaption = files.length > 1 ? `${caption} (${i + 1})` : caption;

        if (runtimeMode === 'node') {
          const res = await fetch('/api/photos', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              imageData: dataUrl,
              filename: file.name,
              caption: itemCaption,
              year,
              category,
              setAsHero: setAsHero && i === 0
            })
          });
          if (!res.ok) {
            const err = await res.json().catch(() => ({}));
            throw new Error(err.error || 'ફોટો અપલોડ નિષ્ફળ રહ્યો.');
          }
          const created = await res.json();
          lastUploadedSrc = created.photo.src;
        } else {
          const id = `photo-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
          const safeFileName = `${id}.${ext}`;
          const repoImgPath = `uploads/${safeFileName}`;
          const base64Body = dataUrl.split(',')[1];

          await githubPutFile(repoImgPath, base64Body, `Add anniversary photo: ${itemCaption}`);

          const newPhoto = {
            id,
            src: repoImgPath,
            caption: itemCaption,
            year,
            category,
            createdAt: new Date().toISOString()
          };
          galleryData.photos = [newPhoto, ...(galleryData.photos || [])];
          lastUploadedSrc = repoImgPath;
        }
      }

      if (runtimeMode === 'static') {
        const galleryJson = `${JSON.stringify(galleryData, null, 2)}\n`;
        await githubPutFile('data/gallery.json', utf8ToBase64(galleryJson), 'Update gallery photos');
        if (setAsHero && lastUploadedSrc && siteData) {
          await saveSiteDataPayload({ ...siteData, heroPhoto: lastUploadedSrc });
        }
      }

      fileInput.value = '';
      $('upload-preview').innerHTML = '';
      $('photo-caption').value = '';
      $('set-as-hero').checked = false;

      if (runtimeMode === 'node') {
        await loadDashboardData();
        showToast('ફોટો સફળતાપૂર્વક ઉમેરાયો! વેબસાઇટ પર તરત દેખાશે.');
      } else {
        renderAdminGallery();
        showToast('ફોટો GitHub પર અપલોડ થઈ ગયો! ૩૦ સેકન્ડમાં લાઈવ વેબસાઇટ પર દેખાશે.');
      }
    } catch (err) {
      showToast(err.message, true);
    } finally {
      submitBtn.disabled = false;
      submitBtn.textContent = 'ફોટો અપલોડ કરો અને વેબસાઇટ પર ઉમેરો';
    }
  }

  async function deletePhoto(photoId) {
    if (!photoId) return;
    const target = (galleryData.photos || []).find((p) => p.id === photoId);
    if (!target) return;

    try {
      if (runtimeMode === 'node') {
        const res = await fetch(`/api/photos/${encodeURIComponent(photoId)}`, {
          method: 'DELETE'
        });
        if (!res.ok) {
          const err = await res.json().catch(() => ({}));
          throw new Error(err.error || 'ફોટો હટાવવામાં ભૂલ.');
        }
        await loadDashboardData();
      } else {
        galleryData.photos = (galleryData.photos || []).filter((p) => p.id !== photoId);
        const galleryJson = `${JSON.stringify(galleryData, null, 2)}\n`;
        await githubPutFile('data/gallery.json', utf8ToBase64(galleryJson), `Remove photo ${photoId}`);
        if (target.src && target.src.startsWith('uploads/')) {
          await githubDeleteFile(target.src, `Delete image ${target.src}`);
        }
        renderAdminGallery();
      }
      showToast('ફોટો સફળતાપૂર્વક હટાવ્યો.');
    } catch (err) {
      showToast(err.message, true);
    }
  }

  async function handleSiteDataSave(e) {
    e.preventDefault();
    if (!siteData) return;

    const updated = {
      ...siteData,
      fatherName: $('father-name').value.trim(),
      motherName: $('mother-name').value.trim(),
      coupleDisplayName: $('couple-display').value.trim(),
      yearsTogether: $('years-together').value.trim(),
      anniversaryDateISO: $('date-iso').value,
      anniversaryDateGujarati: $('date-gujarati').value.trim(),
      heroBadge: $('hero-badge-input').value.trim(),
      heroSubtitle: $('hero-subtitle-input').value.trim(),
      familyMessage: $('family-message-input').value.trim(),
      familySignature: $('family-signature-input').value.trim()
    };

    try {
      await saveSiteDataPayload(updated);
      showToast('વેબસાઇટની માહિતી સફળતાપૂર્વક સેવ થઈ ગઈ!');
    } catch (err) {
      showToast(err.message, true);
    }
  }

  async function handlePasswordChange(e) {
    e.preventDefault();
    const pw1 = $('new-admin-password').value;
    const pw2 = $('confirm-admin-password').value;
    if (pw1.length < 4) {
      showToast('પાસવર્ડ ઓછામાં ઓછા ૪ અક્ષરનો હોવો જોઈએ.', true);
      return;
    }
    if (pw1 !== pw2) {
      showToast('બંને પાસવર્ડ સરખા નથી.', true);
      return;
    }

    try {
      if (runtimeMode === 'node') {
        const res = await fetch('/api/admin-password', {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ newPassword: pw1 })
        });
        if (!res.ok) {
          const err = await res.json().catch(() => ({}));
          throw new Error(err.error || 'પાસવર્ડ બદલી શકાયો નહીં.');
        }
      } else {
        const salt = randomHex(16);
        const passwordHash = await sha256Hex(`${salt}:${pw1}`);
        const payload = {
          salt,
          passwordHash,
          updatedAt: new Date().toISOString()
        };
        await githubPutFile(
          'data/admin-config.json',
          utf8ToBase64(`${JSON.stringify(payload, null, 2)}\n`),
          'Update admin password hash'
        );
      }
      $('new-admin-password').value = '';
      $('confirm-admin-password').value = '';
      showToast('એડમિન પાસવર્ડ સફળતાપૂર્વક અપડેટ થયો!');
    } catch (err) {
      showToast(err.message, true);
    }
  }

  function setupDropZone() {
    const zone = $('drop-zone');
    const input = $('photo-file');
    const preview = $('upload-preview');
    if (!zone || !input || !preview) return;

    function showPreview(files) {
      preview.innerHTML = '';
      Array.from(files).slice(0, 6).forEach((file) => {
        const img = document.createElement('img');
        img.src = URL.createObjectURL(file);
        img.alt = file.name;
        preview.appendChild(img);
      });
    }

    input.addEventListener('change', () => showPreview(input.files));
    zone.addEventListener('dragover', (e) => {
      e.preventDefault();
      zone.classList.add('dragover');
    });
    zone.addEventListener('dragleave', () => zone.classList.remove('dragover'));
    zone.addEventListener('drop', (e) => {
      e.preventDefault();
      zone.classList.remove('dragover');
      if (e.dataTransfer && e.dataTransfer.files.length) {
        input.files = e.dataTransfer.files;
        showPreview(input.files);
      }
    });
  }

  async function init() {
    await detectRuntimeMode();
    setupDropZone();

    $('login-form').addEventListener('submit', handleLogin);
    $('logout-btn').addEventListener('click', handleLogout);
    $('upload-form').addEventListener('submit', handlePhotoUpload);
    $('site-data-form').addEventListener('submit', handleSiteDataSave);
    $('password-form').addEventListener('submit', handlePasswordChange);
    $('refresh-gallery-btn').addEventListener('click', loadDashboardData);

    $('github-form').addEventListener('submit', (e) => {
      e.preventDefault();
      saveGithubConfig({
        owner: $('gh-owner').value.trim(),
        repo: $('gh-repo').value.trim(),
        branch: $('gh-branch').value.trim() || 'main',
        token: $('gh-token').value.trim()
      });
      showToast('GitHub Sync સેટિંગ્સ સાચવવામાં આવ્યા!');
    });

    $('gh-clear-btn').addEventListener('click', () => {
      localStorage.removeItem(GITHUB_CFG_KEY);
      $('gh-token').value = '';
      updateGithubBadge();
      showToast('GitHub Token બ્રાઉઝરમાંથી હટાવ્યો.');
    });

    await checkExistingSession();
  }

  document.addEventListener('DOMContentLoaded', init);
})();
