<script setup>
import { computed, onMounted, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { api } from '../api';
import { formatDate, renderMarkdown } from '../markdown';

const route = useRoute();
const router = useRouter();
const post = ref(null);
const loading = ref(true);
const errorMsg = ref('');

const html = computed(() => (post.value ? renderMarkdown(post.value.content) : ''));

async function load() {
  loading.value = true;
  errorMsg.value = '';
  post.value = null;
  try {
    post.value = await api.getPost(route.params.slug);
  } catch (e) {
    errorMsg.value = e.message;
  } finally {
    loading.value = false;
  }
}

watch(() => route.params.slug, load);
onMounted(load);
</script>

<template>
  <div class="container">
    <button class="back ghost" type="button" @click="router.push('/')">← 返回文章列表</button>

    <p v-if="errorMsg" class="error">{{ errorMsg }}</p>
    <div v-else-if="loading" class="state">正在加载…</div>

    <article v-else-if="post" class="article">
      <header class="article-head">
        <h1>{{ post.title }}</h1>
        <p v-if="post.summary" class="lede">{{ post.summary }}</p>
        <div class="meta">
          <span>{{ formatDate(post.createdAt) }}</span>
          <span class="dot">·</span>
          <span>{{ post.views }} 次阅读</span>
          <template v-if="post.tags.length">
            <span class="dot">·</span>
            <span v-for="t in post.tags" :key="t" class="tag">{{ t }}</span>
          </template>
        </div>
      </header>

      <img v-if="post.cover" :src="post.cover" :alt="post.title" class="cover" />

      <div class="prose" v-html="html"></div>

      <footer class="article-foot">
        <span class="muted">最后更新于 {{ formatDate(post.updatedAt) }}</span>
      </footer>
    </article>
  </div>
</template>

<style scoped>
.back {
  margin-bottom: 28px;
  font-size: 13px;
  color: var(--ink-soft);
  padding: 6px 0;
  border: none;
}

.back:hover {
  color: var(--ink);
}

.state {
  padding: 60px 0;
  text-align: center;
  color: var(--ink-soft);
}

.article-head {
  margin-bottom: 28px;
  padding-bottom: 22px;
  border-bottom: 1px solid var(--line);
}

.article-head h1 {
  font-family: var(--serif);
  font-size: 34px;
  line-height: 1.35;
  letter-spacing: 0.5px;
  margin: 0 0 14px;
}

.lede {
  margin: 0 0 16px;
  color: var(--ink-soft);
  font-size: 16px;
  font-family: var(--serif);
  line-height: 1.8;
}

.meta {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
  font-size: 12.5px;
  color: var(--ink-faint);
}

.dot {
  opacity: 0.5;
}

.cover {
  width: 100%;
  max-height: 380px;
  object-fit: cover;
  border-radius: var(--radius);
  margin-bottom: 34px;
  border: 1px solid var(--line);
}

.article-foot {
  margin-top: 48px;
  padding-top: 20px;
  border-top: 1px solid var(--line);
}

@media (max-width: 640px) {
  .article-head h1 {
    font-size: 26px;
  }
}
</style>
