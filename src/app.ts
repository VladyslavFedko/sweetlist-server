import path from 'node:path';
import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import morgan from 'morgan';
import './models'; // registers models and associations
import { env } from './config/env';
import { stripeWebhookHandler } from './controllers/payment.controller';
import { errorHandler, notFoundHandler } from './middleware/errorHandler';
import routes from './routes';

export const app = express();

app.disable('x-powered-by');
app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } })); // uploads are shown by the SPA on another origin
app.use(cors({ origin: env.CORS_ORIGIN.split(',').map((o) => o.trim()), credentials: true }));

// Stripe signs the exact bytes of the request, so the webhook needs the raw body and must be registered
// BEFORE express.json() parses (and thereby changes) it. Webhooks are server-to-server: no CORS, no auth header.
app.post('/api/webhooks/stripe', express.raw({ type: 'application/json' }), stripeWebhookHandler);

app.use(express.json({ limit: '1mb' }));
if (env.NODE_ENV !== 'test') app.use(morgan(env.NODE_ENV === 'production' ? 'combined' : 'dev'));

app.use('/uploads', express.static(path.resolve(env.UPLOAD_DIR), { maxAge: '7d' }));
app.get('/health', (_req, res) => res.json({ status: 'ok' }));
app.use('/api', routes);

app.use(notFoundHandler);
app.use(errorHandler);
