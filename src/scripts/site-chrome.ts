// Site chrome restored after the VitePress -> Astro migration:
// - Pagefind-powered site search in a header modal (index built after `astro build`)
// - Copy buttons for every documentation code fence
//
// The records explorer search (src/lib/search.ts) is a separate API-backed
// feature and is intentionally untouched.

type PagefindUIInstance = new (options: Record<string, unknown>) => unknown;

declare global {
  interface Window {
    PagefindUI?: PagefindUIInstance;
  }
}

/* -------------------------------------------------------------------------- */
/* Search                                                                     */
/* -------------------------------------------------------------------------- */

function initSiteSearch(): void {
  const modal = document.querySelector<HTMLElement>("[data-search-modal]");
  if (!modal) return;

  const dialog = modal.querySelector<HTMLElement>("[data-search-dialog]");
  const mount = modal.querySelector<HTMLElement>("#pagefind-search");
  const unavailable = modal.querySelector<HTMLElement>("[data-search-unavailable]");
  const openers = document.querySelectorAll<HTMLElement>("[data-search-open]");
  const closers = modal.querySelectorAll<HTMLElement>("[data-search-close]");

  let ready = false;
  let loading: Promise<void> | null = null;
  let lastFocused: HTMLElement | null = null;

  function loadAsset<T extends HTMLElement>(tag: "script" | "link"): Promise<T> {
    return new Promise((resolve, reject) => {
      const element = document.createElement(tag) as T;
      if (tag === "script") {
        (element as HTMLScriptElement).src = "/pagefind/pagefind-ui.js";
      } else {
        (element as HTMLLinkElement).rel = "stylesheet";
        (element as HTMLLinkElement).href = "/pagefind/pagefind-ui.css";
      }
      element.addEventListener("load", () => resolve(element));
      element.addEventListener("error", () => reject(new Error(`Could not load ${tag} asset`)));
      document.head.appendChild(element);
    });
  }

  async function ensurePagefind(): Promise<void> {
    if (ready) return;
    if (loading) return loading;
    loading = (async () => {
      if (!window.PagefindUI) {
        await Promise.all([loadAsset<HTMLLinkElement>("link"), loadAsset<HTMLScriptElement>("script")]);
      }
      if (typeof window.PagefindUI !== "function") {
        throw new Error("Pagefind UI unavailable");
      }
      new window.PagefindUI({
        element: mount ?? "#pagefind-search",
        showSubResults: true,
        showImages: false,
      });
      ready = true;
      if (unavailable) unavailable.hidden = true;
    })();
    return loading;
  }

  function focusSearchInput(): void {
    const input = modal?.querySelector<HTMLInputElement>(".pagefind-ui__search-input");
    input?.focus();
  }

  function openSearch(): void {
    if (!modal.hidden) return;
    lastFocused = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    modal.hidden = false;
    document.body.classList.add("search-open");
    dialog?.querySelector<HTMLElement>("[data-search-close]")?.focus();
    void ensurePagefind()
      .then(focusSearchInput)
      .catch(() => {
        if (unavailable) unavailable.hidden = false;
      });
  }

  function closeSearch(): void {
    if (modal.hidden) return;
    modal.hidden = true;
    document.body.classList.remove("search-open");
    if (lastFocused?.isConnected) lastFocused.focus();
  }

  openers.forEach((opener) => opener.addEventListener("click", openSearch));
  closers.forEach((closer) => closer.addEventListener("click", closeSearch));

  document.addEventListener("keydown", (event) => {
    if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
      event.preventDefault();
      openSearch();
      return;
    }
    if (event.key === "Escape" && !modal.hidden) {
      event.preventDefault();
      closeSearch();
      return;
    }
    // Keep tab focus inside the dialog while it is open.
    if (event.key === "Tab" && !modal.hidden) {
      const focusable = Array.from(
        modal.querySelectorAll<HTMLElement>('a[href], button, input, select, textarea, [tabindex]:not([tabindex="-1"])'),
      ).filter((element) => !element.hasAttribute("disabled") && element.offsetParent !== null);
      if (focusable.length === 0) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }
  });
}

/* -------------------------------------------------------------------------- */
/* Code-block copy buttons                                                    */
/* -------------------------------------------------------------------------- */

function fallbackCopy(text: string): boolean {
  const area = document.createElement("textarea");
  area.value = text;
  area.setAttribute("readonly", "");
  area.style.position = "fixed";
  area.style.opacity = "0";
  document.body.appendChild(area);
  area.select();
  let copied = false;
  try {
    copied = document.execCommand("copy");
  } catch {
    copied = false;
  }
  area.remove();
  return copied;
}

function decorateCodeBlock(pre: HTMLPreElement): void {
  if (pre.dataset.copyReady === "true") return;
  pre.dataset.copyReady = "true";
  if (pre.querySelector("button") || pre.closest("[data-copy-owned]")) return;

  const button = document.createElement("button");
  button.type = "button";
  button.className = "code-copy-button";
  button.dataset.pagefindIgnore = "true";
  button.setAttribute("aria-label", "Copy code to clipboard");
  button.textContent = "Copy";

  const wrapper = document.createElement("div");
  wrapper.className = "code-block";
  if (pre.parentNode) {
    pre.parentNode.insertBefore(wrapper, pre);
    wrapper.appendChild(pre);
    wrapper.appendChild(button);
  } else {
    pre.appendChild(button);
  }

  button.addEventListener("click", async () => {
    const code = pre.querySelector("code")?.innerText ?? pre.innerText;
    let copied = false;
    if (navigator.clipboard?.writeText) {
      try {
        await navigator.clipboard.writeText(code);
        copied = true;
      } catch {
        copied = fallbackCopy(code);
      }
    } else {
      copied = fallbackCopy(code);
    }
    button.textContent = copied ? "Copied!" : "Copy failed";
    button.classList.toggle("is-copied", copied);
    window.setTimeout(() => {
      button.textContent = "Copy";
      button.classList.remove("is-copied");
    }, 1600);
  });
}

function initCodeCopy(): void {
  let scheduled = false;
  const scan = () => {
    scheduled = false;
    document.querySelectorAll<HTMLPreElement>("[data-code-copy] pre").forEach(decorateCodeBlock);
  };
  const schedule = () => {
    if (scheduled) return;
    scheduled = true;
    window.requestAnimationFrame(scan);
  };

  scan();
  // Vue islands hydrate after this script runs; pick up their code fences too.
  new MutationObserver(schedule).observe(document.body, { childList: true, subtree: true });
}

initSiteSearch();
initCodeCopy();

export {};
