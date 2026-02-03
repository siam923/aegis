import { Repository, QueryParser } from '@classytic/mongokit';
import { catchAsync } from '#utils/catchAsync.js';

/**
 * BaseController - Minimal controller wrapper for mongokit
 *
 * Repository handles: CRUD, pagination, filters, sort, populate, select, lean, caching
 * QueryParser handles: URL params → MongoDB query with security (operator blocking, ReDoS protection)
 *
 * This controller just: wraps with catchAsync, parses query, passes to repository
 */
export class BaseController {
  constructor(model, queryParserOptions = {}) {
    this.repository = new Repository(model);
    this.queryParser = new QueryParser({
      maxLimit: queryParserOptions.maxLimit ?? 100,
      ...queryParserOptions,
    });

    // Wrap with catchAsync for error handling
    this.list = catchAsync(this.list.bind(this));
    this.get = catchAsync(this.get.bind(this));
    this.create = catchAsync(this.create.bind(this));
    this.update = catchAsync(this.update.bind(this));
    this.delete = catchAsync(this.delete.bind(this));
  }

  /** GET /api/resources?page=1&limit=20&sort=-createdAt&status=active&populate=job */
  async list(req, res) {
    const parsed = this.queryParser.parse(req.query);
    const result = await this.repository.getAll(parsed, {
      select: parsed.select,
      populate: parsed.populate,
      lean: true,
    });
    res.json({ success: true, ...result });
  }

  /** GET /api/resources/:id?populate=field&select=field1,field2 */
  async get(req, res) {
    const parsed = this.queryParser.parse(req.query);
    const doc = await this.repository.getById(req.params.id, {
      select: parsed.select,
      populate: parsed.populate,
      lean: true,
    });
    res.json({ success: true, data: doc });
  }

  /** POST /api/resources */
  async create(req, res) {
    const doc = await this.repository.create(req.body);
    res.status(201).json({ success: true, data: doc });
  }

  /** PATCH /api/resources/:id */
  async update(req, res) {
    const doc = await this.repository.update(req.params.id, req.body);
    res.json({ success: true, data: doc });
  }

  /** DELETE /api/resources/:id */
  async delete(req, res) {
    const result = await this.repository.delete(req.params.id);
    res.json({ success: true, data: { message: result.message } });
  }
}

export default BaseController;
