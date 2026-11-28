import express from 'express';
import { z } from 'zod';
import { searchGitHubIssues } from './github/issue-search.js';

const searchQuerySchema = z.object({
  keyword: z
    .string()
    .trim()
    .min(1)
    .max(256)
    .refine((keyword) => !/["\\]/.test(keyword), {
      message: 'Search keyword cannot contain quotes or backslashes.',
    }),
  page: z.coerce.number().int().min(1).max(1000).default(1),
  perPage: z.coerce.number().int().min(1).max(100).default(20),
});

export function createApp({ searchIssues = searchGitHubIssues } = {}) {
  const app = express();

  app.get('/api/issues/search', async (request, response, next) => {
    const parsedQuery = searchQuerySchema.safeParse(request.query);

    if (!parsedQuery.success) {
      return response.status(400).json({
        error: {
          code: 'INVALID_SEARCH_PARAMETERS',
          message: 'Provide a keyword and valid pagination parameters.',
          details: parsedQuery.error.issues.map(({ path, message }) => ({
            field: path.join('.'),
            message,
          })),
        },
      });
    }

    try {
      const results = await searchIssues({
        keyword: parsedQuery.data.keyword,
        page: parsedQuery.data.page,
        perPage: parsedQuery.data.perPage,
      });

      return response.json(results);
    } catch (error) {
      return next(error);
    }
  });

  app.use((error, request, response, next) => {
    if (response.headersSent) {
      return next(error);
    }

    const rateLimitRemaining = error.response?.headers?.['x-ratelimit-remaining'];
    const githubMessage = error.response?.data?.message ?? error.message ?? '';
    const isRateLimited =
      error.status === 429 ||
      (error.status === 403 &&
        (rateLimitRemaining === '0' || /rate limit/i.test(githubMessage)));

    if (isRateLimited) {
      const retryAfter = error.response?.headers?.['retry-after'];
      return response.status(503).json({
        error: {
          code: 'GITHUB_RATE_LIMITED',
          message: 'GitHub API rate limit reached. Try again later.',
          ...(retryAfter ? { retryAfter } : {}),
        },
      });
    }

    console.error('GitHub issue search failed:', error);
    return response.status(502).json({
      error: {
        code: 'GITHUB_API_ERROR',
        message: 'GitHub issue search is currently unavailable.',
      },
    });
  });

  return app;
}
