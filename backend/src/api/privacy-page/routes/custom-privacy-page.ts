export default {
  routes: [
    {
      method: 'GET',
      path: '/privacy-page/public',
      handler: 'privacy-page.publicPage',
      config: {
        auth: false,
      },
    },
  ],
};
