import { DietProfileRepository } from '../../../infrastructure/database/DietProfileRepository.js';
import {
  GetDietProfileUseCase,
  UpdateDietProfileUseCase,
} from '../../../application/dietProfile/UpdateDietProfileUseCase.js';
import { UpdateMealSlotsUseCase } from '../../../application/dietProfile/UpdateMealSlotsUseCase.js';
import { DietProfileOptionsService } from '../../../application/dietProfile/DietProfileOptionsService.js';

const dietProfileRepository = new DietProfileRepository();
const dietProfileOptionsService = new DietProfileOptionsService();

const updateDietProfileUseCase = new UpdateDietProfileUseCase(
  dietProfileRepository,
  dietProfileOptionsService
);
const getDietProfileUseCase = new GetDietProfileUseCase(dietProfileRepository);
const updateMealSlotsUseCase = new UpdateMealSlotsUseCase(dietProfileRepository);

export async function getDietProfile(req, res, next) {
  try {
    const result = await getDietProfileUseCase.execute(req.user.id);
    res.status(200).json({ success: true, data: result });
  } catch (error) {
    next(error);
  }
}

export async function updateDietProfile(req, res, next) {
  try {
    const result = await updateDietProfileUseCase.execute(req.user.id, req.body, {
      user: req.user,
    });
    res.status(200).json({ success: true, data: result });
  } catch (error) {
    next(error);
  }
}

export async function updateMealSlots(req, res, next) {
  try {
    const result = await updateMealSlotsUseCase.execute(req.user.id, req.body);
    res.status(200).json({ success: true, data: result });
  } catch (error) {
    next(error);
  }
}

export async function getDietProfileOptions(req, res, next) {
  try {
    const options = dietProfileOptionsService.getOptionsForUser(req.user);
    res.status(200).json({ success: true, data: options });
  } catch (error) {
    next(error);
  }
}
