/* ============================================================
   FLEX DRIVING SCHOOL — main.js
   GSAP 3.12.5 + ScrollTrigger. v2 page (REDESIGN.md): S1 hero,
   S2 price menu, S3 route centrepiece, S4 reviews, S5 FAQ, S6 close.
   Overdrive pass: full choreography for every visitor (owner's
   explicit call — no reduced-motion pathway); matchMedia contexts
   are width-only — mobile ≤767.98px gets shorter/smaller distances.
   Everything null-safe; page is fully readable with no JS.
   ============================================================ */
(function () {
  'use strict';

  var doc = document;
  var root = doc.documentElement;

  function $(sel, ctx) { return (ctx || doc).querySelector(sel); }
  function $$(sel, ctx) { return Array.prototype.slice.call((ctx || doc).querySelectorAll(sel)); }

  /* ==========================================================
     1. Plain-JS features (run even if GSAP failed to load)
     ========================================================== */

  /* Nav: transparent over hero -> solid + blur after 40px */
  var nav = $('#site-nav');
  if (nav) {
    var navTick = false;
    var updateNav = function () {
      navTick = false;
      nav.classList.toggle('is-scrolled', window.scrollY > 40);
    };
    window.addEventListener('scroll', function () {
      if (!navTick) { navTick = true; window.requestAnimationFrame(updateNav); }
    }, { passive: true });
    updateNav();
  }

  /* Sticky mobile CTA bar + desktop floating WhatsApp pill: both
     spring in once the hero CTA row leaves the viewport, and both
     hide while the final CTA is visible (a booking CTA is reachable
     at every scroll position on every device, never doubled up). */
  var stickyBar = $('#sticky-bar');
  var floatWa = $('#float-wa');
  var ctaFollowers = [stickyBar, floatWa].filter(Boolean);
  var heroCtas = $('.hero-ctas');
  var finalSection = $('#final-cta');
  if (ctaFollowers.length && heroCtas && 'IntersectionObserver' in window) {
    var heroSeen = false;
    var heroIO = new IntersectionObserver(function (entries) {
      var e = entries[0];
      if (!e) { return; }
      if (e.isIntersecting) { heroSeen = true; return; }
      /* only fire once the hero CTA has actually been on screen,
         then stay shown (inert) for the rest of the session */
      if (heroSeen || window.scrollY > 0) {
        ctaFollowers.forEach(function (el) { el.classList.add('is-shown'); });
        heroIO.disconnect();
      }
    }, { threshold: 0 });
    heroIO.observe(heroCtas);
  }
  if (ctaFollowers.length && finalSection && 'IntersectionObserver' in window) {
    new IntersectionObserver(function (entries) {
      var e = entries[0];
      if (!e) { return; }
      ctaFollowers.forEach(function (el) { el.classList.toggle('is-suppressed', e.isIntersecting); });
    }, { threshold: 0.12 }).observe(finalSection);
  }

  /* ==========================================================
     2. GSAP guard
     ========================================================== */
  if (!window.gsap || !window.ScrollTrigger) {
    /* remove the pre-hide hook so the hero is fully visible */
    root.classList.remove('js');
    return;
  }

  var gsap = window.gsap;
  var ScrollTrigger = window.ScrollTrigger;
  gsap.registerPlugin(ScrollTrigger);

  /* ---------- shared helpers ---------- */

  /* Count-up tween for an element carrying data-count attributes.
     v2 uses this exactly once: the "5.0" in Reviews (D4). */
  function countTween(el, duration, ease) {
    var end = parseFloat(el.getAttribute('data-count'));
    if (isNaN(end)) { return null; }
    var dec = parseInt(el.getAttribute('data-decimals') || '0', 10);
    var prefix = el.getAttribute('data-prefix') || '';
    var suffix = el.getAttribute('data-suffix') || '';
    var proxy = { v: 0 };
    return gsap.fromTo(proxy, { v: 0 }, {
      v: end,
      duration: duration,
      ease: ease || 'power2.out',
      onUpdate: function () { el.textContent = prefix + proxy.v.toFixed(dec) + suffix; },
      onComplete: function () {
        el.textContent = prefix + end.toFixed(dec) + suffix;
        if (el.dataset) { el.dataset.revealDone = '1'; }
      }
    });
  }

  /* Once-guards: stop one-shot reveals/count-ups replaying when a
     matchMedia context re-initialises after a breakpoint change
     (e.g. phone rotation across the 768px boundary). */
  function notYetRevealed(targets) {
    targets = (Array.isArray(targets) ? targets : [targets]).filter(Boolean);
    if (!targets.length) { return null; }
    var pending = targets.some(function (t) {
      return !t.dataset || t.dataset.revealDone !== '1';
    });
    return pending ? targets : null;
  }
  function markRevealed(targets) {
    targets.forEach(function (t) {
      if (t && t.dataset) { t.dataset.revealDone = '1'; }
    });
  }

  /* Prepare a path so it can "draw" via stroke-dashoffset. */
  function primeDraw(path) {
    if (!path || typeof path.getTotalLength !== 'function') { return 0; }
    var len = 0;
    try { len = path.getTotalLength(); } catch (err) { return 0; }
    if (!len) { return 0; }
    gsap.set(path, { strokeDasharray: len, strokeDashoffset: len });
    return len;
  }

  /* ---------- hero ---------- */

  /* Endless idle layer, started once after the entrance settles.
     Created inside callbacks so matchMedia context flips (rotation)
     never revert it. */
  var heroExtrasDone = false;
  function startHeroExtras() {
    if (heroExtrasDone) { return; }
    heroExtrasDone = true;
    /* floating badges: gentle endless bob, desynced phases */
    $$('.hero-badge').forEach(function (badge, i) {
      gsap.to(badge, {
        y: i % 2 ? 4 : -4,
        duration: 4.2 + i * 0.9,
        ease: 'sine.inOut',
        yoyo: true,
        repeat: -1,
        delay: 0.4 + i * 1.3
      });
    });
    /* trust chips: one sequential shine sweep (CSS keyframe) */
    $$('.hero-trust li').forEach(function (chip, i) {
      chip.style.setProperty('--shine-delay', (0.5 + i * 0.4).toFixed(2) + 's');
      chip.classList.add('chip-shine');
    });
  }

  /* Hero entrance timeline (runs once per page load, not on
     every matchMedia re-run after a resize). */
  var heroPlayed = false;
  function heroFinalState() {
    var targets = $$('.hero-line').concat(
      [$('.hero-sub'), $('.hero-ctas'), $('.hero-trust'), $('.hero-car-anim')],
      $$('.hero-badge')
    ).filter(Boolean);
    /* the pre-hide CSS is scoped to .js:not(.hero-done) */
    root.classList.add('hero-done');
    if (targets.length) {
      /* two steps: clearProps executes last inside a single set()
         and would wipe the opacity it was combined with */
      gsap.set(targets, { clearProps: 'all' });
      gsap.set(targets, { opacity: 1 });
    }
    startHeroExtras();
  }
  function playHero(compact) {
    if (heroPlayed) { heroFinalState(); return; }
    heroPlayed = true;

    var lines = $$('.hero-line');
    var sub = $('.hero-sub');
    var ctas = $('.hero-ctas');
    var trust = $('.hero-trust');
    var car = $('.hero-car-anim');
    var badges = $$('.hero-badge');
    var tl = gsap.timeline({
      defaults: { ease: 'power3.out' },
      onComplete: function () {
        root.classList.add('hero-done');
        startHeroExtras();
      }
    });

    /* budgets (brief 5.1/6): desktop total <=1.6s, mobile <=1s */
    if (lines.length) {
      tl.fromTo(lines,
        { clipPath: 'inset(0 0 100% 0)', y: 24, opacity: 1 },
        { clipPath: 'inset(0 0 -8% 0)', y: 0, opacity: 1,
          duration: compact ? 0.4 : 0.7, stagger: compact ? 0.05 : 0.09 });
    }
    if (sub) {
      tl.fromTo(sub, { y: 20, opacity: 0 },
        { y: 0, opacity: 1, duration: compact ? 0.3 : 0.5 }, compact ? '-=0.2' : '-=0.3');
    }
    if (ctas) {
      tl.fromTo(ctas, { y: 20, opacity: 0 },
        { y: 0, opacity: 1, duration: compact ? 0.3 : 0.5 }, compact ? '-=0.15' : '-=0.25');
    }
    if (trust) {
      tl.fromTo(trust, { opacity: 0 },
        { opacity: 1, duration: compact ? 0.25 : 0.4 }, compact ? '-=0.15' : '-=0.2');
    }
    if (car) {
      tl.fromTo(car, { x: compact ? -60 : -140, opacity: 0 },
        { x: 0, opacity: 1, duration: compact ? 0.4 : 0.7, ease: 'power3.out' },
        compact ? '-=0.4' : '-=0.9');
    }
    if (badges.length) {
      tl.fromTo(badges, { scale: 0.9, opacity: 0 },
        { scale: 1, opacity: 1, duration: compact ? 0.25 : 0.4,
          stagger: compact ? 0.06 : 0.1, ease: 'back.out(2)' },
        compact ? '-=0.3' : '-=0.45');
    }
    return tl;
  }

  /* Hero scroll-exit parallax: the SVG scene drifts up and dims a
     touch as the hero leaves. Scrubbed, transform/opacity only. */
  function initHeroParallax(light) {
    var hero = $('.hero');
    var scene = $('.hero-scene');
    if (!hero || !scene) { return; }
    gsap.to(scene, {
      yPercent: light ? -5 : -8,
      opacity: 0.55,
      ease: 'none',
      scrollTrigger: { trigger: hero, start: 'top top', end: 'bottom top', scrub: true }
    });
  }

  /* ---------- generic reveals ---------- */

  /* Generic staggered fade-up reveal for a group of elements.
     Skips groups that already completed in a previous context. */
  function revealGroup(targets, opts) {
    targets = notYetRevealed(targets);
    if (!targets) { return; }
    opts = opts || {};
    gsap.from(targets, {
      y: opts.y != null ? opts.y : 40,
      x: opts.x != null ? opts.x : 0,
      opacity: 0,
      scale: opts.scale != null ? opts.scale : 1,
      duration: opts.duration || 0.7,
      ease: opts.ease || 'power3.out',
      stagger: opts.stagger != null ? opts.stagger : 0.08,
      scrollTrigger: {
        trigger: opts.trigger || targets[0],
        start: opts.start || 'top 85%',
        once: true
      },
      onComplete: function () {
        markRevealed(targets);
        if (opts.onComplete) { opts.onComplete(); }
      }
    });
  }

  /* Signature H2 reveal: single clip-path line wipe (echoes the
     hero headline) — used on every section heading. */
  function wipeHeading(h2, opts) {
    if (!h2 || (h2.dataset && h2.dataset.revealDone === '1')) { return; }
    opts = opts || {};
    gsap.fromTo(h2,
      { clipPath: 'inset(0 0 100% 0)', y: opts.y != null ? opts.y : 18 },
      {
        clipPath: 'inset(-12% 0 -12% 0)', y: 0,
        duration: opts.duration || 0.7,
        ease: 'power3.out',
        scrollTrigger: { trigger: opts.trigger || h2, start: opts.start || 'top 85%', once: true },
        onComplete: function () {
          if (h2.dataset) { h2.dataset.revealDone = '1'; }
          gsap.set(h2, { clearProps: 'clipPath' });
        }
      });
  }

  /* Section-header reveals: H2 line wipe + lead fade. */
  function initSectionHeads(light) {
    $$('.section-head').forEach(function (head) {
      wipeHeading($('.h2', head), { trigger: head, duration: light ? 0.55 : 0.7 });
      revealGroup($$(':scope > *:not(.h2)', head), {
        trigger: head, y: light ? 16 : 24, stagger: 0.07, duration: 0.6
      });
    });
  }

  /* ---------- S2 prices ---------- */

  /* Rows cascade in from the left; each price does a one-step
     odometer pop (clip + y, never a count); the "Most popular" tag
     settles with its tick then shimmers once; checklist ticks
     stroke-draw in sequence. Row hover tint + price nudge are CSS. */
  function initPrices(light) {
    var menu = $('.menu');
    var tag = $('.menu-tag');
    var rows = notYetRevealed($$('.menu-row'));
    if (rows && menu) {
      gsap.from(rows, {
        x: light ? -12 : -16,
        opacity: 0,
        duration: light ? 0.45 : 0.6,
        ease: 'power3.out',
        stagger: 0.07,
        scrollTrigger: { trigger: menu, start: 'top 85%', once: true },
        onComplete: function () {
          markRevealed(rows);
          if (tag) {
            gsap.fromTo(tag, { rotation: -2 },
              { rotation: 0, duration: 0.5, ease: 'elastic.out(1, 0.5)' });
            tag.classList.add('tag-shimmer');
          }
        }
      });
      var figures = $$('.menu-price');
      if (figures.length) {
        gsap.fromTo(figures,
          { y: 10, opacity: 0, clipPath: 'inset(0 0 100% 0)' },
          {
            y: 0, opacity: 1, clipPath: 'inset(-15% 0 -15% 0)',
            duration: 0.45, ease: 'power2.out', stagger: 0.07, delay: 0.16,
            scrollTrigger: { trigger: menu, start: 'top 85%', once: true },
            onComplete: function () { gsap.set(figures, { clearProps: 'clipPath' }); }
          });
      }
    }
    var checklist = $('.menu-checklist');
    if (checklist && checklist.dataset.revealDone !== '1') {
      revealGroup([checklist], { y: 16, duration: 0.5, start: 'top 90%' });
      var ticks = $$('.check-item .icon', checklist);
      if (ticks.length) {
        gsap.fromTo(ticks,
          { strokeDasharray: 22, strokeDashoffset: 22 },
          {
            strokeDashoffset: 0, duration: 0.5, ease: 'power2.out', stagger: 0.14, delay: 0.25,
            scrollTrigger: { trigger: checklist, start: 'top 90%', once: true },
            onComplete: function () { gsap.set(ticks, { clearProps: 'strokeDasharray,strokeDashoffset' }); }
          });
      }
    }
    revealGroup([$('.menu-cta-row'), $('.menu-smallprint')], {
      trigger: $('.menu-cta-row'), y: 16, stagger: 0.08, duration: 0.5, start: 'top 92%'
    });
  }

  /* Magnetic hover for the big primary CTAs (mouse only): the button
     leans toward the pointer ≤6px and springs back on leave. Inline
     transforms replace the CSS hover lift, so a -2px y bias keeps it.
     The quickTo tweens are created lazily inside the first pointermove
     so a matchMedia context revert (resize across 768px) can never
     kill them — handler-created tweens are not owned by the context.
     The rect is cached on pointerenter so pointermove neither forces
     a layout read per move nor measures its own moving target. */
  var magneticDone = false;
  function initMagnetic() {
    if (magneticDone) { return; }
    magneticDone = true;
    $$('.btn-primary.btn-lg, .btn-primary.btn-xl').forEach(function (btn) {
      var qx = null, qy = null, rect = null;
      btn.addEventListener('pointerenter', function (e) {
        if (e.pointerType !== 'mouse') { return; }
        rect = btn.getBoundingClientRect();
      });
      btn.addEventListener('pointermove', function (e) {
        if (e.pointerType !== 'mouse') { return; }
        if (!qx) {
          qx = gsap.quickTo(btn, 'x', { duration: 0.35, ease: 'power3.out' });
          qy = gsap.quickTo(btn, 'y', { duration: 0.35, ease: 'power3.out' });
        }
        var r = rect || (rect = btn.getBoundingClientRect());
        if (!r.width || !r.height) { return; }
        var dx = (e.clientX - (r.left + r.width / 2)) / (r.width / 2);
        var dy = (e.clientY - (r.top + r.height / 2)) / (r.height / 2);
        qx(Math.max(-1, Math.min(1, dx)) * 6);
        qy(Math.max(-1, Math.min(1, dy)) * 6 - 2);
      });
      btn.addEventListener('pointerleave', function (e) {
        if (e.pointerType !== 'mouse') { return; }
        rect = null;
        gsap.to(btn, { x: 0, y: 0, duration: 0.45, ease: 'back.out(3)', overwrite: 'auto' });
      });
      btn.addEventListener('pointerdown', function (e) {
        if (e.pointerType !== 'mouse') { return; }
        gsap.to(btn, { scale: 0.97, duration: 0.1, ease: 'power2.out' });
      });
      ['pointerup', 'pointercancel'].forEach(function (ev) {
        btn.addEventListener(ev, function (e) {
          if (e.pointerType !== 'mouse') { return; }
          gsap.to(btn, { scale: 1, duration: 0.25, ease: 'power2.out' });
        });
      });
    });
  }

  /* ---------- S3 centrepiece ---------- */

  /* Route draws on scrub while the car glyph follows the path past
     all three steps and parks beside the postcode tiles. Ghost step
     numerals drift on a slower parallax; postcode tiles bounce in
     and wobble once; the dashes idle-drift after the draw lands. */
  function initHow(light) {
    revealGroup($$('.step'), {
      trigger: $('.journey'), y: light ? 24 : 40, stagger: light ? 0.08 : 0.12
    });

    /* ghost numerals: scrubbed parallax, slightly out of step with scroll */
    var nums = $$('.step-num');
    var journeyEl = $('.journey');
    if (nums.length && journeyEl) {
      gsap.fromTo(nums, { y: light ? 8 : 14 }, {
        y: light ? -8 : -14,
        ease: 'none',
        scrollTrigger: { trigger: journeyEl, start: 'top bottom', end: 'bottom top', scrub: true }
      });
    }

    /* postcode tiles: bounce in, then a one-time sequential wobble */
    var tiles = notYetRevealed($$('.postcode-tile'));
    if (tiles) {
      gsap.from(tiles, {
        y: 24, scale: 0.7, opacity: 0,
        duration: 0.55, ease: 'back.out(2.2)', stagger: 0.07,
        scrollTrigger: { trigger: $('.postcode-row'), start: 'top 88%', once: true },
        onComplete: function () {
          markRevealed(tiles);
          gsap.to(tiles, {
            rotation: 2.5, duration: 0.14, ease: 'sine.inOut',
            yoyo: true, repeat: 3, stagger: 0.09,
            onComplete: function () { gsap.set(tiles, { clearProps: 'rotation' }); }
          });
        }
      });
    }
    var lines = $$('.areas-line');
    if (lines.length) {
      revealGroup(lines, { trigger: lines[0], y: 16, stagger: 0.08, duration: 0.5, start: 'top 92%' });
    }

    var svg = $(light ? '#how-route-svg-m' : '#how-route-svg');
    var journey = $('.journey');
    if (!svg || !journey) { return; }
    var maskPath = $('.how-mask-path', svg);
    var guide = $('.how-guide', svg);
    var car = $('.how-car', svg);
    if (!maskPath) { return; }
    if (!primeDraw(maskPath)) { return; }

    gsap.to(maskPath, {
      strokeDashoffset: 0,
      ease: 'none',
      scrollTrigger: {
        trigger: journey,
        start: 'top 78%',
        end: 'bottom 40%',
        scrub: 1
      },
      /* fires when the scrubbed playhead reaches the end: the route
         is fully drawn, so the dashes begin their slow idle drift */
      onComplete: function () { svg.classList.add('route-idle'); }
    });

    var onRefresh = null;
    if (guide && car && typeof guide.getTotalLength === 'function') {
      var glen = 0;
      try { glen = guide.getTotalLength(); } catch (err) { glen = 0; }
      if (glen > 0) {
        /* The mobile SVG is stretched to the journey's content height
           (preserveAspectRatio="none"), so its y-scale != x-scale and a
           plain transform would squash the car glyph. Counter-scale the
           car (scale(1, 1/sy) between translate and rotate cancels the
           viewBox stretch exactly) and compute its heading in rendered
           space. The desktop SVG scales uniformly and needs neither. */
        var sy = 1;
        var measure = function () {
          if (!light) { return; }
          var vb = svg.viewBox && svg.viewBox.baseVal;
          var box = svg.getBoundingClientRect();
          if (vb && vb.height > 0 && box.height > 0) { sy = box.height / vb.height; }
        };
        measure();
        var lastP = 0;
        var place = function (p) {
          lastP = p;
          var d = Math.max(0, Math.min(glen, p * glen));
          var pt = guide.getPointAtLength(d);
          var ahead = guide.getPointAtLength(Math.min(glen, d + 1));
          if (light) {
            var angR = Math.atan2((ahead.y - pt.y) * sy, ahead.x - pt.x) * 180 / Math.PI + 90;
            car.setAttribute('transform', 'translate(' + pt.x + ' ' + pt.y +
              ') scale(1 ' + (1 / sy) + ') rotate(' + angR + ')');
          } else {
            var ang = Math.atan2(ahead.y - pt.y, ahead.x - pt.x) * 180 / Math.PI;
            gsap.set(car, { x: pt.x, y: pt.y, rotation: ang + 90, transformOrigin: 'center center' });
          }
        };
        if (light) {
          /* content height changes (font swap, rotation, resize) change sy */
          onRefresh = function () { measure(); place(lastP); };
          ScrollTrigger.addEventListener('refresh', onRefresh);
        }
        place(0);
        var proxy = { p: 0 };
        gsap.to(proxy, {
          p: 1,
          ease: 'none',
          scrollTrigger: {
            trigger: journey,
            start: 'top 78%',
            end: 'bottom 40%',
            scrub: 1
          },
          onUpdate: function () { place(proxy.p); }
        });
      }
    }
    /* cleanup for the mm.add callback to return: matchMedia revert
       kills tweens/ScrollTriggers but NOT plain ScrollTrigger event
       listeners, so remove the refresh handler ourselves or each
       rotation across 768px would stack another permanent listener */
    if (onRefresh) {
      var handler = onRefresh;
      return function () { ScrollTrigger.removeEventListener('refresh', handler); };
    }
  }

  /* ---------- S4 reviews ---------- */

  /* The page's ONE count-up (0 -> 5.0) + star-fill wipe with the
     glyphs popping in sequence, the giant 5.0 on a soft parallax,
     plus the asymmetric header and nervous line fading in. */
  function initProof(duration) {
    var num = $('.big-five .js-count');
    if (num && num.dataset.revealDone !== '1') {
      var tween = countTween(num, duration);
      if (tween) {
        tween.pause();
        ScrollTrigger.create({
          trigger: num,
          start: 'top 85%',
          once: true,
          onEnter: function () { tween.play(0); }
        });
      }
    }
    var bigFive = $('.big-five');
    var head = $('.reviews-head');
    if (bigFive && head) {
      gsap.fromTo(bigFive, { y: 10 }, {
        y: -10,
        ease: 'none',
        scrollTrigger: { trigger: head, start: 'top bottom', end: 'bottom top', scrub: true }
      });
    }
    var starsFill = $('.reviews .stars-fill');
    if (starsFill && starsFill.dataset.revealDone !== '1') {
      gsap.fromTo(starsFill,
        { clipPath: 'inset(0 100% 0 0)' },
        {
          clipPath: 'inset(0 0% 0 0)',
          duration: Math.max(duration, 1),
          ease: 'power2.out',
          scrollTrigger: { trigger: starsFill, start: 'top 88%', once: true },
          onComplete: function () { markRevealed([starsFill]); }
        });
      var glyphs = $$('.icon-star', starsFill);
      if (glyphs.length) {
        gsap.fromTo(glyphs,
          { scale: 0.3, transformOrigin: '50% 50%' },
          {
            scale: 1, duration: 0.5, ease: 'back.out(2.5)', stagger: 0.13,
            scrollTrigger: { trigger: starsFill, start: 'top 88%', once: true }
          });
      }
    }
    revealGroup([$('.proof'), $('.proof-copy')], {
      trigger: $('.reviews-head'), y: 20, stagger: 0.1, duration: 0.6
    });
    var nervous = $('.nervous-line');
    if (nervous) {
      revealGroup([nervous], { y: 16, duration: 0.5, start: 'top 92%' });
    }
  }

  /* Marquee cards lift and tilt 1° toward the cursor side (mouse
     only; the marquee itself already pauses on hover). */
  var tiltDone = false;
  function initMarqueeTilt() {
    if (tiltDone) { return; }
    tiltDone = true;
    $$('.review-card').forEach(function (card) {
      card.addEventListener('pointerenter', function (e) {
        if (e.pointerType !== 'mouse') { return; }
        var r = card.getBoundingClientRect();
        var side = e.clientX < r.left + r.width / 2 ? -1 : 1;
        gsap.to(card, { y: -6, rotation: side, duration: 0.35, ease: 'power2.out' });
      });
      card.addEventListener('pointerleave', function (e) {
        if (e.pointerType !== 'mouse') { return; }
        gsap.to(card, { y: 0, rotation: 0, duration: 0.45, ease: 'power2.out' });
      });
    });
  }

  /* ---------- S5 quick answers ---------- */
  /* Divider rows reveal; the open item's accent bar + summary
     hover nudge are CSS-only. */
  function initFaq(light) {
    revealGroup($$('.faq-item'), {
      trigger: $('.faq-list'), y: light ? 16 : 24, stagger: 0.06, duration: 0.55
    });
  }

  /* ---------- S6 final CTA ---------- */
  function initFinal() {
    var section = $('#final-cta');
    if (!section) { return; }
    wipeHeading($('.final-h2', section), { trigger: section, start: 'top 72%' });
    var bits = notYetRevealed($$('.final-inner > .eyebrow, .final-inner > .final-lead, .final-inner > .final-ctas, .final-inner > .referral-line'));
    if (bits) {
      gsap.from(bits, {
        y: 24, opacity: 0, duration: 0.7, ease: 'power3.out', stagger: 0.09,
        scrollTrigger: { trigger: section, start: 'top 72%', once: true },
        onComplete: function () { markRevealed(bits); }
      });
    }
    var circle = $('.tick-circle', section);
    var tick = $('.tick-path', section);
    var drawTargets = notYetRevealed([circle, tick]);
    if (!drawTargets) { return; } /* tick already drawn in a previous context */
    var tl = gsap.timeline({
      scrollTrigger: { trigger: section, start: 'top 72%', once: true },
      onComplete: function () { markRevealed(drawTargets); }
    });
    if (circle && primeDraw(circle)) {
      tl.to(circle, { strokeDashoffset: 0, duration: 0.5, ease: 'power2.inOut' });
    }
    if (tick && primeDraw(tick)) {
      tl.to(tick, { strokeDashoffset: 0, duration: 0.6, ease: 'power2.out' }, '-=0.1');
    }
  }

  /* WhatsApp button attention pulse: soft scale + shadow bloom every
     7s, max 3 times, off forever after the first hover/focus/click.
     The bloom is a pre-rendered .btn-glow layer whose opacity is
     tweened — box-shadow strings never animate per-frame. No clearProps
     afterwards: clearing 'scale' would wipe the whole cached transform
     including the magnetic x/y (the scale tween already ends at 1). */
  function initWaPulse() {
    var btn = $('.final-ctas .btn-wa');
    if (!btn) { return; }
    var glow = doc.createElement('span');
    glow.className = 'btn-glow';
    glow.setAttribute('aria-hidden', 'true');
    btn.appendChild(glow);
    var count = 0;
    var stopped = false;
    var timer = null;
    var stop = function () {
      stopped = true;
      if (timer) { clearTimeout(timer); timer = null; }
    };
    btn.addEventListener('pointerenter', stop);
    btn.addEventListener('focus', stop);
    btn.addEventListener('click', stop);
    var schedule = function () {
      if (!stopped && count < 3) { timer = setTimeout(pulse, 7000); }
    };
    var pulse = function () {
      if (stopped || count >= 3) { return; }
      count++;
      gsap.timeline({ onComplete: schedule })
        .to(btn, { scale: 1.02, duration: 0.6, ease: 'sine.inOut' }, 0)
        .to(glow, { opacity: 1, duration: 0.6, ease: 'sine.inOut' }, 0)
        .to(btn, { scale: 1, duration: 0.6, ease: 'sine.inOut' }, 0.6)
        .to(glow, { opacity: 0, duration: 0.6, ease: 'sine.inOut' }, 0.6);
    };
    ScrollTrigger.create({
      trigger: '#final-cta',
      start: 'top 80%',
      once: true,
      onEnter: schedule
    });
  }

  /* ==========================================================
     3. matchMedia contexts — width only
     ========================================================== */
  var mm = gsap.matchMedia();

  /* Context A — mobile <768px: shorter durations, smaller distances.
     767.98px (not 767px) narrows the fractional-width hole between
     the two width queries to (767.98, 768); the fallback below covers
     even that sliver so the hero can never stay pre-hidden. */
  mm.add('(max-width: 767.98px)', function () {
    playHero(true);
    initHeroParallax(true);
    initSectionHeads(true);
    initPrices(true);
    var cleanupHow = initHow(true);
    initProof(0.8);
    initFaq(true);
    initFinal();
    return cleanupHow; /* removes the ScrollTrigger refresh listener on revert */
  });

  /* Context B — desktop ≥768px: full choreography + pointer play. */
  mm.add('(min-width: 768px)', function () {
    playHero(false);
    initHeroParallax(false);
    initSectionHeads(false);
    initPrices(false);
    initHow(false);
    initProof(1.2);
    initFaq(false);
    initFinal();
    initMagnetic();
    initMarqueeTilt();
  });

  /* Belt and braces: if a viewport width lands strictly inside the
     (767.98, 768) query hole neither width context runs — reveal the
     hero anyway (section reveals simply stay static, which is fine). */
  if (!heroPlayed) { playHero(window.innerWidth < 768); }

  /* width-independent (guards its own once-ness); deliberately created
     OUTSIDE the matchMedia contexts so a width flip never reverts it */
  initWaPulse();

  /* ==========================================================
     4. Refresh once webfonts have swapped in (layout shifts)
     ========================================================== */
  if (doc.fonts && doc.fonts.ready && typeof doc.fonts.ready.then === 'function') {
    doc.fonts.ready.then(function () { ScrollTrigger.refresh(); });
  }
  window.addEventListener('load', function () { ScrollTrigger.refresh(); });

})();
