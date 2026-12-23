/**
 * Which address to load a product photo from. Open Food Facts' photo server can take
 * several seconds per photo; copies in our own storage arrive in a fraction of one.
 * No app imports: reading, copying and saving are passed in (lib/product-photos.ts),
 * so this can be tested.
 */
export type OffPhoto = {
  /** The barcode without leading zeros: every way of writing it is the same product. */
  key: string;
  /** The barcode as Open Food Facts writes it in the photo's folder. */
  code: string;
  /** The 400px version of this photo: what gets copied. */
  source: string;
  lang: string;
  rev: number;
};

const FRONT_PHOTO =
  /^https?:\/\/(?:images|static)\.openfoodfacts\.org\/images\/products\/([0-9/]+)\/front_([a-z]{2,3})\.(\d+)\.(?:100|200|400|full)\.jpg$/i;

/** Null for anything that isn't a product's front photo on Open Food Facts. */
export function parseOffPhoto(url: string | null | undefined): OffPhoto | null {
  const match = FRONT_PHOTO.exec(url?.trim() ?? "");
  if (!match) return null;
  const code = match[1].replace(/\//g, "");
  if (!/^\d{8,14}$/.test(code)) return null;
  const lang = match[2].toLowerCase();
  return {
    key: code.replace(/^0+/, ""),
    code,
    source: `https://images.openfoodfacts.org/images/products/${match[1]}/front_${lang}.${match[3]}.400.jpg`,
    lang,
    rev: Number(match[3]),
  };
}

/** A copy in our storage: where it is, and the photo it was made from. */
export type PhotoCopy = { key: string; url: string; source: string };

/**
 * One copy is kept per product. It is replaced only by a better photo (English over
 * another language, then a newer version), so two pages wanting different photos of
 * the same product never keep replacing each other's.
 */
export function shouldReplace(copy: PhotoCopy, wanted: OffPhoto): boolean {
  if (copy.source === wanted.source) return false;
  const has = parseOffPhoto(copy.source);
  if (!has) return true;
  if (has.lang !== wanted.lang) return wanted.lang === "en";
  return wanted.rev > has.rev;
}

export type PhotoCopyDeps = {
  /** Copies that exist for these products. Null when the server can't be asked. */
  read(photos: OffPhoto[]): Promise<PhotoCopy[] | null>;
  /** Have the server make copies. False when it can't. */
  make(photos: OffPhoto[]): Promise<boolean>;
  /** Remember a copy on the phone. */
  save(copy: PhotoCopy): void;
  now?(): number;
};

/** Cards on one page ask within a few ms of each other: one question for all of them. */
const ASK_AFTER_MS = 15;
const READ_AT_ONCE = 40;
/** Tiny groups: making one takes seconds, and a group is only ready with its slowest. */
const MAKE_AT_ONCE = 2;
const PAUSE_MS = 10 * 60_000;

type Job = { photo: OffPhoto; done: (() => void)[] };

export function createPhotoCopies(deps: PhotoCopyDeps) {
  const now = deps.now ?? Date.now;
  const copies = new Map<string, PhotoCopy>();
  /** Products we've asked about this session. */
  const asked = new Set<string>();
  const making = new Map<string, Promise<void>>();
  /** Copies that failed to load: use the original. */
  const broken = new Set<string>();
  const listeners = new Map<string, Set<() => void>>();
  let queue = new Map<string, Job>();
  let timer: ReturnType<typeof setTimeout> | null = null;
  let readsPausedUntil = 0;
  let makingPausedUntil = 0;

  const tell = (key: string) => listeners.get(key)?.forEach((fn) => fn());

  function keep(copy: PhotoCopy, save: boolean) {
    if (copies.get(copy.key)?.url === copy.url && copies.get(copy.key)?.source === copy.source) return;
    copies.set(copy.key, copy);
    if (save) deps.save(copy);
    tell(copy.key);
  }

  async function readNow(photos: OffPhoto[]): Promise<void> {
    if (now() < readsPausedUntil) return;
    const found = await deps.read(photos).catch(() => null);
    if (!found) readsPausedUntil = now() + PAUSE_MS;
    else for (const copy of found) keep(copy, true);
  }

  function flush() {
    timer = null;
    const jobs = [...queue.values()];
    queue = new Map();
    for (let i = 0; i < jobs.length; i += READ_AT_ONCE) {
      const group = jobs.slice(i, i + READ_AT_ONCE);
      void readNow(group.map((j) => j.photo)).then(() => {
        for (const job of group) {
          asked.add(job.photo.key);
          tell(job.photo.key);
          job.done.forEach((fn) => fn());
        }
      });
    }
  }

  /** The copy to show for this photo, right now. */
  function get(photo: OffPhoto): string | null {
    const copy = copies.get(photo.key);
    return copy && !broken.has(copy.url) && !shouldReplace(copy, photo) ? copy.url : null;
  }

  /** Find out whether there's a copy. */
  function check(photo: OffPhoto): Promise<void> {
    if (asked.has(photo.key) || get(photo)) return Promise.resolve();
    return new Promise((resolve) => {
      const job = queue.get(photo.key);
      if (job) job.done.push(resolve);
      else queue.set(photo.key, { photo, done: [resolve] });
      timer ??= setTimeout(flush, ASK_AFTER_MS);
    });
  }

  let toMake: { photo: OffPhoto; done: () => void }[] = [];
  let makeTimer: ReturnType<typeof setTimeout> | null = null;

  function flushMaking() {
    makeTimer = null;
    const jobs = toMake;
    toMake = [];
    for (let i = 0; i < jobs.length; i += MAKE_AT_ONCE) {
      const group = jobs.slice(i, i + MAKE_AT_ONCE);
      const photos = group.map((j) => j.photo);
      void (async () => {
        if (now() < makingPausedUntil) return;
        if (await deps.make(photos).catch(() => false)) await readNow(photos);
        else makingPausedUntil = now() + PAUSE_MS;
      })().then(() => group.forEach((j) => j.done()));
    }
  }

  /** Get a copy: the one there is, or have one made (once per session). Resolves to null without one. */
  async function ensure(photo: OffPhoto): Promise<string | null> {
    await check(photo);
    const ready = get(photo);
    if (ready) return ready;
    // It exists but doesn't load: a new one wouldn't be any different.
    if (broken.has(copies.get(photo.key)?.url ?? "")) return null;
    let job = making.get(photo.source);
    if (!job) {
      job = new Promise((resolve) => {
        toMake.push({ photo, done: resolve });
        makeTimer ??= setTimeout(flushMaking, ASK_AFTER_MS);
      });
      making.set(photo.source, job);
    }
    await job;
    return get(photo);
  }

  return {
    get,
    check,
    ensure,
    /** True once we know whether there's a copy. */
    isChecked: (photo: OffPhoto) => asked.has(photo.key) || get(photo) !== null,
    /** Copies remembered on the phone from earlier. */
    restore(saved: PhotoCopy[]) {
      for (const copy of saved) if (!copies.has(copy.key)) keep(copy, false);
    },
    markBroken(photo: OffPhoto) {
      const url = copies.get(photo.key)?.url;
      if (!url) return;
      broken.add(url);
      tell(photo.key);
    },
    subscribe(photo: OffPhoto, fn: () => void): () => void {
      const set = listeners.get(photo.key) ?? new Set();
      set.add(fn);
      listeners.set(photo.key, set);
      return () => {
        set.delete(fn);
        if (set.size === 0) listeners.delete(photo.key);
      };
    },
  };
}
