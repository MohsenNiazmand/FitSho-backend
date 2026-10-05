import { AdminUserService } from '../../../../application/admin/AdminUserService.js';

const adminUserService = new AdminUserService();

export async function listUsers(req, res, next) {
  try {
    const { page, limit, search } = req.query;
    const result = await adminUserService.listUsers({ page, limit, search });
    res.status(200).json(result);
  } catch (error) {
    next(error);
  }
}

export async function getUserById(req, res, next) {
  try {
    const { id } = req.params;
    const result = await adminUserService.getUserById(id);
    res.status(200).json(result);
  } catch (error) {
    next(error);
  }
}

export async function resetUserQuotas(req, res, next) {
  try {
    const { id } = req.params;
    const { target } = req.body || {};
    const result = await adminUserService.resetUserQuotas(id, { target });
    res.status(200).json(result);
  } catch (error) {
    next(error);
  }
}

