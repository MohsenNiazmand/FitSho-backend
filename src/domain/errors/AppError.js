export class AppError extends Error {
  constructor(message, statusCode = 500, code = undefined) {
    super(message);
    this.statusCode = statusCode;
    this.code = code;
    this.name = this.constructor.name;
  }
}

export class ValidationError extends AppError {
  constructor(message) {
    super(message, 400);
  }
}

export class UnauthorizedError extends AppError {
  constructor(message = 'Unauthorized') {
    super(message, 401);
  }
}

export class ForbiddenError extends AppError {
  constructor(message = 'Forbidden') {
    super(message, 403, 'FORBIDDEN');
  }
}

export class InvalidOtpError extends AppError {
  constructor(message = 'Invalid OTP code') {
    super(message, 400, 'INVALID_OTP');
  }
}

export class OtpExpiredError extends AppError {
  constructor(message = 'OTP has expired or was not requested') {
    super(message, 400, 'OTP_EXPIRED');
  }
}

export class NotFoundError extends AppError {
  constructor(message = 'Resource not found') {
    super(message, 404);
  }
}

export class ConflictError extends AppError {
  constructor(message = 'Resource conflict') {
    super(message, 409);
  }
}

export class ExternalServiceError extends AppError {
  constructor(message = 'External service failure') {
    super(message, 502);
  }
}

export class RateLimitExceededError extends AppError {
  constructor(message = 'Rate limit exceeded') {
    super(message, 429, 'RATE_LIMIT_EXCEEDED');
  }
}

export class NonPersianTextError extends AppError {
  constructor(message = 'فقط حروف فارسی مجاز است. عدد فارسی یا انگلیسی مشکلی ندارد.') {
    super(message, 422, 'NON_PERSIAN_TEXT');
  }
}

export class MedicalReferralRequiredError extends AppError {
  constructor(
    message = 'به دلیل وجود درد شدید یا عارضه خاص پزشکی، جهت دریافت برنامه تمرینی لازم است ابتدا با پزشک یا فیزیوتراپیست مشورت نمایید.'
  ) {
    super(message, 422, 'MEDICAL_REFERRAL_REQUIRED');
  }
}

export class NoAlternativeExerciseError extends AppError {
  constructor(message = 'حرکت جایگزین مناسبی برای این تمرین یافت نشد.') {
    super(message, 422, 'NO_ALTERNATIVE_EXERCISE');
  }
}

export class EmptyExercisePoolError extends AppError {
  constructor(message = 'تعداد حرکات مجاز بر اساس محدودیت‌های انتخابی برای تولید برنامه کافی نیست.') {
    super(message, 422, 'EMPTY_EXERCISE_POOL');
  }
}
