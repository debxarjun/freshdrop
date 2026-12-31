import type { Request, Response } from 'express';
import app from '../server/src/server';

export default function handler(request: Request, response: Response) {
  const url = new URL(request.url || '/', 'http://freshdrop.local');
  const apiPath = url.searchParams.get('__api_path');
  if (!apiPath) return response.status(404).json({ error: 'Route not found.' });

  url.searchParams.delete('__api_path');
  request.url = `/api/${apiPath}${url.search}`;
  return app(request, response);
}
