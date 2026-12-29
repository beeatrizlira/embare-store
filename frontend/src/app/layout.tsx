import type { Metadata } from 'next';
import localFont from 'next/font/local';
import '@/styles/globals.scss';

// Fontes servidas do próprio repositório (woff2 latin do Fontsource, licença
// OFL em src/fonts/*/OFL.txt), para o build não depender do Google Fonts.
const inter = localFont({
  src: '../fonts/inter/inter-latin-wght-normal.woff2',
  weight: '100 900',
  style: 'normal',
});
const bodoniModa = localFont({
  src: [
    {
      path: '../fonts/bodoni-moda/bodoni-moda-latin-400-normal.woff2',
      weight: '400',
      style: 'normal',
    },
  ],
  variable: '--font-bodoni-moda',
  adjustFontFallback: 'Times New Roman',
});
const montSerrat = localFont({
  src: [
    { path: '../fonts/montserrat/montserrat-latin-400-normal.woff2', weight: '400', style: 'normal' },
    { path: '../fonts/montserrat/montserrat-latin-500-normal.woff2', weight: '500', style: 'normal' },
    { path: '../fonts/montserrat/montserrat-latin-700-normal.woff2', weight: '700', style: 'normal' },
  ],
  variable: '--font-montserrat',
});
const CormorantGaramond = localFont({
  src: [
    {
      path: '../fonts/cormorant-garamond/cormorant-garamond-latin-400-normal.woff2',
      weight: '400',
      style: 'normal',
    },
    {
      path: '../fonts/cormorant-garamond/cormorant-garamond-latin-500-normal.woff2',
      weight: '500',
      style: 'normal',
    },
    {
      path: '../fonts/cormorant-garamond/cormorant-garamond-latin-700-normal.woff2',
      weight: '700',
      style: 'normal',
    },
  ],
  variable: '--font-comorant',
  adjustFontFallback: 'Times New Roman',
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
