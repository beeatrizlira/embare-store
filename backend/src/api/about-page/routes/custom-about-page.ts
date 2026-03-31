export default {
  routes: [
    {
      method: 'GET',
      path: '/about-page/public',
      handler: 'about-page.publicPage',
      config: {
        auth: false,
      },
    },
  ],
};
