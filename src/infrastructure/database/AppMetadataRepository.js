import defaultPrisma from './prisma.js';

export class AppMetadataRepository {
  constructor(prisma = defaultPrisma) {
    this.prisma = prisma;
  }

  async getCurrentVersion(tx = null) {
    const client = tx || this.prisma;
    let versionRecord = await client.appMetadataVersion.findFirst();
    if (!versionRecord) {
      versionRecord = await client.appMetadataVersion.create({
        data: { version: 1 },
      });
    }
    return {
      version: versionRecord.version,
      updatedAt: versionRecord.updatedAt,
    };
  }

  async bumpVersion(tx = null) {
    const client = tx || this.prisma;
    const versionRecord = await client.appMetadataVersion.findFirst();
    if (!versionRecord) {
      const created = await client.appMetadataVersion.create({
        data: { version: 1 },
      });
      return created.version;
    }

    const updated = await client.appMetadataVersion.update({
      where: { id: versionRecord.id },
      data: { version: { increment: 1 } },
    });
    return updated.version;
  }

  async getAllActive() {
    const items = await this.prisma.appMetadataItem.findMany({
      where: { isActive: true },
      orderBy: [{ order: 'asc' }, { key: 'asc' }],
    });

    const grouped = {};
    for (const item of items) {
      if (!grouped[item.type]) {
        grouped[item.type] = [];
      }
      grouped[item.type].push(item);
    }
    return grouped;
  }

  async getByType(type, onlyActive = true) {
    const where = { type };
    if (onlyActive) {
      where.isActive = true;
    }

    return this.prisma.appMetadataItem.findMany({
      where,
      orderBy: [{ order: 'asc' }, { key: 'asc' }],
    });
  }

  async findById(id) {
    return this.prisma.appMetadataItem.findUnique({
      where: { id },
    });
  }

  async findByTypeAndKey(type, key) {
    return this.prisma.appMetadataItem.findUnique({
      where: {
        type_key: { type, key },
      },
    });
  }

  async listAll({ type, isActive, search, page = 1, limit = 50 } = {}) {
    const pageNum = Math.max(1, parseInt(page, 10) || 1);
    const limitNum = Math.max(1, Math.min(200, parseInt(limit, 10) || 50));
    const skip = (pageNum - 1) * limitNum;

    const where = {};
    if (type) {
      where.type = type;
    }
    if (isActive !== undefined && isActive !== '') {
      where.isActive = isActive === true || isActive === 'true';
    }
    if (search && search.trim()) {
      const term = search.trim();
      where.OR = [
        { labelFa: { contains: term, mode: 'insensitive' } },
        { labelEn: { contains: term, mode: 'insensitive' } },
        { key: { contains: term, mode: 'insensitive' } },
      ];
    }

    const [total, items] = await Promise.all([
      this.prisma.appMetadataItem.count({ where }),
      this.prisma.appMetadataItem.findMany({
        where,
        skip,
        take: limitNum,
        orderBy: [{ type: 'asc' }, { order: 'asc' }, { createdAt: 'desc' }],
      }),
    ]);

    return {
      items,
      pagination: {
        total,
        page: pageNum,
        limit: limitNum,
        totalPages: Math.ceil(total / limitNum) || 1,
      },
    };
  }

  async create(data) {
    return this.prisma.$transaction(async (tx) => {
      const item = await tx.appMetadataItem.create({
        data: {
          type: data.type,
          key: data.key,
          labelFa: data.labelFa,
          labelEn: data.labelEn,
          icon: data.icon ?? null,
          order: data.order ?? 0,
          isActive: data.isActive ?? true,
          metadata: data.metadata ?? {},
        },
      });

      await this.bumpVersion(tx);
      return item;
    });
  }

  async update(id, data) {
    return this.prisma.$transaction(async (tx) => {
      const updateData = {};
      if (data.type !== undefined) updateData.type = data.type;
      if (data.key !== undefined) updateData.key = data.key;
      if (data.labelFa !== undefined) updateData.labelFa = data.labelFa;
      if (data.labelEn !== undefined) updateData.labelEn = data.labelEn;
      if (data.icon !== undefined) updateData.icon = data.icon;
      if (data.order !== undefined) updateData.order = data.order;
      if (data.isActive !== undefined) updateData.isActive = data.isActive;
      if (data.metadata !== undefined) updateData.metadata = data.metadata;

      const item = await tx.appMetadataItem.update({
        where: { id },
        data: updateData,
      });

      await this.bumpVersion(tx);
      return item;
    });
  }

  async delete(id) {
    return this.prisma.$transaction(async (tx) => {
      const item = await tx.appMetadataItem.delete({
        where: { id },
      });

      await this.bumpVersion(tx);
      return item;
    });
  }

  async reorder(type, orderedIds) {
    return this.prisma.$transaction(async (tx) => {
      for (let i = 0; i < orderedIds.length; i++) {
        await tx.appMetadataItem.update({
          where: { id: orderedIds[i] },
          data: { order: i + 1 },
        });
      }

      await this.bumpVersion(tx);
      return true;
    });
  }
}
