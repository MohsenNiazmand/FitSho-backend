import Joi from 'joi';
import { AppMetadataService } from '../../../../application/AppMetadataService.js';
import { ValidationError } from '../../../../domain/errors/AppError.js';

const metadataService = new AppMetadataService();

const createSchema = Joi.object({
  type: Joi.string().trim().required().messages({
    'any.required': 'نوع متادیتا (type) الزامی است',
    'string.empty': 'نوع متادیتا نمی‌تواند خالی باشد',
  }),
  key: Joi.string().trim().required().messages({
    'any.required': 'کلید متادیتا (key) الزامی است',
    'string.empty': 'کلید متادیتا نمی‌تواند خالی باشد',
  }),
  labelFa: Joi.string().trim().required().messages({
    'any.required': 'برچسب فارسی (labelFa) الزامی است',
    'string.empty': 'برچسب فارسی نمی‌تواند خالی باشد',
  }),
  labelEn: Joi.string().trim().required().messages({
    'any.required': 'برچسب انگلیسی (labelEn) الزامی است',
    'string.empty': 'برچسب انگلیسی نمی‌تواند خالی باشد',
  }),
  icon: Joi.string().trim().allow(null, '').optional(),
  order: Joi.number().integer().optional(),
  isActive: Joi.boolean().optional(),
  metadata: Joi.object().optional(),
});

const updateSchema = Joi.object({
  type: Joi.string().trim().optional(),
  key: Joi.string().trim().optional(),
  labelFa: Joi.string().trim().optional(),
  labelEn: Joi.string().trim().optional(),
  icon: Joi.string().trim().allow(null, '').optional(),
  order: Joi.number().integer().optional(),
  isActive: Joi.boolean().optional(),
  metadata: Joi.object().optional(),
}).min(1).messages({
  'object.min': 'حداقل یک فیلد برای بروزرسانی الزامی است',
});

const reorderSchema = Joi.object({
  type: Joi.string().trim().required().messages({
    'any.required': 'نوع متادیتا (type) الزامی است',
  }),
  orderedIds: Joi.array().items(Joi.string().required()).min(1).required().messages({
    'any.required': 'آرایه شناسه ها (orderedIds) الزامی است',
    'array.min': 'حداقل یک شناسه برای مرتب‌سازی باید ارسال شود',
  }),
});

export async function listMetadata(req, res, next) {
  try {
    const { type, isActive, search, page, limit } = req.query;
    const result = await metadataService.listAdmin({
      type,
      isActive,
      search,
      page,
      limit,
    });
    res.status(200).json({
      success: true,
      ...result,
    });
  } catch (error) {
    next(error);
  }
}

export async function getMetadataById(req, res, next) {
  try {
    const { id } = req.params;
    const item = await metadataService.getItemById(id);
    res.status(200).json({
      success: true,
      item,
    });
  } catch (error) {
    next(error);
  }
}

export async function createMetadata(req, res, next) {
  try {
    const { error, value } = createSchema.validate(req.body);
    if (error) {
      throw new ValidationError(error.details[0].message);
    }
    const item = await metadataService.create(value);
    res.status(201).json({
      success: true,
      item,
    });
  } catch (error) {
    next(error);
  }
}

export async function updateMetadata(req, res, next) {
  try {
    const { id } = req.params;
    const { error, value } = updateSchema.validate(req.body);
    if (error) {
      throw new ValidationError(error.details[0].message);
    }
    const item = await metadataService.update(id, value);
    res.status(200).json({
      success: true,
      item,
    });
  } catch (error) {
    next(error);
  }
}

export async function deleteMetadata(req, res, next) {
  try {
    const { id } = req.params;
    const item = await metadataService.delete(id);
    res.status(200).json({
      success: true,
      message: 'آیتم متادیتا با موفقیت حذف شد',
      item,
    });
  } catch (error) {
    next(error);
  }
}

export async function reorderMetadata(req, res, next) {
  try {
    const { error, value } = reorderSchema.validate(req.body);
    if (error) {
      throw new ValidationError(error.details[0].message);
    }
    await metadataService.reorder(value.type, value.orderedIds);
    res.status(200).json({
      success: true,
      message: 'ترتیب آیتم‌ها با موفقیت بروزرسانی شد',
    });
  } catch (error) {
    next(error);
  }
}
