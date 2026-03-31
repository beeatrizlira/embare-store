import CartPage from '@/components/CartPage';
import Footer from '@/components/Footer';
import Header from '@/components/Header';

export default function CartRoutePage() {
  return (
    <div>
      <Header />
      <main>
        <CartPage />
      </main>
      <Footer />
    </div>
  );
}
