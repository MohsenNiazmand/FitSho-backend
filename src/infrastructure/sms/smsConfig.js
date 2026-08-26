const DEFAULT_SANDBOX_TEMPLATE_ID = 123456;
const DEFAULT_PARAMETER_NAME = 'Code';
const SMS_IR_BASE_URL = 'https://api.sms.ir/v1';

export function getSmsConfig() {
  const nodeEnv = process.env.NODE_ENV ?? 'development';
  const parameterName = process.env.SMS_IR_VERIFY_PARAMETER_NAME ?? DEFAULT_PARAMETER_NAME;

  if (nodeEnv === 'test') {
    return { mode: 'noop' };
  }

  if (nodeEnv === 'production') {
    return {
      mode: 'production',
      apiKey: process.env.SMS_IR_API_KEY,
      templateId: parseTemplateId(process.env.SMS_IR_TEMPLATE_ID),
      parameterName,
      baseUrl: SMS_IR_BASE_URL,
    };
  }

  if (process.env.SMS_IR_SANDBOX_API_KEY) {
    return {
      mode: 'sandbox',
      apiKey: process.env.SMS_IR_SANDBOX_API_KEY,
      templateId: parseTemplateId(
        process.env.SMS_IR_SANDBOX_TEMPLATE_ID ?? String(DEFAULT_SANDBOX_TEMPLATE_ID)
      ),
      parameterName,
      baseUrl: SMS_IR_BASE_URL,
    };
  }

  return { mode: 'noop' };
}

function parseTemplateId(value) {
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : DEFAULT_SANDBOX_TEMPLATE_ID;
}

export function getOtpModeFromSmsConfig(config = getSmsConfig()) {
  return config.mode;
}
