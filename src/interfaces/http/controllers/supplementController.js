import { SupplementRepository } from '../../../infrastructure/database/SupplementRepository.js';
import { SupplementService } from '../../../application/supplement/SupplementService.js';

const supplementService = new SupplementService(new SupplementRepository());

export async function listSupplements(req, res, next) {
  try {
    const result = await supplementService.listSupplements(req.user.id);
    res.status(200).json({ success: true, data: result });
  } catch (error) {
    next(error);
  }
}

export async function addSupplement(req, res, next) {
  try {
    const result = await supplementService.addSupplement(req.user.id, req.body);
    res.status(201).json({ success: true, data: result });
  } catch (error) {
    next(error);
  }
}

export async function updateSupplement(req, res, next) {
  try {
    const result = await supplementService.updateSupplement(req.user.id, req.params.id, req.body);
    res.status(200).json({ success: true, data: result });
  } catch (error) {
    next(error);
  }
}

export async function removeSupplement(req, res, next) {
  try {
    const result = await supplementService.removeSupplement(req.user.id, req.params.id);
    res.status(200).json({ success: true, data: result });
  } catch (error) {
    next(error);
  }
}
