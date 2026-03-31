export default {
  routes: [
    {
      method: 'GET',
      path: '/faq-page/public',
      handler: 'faq-page.publicPage',
      config: {
        auth: false,
      },
    },
  ],
};
