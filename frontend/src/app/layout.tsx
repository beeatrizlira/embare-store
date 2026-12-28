import type { Metadata } from 'next';
import {
  Inter,
  Bodoni_Moda,
  Montserrat,
  Cormorant_Garamond,
} from 'next/font/google';
import '@/styles/globals.scss';

const inter = Inter({ subsets: ['latin'] });
const bodoniModa = Bodoni_Moda({
  subsets: ['latin'],
  weight: ['400'],
  variable: '--font-bodoni-moda',
});
const montSerrat = Montserrat({
  subsets: ['latin'],
  weight: ['400', '500', '700'],
  variable: '--font-montserrat',
});
const CormorantGaramond = Cormorant_Garamond({
  subsets: ['latin'],
  weight: ['400', '500', '700'],
  variable: '--font-comorant',
});
export const metadata: Metadata = {
  title: 'Embare Pearls — Joias em ouro e prata',
  description:
    'Brincos, colares, anéis e pulseiras da Embare Pearls. 5% de desconto no Pix e cartão em até 6x sem juros.',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="pt-BR"
      className={`${inter.className} ${bodoniModa.variable} ${montSerrat.variable} ${CormorantGaramond.variable}`}
    >
      <body>{children}</body>
    </html>
  );
}
