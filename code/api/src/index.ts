import { Hono } from 'hono';

import { health } from './health';

const app = new Hono<{ Bindings: Env }>();

// Each domain owns its routes under /api
app.route('/api/health', health);

export default app;
