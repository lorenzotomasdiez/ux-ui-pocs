/*
 * frames.js - Progressive frame-sequence loader.
 *
 * Loading 180 images before showing anything is the obvious implementation and
 * the wrong one: it puts a multi-second blank screen in front of every visitor.
 *
 * Instead the sequence is loaded in stride passes - every 12th frame, then every
 * 6th, then every 3rd, then the rest. After the first pass the whole scroll range
 * is already covered coarsely, so the page can go interactive while the gaps fill
 * in behind it. `get()` returns the nearest loaded frame, which means an early
 * scroll shows a slightly chunkier flight rather than a hole.
 */

const PASSES = [12, 6, 3, 1];
const CONCURRENCY = 8;

export class FrameSequence {
  constructor({ count, pattern, tier, indexPad = 4, indexBase = 1 }) {
    this.count = count;
    this.frames = new Array(count).fill(null);
    this.loaded = 0;
    this.url = (i) => pattern
      .replace('{tier}', tier)
      .replace('{index}', String(i + indexBase).padStart(indexPad, '0'));
  }

  /* Frame indices ordered coarse-to-fine, deduplicated. */
  loadOrder() {
    const seen = new Set();
    const order = [];
    for (const stride of PASSES) {
      for (let i = 0; i < this.count; i += stride) {
        if (!seen.has(i)) { seen.add(i); order.push(i); }
      }
    }
    const last = this.count - 1;
    if (!seen.has(last)) order.push(last);
    return order;
  }

  async loadOne(index) {
    const url = this.url(index);
    /* createImageBitmap decodes off the main thread and hands the GPU a texture
       source it can upload without a second decode. Worth the branch. */
    if (typeof createImageBitmap === 'function') {
      try {
        const res = await fetch(url);
        if (!res.ok) throw new Error(`${res.status} ${url}`);
        this.frames[index] = await createImageBitmap(await res.blob());
        this.loaded++;
        return;
      } catch (err) {
        if (err instanceof TypeError) {
          // fetch is blocked on file:// - fall through to <img>
        } else {
          throw err;
        }
      }
    }
    await new Promise((resolve, reject) => {
      const img = new Image();
      img.decoding = 'async';
      img.onload = () => { this.frames[index] = img; this.loaded++; resolve(); };
      img.onerror = () => reject(new Error(`failed to load ${url}`));
      img.src = url;
    });
  }

  /*
   * Resolves once `readyAt` frames are in, then keeps loading in the background.
   * onProgress fires on every completed frame.
   */
  load({ readyAt = 30, onProgress = () => {} } = {}) {
    const order = this.loadOrder();
    let cursor = 0;
    let ready;
    const readyPromise = new Promise((resolve) => { ready = resolve; });

    const pump = async () => {
      while (cursor < order.length) {
        const index = order[cursor++];
        try {
          await this.loadOne(index);
        } catch {
          /* A dropped frame degrades to its neighbour; not worth failing over. */
        }
        onProgress(this.loaded, this.count);
        if (this.loaded >= Math.min(readyAt, this.count)) ready();
      }
    };

    this.done = Promise.all(
      Array.from({ length: Math.min(CONCURRENCY, order.length) }, pump),
    ).then(() => ready());

    return readyPromise;
  }

  /* Nearest loaded frame, searching outward from the requested index. */
  get(index) {
    const i = Math.max(0, Math.min(this.count - 1, Math.round(index)));
    if (this.frames[i]) return this.frames[i];
    for (let d = 1; d < this.count; d++) {
      if (this.frames[i - d]) return this.frames[i - d];
      if (this.frames[i + d]) return this.frames[i + d];
    }
    return null;
  }
}
