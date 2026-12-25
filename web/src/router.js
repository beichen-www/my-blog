import { createRouter, createWebHistory } from 'vue-router';
import { getToken } from './api';

import Home from './views/Home.vue';
import PostView from './views/PostView.vue';
import Login from './views/Login.vue';
import Admin from './views/Admin.vue';
import Editor from './views/Editor.vue';

const routes = [
  { path: '/', name: 'home', component: Home },
  { path: '/post/:slug', name: 'post', component: PostView },
  { path: '/admin/login', name: 'login', component: Login, meta: { bare: true } },
  { path: '/admin', name: 'admin', component: Admin, meta: { requiresAuth: true, bare: true } },
  { path: '/admin/new', name: 'new', component: Editor, meta: { requiresAuth: true, bare: true } },
  { path: '/admin/edit/:id', name: 'edit', component: Editor, meta: { requiresAuth: true, bare: true } },
  { path: '/:pathMatch(.*)*', redirect: '/' },
];

const router = createRouter({
  history: createWebHistory(),
  routes,
  scrollBehavior() {
    return { top: 0 };
  },
});

router.beforeEach((to) => {
  if (to.meta.requiresAuth && !getToken()) {
    return { name: 'login', query: { redirect: to.fullPath } };
  }
  if (to.name === 'login' && getToken()) {
    return { name: 'admin' };
  }
  return true;
});

export default router;
