import { useEffect } from "react";

export interface PageMetaOptions {
  title: string;
  description?: string;
  robots?: string;
  canonicalPath?: string;
}

const DEFAULT_TITLE = "ClockTown 鐘樓鎮｜血染鐘樓線上魔典與說書人輔助工具";
const DEFAULT_DESCRIPTION =
  "《血染鐘樓》（Blood on the Clocktower）線上魔典與說書人輔助工具。免費即時開房、自動夜晚順序、匿名加入、支援劇本製作與遊戲覆盤，桌機與手機皆可流暢遊玩。";

function setMetaTag(attr: "name" | "property", key: string, content: string): void {
  let el = document.head.querySelector<HTMLMetaElement>(`meta[${attr}="${key}"]`);
  if (!el) {
    el = document.createElement("meta");
    el.setAttribute(attr, key);
    document.head.appendChild(el);
  }
  el.setAttribute("content", content);
}

function setCanonicalLink(url: string): void {
  let el = document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]');
  if (!el) {
    el = document.createElement("link");
    el.setAttribute("rel", "canonical");
    document.head.appendChild(el);
  }
  el.setAttribute("href", url);
}

/**
 * 動態更新各路由的頁面標題、Meta Description、Robots 與 Open Graph / Canonical 標籤。
 */
export function usePageMeta({
  title,
  description = DEFAULT_DESCRIPTION,
  robots = "index, follow",
  canonicalPath,
}: PageMetaOptions): void {
  useEffect(() => {
    document.title = title;

    setMetaTag("name", "description", description);
    setMetaTag("name", "robots", robots);

    setMetaTag("property", "og:title", title);
    setMetaTag("property", "og:description", description);

    setMetaTag("name", "twitter:title", title);
    setMetaTag("name", "twitter:description", description);

    const origin = window.location.origin;
    const path = canonicalPath ?? window.location.pathname;
    const fullUrl = `${origin}${path}`;
    setMetaTag("property", "og:url", fullUrl);
    setCanonicalLink(fullUrl);

    return () => {
      document.title = DEFAULT_TITLE;
    };
  }, [title, description, robots, canonicalPath]);
}
