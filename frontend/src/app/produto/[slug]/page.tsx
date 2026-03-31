import Footer from '@/components/Footer';
import Header from '@/components/Header';
import ProductDetail from '@/components/ProductDetail';
import { getProductBySlugOrDocumentId } from '@/services/Strapi/Product';
import { notFound } from 'next/navigation';

interface ProductPageProps {
  params: Promise<{ slug: string }>;
}

export default async function ProductPage({ params }: ProductPageProps) {
  const { slug } = await params;
  const product = await getProductBySlugOrDocumentId(decodeURIComponent(slug));

  if (!product) {
    notFound();
  }

  return (
    <div>
      <Header />
      <main>
        <ProductDetail product={product} />
      </main>
      <Footer />
    </div>
  );
}
