<script setup>
import { computed, onMounted, ref, watch } from 'vue';
import { useRouter } from 'vue-router';
import { api, clearSession, getUser } from '../api';
import { formatDate } from '../markdown';

const router = useRouter();
const items = ref([]);
const status = ref('');
const keyword = ref('');
const loading = ref(true);
const errorMsg = ref('');
const notice = ref('');
const user = ref(getUser());

const publishedCount = computed(() => items.value.filter((i) => i.status === 'published').length);
const draftCount = computed(() => items.value.filter((i) => i.status === 'draft').length);

async function load() {
  loading.value = true;
  errorMsg.value = '';
  try {
    const data = await api.adminList({ status: status.value, q: keyword.value.trim() });
    items.value = data.items;
  } catch (e) {
    errorMsg.value = e.message;
    if (e.message.includes('登录')) {
      clearSession();
      router.replace('/admin/login');
    }
  } finally {
    loading.value = false;
  }
}

async function remove(item) {
  if (!confirm(`确定删除《${item.title}》吗？删除后不可恢复。`)) return;
  try {
    await api.adminDelete(item.id);
    notice.value = '已删除';
    await load();
  } catch (e) {
    errorMsg.value = e.message;
  }
}

function logout() {
  clearSession();
  router.replace('/admin/login');
}

let timer = 0;
watch(keyword, () => {
  clearTimeout(timer);
  timer = setTimeout(load, 260);
});
watch(status, load);

onMounted(load);
</script>

<template>
  <div class="admin">
    <div class="container wide">
      <header class="admin-head">
        <div>
          <h1>内容管理</h1>
          <p class="muted">
            已发布 {{ publishedCount }} 篇 · 草稿 {{ draftCount }} 篇 · 当前账号 {{ user.username || 'admin' }}
          </p>
        </div>
        <div class="actions">
          <RouterLink to="/" target="_blank"><button class="ghost" type="button">查看前台</button></RouterLink>
          <RouterLink to="/admin/new"><button class="primary" type="button">写新文章</button></RouterLink>
          <button class="ghost" type="button" @click="logout">退出</button>
        </div>
      </header>

      <div class="toolbar">
        <input v-model="keyword" type="search" placeholder="搜索标题或摘要…" />
        <select v-model="status">
          <option value="">全部状态</option>
          <option value="published">已发布</option>
          <option value="draft">草稿</option>
        </select>
      </div>

      <p v-if="notice" class="notice">{{ notice }}</p>
      <p v-if="errorMsg" class="error">{{ errorMsg }}</p>

      <div v-if="loading" class="state">正在加载…</div>

      <div v-else-if="!items.length" class="state">
        <p>还没有文章。</p>
        <RouterLink to="/admin/new"><button class="primary" type="button">写第一篇</button></RouterLink>
      </div>

      <table v-else class="table">
        <thead>
          <tr>
            <th>标题</th>
            <th class="col-status">状态</th>
            <th class="col-num">阅读</th>
            <th class="col-time">更新时间</th>
            <th class="col-act">操作</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="item in items" :key="item.id">
            <td>
              <RouterLink :to="`/admin/edit/${item.id}`" class="title">{{ item.title }}</RouterLink>
              <div class="sub">
                <span class="mono">/post/{{ item.slug }}</span>
                <span v-if="item.tags.length" class="tags">
                  <span v-for="t in item.tags" :key="t" class="tag">{{ t }}</span>
                </span>
              </div>
            </td>
            <td class="col-status">
              <span :class="['badge', item.status]">{{ item.status === 'published' ? '已发布' : '草稿' }}</span>
            </td>
            <td class="col-num">{{ item.views }}</td>
            <td class="col-time">{{ formatDate(item.updatedAt) }}</td>
            <td class="col-act">
              <RouterLink :to="`/admin/edit/${item.id}`"><button type="button">编辑</button></RouterLink>
              <a v-if="item.status === 'published'" :href="`/post/${item.slug}`" target="_blank">
                <button class="ghost" type="button">预览</button>
              </a>
              <button class="danger" type="button" @click="remove(item)">删除</button>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  </div>
</template>

<style scoped>
.admin {
  min-height: 100vh;
  padding: 36px 0 80px;
}

.admin-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 20px;
  flex-wrap: wrap;
  margin-bottom: 24px;
}

.admin-head h1 {
  font-family: var(--serif);
  font-size: 26px;
  margin: 0 0 6px;
}

.admin-head p {
  margin: 0;
}

.actions {
  display: flex;
  gap: 10px;
  flex-wrap: wrap;
}

.toolbar {
  display: flex;
  gap: 12px;
  margin-bottom: 18px;
}

.toolbar input {
  flex: 1 1 auto;
}

.toolbar select {
  width: 150px;
  flex: 0 0 auto;
}

.notice {
  color: var(--accent);
  font-size: 13px;
}

.state {
  padding: 60px 0;
  text-align: center;
  color: var(--ink-soft);
}

.state p {
  margin: 0 0 16px;
}

.table {
  width: 100%;
  border-collapse: collapse;
  background: #fff;
  border: 1px solid var(--line);
  border-radius: var(--radius);
  overflow: hidden;
  font-size: 14px;
}

.table th,
.table td {
  text-align: left;
  padding: 14px 16px;
  border-bottom: 1px solid var(--line);
  vertical-align: top;
}

.table th {
  font-weight: 500;
  font-size: 12.5px;
  color: var(--ink-faint);
  background: var(--paper-soft);
  white-space: nowrap;
}

.table tr:last-child td {
  border-bottom: none;
}

.title {
  font-weight: 500;
  font-family: var(--serif);
  font-size: 16px;
}

.title:hover {
  color: var(--accent);
}

.sub {
  margin-top: 4px;
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  align-items: center;
}

.mono {
  font-family: var(--mono);
  font-size: 11.5px;
  color: var(--ink-faint);
}

.tags {
  display: inline-flex;
  gap: 6px;
  flex-wrap: wrap;
}

.badge {
  display: inline-block;
  font-size: 12px;
  padding: 2px 10px;
  border-radius: 999px;
  white-space: nowrap;
}

.badge.published {
  background: var(--accent-soft);
  color: var(--accent);
}

.badge.draft {
  background: #f0ede6;
  color: var(--ink-faint);
}

.col-status,
.col-num {
  width: 90px;
  white-space: nowrap;
}

.col-time {
  width: 140px;
  white-space: nowrap;
  color: var(--ink-faint);
  font-size: 13px;
}

.col-act {
  width: 210px;
  white-space: nowrap;
}

.col-act button {
  padding: 5px 10px;
  font-size: 13px;
  margin-right: 6px;
}

@media (max-width: 860px) {
  .table thead {
    display: none;
  }
  .table,
  .table tbody,
  .table tr,
  .table td {
    display: block;
    width: 100%;
  }
  .table tr {
    padding: 14px 4px;
    border-bottom: 1px solid var(--line);
  }
  .table td {
    border: none;
    padding: 4px 16px;
  }
  .col-act {
    width: auto;
    padding-top: 10px !important;
  }
}
</style>
