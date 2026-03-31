/**
 * Lifecycle hooks para produto
 * - Gera slug único do produto
 * - Valida se subcategoria pertence à categoria
 * - Atualiza slugs das variantes quando o nome muda
 */

import { errors } from '@strapi/utils';

const { ApplicationError } = errors;

function slugify(text: string): string {
  return text
    .toString()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .trim();
}

function extractId(field: any): number | null {
  if (!field) return null;

  const id =
    field?.id ?? field?.connect?.[0]?.id ?? field?.set?.[0]?.id ?? field;

  const parsed = Number(id);
  return isNaN(parsed) ? null : parsed;
}

// Verifica se o campo não foi alterado (connect/disconnect vazios)
function isFieldUnchanged(field: any): boolean {
  if (!field) return true;
  if (typeof field !== 'object') return false;

  const hasEmptyConnect =
    Array.isArray(field.connect) && field.connect.length === 0;
  const hasEmptyDisconnect =
    Array.isArray(field.disconnect) && field.disconnect.length === 0;

  return hasEmptyConnect && hasEmptyDisconnect;
}

async function getUniqueProductSlug(baseSlug: string, excludeId?: number) {
  let slug = baseSlug;
  let suffix = 2;

  while (true) {
    const where: any = { slug };
    if (excludeId) where.id = { $ne: excludeId };

    const exists = await strapi.db.query('api::produto.produto').findOne({
      where,
      select: ['id'],
    });

    if (!exists) return slug;
    slug = `${baseSlug}-${suffix++}`;
  }
}

async function setProductSlug(event: any, isUpdate = false) {
  const { data, where } = event.params;

  let currentId: number | undefined;
  let currentName: string | undefined;

  if (isUpdate && where) {
    const whereClause = where?.id
      ? { id: where.id }
      : { documentId: where.documentId };

    const current = await strapi.db.query('api::produto.produto').findOne({
      where: whereClause,
      select: ['id', 'name', 'slug'],
    });

    if (current) {
      currentId = current.id;
      currentName = current.name;
    }
  }

  const finalName = data.name ?? currentName;
  if (!finalName) return;

  // Regera quando cria ou quando nome foi enviado no update
  if (!isUpdate || data.name) {
    const baseSlug = slugify(finalName);
    if (!baseSlug) {
      throw new ApplicationError('Não foi possível gerar slug para o produto.');
    }

    data.slug = await getUniqueProductSlug(baseSlug, currentId);
  }
}

async function validateSubcategoria(event: any, isUpdate = false) {
  const { data, where } = event.params;

  let categoriaId = extractId(data.categoria);
  let subcategoriaId = extractId(data.subcategoria);

  if (isUpdate && where) {
    const whereClause = where?.id
      ? { id: where.id }
      : { documentId: where.documentId };

    const current = await strapi.db.query('api::produto.produto').findOne({
      where: whereClause,
      populate: ['categoria', 'subcategoria'],
    });

    if (current) {
      if (isFieldUnchanged(data.categoria) && current.categoria) {
        categoriaId = current.categoria.id;
      }
      if (isFieldUnchanged(data.subcategoria) && current.subcategoria) {
        subcategoriaId = current.subcategoria.id;
      }
    }
  }

  if (!subcategoriaId) return;

  if (!categoriaId) {
    throw new ApplicationError(
      'Selecione uma categoria antes de escolher a subcategoria.',
    );
  }

  const subcategoria = await strapi.db
    .query('api::subcategoria.subcategoria')
    .findOne({
      where: { id: subcategoriaId },
      populate: ['categoria'],
    });

  if (!subcategoria) {
    throw new ApplicationError('Subcategoria não encontrada.');
  }

  if (!subcategoria.categoria || subcategoria.categoria.id !== categoriaId) {
    const categoria = await strapi.db
      .query('api::categoria.categoria')
      .findOne({
        where: { id: categoriaId },
        select: ['name'],
      });

    throw new ApplicationError(
      `A subcategoria "${subcategoria.name}" não pertence à categoria "${categoria?.name || 'selecionada'}". Escolha uma subcategoria válida.`,
    );
  }
}

async function updateVariantSlugs(productId: number, newName: string) {
  const variantes = await strapi.db
    .query('api::produto-variante.produto-variante')
    .findMany({
      where: { produto: { id: productId } },
      select: ['id', 'cor', 'tamanho'],
    });

  for (const variante of variantes) {
    const parts: string[] = [newName];
    if (variante.cor) parts.push(variante.cor);
    if (variante.tamanho) parts.push(variante.tamanho);

    const newSlug = slugify(parts.join(' '));

    await strapi.db.query('api::produto-variante.produto-variante').update({
      where: { id: variante.id },
      data: { slug: newSlug },
    });
  }
}

export default {
  async beforeCreate(event: any) {
    await setProductSlug(event, false);
    await validateSubcategoria(event, false);
  },

  async beforeUpdate(event: any) {
    await setProductSlug(event, true);
    await validateSubcategoria(event, true);
  },

  async afterUpdate(event: any) {
    const { result, params } = event;

    if (params.data?.name && result?.id) {
      await updateVariantSlugs(result.id, params.data.name);
    }
  },
};
