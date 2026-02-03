/**
 * Framework-Agnostic Controller Interfaces
 *
 * These interfaces define contracts for building controllers that work with any framework.
 * Implement these in your chosen framework (Express, Fastify, Next.js, etc.)
 *
 * @see examples/api/baseController.ts for Express implementation
 * @see examples/fastify for Fastify implementation
 * @see examples/nextjs for Next.js implementation
 */

import type { PaginationResult } from '../types.js';

/**
 * Framework-agnostic request context
 *
 * Extract this from your framework's request object:
 * - Express: { query: req.query, body: req.body, params: req.params, user: req.user }
 * - Fastify: { query: request.query, body: request.body, params: request.params, user: request.user }
 * - Next.js: { query: searchParams, body: await request.json(), params: params, user: await getUser() }
 *
 * @example
 * ```typescript
 * // Express
 * const context: IRequestContext = {
 *   query: req.query,
 *   body: req.body,
 *   params: req.params,
 *   user: req.user,
 *   context: { organizationId: req.headers['x-org-id'] }
 * };
 *
 * // Fastify
 * const context: IRequestContext = {
 *   query: request.query,
 *   body: request.body,
 *   params: request.params,
 *   user: request.user,
 * };
 *
 * // Next.js App Router
 * const context: IRequestContext = {
 *   query: Object.fromEntries(request.nextUrl.searchParams),
 *   body: await request.json(),
 *   params: params,
 *   user: await auth(),
 * };
 * ```
 */
export interface IRequestContext {
  /** Query parameters (from URL query string) */
  query: Record<string, unknown>;

  /** Request body (parsed JSON) */
  body: Record<string, unknown>;

  /** Route parameters (dynamic segments in URL) */
  params: Record<string, string>;

  /**
   * Authenticated user (from your auth middleware)
   * Shape depends on your auth system
   */
  user?: {
    id: string;
    role?: string;
    [key: string]: unknown;
  };

  /**
   * Custom context (tenant ID, organization, locale, etc.)
   * Use this for multi-tenant apps, feature flags, etc.
   */
  context?: Record<string, unknown>;
}

/**
 * Framework-agnostic controller response
 *
 * Your controller methods should return this shape.
 * Adapt it to your framework's response format in the handler layer.
 *
 * @example
 * ```typescript
 * // In controller method
 * async list(context: IRequestContext): Promise<IControllerResponse> {
 *   const result = await this.repository.getAll(context.query);
 *   return {
 *     success: true,
 *     data: result,
 *     status: 200,
 *   };
 * }
 *
 * // In Express handler
 * const response = await controller.list(context);
 * res.status(response.status).json(response);
 *
 * // In Fastify handler
 * const response = await controller.list(context);
 * return reply.code(response.status).send(response);
 *
 * // In Next.js handler
 * const response = await controller.list(context);
 * return NextResponse.json(response.data, { status: response.status });
 * ```
 */
export interface IControllerResponse<T = unknown> {
  /** Whether the operation succeeded */
  success: boolean;

  /** Response data (undefined on error) */
  data?: T;

  /** Error message (only if success = false) */
  error?: string;

  /** Additional error details (validation errors, stack trace, etc.) */
  details?: unknown;

  /** HTTP status code */
  status: number;

  /** Optional metadata (pagination info, warnings, etc.) */
  meta?: Record<string, unknown>;
}

/**
 * Framework-agnostic CRUD controller interface
 *
 * Implement this interface in your controller classes.
 * Each method receives a framework-agnostic context and returns a framework-agnostic response.
 *
 * @template TDoc - The Mongoose document type
 *
 * @example
 * ```typescript
 * import { IController, IRequestContext, IControllerResponse } from '@mongokit/core';
 *
 * class UserController implements IController<IUser> {
 *   async list(context: IRequestContext): Promise<IControllerResponse> {
 *     // Implementation
 *   }
 *
 *   async get(context: IRequestContext): Promise<IControllerResponse> {
 *     // Implementation
 *   }
 *
 *   // ... other methods
 * }
 * ```
 */
export interface IController<TDoc> {
  /**
   * List resources with filtering, pagination, sorting, lookups
   *
   * @param context - Framework-agnostic request context
   * @returns Promise resolving to controller response with paginated data
   *
   * @example
   * ```typescript
   * // URL: GET /users?status=active&sort=-createdAt&limit=20
   * const response = await controller.list({
   *   query: { status: 'active', sort: '-createdAt', limit: '20' },
   *   body: {},
   *   params: {},
   * });
   *
   * // Response:
   * {
   *   success: true,
   *   data: {
   *     method: 'offset',
   *     docs: [...],
   *     total: 100,
   *     page: 1,
   *     pages: 5
   *   },
   *   status: 200
   * }
   * ```
   */
  list(context: IRequestContext): Promise<IControllerResponse<PaginationResult<TDoc>>>;

