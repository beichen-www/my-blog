<script setup>
import { computed } from 'vue';
import { useRoute } from 'vue-router';
import { getToken } from './api';

const route = useRoute();
const bare = computed(() => Boolean(route.meta.bare));
const logged = computed(() => Boolean(getToken()));
</script>

<template>
  <div class="shell">
    <header v-if="!bare" class="site-head">
      <div class="container head-inner">
        <RouterLink to="/" class="brand">
          <span class="brand-mark">日</span>
          <span class="brand-text">
            <strong>日常笔记</strong>
            <small>关于代码、产品和一些想不明白的事</small>
          </span>
        </RouterLink>
        <nav class="head-nav">
          <RouterLink to="/">文章</RouterLink>
          <RouterLink :to="logged ? '/admin' : '/admin/login'" class="admin-entry">
            {{ logged ? '后台' : '登录' }}
          </RouterLink>
        </nav>
      </div>
    </header>

    <main :class="bare ? 'main bare' : 'main'">
      <RouterView />
    </main>

    <footer v-if="!bare" class="site-foot">
      <div class="container foot-inner">
        <span>© {{ new Date().getFullYear() }} 日常笔记</span>
        <span class="muted">Node + Express + SQLite · Vue 3</span>
      </div>
    </footer>
  </div>
</template>

<style scoped>
.shell {
  min-height: 100vh;
  display: flex;
  flex-direction: column;
}

.site-head {
  border-bottom: 1px solid var(--line);
  background: rgba(251, 250, 247, 0.9);
  backdrop-filter: blur(8px);
  position: sticky;
  top: 0;
  z-index: 10;
}

.head-inner {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  height: 76px;
}

.brand {
  display: flex;
  align-items: center;
  gap: 12px;
  min-width: 0;
}

.brand-mark {
  width: 38px;
  height: 38px;
  flex: 0 0 38px;
  border-radius: 10px;
  background: var(--ink);
  color: #fdfcf9;
  font-family: var(--serif);
  font-size: 19px;
  display: grid;
  place-items: center;
}

.brand-text {
  display: flex;
  flex-direction: column;
  line-height: 1.3;
  min-width: 0;
}

.brand-text strong {
  font-family: var(--serif);
  font-size: 17px;
  letter-spacing: 0.5px;
}

.brand-text small {
  font-size: 12px;
  color: var(--ink-faint);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.head-nav {
  display: flex;
  align-items: center;
  gap: 20px;
  font-size: 14px;
  color: var(--ink-soft);
  flex: 0 0 auto;
}

.head-nav a {
  transition: color 0.15s ease;
}

.head-nav a:hover {
  color: var(--ink);
}

.admin-entry {
  border: 1px solid var(--line);
  border-radius: 999px;
  padding: 5px 14px;
}

.main {
  flex: 1 0 auto;
  padding: 48px 0 72px;
}

.main.bare {
  padding: 0;
  background: var(--paper-soft);
}

.site-foot {
  border-top: 1px solid var(--line);
  padding: 26px 0;
  font-size: 13px;
  color: var(--ink-faint);
}

.foot-inner {
  display: flex;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
}

@media (max-width: 640px) {
  .head-inner {
    height: 66px;
  }
  .brand-text small {
    display: none;
  }
  .main {
    padding: 32px 0 56px;
  }
}
</style>
