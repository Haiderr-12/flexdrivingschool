/* ============================================================
   FLEX DRIVING SCHOOL — main.js
   GSAP 3.12.5 + ScrollTrigger. Motion modes per DESIGN_BRIEF.md §6:
   reduced (opacity-fades only) / mobile ≤767 / desktop — resolved by
   the head bootstrap, overridable via ?motion=full|reduce.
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

  /* Sticky mobile CTA bar: slides up once after the hero CTA row
     leaves the viewport; suppressed while the final CTA is visible. */
  var stickyBar = $('#sticky-bar');
  var heroCtas = $('.hero-ctas');
  var finalSection = $('#final-cta');
  if (stickyBar && heroCtas && 'IntersectionObserver' in window) {
    var heroSeen = false;
    var heroIO = new IntersectionObserver(function (entries) {
      var e = entries[0];
      if (!e) { return; }
      if (e.isIntersecting) { heroSeen = true; return; }
      /* only fire once the hero CTA has actually been on screen,
         then stay shown (inert) for the rest of the session */
      if (heroSeen || window.scrollY > 0) {
        stickyBar.classList.add('is-shown');
        heroIO.disconnect();
      }
    }, { threshold: 0 });
    heroIO.observe(heroCtas);
  }
  if (stickyBar && finalSection && 'IntersectionObserver' in window) {
    new IntersectionObserver(function (entries) {
      var e = entries[0];
      if (!e) { return; }
      stickyBar.classList.toggle('is-suppressed', e.isIntersecting);
    }, { threshold: 0.12 }).observe(finalSection);
  }

  /* Motion preference toggles (mode itself is resolved by the head
     bootstrap before first paint; buttons persist a choice + reload). */
  function setMotionPref(val) {
    try { localStorage.setItem('flex-motion', val); } catch (e) {}
    try {
      var url = new URL(window.location.href);
      url.searchParams.delete('motion'); /* the stored choice must win on reload */
      window.location.replace(url.toString());
    } catch (e) { window.location.reload(); }
  }
  var motionOn = $('#motion-on');
  if (motionOn) { motionOn.addEventListener('click', function () { setMotionPref('full'); }); }
  var motionOff = $('#motion-off');
  if (motionOff) { motionOff.addEventListener('click', function () { setMotionPref('reduce'); }); }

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

  /* Count-up tween for an element carrying data-count attributes. */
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

  /* Once-only scroll-triggered count-ups for the stat band. */
  function initStatCounts(duration) {
    $$('.stat-band .js-count').forEach(function (el) {
      if (el.dataset.revealDone === '1') { return; } /* already counted */
      var tween = countTween(el, duration);
      if (!tween) { return; }
      tween.pause();
      ScrollTrigger.create({
        trigger: el,
        start: 'top 88%',
        once: true,
        onEnter: function () { tween.play(0); }
      });
    });
    var starsFill = $('.stat-band .stars-fill');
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
    }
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
      onComplete: function () { root.classList.add('hero-done'); }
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

  /* Generic staggered fade-up reveal for a group of elements.
     Skips groups that already completed in a previous context. */
  function revealGroup(targets, opts) {
    targets = notYetRevealed(targets);
    if (!targets) { return; }
    opts = opts || {};
    gsap.from(targets, {
      y: opts.y != null ? opts.y : 40,
      opacity: 0,
      scale: opts.scale != null ? opts.scale : 1,
      duration: opts.duration || 0.7,
      ease: 'power3.out',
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

  /* Section-header reveals (eyebrow + h2 + lead). */
  function initSectionHeads(light) {
    $$('.section-head').forEach(function (head) {
      revealGroup($$(':scope > *', head), {
        trigger: head, y: light ? 20 : 28, stagger: 0.07, duration: 0.6
      });
    });
  }

  /* Prepare a path so it can "draw" via stroke-dashoffset. */
  function primeDraw(path) {
    if (!path || typeof path.getTotalLength !== 'function') { return 0; }
    var len = 0;
    try { len = path.getTotalLength(); } catch (err) { return 0; }
    gsap.set(path, { strokeDasharray: len, strokeDashoffset: len });
    return len;
  }

  /* Local-edge route connector: dashed line draw on scrub. */
  function initConnector() {
    var mask = $('.route-connector .rc-mask');
    var section = $('#local-edge');
    if (!mask || !section) { return; }
    if (!primeDraw(mask)) { return; }
    gsap.to(mask, {
      strokeDashoffset: 0,
      ease: 'none',
      scrollTrigger: {
        trigger: section,
        start: 'top 95%',
        end: 'top 45%',
        scrub: 1
      }
    });
  }

  /* Pass-rate chart. Desktop: pinned scrub. Mobile: enter-triggered. */
  function initChart(pinned) {
    var section = $('#local-edge');
    var bars = $$('#local-edge .chart-bar');
    if (!section || !bars.length) { return; }
    var axis = pinned ? 'scaleY' : 'scaleX';

    if (pinned) {
      var tl = gsap.timeline({
        scrollTrigger: {
          trigger: section,
          start: 'top top',
          end: '+=80%',
          scrub: 1,
          pin: true,
          anticipatePin: 1
        }
      });
      bars.forEach(function (bar, i) {
        var fill = $('.bar-fill', bar);
        var val = $('.js-chart-val', bar);
        var check = $('.chart-check', bar);
        var pos = i * 0.75;
        if (fill) {
          var vars = { duration: 1, ease: 'power1.inOut',
            onComplete: function () { markRevealed([fill]); } };
          vars[axis] = 1;
          var fromVars = {};
          fromVars[axis] = 0;
          tl.fromTo(fill, fromVars, vars, pos);
        }
        if (val) {
          var ct = countTween(val, 1, 'none');
          if (ct) { tl.add(ct, pos); }
        }
        if (check) {
          tl.fromTo(check, { opacity: 0, scale: 0.5 },
            { opacity: 1, scale: 1, duration: 0.35, ease: 'back.out(2)',
              onComplete: function () { markRevealed([check]); } }, pos + 0.7);
        }
      });
    } else {
      bars.forEach(function (bar, i) {
        var fill = $('.bar-fill', bar);
        var val = $('.js-chart-val', bar);
        var check = $('.chart-check', bar);
        var trig = {
          trigger: $('.chart-card') || bar,
          start: 'top 82%',
          once: true
        };
        if (fill && fill.dataset.revealDone !== '1') {
          var fromVars = {}; fromVars[axis] = 0;
          var toVars = {
            duration: 0.9, ease: 'power2.out', delay: i * 0.15, scrollTrigger: trig,
            onComplete: function () { markRevealed([fill]); }
          };
          toVars[axis] = 1;
          gsap.fromTo(fill, fromVars, toVars);
        }
        if (val && val.dataset.revealDone !== '1') {
          var ct = countTween(val, 0.9);
          if (ct) {
            ct.pause();
            ScrollTrigger.create({
              trigger: trig.trigger, start: trig.start, once: true,
              onEnter: function () {
                gsap.delayedCall(i * 0.15, function () { ct.play(0); });
              }
            });
          }
        }
        if (check && check.dataset.revealDone !== '1') {
          gsap.fromTo(check, { opacity: 0, scale: 0.5 },
            { opacity: 1, scale: 1, duration: 0.4, ease: 'back.out(2)',
              delay: i * 0.15 + 0.5, scrollTrigger: trig,
              onComplete: function () { markRevealed([check]); } });
        }
      });
    }
  }

  /* USP cards + nervous panel. */
  function initWhy(light) {
    revealGroup($$('.usp-card'), {
      trigger: $('.usp-grid'), y: light ? 24 : 40, stagger: light ? 0.06 : 0.08
    });
    var nervous = $('.nervous-panel');
    if (nervous) {
      revealGroup([nervous], { y: light ? 24 : 40, duration: 0.8 });
    }
  }

  /* Price cards + "Most popular" ribbon attention tick. */
  function initPrices(light) {
    var main = $$('.price-grid-main .price-card');
    var compact = $$('.price-grid-compact .price-card');
    var ribbon = $('.ribbon');
    revealGroup(main, {
      trigger: $('.price-grid-main'), y: light ? 24 : 40, stagger: light ? 0.06 : 0.08,
      onComplete: function () {
        if (ribbon) {
          gsap.fromTo(ribbon, { rotation: -2 },
            { rotation: 0, duration: 0.5, ease: 'elastic.out(1, 0.5)' });
        }
      }
    });
    revealGroup(compact, {
      trigger: $('.price-grid-compact'), y: light ? 24 : 40, stagger: light ? 0.06 : 0.08
    });
    var fair = $('.fair-play');
    if (fair) {
      revealGroup([fair], { y: 20, duration: 0.6, start: 'top 90%' });
    }
  }

  /* How-it-works: steps reveal + route line draw + car along path. */
  function initHow(light) {
    revealGroup($$('.step'), {
      trigger: $('.steps'), y: light ? 24 : 40, stagger: light ? 0.08 : 0.12
    });
    var close = $('.how-close');
    if (close) {
      revealGroup([close], { y: 20, duration: 0.6, start: 'top 90%' });
    }
    if (light) { return; } /* connector hidden <768px */

    var svg = $('#how-route-svg');
    if (!svg) { return; }
    var maskPath = $('.how-mask-path', svg);
    var guide = $('#howGuide', svg);
    var car = $('.how-car', svg);
    var steps = $('.steps');
    if (!maskPath || !steps) { return; }
    if (!primeDraw(maskPath)) { return; }

    var trig = {
      trigger: steps,
      start: 'top 85%',
      end: 'bottom 45%',
      scrub: 1
    };
    gsap.to(maskPath, { strokeDashoffset: 0, ease: 'none', scrollTrigger: trig });

    if (guide && car && typeof guide.getTotalLength === 'function') {
      var glen = 0;
      try { glen = guide.getTotalLength(); } catch (err) { glen = 0; }
      if (glen > 0) {
        var place = function (p) {
          var d = Math.max(0, Math.min(glen, p * glen));
          var pt = guide.getPointAtLength(d);
          var ahead = guide.getPointAtLength(Math.min(glen, d + 1));
          var ang = Math.atan2(ahead.y - pt.y, ahead.x - pt.x) * 180 / Math.PI;
          gsap.set(car, { x: pt.x, y: pt.y, rotation: ang + 90, transformOrigin: 'center center' });
        };
        place(0);
        var proxy = { p: 0 };
        gsap.to(proxy, {
          p: 1,
          ease: 'none',
          scrollTrigger: {
            trigger: steps,
            start: 'top 85%',
            end: 'bottom 45%',
            scrub: 1
          },
          onUpdate: function () { place(proxy.p); }
        });
      }
    }
  }

  /* Instructor: panel from left, copy staggered from right, chips pop. */
  function initInstructor(light) {
    var panel = $('.instructor-panel');
    var copy = $('.instructor-copy');
    var section = $('#instructor');
    if (!section) { return; }
    var panelT = notYetRevealed(panel ? [panel] : []);
    if (panelT) {
      gsap.from(panelT, {
        x: light ? -20 : -40, opacity: 0, duration: 0.8, ease: 'power3.out',
        scrollTrigger: { trigger: section, start: 'top 80%', once: true },
        onComplete: function () { markRevealed(panelT); }
      });
    }
    if (copy) {
      var bits = notYetRevealed($$(':scope > .eyebrow, :scope > .h2, :scope > .lead', copy));
      if (bits) {
        gsap.from(bits, {
          x: light ? 16 : 24, opacity: 0, duration: 0.7, ease: 'power3.out', stagger: 0.09,
          scrollTrigger: { trigger: section, start: 'top 80%', once: true },
          onComplete: function () { markRevealed(bits); }
        });
      }
      var chips = notYetRevealed($$('.cred-chip', copy));
      if (chips) {
        gsap.from(chips, {
          scale: 0.9, opacity: 0, duration: 0.4, ease: 'back.out(1.8)', stagger: 0.05, delay: 0.35,
          scrollTrigger: { trigger: section, start: 'top 80%', once: true },
          onComplete: function () { markRevealed(chips); }
        });
      }
    }
  }

  /* Areas: postcode tiles + chips cascade. */
  function initAreas() {
    revealGroup($$('.postcode-tile'), {
      trigger: $('.postcode-row'), y: 16, scale: 0.95, stagger: 0.05, duration: 0.5
    });
    $$('.area-chips').forEach(function (group) {
      var chips = notYetRevealed($$('.area-chip', group));
      if (!chips) { return; }
      gsap.from(chips, {
        opacity: 0, scale: 0.95, duration: 0.45, ease: 'power2.out', stagger: 0.03,
        scrollTrigger: { trigger: group, start: 'top 88%', once: true },
        onComplete: function () { markRevealed(chips); }
      });
    });
    var signpost = $('.signpost');
    if (signpost) {
      revealGroup([signpost], { y: 16, duration: 0.5, start: 'top 92%' });
    }
  }

  /* FAQ cards reveal. */
  function initFaq(light) {
    revealGroup($$('.faq-item'), {
      trigger: $('.faq-list'), y: light ? 16 : 24, stagger: 0.06, duration: 0.55
    });
  }

  /* Final CTA: headline fade-up + pass-green tick draw. */
  function initFinal() {
    var section = $('#final-cta');
    if (!section) { return; }
    var bits = notYetRevealed($$('.final-inner > .eyebrow, .final-inner > .final-h2, .final-inner > .final-lead, .final-inner > .final-ctas, .final-inner > .referral-chip'));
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

  /* Reduced-motion alternative: opacity-only reveals — no transforms,
     no pins, no scrubs, no drawn paths. Vestibular-safe fades keep the
     page feeling alive instead of completely static (a large share of
     Windows machines report reduce via the OS "Animation effects"
     toggle without the visitor ever choosing it). Markup already
     renders final values, so nothing depends on these tweens. */
  function initReducedFades() {
    var groups = [
      $$('.section-head'),
      [$('.stat-grid')],
      [$('.chart-card')],
      $$('.usp-card'),
      [$('.nervous-panel')],
      $$('.price-grid-main .price-card'),
      $$('.price-grid-compact .price-card'),
      [$('.fair-play')],
      $$('.step'),
      [$('.how-close')],
      [$('.instructor-panel'), $('.instructor-copy')],
      [$('.postcode-row')],
      $$('.area-chips'),
      [$('.signpost')],
      $$('.marquee'),
      $$('.faq-item'),
      [$('.final-inner')]
    ];
    groups.forEach(function (targets) {
      targets = targets.filter(Boolean);
      if (!targets.length) { return; }
      gsap.from(targets, {
        opacity: 0,
        duration: 0.55,
        ease: 'power1.out',
        stagger: targets.length > 1 ? 0.08 : 0,
        scrollTrigger: { trigger: targets[0], start: 'top 92%', once: true }
      });
    });
  }

  /* ==========================================================
     3. Motion mode + matchMedia contexts (brief §6)
     ========================================================== */
  /* Resolved by the inline head bootstrap: honours the OS
     reduced-motion preference, overridable via ?motion=full|reduce */
  var REDUCE = root.classList.contains('motion-reduce');

  if (REDUCE) {
    /* Reduced motion: gentle fades only. CSS keyframes/transitions are
       neutralised by the kill-switch in styles.css §20b. */
    root.classList.remove('js'); /* drop the hero pre-hide hook */
    initReducedFades();
  } else {
    var mm = gsap.matchMedia();

    /* Context B — mobile <768px: no pinning, lighter + shorter.
       767.98px (not 767px) so fractional viewport widths produced by
       display scaling/zoom can never fall between the two contexts. */
    mm.add('(max-width: 767.98px)', function () {
      playHero(true);
      initStatCounts(0.8);
      initChart(false);
      initSectionHeads(true);
      initWhy(true);
      initPrices(true);
      initHow(true);
      initInstructor(true);
      initAreas();
      initFaq(true);
      initFinal();
    });

    /* Context C — desktop ≥768px: full choreography. */
    mm.add('(min-width: 768px)', function () {
      playHero(false);
      initStatCounts(1.2);
      initConnector();
      initChart(true);
      initSectionHeads(false);
      initWhy(false);
      initPrices(false);
      initHow(false);
      initInstructor(false);
      initAreas();
      initFaq(false);
      initFinal();
    });
  }

  /* ==========================================================
     4. Refresh once webfonts have swapped in (layout shifts)
     ========================================================== */
  if (doc.fonts && doc.fonts.ready && typeof doc.fonts.ready.then === 'function') {
    doc.fonts.ready.then(function () { ScrollTrigger.refresh(); });
  }
  window.addEventListener('load', function () { ScrollTrigger.refresh(); });

})();
