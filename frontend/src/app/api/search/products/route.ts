import { getProducts } from '@/services/Strapi/Product';
import { NextRequest, NextResponse } from 'next/server';
import { resolveDisplayPrice } from '@/utils/price';

export async function GET(request: NextRequest) {
  try {
    const query = request.nextUrl.searchParams.get('q')?.trim() || '';

    if (query.length < 2) {
      return NextResponse.json({ data: [] });
    }

    const response = await getProducts({
      name: query,
      page: 1,
      pageSize: 6,
    });

    const data = response.data.map((product) => ({
      documentId: product.documentId,
      slug: (product as { slug?: string }).slug,
      name: product.name,
      price: resolveDisplayPrice(product).current,
      imageUrl: product.images?.[0]?.url || null,
    }));

    return NextResponse.json({ data });
  } catch {
    return NextResponse.json(
      { message: 'Erro ao buscar sugestoes.' },
      { status: 500 },
    );
  }
}
