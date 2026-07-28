/* ============================================================
   FLEX DRIVING SCHOOL — main.js
   GSAP 3.12.5 + ScrollTrigger. v2 page (REDESIGN.md): S1 hero,
   S2 price menu, S3 route centrepiece, S4 reviews, S5 FAQ, S6 close.
   Motion modes per DESIGN_BRIEF.md §6: reduced (opacity-fades only)
   / mobile ≤767 / desktop — resolved by the head bootstrap,
   overridable via ?motion=full|reduce.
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

  /* Section-header reveals (h2 + lead). */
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
    if (!len) { return 0; }
    gsap.set(path, { strokeDasharray: len, strokeDashoffset: len });
    return len;
  }

  /* S2 price menu: rows stagger-fade in; the "Most popular" tag does
     its attention tick (rotate -2° -> 0°) once the rows have landed.
     Prices themselves render static — never counted or animated. */
  function initPrices(light) {
    var rows = $$('.menu-row');
    var tag = $('.menu-tag');
    revealGroup(rows, {
      trigger: $('.menu'), y: 16, stagger: 0.05, duration: light ? 0.5 : 0.6,
      onComplete: function () {
        if (tag) {
          gsap.fromTo(tag, { rotation: -2 },
            { rotation: 0, duration: 0.5, ease: 'elastic.out(1, 0.5)' });
        }
      }
    });
    var checklist = $('.menu-checklist');
    if (checklist) {
      revealGroup([checklist], { y: 16, duration: 0.5, start: 'top 90%' });
    }
    revealGroup([$('.menu-cta-row'), $('.menu-smallprint')], {
      trigger: $('.menu-cta-row'), y: 16, stagger: 0.08, duration: 0.5, start: 'top 92%'
    });
  }

  /* S3 centrepiece: the route draws on scrub while the car glyph
     follows the path (with rotation) past all three steps and parks
     beside the postcode tiles. Desktop uses the wide diagonal SVG,
     mobile the shortened vertical one. */
  function initHow(light) {
    revealGroup($$('.step'), {
      trigger: $('.journey'), y: light ? 24 : 40, stagger: light ? 0.08 : 0.12
    });
    revealGroup($$('.postcode-tile'), {
      trigger: $('.postcode-row'), y: 16, scale: 0.95, stagger: 0.05, duration: 0.5
    });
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
      }
    });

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
          ScrollTrigger.addEventListener('refresh', function () { measure(); place(lastP); });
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
  }

  /* S4 reviews: the page's ONE count-up (0 -> 5.0) + star-fill wipe,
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
    }
    revealGroup([$('.proof'), $('.proof-copy')], {
      trigger: $('.reviews-head'), y: 20, stagger: 0.1, duration: 0.6
    });
    var nervous = $('.nervous-line');
    if (nervous) {
      revealGroup([nervous], { y: 16, duration: 0.5, start: 'top 92%' });
    }
  }

  /* S5 quick answers: divider rows reveal. */
  function initFaq(light) {
    revealGroup($$('.faq-item'), {
      trigger: $('.faq-list'), y: light ? 16 : 24, stagger: 0.06, duration: 0.55
    });
  }

  /* S6 final CTA: headline fade-up + pass-green tick draw. */
  function initFinal() {
    var section = $('#final-cta');
    if (!section) { return; }
    var bits = notYetRevealed($$('.final-inner > .eyebrow, .final-inner > .final-h2, .final-inner > .final-lead, .final-inner > .final-ctas, .final-inner > .referral-line'));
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
      $$('.menu-row'),
      [$('.menu-checklist')],
      [$('.menu-cta-row'), $('.menu-smallprint')],
      $$('.step'),
      [$('.areas-strip')],
      [$('.proof'), $('.proof-copy')],
      $$('.marquee'),
      [$('.nervous-line')],
      $$('.faq-item'),
      [$('.final-inner')]
    ];
    /* section heads span three different sections (Prices, How, FAQ) —
       each gets its own trigger so the fade runs when ITS section
       enters the viewport, not when the first head does */
    $$('.section-head').forEach(function (head) { groups.push([head]); });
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
       neutralised by the kill-switch in styles.css §15b. */
    root.classList.remove('js'); /* drop the hero pre-hide hook */
    initReducedFades();
  } else {
    var mm = gsap.matchMedia();

    /* Context B — mobile <768px: no pinning, lighter + shorter.
       767.98px (not 767px) so fractional viewport widths produced by
       display scaling/zoom can never fall between the two contexts. */
    mm.add('(max-width: 767.98px)', function () {
      playHero(true);
      initSectionHeads(true);
      initPrices(true);
      initHow(true);
      initProof(0.8);
      initFaq(true);
      initFinal();
    });

    /* Context C — desktop ≥768px: full choreography. */
    mm.add('(min-width: 768px)', function () {
      playHero(false);
      initSectionHeads(false);
      initPrices(false);
      initHow(false);
      initProof(1.2);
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
