const XHS_POST_HOST = /(^|\.)xiaohongshu\.com$/i;
const XHS_COVER_HOST = /^sns-webpic(?:-[a-z0-9-]+)?\.xhscdn\.com$/i;
const COVER_META_NAMES = new Set([
  "og:image",
  "og:image:url",
  "og:image:secure_url",
  "twitter:image",
]);
const MAX_CONCURRENT_COVER_REQUESTS = 3;
const COVER_REQUEST_TIMEOUT_MS = 10_000;

let activeCoverRequests = 0;
const coverRequestQueue: Array<() => void> = [];
const inFlightCoverRequests = new Map<string, Promise<string>>();

const decodeHtmlValue = (rawHtmlValue: string): string => {
  return rawHtmlValue
    .trim()
    .replace(/\\\//g, "/")
    .replace(/&amp;/gi, "&")
    .replace(/&#x2f;/gi, "/");
};

const normalizeCoverUrl = (rawHtmlValue: string): string | null => {
  const decoded = decodeHtmlValue(rawHtmlValue);
  if (!decoded) return null;

  try {
    const url = new URL(decoded.startsWith("//") ? `https:${decoded}` : decoded);
    if (!XHS_COVER_HOST.test(url.hostname)) return null;

    // The direct HTML can expose an http URL; extension pages should always use HTTPS.
    url.protocol = "https:";
    return url.href;
  } catch {
    return null;
  }
};

const getMetaAttributes = (tag: string): Record<string, string> => {
  const attributes: Record<string, string> = {};
  const attributePattern = /([\w:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+))/g;

  for (const match of tag.matchAll(attributePattern)) {
    attributes[match[1].toLowerCase()] = match[2] ?? match[3] ?? match[4] ?? "";
  }

  return attributes;
};

export const extractCoverUrlFromHtml = (html: string): string | null => {
  for (const match of html.matchAll(/<meta\b[^>]*>/gi)) {
    const attributes = getMetaAttributes(match[0]);
    const metaName = (attributes.property || attributes.name || "").toLowerCase();
    if (!COVER_META_NAMES.has(metaName)) continue;

    const coverUrl = normalizeCoverUrl(attributes.content || "");
    if (coverUrl) return coverUrl;
  }

  return null;
};

const enqueueCoverRequest = <T>(operation: () => Promise<T>): Promise<T> => {
  return new Promise((resolve, reject) => {
    coverRequestQueue.push(() => {
      activeCoverRequests++;

      operation()
        .then(resolve, reject)
        .finally(() => {
          activeCoverRequests--;
          runNextCoverRequest();
        });
    });

    runNextCoverRequest();
  });
};

const runNextCoverRequest = () => {
  while (activeCoverRequests < MAX_CONCURRENT_COVER_REQUESTS) {
    const nextRequest = coverRequestQueue.shift();
    if (!nextRequest) return;
    nextRequest();
  }
};

const fetchCoverUrl = async (postUrl: string): Promise<string> => {
  const parsedPostUrl = new URL(postUrl);
  if (!XHS_POST_HOST.test(parsedPostUrl.hostname)) {
    throw new Error("Unsupported post URL host");
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), COVER_REQUEST_TIMEOUT_MS);

  try {
    const response = await fetch(parsedPostUrl.href, {
      method: "GET",
      credentials: "omit",
      redirect: "follow",
      cache: "no-store",
      headers: {
        Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
      },
      signal: controller.signal,
    });

    if (!response.ok) {
      throw new Error(`Post request failed with ${response.status}`);
    }

    const coverUrl = extractCoverUrlFromHtml(await response.text());
    if (!coverUrl) {
      throw new Error("Post response did not contain a supported cover URL");
    }

    return coverUrl;
  } finally {
    clearTimeout(timeoutId);
  }
};

export const getFreshCoverUrl = (postUrl: string): Promise<string> => {
  const existingRequest = inFlightCoverRequests.get(postUrl);
  if (existingRequest) return existingRequest;

  const request = enqueueCoverRequest(() => fetchCoverUrl(postUrl));
  inFlightCoverRequests.set(postUrl, request);
  void request.then(
    () => inFlightCoverRequests.delete(postUrl),
    () => inFlightCoverRequests.delete(postUrl)
  );

  return request;
};
