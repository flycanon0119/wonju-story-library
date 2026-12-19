import {handleReportMail} from './report-mail.mjs';
import { handleVideoRequest, isVideoRoute } from './video.mjs';

const aliases = new Map([
  ['/', '/index.html'], ['/index', '/index.html'],
  ['/mobile', '/mobile.html'], ['/desktop', '/desktop.html']
]);

export function createWorker(assets, firebase) {
  return {
    async fetch(request, env = {}) {
      const url = new URL(request.url);
      if (['/api/reports/notify','/api/reports/mail-status'].includes(url.pathname)) return handleReportMail(request, { ...firebase, ...env });
      if (isVideoRoute(url.pathname)) return handleVideoRequest(request, { ...firebase, ...env });
      if (request.method !== 'GET' && request.method !== 'HEAD') return new Response(null, { status: 405 });
      const asset = assets.get(aliases.get(url.pathname) || url.pathname);
      if (!asset) return new Response('Not found', { status: 404 });

      const headers = {
        'Content-Type': asset.type,
        'X-Content-Type-Options': 'nosniff',
        'Permissions-Policy': 'camera=(self), microphone=(self), display-capture=(self), fullscreen=(self)',
        'Cache-Control': 'no-cache'
      };
      const body = request.method === 'HEAD' ? null : typeof asset.body === 'string' ? asset.body : asset.body();
      return new Response(body, { headers });
    }
  };
}
