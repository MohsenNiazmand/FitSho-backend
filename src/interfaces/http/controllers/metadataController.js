import { AppMetadataService } from '../../../application/AppMetadataService.js';

const metadataService = new AppMetadataService();

export async function getMetadataCatalog(req, res, next) {
  try {
    const { version } = req.query;
    const result = await metadataService.getCatalog(version);

    res.set('Cache-Control', 'public, max-age=3600');

    if (result.upToDate) {
      return res.status(200).json({
        success: true,
        upToDate: true,
        version: result.version,
        updatedAt: result.updatedAt,
      });
    }

    return res.status(200).json({
      success: true,
      version: result.version,
      updatedAt: result.updatedAt,
      catalog: result.catalog,
    });
  } catch (error) {
    next(error);
  }
}

export async function getMetadataVersion(req, res, next) {
  try {
    const versionInfo = await metadataService.getCurrentVersion();
    res.set('Cache-Control', 'public, max-age=60');
    return res.status(200).json({
      success: true,
      version: versionInfo.version,
      updatedAt: versionInfo.updatedAt,
    });
  } catch (error) {
    next(error);
  }
}
