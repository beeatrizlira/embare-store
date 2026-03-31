import { getCategories } from '@/services/Strapi/Categories';
import { normalizeCategories } from '@/utils/normalizers/category';
import { toCategorySlug } from '@/utils/categorySlug';
import { NextResponse } from 'next/server';

export async function GET() {
  try {
    const response = await getCategories();
    const categories = normalizeCategories(response.data).map((category) => ({
      id: category.id,
      name: category.name,
      href: `/categorias/${toCategorySlug(category.slug || category.name)}`,
      subcategories: category.subcategories.map((subcategory) => ({
        id: subcategory.id,
        name: subcategory.name,
        href: `/busca?cat=${category.id}&sub=${subcategory.id}`,
      })),
    }));

    return NextResponse.json({ data: categories });
  } catch {
    return NextResponse.json({ data: [] });
  }
}
