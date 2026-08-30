import { getAppVersionConfig } from '../../../infrastructure/appVersion/appVersionConfig.js';

export async function getAppConfig(req, res, next) {
  try {
    res.status(200).json({ success: true, data: getAppVersionConfig() });
  } catch (error) {
    next(error);
  }
}
