import { AdminDashboardService } from '../../../../application/admin/AdminDashboardService.js';

const adminDashboardService = new AdminDashboardService();

export async function getDashboardStats(req, res, next) {
  try {
    const stats = await adminDashboardService.getStats();
    res.status(200).json(stats);
  } catch (error) {
    next(error);
  }
}
