import { createRouter, createWebHashHistory } from 'vue-router';
import { useAuth } from './stores/auth';

const routes = [
  { path: '/login', component: () => import('./views/Login.vue'), meta: { plain: true } },
  { path: '/', redirect: '/home' },
  { path: '/home', component: () => import('./views/Home.vue') },
  { path: '/plaza', component: () => import('./views/Plaza.vue') },
  { path: '/invite/:id', component: () => import('./views/InviteDetail.vue') },
  { path: '/publish', component: () => import('./views/Publish.vue') },
  { path: '/calendar', component: () => import('./views/Calendar.vue') },
  { path: '/group-recs', component: () => import('./views/GroupRecs.vue') },
  { path: '/messages', component: () => import('./views/Messages.vue') },
  { path: '/chat/:id', component: () => import('./views/GroupChat.vue') },
  { path: '/group/:id', component: () => import('./views/GroupDetail.vue') },
  { path: '/market', component: () => import('./views/Market.vue') },
  { path: '/product/:id', component: () => import('./views/ProductDetail.vue') },
  { path: '/product/:id/qa', component: () => import('./views/ProductQa.vue') },
  { path: '/sell', component: () => import('./views/ProductForm.vue') },
  { path: '/sell/:id', component: () => import('./views/ProductForm.vue') },
  { path: '/trade/:id', component: () => import('./views/TradeChat.vue') },
  { path: '/pchat/:id', component: () => import('./views/PrivateChat.vue') },
  { path: '/bchat/:id', component: () => import('./views/BuddyChat.vue') },
  { path: '/my', component: () => import('./views/My.vue') },
  { path: '/my/invites', component: () => import('./views/MyInvites.vue') },
  { path: '/my/trade', component: () => import('./views/MyTrade.vue') },
  { path: '/my/buddies', component: () => import('./views/BuddyHistory.vue') },
  { path: '/reviews', component: () => import('./views/Reviews.vue') },
  { path: '/appeals', component: () => import('./views/Appeals.vue') },
  { path: '/profile', component: () => import('./views/Profile.vue') },
  { path: '/admin/:tab?', component: () => import('./views/Admin.vue'), meta: { admin: true } },
  { path: '/:pathMatch(.*)*', redirect: '/home' }
];

const router = createRouter({ history: createWebHashHistory(), routes });

router.beforeEach(async (to) => {
  const auth = useAuth();
  if (to.meta.plain) return true;
  if (!auth.token) return '/login';
  if (!auth.loaded) {
    try {
      await auth.fetchMe();
    } catch {
      auth.logout();
      return '/login';
    }
  }
  if (to.meta.admin && auth.user?.role !== 'admin') return '/home';
  return true;
});

export default router;
