import { createRouter, createWebHistory } from 'vue-router';
import DetailView from '../views/DetailView.vue';
import HomeView from '../views/HomeView.vue';

export const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes: [
    { path: '/', name: 'home', component: HomeView },
    { path: '/material/:id', name: 'detail', component: DetailView },
    { path: '/:pathMatch(.*)*', redirect: '/' },
  ],
  scrollBehavior(_to, _from, savedPosition) {
    return savedPosition || { top: 0 };
  },
});
