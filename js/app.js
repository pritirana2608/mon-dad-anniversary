(() => {
  'use strict';

  function escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text == null ? '' : String(text);
    return div.innerHTML;
  }

  function toGujaratiNumber(num, padWidth = 0) {
    const digits = ['૦', '૧', '૨', '૩', '૪', '૫', '૬', '૭', '૮', '૯'];
    const raw = padWidth > 0 ? String(num).padStart(padWidth, '0') : String(num);
    return raw
      .split('')
      .map((ch) => digits[Number(ch)] ?? ch)
      .join('');
  }

  async function fetchJson(path) {
    const res = await fetch(`${path}?v=${Date.now()}`, { cache: 'no-store' });
    if (!res.ok) {
      throw new Error(`Failed to load ${path}`);
    }
    return res.json();
  }

  let allPhotos = [];
  let filteredPhotos = [];
  let lightboxIndex = 0;

  const confettiState = {
    particles: [],
    rafId: null
  };

  function launchConfetti(count = 95) {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const canvas = document.getElementById('confetti-canvas');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;

    const colors = ['#2C3A5D', '#8C99AA', '#A7BCCF', '#DABD9D', '#FDF6EE', '#FFFFFF'];
    for (let i = 0; i < count; i += 1) {
      confettiState.particles.push({
        x: canvas.width * (0.2 + Math.random() * 0.6),
        y: canvas.height * 0.35,
        vx: (Math.random() - 0.5) * 14,
        vy: -Math.random() * 13 - 4,
        size: 5 + Math.random() * 7,
        color: colors[i % colors.length],
        rotation: Math.random() * Math.PI * 2,
        vr: (Math.random() - 0.5) * 0.25,
        life: 1
      });
    }

    if (confettiState.rafId) return;

    function tick() {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      confettiState.particles = confettiState.particles.filter((p) => p.life > 0.02);

      for (const p of confettiState.particles) {
        p.x += p.vx;
        p.y += p.vy;
        p.vy += 0.34;
        p.rotation += p.vr;
        p.life -= 0.011;

        ctx.save();
        ctx.globalAlpha = Math.max(0, p.life);
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rotation);
        ctx.fillStyle = p.color;
        ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size * 0.65);
        ctx.restore();
      }

      if (confettiState.particles.length > 0) {
        confettiState.rafId = requestAnimationFrame(tick);
      } else {
        confettiState.rafId = null;
        ctx.clearRect(0, 0, canvas.width, canvas.height);
      }
    }

    confettiState.rafId = requestAnimationFrame(tick);
  }

  function spawnFloatingEmojis(originEl, count = 6) {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const layer = document.getElementById('floating-hearts');
    if (!layer) return;
    const rect = originEl
      ? originEl.getBoundingClientRect()
      : { left: window.innerWidth / 2, top: window.innerHeight / 2, width: 0 };
    const emojis = ['💖', '✨', '🥳', '🫶', '🔥', '🎂'];

    for (let i = 0; i < count; i += 1) {
      const span = document.createElement('span');
      span.className = 'float-heart';
      span.textContent = emojis[Math.floor(Math.random() * emojis.length)];
      span.style.left = `${rect.left + rect.width / 2 + (Math.random() - 0.5) * 80}px`;
      span.style.top = `${rect.top + (Math.random() - 0.5) * 20}px`;
      layer.appendChild(span);
      setTimeout(() => span.remove(), 1850);
    }
  }

  function setupScrollReveal() {
    const items = document.querySelectorAll('.reveal-up, .reveal-left, .reveal-right, .roadmap-node-col');
    if (!('IntersectionObserver' in window)) {
      items.forEach((el) => el.classList.add('is-visible'));
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add('is-visible');
            observer.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.1 }
    );

    items.forEach((el) => observer.observe(el));
  }

  // Lightweight Scroll Progress + Multi-layer Parallax Engine (Zero Wheel Hijacking)
  function setupParallaxAndSmoothScroll() {
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const progressEl = document.getElementById('scroll-progress');
    const roadmapShell = document.getElementById('roadmap-shell');
    const roadmapFill = document.getElementById('roadmap-rail-fill');
    const parallaxNodes = Array.from(document.querySelectorAll('[data-parallax]'));
    let rafPending = false;

    function updateProgressAndParallax() {
      rafPending = false;
      const scrollTop = window.scrollY;
      const maxScroll = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);

      if (progressEl) {
        const ratio = maxScroll > 0 ? Math.min(1, Math.max(0, scrollTop / maxScroll)) : 0;
        progressEl.style.transform = `scaleX(${ratio.toFixed(4)})`;
      }

      const vh = window.innerHeight || 1;
      const galleryTrack = document.getElementById('gallery-pin-track');
      if (galleryTrack) {
        const gRect = galleryTrack.getBoundingClientRect();
        const travel = Math.max(1, galleryTrack.offsetHeight - vh);
        const gProgress = Math.max(0, Math.min(1, -gRect.top / travel));
        polaroidState.scrollProgress = gProgress;
        const maxStep = Math.max(0, (polaroidState.photoCount || polaroidState.cards.length) - 1);
        polaroidState.targetOffset = gProgress * maxStep;
        if (reduced) {
          polaroidState.activeOffset = polaroidState.targetOffset;
        }
        const fillEl = document.getElementById('polaroid-progress-fill');
        if (fillEl) fillEl.style.transform = `scaleX(${gProgress.toFixed(4)})`;
        const badgeEl = document.getElementById('polaroid-step-badge');
        if (badgeEl && polaroidState.photoCount > 0) {
          const currentIdx = Math.min(
            polaroidState.photoCount,
            Math.max(1, Math.round(gProgress * (polaroidState.photoCount - 1)) + 1)
          );
          badgeEl.textContent = `${toGujaratiNumber(currentIdx)} / ${toGujaratiNumber(polaroidState.photoCount)}`;
        }
      }

      if (roadmapShell && roadmapFill) {
        if (reduced) {
          roadmapFill.style.transform = 'scaleY(1)';
        } else {
          const rect = roadmapShell.getBoundingClientRect();
          const triggerY = vh * 0.62;
          const progress = (triggerY - rect.top) / Math.max(1, rect.height);
          const clampedProgress = Math.max(0, Math.min(1, progress));
          roadmapFill.style.transform = `scaleY(${clampedProgress.toFixed(4)})`;
        }
      }

      if (reduced) return;

      for (const el of parallaxNodes) {
        const speed = Number(el.getAttribute('data-parallax')) || 0;
        if (!speed) continue;
        const rect = el.getBoundingClientRect();
        if (rect.bottom < -120 || rect.top > vh + 120) continue;
        const centerOffset = (rect.top + rect.height / 2 - vh / 2) / vh;
        const clamped = Math.max(-1.1, Math.min(1.1, centerOffset));
        el.style.setProperty('--parallax-y', `${(clamped * speed).toFixed(1)}px`);
      }
    }

    function scheduleUpdate() {
      if (rafPending) return;
      rafPending = true;
      requestAnimationFrame(updateProgressAndParallax);
    }

    window.addEventListener('scroll', scheduleUpdate, { passive: true });
    window.addEventListener('resize', scheduleUpdate, { passive: true });

    // Smooth anchor jumps via native browser smooth scrolling
    document.querySelectorAll('a[href^="#"]').forEach((anchor) => {
      anchor.addEventListener('click', (e) => {
        const targetId = anchor.getAttribute('href');
        if (!targetId || targetId === '#') return;
        const targetEl = document.querySelector(targetId);
        if (!targetEl) return;
        e.preventDefault();
        targetEl.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'start' });
      });
    });

    updateProgressAndParallax();
  }

  // 3D Halo Arch Hero physics & drag-to-spin
  const haloState = {
    spinDeg: 0,
    targetSpinDeg: 0,
    introProgress: 0,
    isDragging: false,
    dragDistance: 0,
    startX: 0,
    startSpin: 0,
    isHovered: false,
    isVisible: true,
    cards: [],
    items: [],
    rafId: null
  };

  function setupHaloArchHero(photos, heroPhotoSrc) {
    const track = document.getElementById('halo-track');
    const vp = document.getElementById('halo-viewport');
    if (!track || !vp || !photos.length) return;

    // Order heroPhoto first, then ensure at least 7 cards fill a balanced 3D Halo Arch
    const ordered = [...photos];
    const heroIdx = ordered.findIndex((p) => p.src === heroPhotoSrc);
    if (heroIdx > 0) {
      const [heroItem] = ordered.splice(heroIdx, 1);
      ordered.unshift(heroItem);
    }

    const archItems = [];
    const targetCount = Math.max(7, ordered.length);
    for (let i = 0; i < targetCount; i += 1) {
      const source = ordered[i % ordered.length];
      const galleryIndex = Math.max(0, photos.findIndex((p) => p.src === source.src));
      archItems.push({ ...source, galleryIndex });
    }
    haloState.items = archItems;

    track.innerHTML = archItems
      .map(
        (item, idx) => `
        <article class="halo-card" data-arch-idx="${idx}" tabindex="0" role="button" aria-label="${escapeHtml(item.caption || 'ફોટો જુઓ')}">
          <div class="halo-card-inner">
            <img class="photo-backdrop" src="${escapeHtml(item.src)}" alt="" aria-hidden="true" />
            <img class="photo-fg" src="${escapeHtml(item.src)}" alt="${escapeHtml(item.caption || 'મમ્મી અને પપ્પા')}" />
            ${item.year ? `<span class="halo-card-label">${escapeHtml(item.year)}</span>` : ''}
          </div>
        </article>`
      )
      .join('');

    haloState.cards = Array.from(track.querySelectorAll('.halo-card'));
    haloState.introProgress = window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 1 : 0;
    haloState.spinDeg = 0;
    haloState.targetSpinDeg = 0;

    haloState.cards.forEach((card, idx) => {
      const handleTap = () => {
        if (haloState.dragDistance > 8) return;
        const item = haloState.items[idx];
        if (!item) return;
        filteredPhotos = allPhotos;
        openLightbox(item.galleryIndex);
      };
      card.addEventListener('click', handleTap);
      card.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          handleTap();
        }
      });
    });

    if (!vp.dataset.bound) {
      vp.dataset.bound = 'true';
      vp.addEventListener('pointerdown', (e) => {
        haloState.isDragging = true;
        haloState.dragDistance = 0;
        haloState.startX = e.clientX;
        haloState.startSpin = haloState.targetSpinDeg;
      });

      window.addEventListener('pointermove', (e) => {
        if (!haloState.isDragging) return;
        const dx = e.clientX - haloState.startX;
        haloState.dragDistance = Math.max(haloState.dragDistance, Math.abs(dx));
        haloState.targetSpinDeg = haloState.startSpin + dx * 0.36;
        haloState.spinDeg = haloState.targetSpinDeg;
      });

      const endHaloDrag = () => {
        haloState.isDragging = false;
      };
      window.addEventListener('pointerup', endHaloDrag);
      window.addEventListener('pointercancel', endHaloDrag);

      vp.addEventListener('mouseenter', () => {
        haloState.isHovered = true;
      });
      vp.addEventListener('mouseleave', () => {
        haloState.isHovered = false;
      });
      vp.addEventListener('keydown', (e) => {
        if (e.key === 'ArrowLeft') haloState.targetSpinDeg += 36;
        if (e.key === 'ArrowRight') haloState.targetSpinDeg -= 36;
      });
    }

    if (haloState.rafId) cancelAnimationFrame(haloState.rafId);

    const animateHalo = () => {
      if (!haloState.isVisible) {
        haloState.rafId = null;
        return;
      }
      const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      if (haloState.introProgress < 1) {
        haloState.introProgress = Math.min(1, haloState.introProgress + 0.022);
      }
      const ease = 1 - Math.pow(1 - haloState.introProgress, 3);

      if (!reduced && !haloState.isDragging && !haloState.isHovered && ease > 0.95) {
        haloState.targetSpinDeg -= 0.14;
      }
      if (!haloState.isDragging) {
        haloState.spinDeg += (haloState.targetSpinDeg - haloState.spinDeg) * 0.1;
      }

      const vw = vp.clientWidth || window.innerWidth;
      const isCompact = vw < 560;
      const radiusX = isCompact ? Math.min(185, vw * 0.42) : Math.min(340, vw * 0.34);
      const radiusZ = isCompact ? 115 : 210;
      const archDrop = isCompact ? 62 : 105;
      const flyUpY = (1 - ease) * 140;
      const total = haloState.cards.length;

      haloState.cards.forEach((card, i) => {
        const baseAngle = (360 / total) * i;
        const deg = baseAngle + haloState.spinDeg;
        const rad = (deg * Math.PI) / 180;
        const x = Math.sin(rad) * radiusX;
        const z = Math.cos(rad) * radiusZ - radiusZ;
        const y = (1 - Math.cos(rad)) * archDrop + flyUpY;
        const frontFactor = (Math.cos(rad) + 1) / 2; // 1 at front, 0 at back
        const scale = (0.64 + frontFactor * 0.42) * (0.7 + ease * 0.3);
        const tiltY = Math.sin(rad) * 24;
        const tiltZ = Math.sin(rad) * 8;
        const opacity = Math.max(0.18, (0.24 + frontFactor * 0.76) * ease);

        card.style.transform = `translate3d(calc(-50% + ${x.toFixed(1)}px), ${y.toFixed(1)}px, ${z.toFixed(1)}px) rotateY(${tiltY.toFixed(1)}deg) rotateZ(${tiltZ.toFixed(1)}deg) scale(${scale.toFixed(3)})`;
        card.style.zIndex = String(Math.round(frontFactor * 30));
        card.style.opacity = opacity.toFixed(3);
        card.classList.toggle('is-front', frontFactor > 0.9);
      });

      haloState.rafId = requestAnimationFrame(animateHalo);
    };

    if ('IntersectionObserver' in window && !vp.dataset.observed) {
      vp.dataset.observed = 'true';
      const io = new IntersectionObserver((entries) => {
        const entry = entries[0];
        haloState.isVisible = Boolean(entry && entry.isIntersecting);
        if (haloState.isVisible && !haloState.rafId && haloState.cards.length) {
          haloState.rafId = requestAnimationFrame(animateHalo);
        }
      }, { threshold: 0.02 });
      io.observe(vp);
    }

    haloState.rafId = requestAnimationFrame(animateHalo);
  }

  function renderSiteData(data, photos) {
    const coupleName = data.coupleDisplayName || `${data.motherName || 'મમ્મી'} & ${data.fatherName || 'પપ્પા'}`;
    const daughterName = data.daughterName || 'પ્રીતિ';
    document.title = `હેપ્પી એનિવર્સરી ${coupleName} 💖 • ${daughterName}`;

    const setText = (id, value) => {
      const el = document.getElementById(id);
      if (el && value) el.textContent = value;
    };

    setText('hero-couple-name', coupleName);
    setText('hero-badge', data.heroBadge);
    setText('hero-subtitle', data.heroSubtitle);
    setText('hero-date', data.anniversaryDateGujarati);
    setText('hero-years', data.yearsTogether || 'સદાબહાર અને અતૂટ 💖');
    setText('family-message-title', data.familyMessageTitle);
    setText('family-message-body', data.familyMessage);
    setText('family-signature', data.familySignature);
    setText('footer-names', `Made with 💖 by ${daughterName} • ${coupleName} એનિવર્સરી સ્પેશિયલ`);

    renderDaughterCollage(photos);
    renderWishesQuotes(Array.isArray(data.wishes) ? data.wishes : [], photos);
  }

  function renderWishesQuotes(wishes, photos) {
    const container = document.getElementById('wish-rows-list');
    if (!container) return;

    if (!wishes.length) {
      container.innerHTML = '';
      return;
    }

    container.innerHTML = wishes
      .map((wish, idx) => {
        // 1st (idx 0): Quote LEFT, Photo RIGHT; 2nd (idx 1): Photo LEFT, Quote RIGHT; vice versa
        const photoLeft = idx % 2 === 1;
        const photoSrc = wish.photo || (photos.length ? photos[idx % photos.length].src : '');
        const quoteAnim = photoLeft ? 'reveal-right' : 'reveal-left';
        const photoAnim = photoLeft ? 'reveal-left' : 'reveal-right';
        const stepBadge = toGujaratiNumber(idx + 1, 2);

        return `
        <article class="wish-story-row ${photoLeft ? 'is-photo-left' : ''}">
          <div class="wish-quote-col ${quoteAnim}">
            <div class="wish-quote-card">
              <div class="wish-card-meta-top">
                <span class="wish-step-label">પગલું ${escapeHtml(stepBadge)}</span>
                ${wish.tag ? `<span class="wish-tag-pill">${escapeHtml(wish.tag)}</span>` : ''}
              </div>
              <p class="wish-quote-text"><span class="wish-quote-mark" aria-hidden="true">“</span>${escapeHtml(wish.message)}</p>
              <div class="wish-author-line">
                <span>— ${escapeHtml(wish.author || 'પ્રીતિ')}</span>
                ${wish.relation ? `<span class="wish-relation-note">${escapeHtml(wish.relation)}</span>` : ''}
              </div>
            </div>
          </div>

          <div class="roadmap-node-col" aria-hidden="true">
            <span class="roadmap-arm roadmap-arm-left"></span>
            <div class="roadmap-node">
              <span class="roadmap-node-num">${escapeHtml(stepBadge)}</span>
            </div>
            <span class="roadmap-arm roadmap-arm-right"></span>
          </div>

          <div class="wish-photo-col ${photoAnim}">
            <div class="wish-photo-card">
              <div class="wish-photo-inner">
                <img class="photo-backdrop" src="${escapeHtml(photoSrc)}" alt="" aria-hidden="true" loading="lazy" />
                <img class="photo-fg" src="${escapeHtml(photoSrc)}" alt="${escapeHtml(wish.tag || 'મમ્મી અને પપ્પા')}" loading="lazy" />
              </div>
            </div>
          </div>
        </article>`;
      })
      .join('');
  }

  function renderDaughterCollage(photos) {
    const grid = document.getElementById('daughter-bw-collage');
    if (!grid || !photos.length) return;

    const tiles = [];
    for (let i = 0; i < 9; i += 1) {
      const p = photos[i % photos.length];
      tiles.push(
        `<div class="collage-bw-tile"><img src="${escapeHtml(p.src)}" alt="" loading="lazy" /></div>`
      );
    }
    grid.innerHTML = tiles.join('');
  }

  // Scroll-Pinned Hanging Polaroid Line Gallery (scroll drives photos 1..N, then page resumes)
  const polaroidState = {
    activeOffset: 0,
    targetOffset: 0,
    scrollProgress: 0,
    photoCount: 0,
    lastTime: 0,
    isVisible: true,
    rafId: null,
    cards: []
  };

  function getCardStep() {
    const vp = document.getElementById('polaroid-viewport');
    const vw = vp ? vp.clientWidth : window.innerWidth;
    const cardW = vw < 560 ? 222 : 266;
    const gap = vw < 560 ? 22 : 36;
    return { vw, cardW, step: cardW + gap };
  }

  function wrapSignedDistance(index, offset, count) {
    if (count < 3) return index - offset;
    let d = (index - offset) % count;
    while (d < -count / 2) d += count;
    while (d > count / 2) d -= count;
    return d;
  }

  function runPolaroidLoop(now) {
    const vp = document.getElementById('polaroid-viewport');
    const count = polaroidState.cards.length;
    if (!polaroidState.isVisible || !vp || !count) {
      polaroidState.rafId = null;
      polaroidState.lastTime = 0;
      return;
    }

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const dt = polaroidState.lastTime ? Math.min(0.05, (now - polaroidState.lastTime) / 1000) : 0;
    polaroidState.lastTime = now;

    const diff = polaroidState.targetOffset - polaroidState.activeOffset;
    if (reducedMotion || Math.abs(diff) < 0.0005) {
      polaroidState.activeOffset = polaroidState.targetOffset;
    } else {
      polaroidState.activeOffset += diff * Math.min(1, dt * 11);
    }

    const { vw, cardW, step } = getCardStep();
    const glideTilt = reducedMotion ? 0 : Math.max(-4.5, Math.min(4.5, -diff * 5.5));

    polaroidState.cards.forEach((card, i) => {
      const dist = wrapSignedDistance(i, polaroidState.activeOffset, count);
      const centerX = vw / 2 + dist * step;
      const t = Math.max(0, Math.min(1, centerX / vw));
      // Quadratic Bezier Y matching SVG M0,14 Q600,66 1200,14
      const ropeY = (1 - t) * (1 - t) * 14 + 2 * (1 - t) * t * 66 + t * t * 14;
      const idleBreeze = reducedMotion ? 0 : Math.sin(now * 0.0018 + i * 1.45) * 1.9;
      const angle = glideTilt + idleBreeze + dist * 1.5;
      const absDist = Math.abs(dist);
      const scale = Math.max(0.86, 1.03 - absDist * 0.07);
      const zIdx = Math.round(20 - absDist * 4);
      const opacity = absDist > 2.5 ? 0 : Math.max(0.45, 1 - absDist * 0.16);

      card.style.left = `${(centerX - cardW / 2).toFixed(1)}px`;
      card.style.top = `${(ropeY - 4).toFixed(1)}px`;
      card.style.transform = `rotate(${angle.toFixed(2)}deg) scale(${scale.toFixed(3)})`;
      card.style.zIndex = String(zIdx);
      card.style.opacity = String(opacity);
      card.classList.toggle('is-center', absDist < 0.35);
    });

    polaroidState.rafId = requestAnimationFrame(runPolaroidLoop);
  }

  function setupPolaroidInteractions() {
    const vp = document.getElementById('polaroid-viewport');
    if (!vp) return;

    if ('IntersectionObserver' in window) {
      const io = new IntersectionObserver((entries) => {
        const entry = entries[0];
        polaroidState.isVisible = Boolean(entry && entry.isIntersecting);
        if (polaroidState.isVisible && !polaroidState.rafId && polaroidState.cards.length) {
          polaroidState.lastTime = 0;
          polaroidState.rafId = requestAnimationFrame(runPolaroidLoop);
        }
      }, { threshold: 0.02 });
      io.observe(vp);
    }
  }

  function renderGallery() {
    const track = document.getElementById('polaroid-track');
    if (!track) return;

    if (polaroidState.rafId) {
      cancelAnimationFrame(polaroidState.rafId);
      polaroidState.rafId = null;
    }

    filteredPhotos = allPhotos;
    polaroidState.photoCount = filteredPhotos.length;

    const pinTrack = document.getElementById('gallery-pin-track');
    if (pinTrack) {
      pinTrack.style.height = filteredPhotos.length > 1
        ? `${Math.max(210, filteredPhotos.length * 46)}vh`
        : 'auto';
    }

    const badgeEl = document.getElementById('polaroid-step-badge');
    if (badgeEl) {
      badgeEl.textContent = filteredPhotos.length
        ? `${toGujaratiNumber(1)} / ${toGujaratiNumber(filteredPhotos.length)}`
        : '૦ / ૦';
    }

    if (!filteredPhotos.length) {
      track.innerHTML = '<p class="empty-gallery">હજી કોઈ ફોટો નથી 📸</p>';
      polaroidState.cards = [];
      return;
    }

    // Ensure at least 4 cards on the line so even small sets look full
    const displayPhotos = [];
    const minLoopCount = Math.max(4, filteredPhotos.length);
    for (let i = 0; i < minLoopCount; i += 1) {
      const photo = filteredPhotos[i % filteredPhotos.length];
      displayPhotos.push({ photo, galleryIdx: i % filteredPhotos.length });
    }

    polaroidState.activeOffset = 0;
    polaroidState.targetOffset = 0;
    polaroidState.lastTime = 0;

    track.innerHTML = displayPhotos
      .map(
        ({ photo, galleryIdx }) => `
        <article class="polaroid-card" data-gallery-idx="${galleryIdx}" tabindex="0" role="button" aria-label="${escapeHtml(photo.caption || 'ફોટો જુઓ')}">
          <div class="polaroid-peg" aria-hidden="true"></div>
          <div class="polaroid-photo-box">
            <img class="photo-backdrop" src="${escapeHtml(photo.src)}" alt="" aria-hidden="true" loading="lazy" />
            <img class="photo-fg" src="${escapeHtml(photo.src)}" alt="${escapeHtml(photo.caption || 'યાદગાર તસવીર')}" loading="lazy" />
            ${photo.year ? `<span class="photo-year-badge">${escapeHtml(photo.year)}</span>` : ''}
          </div>
          <div class="polaroid-meta">
            <p class="polaroid-caption">${escapeHtml(photo.caption || 'યાદગાર પળ')}</p>
            <span class="polaroid-sub">${escapeHtml(photo.category || 'યાદો')}</span>
          </div>
        </article>`
      )
      .join('');

    polaroidState.cards = Array.from(track.querySelectorAll('.polaroid-card'));

    polaroidState.cards.forEach((card) => {
      const galleryIdx = Number(card.getAttribute('data-gallery-idx'));
      const open = () => openLightbox(galleryIdx);
      card.addEventListener('click', open);
      card.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          open();
        }
      });
    });

    polaroidState.rafId = requestAnimationFrame(runPolaroidLoop);
  }

  function openLightbox(index) {
    if (!filteredPhotos.length) return;
    lightboxIndex = (index + filteredPhotos.length) % filteredPhotos.length;
    const item = filteredPhotos[lightboxIndex];
    const lb = document.getElementById('lightbox');
    const img = document.getElementById('lightbox-img');
    const caption = document.getElementById('lightbox-caption');
    if (!lb || !img || !caption) return;

    img.src = item.src;
    img.alt = item.caption || 'યાદગાર તસવીર';
    caption.textContent = [item.caption, item.year].filter(Boolean).join(' • ');
    lb.hidden = false;
  }

  function closeLightbox() {
    const lb = document.getElementById('lightbox');
    if (lb) lb.hidden = true;
  }

  function setupLightbox() {
    const closeBtn = document.getElementById('lightbox-close');
    const prevBtn = document.getElementById('lightbox-prev');
    const nextBtn = document.getElementById('lightbox-next');
    const lb = document.getElementById('lightbox');

    if (closeBtn) closeBtn.addEventListener('click', closeLightbox);
    if (prevBtn) prevBtn.addEventListener('click', () => openLightbox(lightboxIndex - 1));
    if (nextBtn) nextBtn.addEventListener('click', () => openLightbox(lightboxIndex + 1));
    if (lb) {
      lb.addEventListener('click', (e) => {
        if (e.target === lb) closeLightbox();
      });
    }

    document.addEventListener('keydown', (e) => {
      if (!lb || lb.hidden) return;
      if (e.key === 'Escape') closeLightbox();
      if (e.key === 'ArrowLeft') openLightbox(lightboxIndex - 1);
      if (e.key === 'ArrowRight') openLightbox(lightboxIndex + 1);
    });
  }

  function setupFooterStickers() {
    const card = document.querySelector('.sticker-footer-card');
    const tray = document.getElementById('sticker-tray-mobile');
    if (!card || !tray) return;

    const stickers = Array.from(card.querySelectorAll('.diecut-sticker'));
    stickers.forEach((sticker) => {
      sticker.addEventListener('click', () => {
        spawnFloatingEmojis(sticker, 7);
        launchConfetti(45);
      });
    });

    function placeStickersForViewport() {
      if (window.innerWidth <= 860) {
        stickers.forEach((s) => tray.appendChild(s));
      } else {
        const eyebrow = card.querySelector('.footer-eyebrow');
        stickers.forEach((s) => card.insertBefore(s, eyebrow));
      }
    }

    placeStickersForViewport();
    window.addEventListener('resize', placeStickersForViewport);
  }

  function setupGiftRibbonGate() {
    const gate = document.getElementById('gift-gate');
    const card = document.getElementById('gift-card');
    if (!gate || !card) return false;

    document.body.classList.add('is-locked');
    let unlocked = false;

    const unwrap = () => {
      if (unlocked) return;
      unlocked = true;
      gate.classList.add('is-unwrapping');
      spawnFloatingEmojis(card, 12);
      launchConfetti(120);

      setTimeout(() => {
        gate.classList.add('is-unfolding');
      }, 420);

      setTimeout(() => {
        gate.classList.add('is-opened');
        document.body.classList.remove('is-locked');
        // Restart Halo Arch fly-up right as the gift unfolds open
        haloState.introProgress = window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 1 : 0;
      }, 920);

      setTimeout(() => {
        gate.hidden = true;
      }, 1480);
    };

    card.addEventListener('click', unwrap);
    card.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        unwrap();
      }
    });

    return true;
  }

  async function init() {
    const hasGate = setupGiftRibbonGate();
    setupLightbox();
    setupPolaroidInteractions();
    setupParallaxAndSmoothScroll();
    setupFooterStickers();

    try {
      const [siteData, galleryData] = await Promise.all([
        fetchJson('data/site-data.json'),
        fetchJson('data/gallery.json')
      ]);
      allPhotos = Array.isArray(galleryData.photos) ? galleryData.photos : [];
      renderSiteData(siteData, allPhotos);
      setupHaloArchHero(allPhotos, siteData.heroPhoto);
      renderGallery();
      setupScrollReveal();
      if (!hasGate) {
        setTimeout(() => launchConfetti(70), 450);
      }
    } catch (err) {
      console.error(err);
      const track = document.getElementById('polaroid-track');
      if (track) {
        track.innerHTML = '<p class="empty-gallery">માહિતી લોડ કરવામાં સમસ્યા આવી. કૃપા કરીને પેજ રિફ્રેશ કરો.</p>';
      }
    }
  }

  document.addEventListener('DOMContentLoaded', init);
})();
