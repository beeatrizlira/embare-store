import { errors } from '@strapi/utils';

const { ApplicationError } = errors;

function slugify(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .trim();
}

async function getUniqueSlug(base: string, excludeId?: number): Promise<string> {
  let slug = base;
  let count = 2;

  while (true) {
    const where: any = { slug };
    if (excludeId) where.id = { $ne: excludeId };

    const exists = await strapi.db
      .query('api::categoria.categoria')
      .findOne({ where, select: ['id'] });

    if (!exists) return slug;
    slug = `${base}-${count++}`;
  }
}

async function setSlug(event: any, isUpdate = false) {
  const { data, where } = event.params;

  let currentId: number | undefined;
  let currentName: string | undefined;

  if (isUpdate) {
    const whereClause = where?.id
      ? { id: where.id }
      : where?.documentId
        ? { documentId: where.documentId }
        : null;

    if (whereClause) {
      const current = await strapi.db.query('api::categoria.categoria').findOne({
        where: whereClause,
        select: ['id', 'name'],
      });

      if (current) {
        currentId = current.id;
        currentName = current.name;
      }
    }
  }

  const finalName = data.name ?? currentName;
  if (!finalName) return;

  const base = slugify(finalName);
  if (!base) throw new ApplicationError('Nao foi possivel gerar slug para categoria.');

  data.slug = await getUniqueSlug(base, currentId);
}

export default {
  async beforeCreate(event: any) {
    await setSlug(event, false);
  },

  async beforeUpdate(event: any) {
    await setSlug(event, true);
  },
};
