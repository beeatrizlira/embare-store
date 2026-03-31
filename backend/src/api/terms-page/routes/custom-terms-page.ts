export default {
  routes: [
    {
      method: 'GET',
      path: '/terms-page/public',
      handler: 'terms-page.publicPage',
      config: {
        auth: false,
      },
    },
  ],
};
