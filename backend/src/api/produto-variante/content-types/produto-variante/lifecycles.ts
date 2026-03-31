/**
 * Lifecycle hooks para produto-variante
 * Gera automaticamente o slug a partir do nome do produto + cor + tamanho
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

function extractProductId(produto: any): number | null {
  if (!produto) return null;

  const id =
    produto?.id ??
    produto?.connect?.[0]?.id ??
    produto?.set?.[0]?.id ??
    produto;

  const parsed = Number(id);
  return isNaN(parsed) ? null : parsed;
}

async function checkDuplicateVariant(
  produtoId: number,
  cor: string | null,
  tamanho: string | null,
  excludeId?: number,
): Promise<boolean> {
  const where: any = {
    produto: { id: produtoId },
  };

  if (cor) where.cor = cor;
  if (tamanho) where.tamanho = tamanho;

  if (excludeId) {
    where.id = { $ne: excludeId };
  }

  const existing = await strapi.db
    .query('api::produto-variante.produto-variante')
    .findOne({
      where,
      select: ['id'],
    });

  return !!existing;
}

async function generateSlug(event: any, isUpdate = false) {
  const { data, where } = event.params;

  let produtoId = extractProductId(data.produto);
  let cor = data.cor;
  let tamanho = data.tamanho;
  let currentId: number | undefined;

  // No update, busca dados atuais para mesclar
  if (isUpdate) {
    // Tenta pegar o ID de diferentes formas
    const whereId = where?.id ?? where?.documentId;

    if (whereId) {
      const whereClause = where?.id
        ? { id: where.id }
        : { documentId: where.documentId };

      const current = await strapi.db
        .query('api::produto-variante.produto-variante')
        .findOne({
          where: whereClause,
          select: ['id', 'cor', 'tamanho'],
          populate: ['produto'],
        });

      if (current) {
        currentId = current.id;
        if (!produtoId && current.produto) {
          produtoId = current.produto.id;
        }
        if (cor === undefined) cor = current.cor;
        if (tamanho === undefined) tamanho = current.tamanho;
      }
    }
  }

  if (!produtoId) return;

  const produto = await strapi.db.query('api::produto.produto').findOne({
    where: { id: produtoId },
    select: ['name'],
  });

  if (!produto?.name) return;

  const isDuplicate = await checkDuplicateVariant(
    produtoId,
    cor,
    tamanho,
    currentId,
  );

  if (isDuplicate) {
    const varianteParts = [produto.name];
    if (cor) varianteParts.push(cor);
    if (tamanho) varianteParts.push(tamanho);

    throw new ApplicationError(
      `Já existe uma variante "${varianteParts.join(' - ')}". Escolha uma combinação diferente de cor/tamanho.`,
    );
  }

  const parts: string[] = [produto.name];
  if (cor) parts.push(cor);
  if (tamanho) parts.push(tamanho);

  data.slug = slugify(parts.join(' '));
}

export default {
  async beforeCreate(event: any) {
    await generateSlug(event, false);
  },

  async beforeUpdate(event: any) {
    await generateSlug(event, true);
  },
};
