import { useCallback, useLayoutEffect, useRef } from "react";

export function useFeedAnchor(attribute: string) {
  const anchor = useRef<{key: string; top: number} | null>(null);
  const captureAnchor = useCallback(() => {
    if (window.scrollY <= 0) return;
    for (const element of document.querySelectorAll<HTMLElement>(`[${attribute}]`)) {
      const rect = element.getBoundingClientRect();
      const key = element.getAttribute(attribute);
      if (rect.bottom > 72 && rect.top < window.innerHeight && key) {
        anchor.current = {key, top: rect.top};
        return;
      }
    }
  }, [attribute]);

  useLayoutEffect(() => {
    const saved = anchor.current;
    anchor.current = null;
    if (!saved) return;
    const element = Array.from(document.querySelectorAll<HTMLElement>(`[${attribute}]`))
      .find(node => node.getAttribute(attribute) === saved.key);
    if (element) window.scrollBy(0, element.getBoundingClientRect().top - saved.top);
  });

  return captureAnchor;
}
