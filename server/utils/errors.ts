export class UnauthorizedError extends Error {
  statusCode = 401;
  code: string;

  constructor(message = 'UNAUTHORIZED', code = 'UNAUTHORIZED') {
    super(message);
    this.name = 'UnauthorizedError';
    this.code = code;
  }
}

export class ForbiddenError extends Error {
  statusCode = 403;
  code: string;

  constructor(message = 'FORBIDDEN', code = 'FORBIDDEN') {
    super(message);
    this.name = 'ForbiddenError';
    this.code = code;
  }
}