  /**
   * Get single resource by ID
   *
   * @param context - Framework-agnostic request context (id in params)
   * @returns Promise resolving to controller response with single document
   *
   * @example
   * ```typescript
   * // URL: GET /users/507f1f77bcf86cd799439011
   * const response = await controller.get({
   *   query: {},
   *   body: {},
   *   params: { id: '507f1f77bcf86cd799439011' },
   * });
   *
   * // Success response:
   * {
   *   success: true,
   *   data: { _id: '...', name: 'John', ... },
   *   status: 200
   * }
   *
   * // Not found response:
   * {
   *   success: false,
   *   error: 'Resource not found',
   *   status: 404
   * }
   * ```
   */
  get(context: IRequestContext): Promise<IControllerResponse<TDoc>>;

  /**
   * Create new resource
   *
   * @param context - Framework-agnostic request context (data in body)
   * @returns Promise resolving to controller response with created document
   *
   * @example
   * ```typescript
   * // URL: POST /users
   * // Body: { name: 'John', email: 'john@example.com' }
   * const response = await controller.create({
   *   query: {},
   *   body: { name: 'John', email: 'john@example.com' },
   *   params: {},
   * });
   *
   * // Response:
   * {
   *   success: true,
   *   data: { _id: '...', name: 'John', email: '...', createdAt: '...' },
   *   status: 201
   * }
   * ```
   */
  create(context: IRequestContext): Promise<IControllerResponse<TDoc>>;

  /**
   * Update existing resource
   *
   * @param context - Framework-agnostic request context (id in params, updates in body)
   * @returns Promise resolving to controller response with updated document
   *
   * @example
   * ```typescript
   * // URL: PATCH /users/507f1f77bcf86cd799439011
   * // Body: { name: 'Jane' }
   * const response = await controller.update({
   *   query: {},
   *   body: { name: 'Jane' },
   *   params: { id: '507f1f77bcf86cd799439011' },
   * });
   *
   * // Response:
   * {
   *   success: true,
   *   data: { _id: '...', name: 'Jane', ... },
   *   status: 200
   * }
   * ```
   */
  update(context: IRequestContext): Promise<IControllerResponse<TDoc>>;

  /**
   * Delete resource
   *
   * @param context - Framework-agnostic request context (id in params)
   * @returns Promise resolving to controller response with deletion result
   *
   * @example
   * ```typescript
   * // URL: DELETE /users/507f1f77bcf86cd799439011
   * const response = await controller.delete({
   *   query: {},
   *   body: {},
   *   params: { id: '507f1f77bcf86cd799439011' },
   * });
   *
   * // Response:
   * {
   *   success: true,
   *   data: { message: 'Resource deleted successfully' },
   *   status: 200
   * }
   * ```
   */
  delete(context: IRequestContext): Promise<IControllerResponse<{ message: string }>>;
}

/**
 * Optional: Response formatter utilities
 *
 * Helper functions to create standardized controller responses.
 * Use these to maintain consistent response shapes across your API.
 *
 * @example
 * ```typescript
 * class BaseController {
 *   protected success<T>(data: T, status = 200): IControllerResponse<T> {
 *     return { success: true, data, status };
 *   }
 *
 *   protected error(message: string, status = 500, details?: unknown): IControllerResponse {
 *     return { success: false, error: message, status, details };
 *   }
 *
 *   protected paginated<T>(result: PaginationResult<T>): IControllerResponse<PaginationResult<T>> {
 *     return { success: true, data: result, status: 200 };
 *   }
 * }
 * ```
 */
export interface IResponseFormatter {
  /**
   * Format successful response
   * @param data - Response data
   * @param status - HTTP status code (default: 200)
   */
  success<T>(data: T, status?: number): IControllerResponse<T>;

  /**
   * Format error response
   * @param message - Error message
   * @param status - HTTP status code (default: 500)
   * @param details - Additional error details
   */
  error(message: string, status?: number, details?: unknown): IControllerResponse;

  /**
   * Format paginated response
   * @param result - Pagination result from Repository.getAll()
   */
  paginated<T>(result: PaginationResult<T>): IControllerResponse<PaginationResult<T>>;
}
