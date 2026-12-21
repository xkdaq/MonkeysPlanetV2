import { createRouter, createWebHistory } from 'vue-router';
import { getToken } from '../api/client';
import AdminLayout from '../components/AdminLayout.vue';
import DashboardView from '../views/DashboardView.vue';
import LoginView from '../views/LoginView.vue';
import MaterialsView from '../views/MaterialsView.vue';
import OperationsView from '../views/OperationsView.vue';
import TaxonomyView from '../views/TaxonomyView.vue';

export const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes: [
    { path: '/login', name: 'login', component: LoginView },
    {
      path: '/',
      component: AdminLayout,
      redirect: '/dashboard',
      children: [
        { path: 'dashboard', name: 'dashboard', component: DashboardView },
        { path: 'materials', name: 'materials', component: MaterialsView },
        { path: 'taxonomy', name: 'taxonomy', component: TaxonomyView },
        { path: 'operations', redirect: '/operations/notices' },
        { path: 'operations/notices', name: 'ops-notices', component: OperationsView, meta: { opsTab: 'notices' } },
        { path: 'operations/feedbacks', name: 'ops-feedbacks', component: OperationsView, meta: { opsTab: 'feedbacks' } },
        { path: 'operations/settings', name: 'ops-settings', component: OperationsView, meta: { opsTab: 'settings' } },
        { path: 'settings', redirect: '/operations/settings' },
      ],
    },
  ],
});

router.beforeEach((to) => {
  const hasToken = Boolean(getToken());
  if (to.path !== '/login' && !hasToken) {
    return '/login';
  }
  if (to.path === '/login' && hasToken) {
    return '/dashboard';
  }
  return true;
});
