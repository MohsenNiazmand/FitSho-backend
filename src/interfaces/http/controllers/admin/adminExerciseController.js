import { AdminExerciseService } from '../../../../application/admin/AdminExerciseService.js';

const adminExerciseService = new AdminExerciseService();

export async function listExercises(req, res, next) {
  try {
    const { page, limit, search, category, primaryMuscle, isActive, discipline, equipment, location } = req.query;
    const result = await adminExerciseService.listExercises({
      page,
      limit,
      search,
      category,
      primaryMuscle,
      isActive,
      discipline,
      equipment,
      location,
    });
    res.status(200).json(result);
  } catch (error) {
    next(error);
  }
}

export async function getExerciseById(req, res, next) {
  try {
    const { id } = req.params;
    const result = await adminExerciseService.getExerciseById(id);
    res.status(200).json(result);
  } catch (error) {
    next(error);
  }
}

export async function createExercise(req, res, next) {
  try {
    const result = await adminExerciseService.createExercise(req.body);
    res.status(201).json(result);
  } catch (error) {
    next(error);
  }
}

export async function updateExercise(req, res, next) {
  try {
    const { id } = req.params;
    const result = await adminExerciseService.updateExercise(id, req.body);
    res.status(200).json(result);
  } catch (error) {
    next(error);
  }
}
