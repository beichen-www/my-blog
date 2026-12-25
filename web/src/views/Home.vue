<script setup>
import { onMounted, ref, watch } from 'vue';
import { api } from '../api';
import { formatDate, excerpt } from '../markdown';

const posts = ref([]);
const tags = ref([]);
const activeTag = ref('');
const keyword = ref('');
const loading = ref(true);
const errorMsg = ref('');
const total = ref(0);

async function load() {
  loading.value = true;
  errorMsg.value = '';
  try {
    const data = await api.listPosts({ tag: activeTag.value, q: keyword.value.trim(), pageSize: 20 });
    posts.value = data.items;
    total.value = data.total;
  } catch (e) {
    errorMsg.value = e.message;
  } finally {
    loading.value = false;
  }
}

async function loadTags() {
  try {
    const data = await api.tags();
    tags.value = data.items;
  } catch {
    tags.value = [];
  }
}

function pickTag(name) {
  activeTag.value = activeTag.value === name ? '' : name;
}

let timer = 0;
watch(keyword, () => {
  clearTimeout(timer);
  timer = setTimeout(load, 260);
});
watch(activeTag, load);

onMounted(() => {
  load();
  loadTags();
});
</script>

<template>
  <div class="container">
    <section class="intro">
      <h1>最近写的</h1>
      <p class="muted">共 {{ total }} 篇文章{{ activeTag ? ` · 标签「${activeTag}」` : '' }}</p>
    </section>

    <div class="filters">
      <input v-model="keyword" type="search" placeholder="搜索标题或正文关键词…" />
      <div v-if="tags.length" class="tag-row">
        <button
          :class="['tag-btn', { active: activeTag === '' }]"
          type="button"
          @click="activeTag = ''"
        >
          全部
        </button>
        <button
          v-for="t in tags"
          :key="t.name"
          :class="['tag-btn', { active: activeTag === t.name }]"
          type="button"
          @click="pickTag(t.name)"
        >
          {{ t.name }}<span class="count">{{ t.count }}</span>
        </button>
      </div>
    </div>

    <p v-if="errorMsg" class="error">{{ errorMsg }}</p>

    <div v-if="loading" class="state">正在加载…</div>

    <div v-else-if="!posts.length" class="state">
      <p>这里还空着。</p>
      <p class="muted">登录后台写下第一篇文章吧。</p>
    </div>

    <ul v-else class="post-list">
      <li v-for="p in posts" :key="p.id" class="post-item">
        <RouterLink :to="`/post/${p.slug}`" class="post-link">
          <div class="post-main">
            <h2>{{ p.title }}</h2>
            <p class="summary">{{ p.summary || excerpt(p.summary) || '（暂无摘要）' }}</p>
            <div class="meta">
              <span>{{ formatDate(p.createdAt) }}</span>
              <span class="dot">·</span>
              <span>{{ p.views }} 次阅读</span>
              <span v-if="p.tags.length" class="dot">·</span>
              <span v-for="t in p.tags" :key="t" class="tag">{{ t }}</span>
            </div>
          </div>
          <img v-if="p.cover" :src="p.cover" :alt="p.title" class="cover" loading="lazy" />
        </RouterLink>
      </li>
    </ul>
  </div>
</template>

<style scoped>
.intro {
  margin-bottom: 26px;
}

.intro h1 {
  font-family: var(--serif);
  font-size: 30px;
  letter-spacing: 1px;
  margin: 0 0 6px;
}

.intro p {
  margin: 0;
}

.filters {
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding-bottom: 22px;
  border-bottom: 1px solid var(--line);
  margin-bottom: 8px;
}

.tag-row {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.tag-btn {
  font-size: 13px;
  padding: 4px 12px;
  border-radius: 999px;
  background: transparent;
  color: var(--ink-soft);
}

.tag-btn.active {
  background: var(--ink);
  border-color: var(--ink);
  color: #fdfcf9;
}

.tag-btn .count {
  margin-left: 6px;
  opacity: 0.6;
  font-size: 11px;
}

.state {
  padding: 60px 0;
  text-align: center;
  color: var(--ink-soft);
}

.state p {
  margin: 4px 0;
}

.post-list {
  list-style: none;
  margin: 0;
  padding: 0;
}

.post-item + .post-item {
  border-top: 1px solid var(--line);
}

.post-link {
  display: flex;
  gap: 24px;
  align-items: flex-start;
  padding: 28px 4px;
  transition: background 0.15s ease;
  border-radius: 8px;
}

.post-link:hover {
  background: rgba(243, 241, 234, 0.6);
}

.post-main {
  flex: 1 1 auto;
  min-width: 0;
}

.post-main h2 {
  font-family: var(--serif);
  font-size: 21px;
  margin: 0 0 8px;
  line-height: 1.45;
}

.summary {
  margin: 0 0 12px;
  color: var(--ink-soft);
  font-size: 14.5px;
  line-height: 1.75;
  display: -webkit-box;
  -webkit-line-clamp: 3;
  -webkit-box-orient: vertical;
  overflow: hidden;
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
  width: 148px;
  height: 100px;
  object-fit: cover;
  border-radius: 8px;
  flex: 0 0 auto;
  border: 1px solid var(--line);
}

@media (max-width: 640px) {
  .cover {
    display: none;
  }
  .intro h1 {
    font-size: 25px;
  }
}
</style>
