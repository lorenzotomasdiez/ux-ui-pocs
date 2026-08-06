/*
 * funnel.js - The part no other proof in this repo has.
 *
 * Proofs 01 to 03 are finished when the image looks right. A launch page is
 * not: it exists to move someone from "what is this" to "I clicked", and every
 * decision above the fold is answerable to that.
 *
 * Three jobs, none of which involve the canvas:
 *
 *   1. Reveal the sticky CTA once the hero's own CTA has scrolled away, so
 *      there is never a moment where the page is being read and cannot be
 *      acted on, and never a duplicate CTA competing with the hero's.
 *
 *   2. Record scroll depth and section reach. On a scroll-driven page this is
 *      the only way to find out whether the flight is carrying people through
 *      the argument or losing them inside it. A page like this can feel
 *      wonderful and still have everyone leave at beat two.
 *
 *   3. Do both of the above with no dependency on WebGL, on the frame sequence,
 *      or on anything having loaded. If the flight fails, the page still sells.
 *      That inversion - the effect is the enhancement, the funnel is the
 *      baseline - is the whole difference between this proof and the other
 *      three.
 *
 * Events go to `window.dataLayer`, the array shape GTM and most analytics
 * vendors already consume, so wiring this to a real destination is a tag and
 * not a rewrite. Nothing is sent anywhere from here.
 */

const DEPTHS = [25, 50, 75, 90, 100];

function push(event, detail = {}) {
  window.dataLayer = window.dataLayer || [];
  const record = { event, t: Math.round(performance.now()), ...detail };
  window.dataLayer.push(record);
  document.dispatchEvent(new CustomEvent('funnel', { detail: record }));
  return record;
}

export function initFunnel({ hero, stickyCta, sections = [], readout }) {
  const seenDepths = new Set();
  const seenSections = new Set();
  let maxDepth = 0;

  const render = () => {
    if (!readout) return;
    readout.textContent = `${maxDepth}%`;
  };

  /*
   * Depth is measured against the furthest point REACHED, not the current
   * position, because scrolling back up is not a loss of depth. Measuring the
   * live position would report a lower number for someone who read the page
   * twice than for someone who bounced off the bottom.
   */
  const measure = () => {
    const travel = document.documentElement.scrollHeight - window.innerHeight;
    const pct = travel <= 0 ? 100 : Math.round((window.scrollY / travel) * 100);
    if (pct <= maxDepth) return;
    maxDepth = Math.min(100, pct);
    for (const d of DEPTHS) {
      if (maxDepth >= d && !seenDepths.has(d)) {
        seenDepths.add(d);
        push('scroll_depth', { depth: d });
      }
    }
    render();
  };

  window.addEventListener('scroll', measure, { passive: true });
  window.addEventListener('resize', measure, { passive: true });

  /*
   * The sticky CTA is tied to the hero's CTA leaving the viewport rather than
   * to a scroll distance. A fixed pixel threshold is wrong on the first phone
   * with a different viewport height, and on that phone it produces the worst
   * possible result: two identical calls to action on screen at once.
   */
  if (hero && stickyCta) {
    const gate = new IntersectionObserver(
      ([entry]) => {
        const show = !entry.isIntersecting && entry.boundingClientRect.top < 0;
        stickyCta.classList.toggle('is-shown', show);
        stickyCta.setAttribute('aria-hidden', show ? 'false' : 'true');
      },
      { threshold: 0 },
    );
    gate.observe(hero);
    stickyCta.setAttribute('aria-hidden', 'true');
  }

  /*
   * Which parts of the argument were actually reached, in order.
   *
   * A ratio threshold is the obvious implementation and it is broken here: the
   * flight section is 480vh, so it can never have 35% of ITSELF on screen and
   * would never report a view. The first run of this had exactly that bug and
   * recorded a single section out of five.
   *
   * Instead the root is squeezed to a band across the middle of the viewport
   * with a zero threshold, so a section counts as viewed when any part of it
   * crosses the centre. That is height-independent, which is the property the
   * ratio approach was missing.
   */
  if (sections.length) {
    const watcher = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          const id = entry.target.id || entry.target.dataset.section;
          if (!id || seenSections.has(id)) continue;
          seenSections.add(id);
          push('section_view', { section: id, order: seenSections.size });
        }
      },
      { threshold: 0, rootMargin: '-45% 0px -45% 0px' },
    );
    for (const section of sections) watcher.observe(section);
  }

  for (const el of document.querySelectorAll('[data-cta]')) {
    el.addEventListener('click', () => {
      push('cta_click', { cta: el.dataset.cta, depth: maxDepth });
    });
  }

  push('page_view', {
    viewport: `${window.innerWidth}x${window.innerHeight}`,
    reduced_motion: window.matchMedia('(prefers-reduced-motion: reduce)').matches,
  });

  measure();
  render();

  return {
    get depth() { return maxDepth; },
    get sections() { return [...seenSections]; },
    push,
  };
}
