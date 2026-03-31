import { toCategorySlug } from '@/utils/categorySlug';

export const categories = [
  {
    name: 'Anéis',
    href: `/categorias/${toCategorySlug('Aneis')}`,
  },
  {
    name: 'Colares',
    href: `/categorias/${toCategorySlug('Colares')}`,
  },
  {
    name: 'Brincos',
    href: `/categorias/${toCategorySlug('Brincos')}`,
  },
  {
    name: 'Pulseiras',
    href: `/categorias/${toCategorySlug('Pulseiras')}`,
  },
];
export const headerData = {
  sidebarLinks: [
    {
      name: 'Carrinho',
      href: '/carrinho',
    },
    {
      name: 'Todos os produtos',
      href: '/busca',
    },
    {
      name: 'Coleções',
      href: '/coleções',
    },
    ...categories,
  ],
  footerLinks: [
    {
      name: 'Minha conta',
      href: '/minha-conta',
    },
    {
      name: 'Sobre nós',
      href: '/sobre',
    },
    {
      name: 'Contato',
      href: '/contato',
    },
  ],
};
