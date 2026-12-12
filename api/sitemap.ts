import express from 'express';
import {
  createSitemapRouter,
  vercelRewriteUrlMiddleware,
} from '../services/sitemapService.ts';

const app = express();

app.use(vercelRewriteUrlMiddleware);
app.use(createSitemapRouter());

app.use((_req, res) => {
  res.status(404).type('text/plain').send('Sitemap endpoint not found');
});

export default app;
