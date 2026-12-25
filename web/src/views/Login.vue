<script setup>
import { ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { api, setSession } from '../api';

const route = useRoute();
const router = useRouter();

const username = ref('admin');
const password = ref('');
const loading = ref(false);
const errorMsg = ref('');

async function submit() {
  errorMsg.value = '';
  if (!username.value.trim() || !password.value) {
    errorMsg.value = '请填写用户名和密码';
    return;
  }
  loading.value = true;
  try {
    const data = await api.login(username.value.trim(), password.value);
    setSession(data.token, data.user);
    const redirect = typeof route.query.redirect === 'string' ? route.query.redirect : '/admin';
    router.replace(redirect);
  } catch (e) {
    errorMsg.value = e.message;
  } finally {
    loading.value = false;
  }
}
</script>

<template>
  <div class="login-wrap">
    <div class="login-card">
      <RouterLink to="/" class="back-link">← 回到前台</RouterLink>
      <h1>登录后台</h1>
      <p class="muted">只有登录后才能新建、编辑和删除文章。</p>

      <form @submit.prevent="submit">
        <div class="field">
          <label for="username">用户名</label>
          <input id="username" v-model="username" autocomplete="username" />
        </div>
        <div class="field">
          <label for="password">密码</label>
          <input
            id="password"
            v-model="password"
            type="password"
            autocomplete="current-password"
            placeholder="默认 admin123"
          />
        </div>

        <p v-if="errorMsg" class="error">{{ errorMsg }}</p>

        <button class="primary submit" type="submit" :disabled="loading">
          {{ loading ? '登录中…' : '登录' }}
        </button>
      </form>
    </div>
  </div>
</template>

<style scoped>
.login-wrap {
  min-height: 100vh;
  display: grid;
  place-items: center;
  padding: 40px 20px;
}

.login-card {
  width: 100%;
  max-width: 380px;
  background: #fff;
  border: 1px solid var(--line);
  border-radius: 14px;
  padding: 32px 30px 34px;
  box-shadow: var(--shadow);
}

.back-link {
  font-size: 13px;
  color: var(--ink-faint);
}

.back-link:hover {
  color: var(--ink);
}

h1 {
  font-family: var(--serif);
  font-size: 24px;
  margin: 18px 0 6px;
}

.muted {
  margin: 0 0 24px;
}

.field {
  margin-bottom: 16px;
}

.submit {
  width: 100%;
  margin-top: 8px;
  padding: 11px;
  font-size: 15px;
}

.error {
  margin: 0 0 10px;
}
</style>
