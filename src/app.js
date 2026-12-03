import express from 'express';
import { z } from 'zod';
import { getGitHubIssueComments } from './github/issue-comments.js';
import { getGitHubIssueDetails } from './github/issue-details.js';
import { searchGitHubIssues } from './github/issue-search.js';
import { getGitHubIssueTimeline } from './github/issue-timeline.js';

const issueDetailsParamsSchema = z.object({
  owner: z
    .string()
    .min(1)
    .max(39)
    .regex(/^[A-Za-z0-9](?:[A-Za-z0-9-]{0,37}[A-Za-z0-9])?$/),
  repo: z.string().min(1).max(100).regex(/^[A-Za-z0-9._-]+$/),
  number: z.coerce.number().int().min(1).max(Number.MAX_SAFE_INTEGER),
});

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

const issueCommentsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).max(1000).default(1),
  perPage: z.coerce.number().int().min(1).max(100).default(100),
});

export function createApp({
  searchIssues = searchGitHubIssues,
  getIssueDetails = getGitHubIssueDetails,
  getIssueComments = getGitHubIssueComments,
  getIssueTimeline = getGitHubIssueTimeline,
} = {}) {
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

  app.get(
    '/api/issues/:owner/:repo/:number',
    async (request, response, next) => {
      const parsedParams = issueDetailsParamsSchema.safeParse(request.params);

      if (!parsedParams.success) {
        return response.status(400).json({
          error: {
            code: 'INVALID_ISSUE_PARAMETERS',
            message: 'Provide a valid repository owner, name, and issue number.',
            details: parsedParams.error.issues.map(({ path, message }) => ({
              field: path.join('.'),
              message,
            })),
          },
        });
      }

      try {
        const issue = await getIssueDetails(parsedParams.data);
        return response.json(issue);
      } catch (error) {
        return next(error);
      }
    }
  );

  app.get('/api/issues/:owner/:repo/:number/comments', async (request, response, next) => {
    const parsedParams = issueDetailsParamsSchema.safeParse(request.params);
    if (!parsedParams.success) return response.status(400).json({
      error: {
        code: 'INVALID_ISSUE_PARAMETERS',
        message: 'Provide a valid repository owner, name, and issue number.',
        details: parsedParams.error.issues.map(({ path, message }) => ({ field: path.join('.'), message })),
      },
    });

    const parsedQuery = issueCommentsQuerySchema.safeParse(request.query);
    if (!parsedQuery.success) return response.status(400).json({
      error: {
        code: 'INVALID_COMMENT_PAGINATION',
        message: 'Provide valid page and perPage values.',
        details: parsedQuery.error.issues.map(({ path, message }) => ({ field: path.join('.'), message })),
      },
    });

    try {
      return response.json(await getIssueComments({ ...parsedParams.data, ...parsedQuery.data }));
    } catch (error) { return next(error); }
  });

  app.get('/api/issues/:owner/:repo/:number/timeline', async (request, response, next) => {
    const parsedParams = issueDetailsParamsSchema.safeParse(request.params);
    if (!parsedParams.success) return response.status(400).json({
      error: {
        code: 'INVALID_ISSUE_PARAMETERS',
        message: 'Provide a valid repository owner, name, and issue number.',
        details: parsedParams.error.issues.map(({ path, message }) => ({ field: path.join('.'), message })),
      },
    });
    const parsedQuery = issueCommentsQuerySchema.safeParse(request.query);
    if (!parsedQuery.success) return response.status(400).json({
      error: {
        code: 'INVALID_TIMELINE_PAGINATION',
        message: 'Provide valid page and perPage values.',
        details: parsedQuery.error.issues.map(({ path, message }) => ({ field: path.join('.'), message })),
      },
    });
    try {
      return response.json(await getIssueTimeline({ ...parsedParams.data, ...parsedQuery.data }));
    } catch (error) { return next(error); }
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

    if (error.status === 404) {
      return response.status(404).json({
        error: {
          code: 'ISSUE_NOT_FOUND',
          message: 'Issue not found.',
        },
      });
    }

    console.error('GitHub API request failed:', error);
    return response.status(502).json({
      error: {
        code: 'GITHUB_API_ERROR',
        message: 'The GitHub API request is currently unavailable.',
      },
    });
  });

  return app;
}
