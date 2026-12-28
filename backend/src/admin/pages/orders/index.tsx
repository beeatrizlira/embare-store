import { Route, Routes } from 'react-router-dom';
import { Page } from '@strapi/strapi/admin';
import { OrderListPage } from './OrderListPage';
import { READ_ORDERS } from './permissions';

const OrdersPage = () => (
  <Page.Protect permissions={READ_ORDERS}>
    <Routes>
      <Route index element={<OrderListPage />} />
    </Routes>
  </Page.Protect>
);

export default OrdersPage;
