/* Direct API calls from existing module frames share the parent tab's pinned tenant. */
(() => {
  try {
    if (window.parent === window || window.parent.location.origin !== location.origin) return;
    const owner = window.parent.CWSCompany;
    if (!owner) return;
    window.fetch = (input, options) => {
      const target = typeof input === "string" || input instanceof URL ? new URL(String(input), location.href).href : input;
      return window.parent.fetch(target, options);
    };
  } catch { /* A frame outside the application cannot adopt its context. */ }
})();
