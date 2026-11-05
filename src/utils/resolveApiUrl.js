export const LOCAL_API_URL = '/api';
export const PRODUCTION_API_URL = 'https://backendfluireteste.vercel.app';

const TEMPORARY_BACKEND_HOST = /^backendfluireteste-.+\.vercel\.app$/i;

export function resolveApiUrl(rawApiUrl, { isProduction = false } = {}) {
  const fallback = isProduction ? PRODUCTION_API_URL : LOCAL_API_URL;
  const configuredUrl = rawApiUrl?.trim();

  if (!configuredUrl) {
    return fallback;
  }

  if (configuredUrl.startsWith('/')) {
    return configuredUrl.replace(/\/+$/, '') || '/';
  }

  const urlWithProtocol = /^[a-z][a-z\d+.-]*:\/\//i.test(configuredUrl)
    ? configuredUrl
    : `https://${configuredUrl}`;

  try {
    const parsedUrl = new URL(urlWithProtocol);

    if (TEMPORARY_BACKEND_HOST.test(parsedUrl.hostname)) {
      return PRODUCTION_API_URL;
    }

    return urlWithProtocol.replace(/\/+$/, '');
  } catch {
    return fallback;
  }
}
