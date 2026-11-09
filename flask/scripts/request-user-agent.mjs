const nativeFetch = globalThis.fetch;
globalThis.fetch = (input, init) => {
  const headers = new Headers(
    init?.headers || (input instanceof Request ? input.headers : undefined),
  );
  headers.set("User-Agent", "OpenAI File Downloader, XaiImageApiFetch/1.0");
  return nativeFetch(input, { ...init, headers });
};
