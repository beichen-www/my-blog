<script setup>
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { api } from '../api';
import { renderMarkdown } from '../markdown';

const route = useRoute();
const router = useRouter();

const isEdit = computed(() => Boolean(route.params.id));
const loading = ref(false);
const saving = ref(false);
const errorMsg = ref('');
const notice = ref('');
const preview = ref(false);

const form = ref({
  title: '',
  slug: '',
  summary: '',
  cover: '',
  tags: '',
  content: '',
  status: 'draft',
});

const previewHtml = computed(() => renderMarkdown(form.value.content));

async function loadPost() {
  if (!isEdit.value) return;
  loading.value = true;
  try {
    const data = await api.adminGet(route.params.id);
    form.value = {
      title: data.title,
      slug: data.slug,
      summary: data.summary,
      cover: data.cover,
      tags: (data.tags || []).join(', '),
      content: data.content,
      status: data.status,
    };
  } catch (e) {
    errorMsg.value = e.message;
  } finally {
    loading.value = false;
  }
}

async function save(status) {
  errorMsg.value = '';
  notice.value = '';
  if (!form.value.title.trim()) {
    errorMsg.value = '标题不能为空';
    return;
  }
  saving.value = true;
  const payload = { ...form.value, status: status || form.value.status };
  try {
    if (isEdit.value) {
      const data = await api.adminUpdate(route.params.id, payload);
      form.value.status = data.status;
      form.value.slug = data.slug;
      notice.value = '已保存';
    } else {
      const data = await api.adminCreate(payload);
      router.replace(`/admin/edit/${data.id}`);
      notice.value = '已创建';
    }
  } catch (e) {
    errorMsg.value = e.message;
  } finally {
    saving.value = false;
  }
}

async function remove() {
  if (!isEdit.value) return;
  if (!confirm(`确定删除《${form.value.title}》吗？`)) return;
  try {
    await api.adminDelete(route.params.id);
    router.replace('/admin');
  } catch (e) {
    errorMsg.value = e.message;
  }
}

function onKeydown(e) {
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 's') {
    e.preventDefault();
    if (!saving.value) save('draft');
  }
}

onMounted(() => {
  loadPost();
  window.addEventListener('keydown', onKeydown);
});

onBeforeUnmount(() => window.removeEventListener('keydown', onKeydown));
</script>

<template>
  <div class="editor">
    <div class="container wide">
      <header class="editor-head">
        <div class="head-left">
          <button class="ghost" type="button" @click="router.push('/admin')">← 返回列表</button>
          <h1>{{ isEdit ? '编辑文章' : '写新文章' }}</h1>
        </div>
        <div class="head-right">
          <span v-if="notice" class="notice">{{ notice }}</span>
          <button type="button" class="ghost" @click="preview = !preview">
            {{ preview ? '继续编辑' : '预览排版' }}
          </button>
          <button type="button" :disabled="saving" @click="save('draft')">存草稿</button>
          <button type="button" class="primary" :disabled="saving" @click="save('published')">
            {{ saving ? '保存中…' : '发布' }}
          </button>
          <button v-if="isEdit" type="button" class="danger" @click="remove">删除</button>
        </div>
      </header>

      <p v-if="errorMsg" class="error">{{ errorMsg }}</p>
      <div v-if="loading" class="state">正在加载…</div>

      <div v-else class="grid">
        <section class="main-col">
          <div class="field">
            <label for="title">标题</label>
            <input id="title" v-model="form.title" class="title-input" placeholder="给这篇文章起个标题" />
          </div>

          <div v-if="preview" class="preview-box">
            <h2 class="preview-title">{{ form.title || '（未命名）' }}</h2>
            <div class="prose" v-html="previewHtml"></div>
          </div>

          <div v-else class="field">
            <label for="content">正文（支持 Markdown：# 标题、**加粗**、- 列表、&gt; 引用、```代码块```）</label>
            <textarea
              id="content"
              v-model="form.content"
              rows="22"
              class="content-input"
              placeholder="开始写吧…"
            ></textarea>
          </div>
        </section>

        <aside class="side-col">
          <div class="panel">
            <h2>发布设置</h2>
            <div class="field">
              <label for="status">状态</label>
              <select id="status" v-model="form.status">
                <option value="draft">草稿（前台看不到）</option>
                <option value="published">已发布</option>
              </select>
            </div>
            <div class="field">
              <label for="slug">访问路径</label>
              <input id="slug" v-model="form.slug" placeholder="留空按标题自动生成" />
              <p class="hint">/post/{{ form.slug || 'auto-generated' }}</p>
            </div>
          </div>

          <div class="panel">
            <h2>摘要与封面</h2>
            <div class="field">
              <label for="summary">摘要</label>
              <textarea id="summary" v-model="form.summary" rows="3" placeholder="列表页展示的一句话简介"></textarea>
            </div>
            <div class="field">
              <label for="cover">封面图地址</label>
              <input id="cover" v-model="form.cover" placeholder="https://… 或 /uploads/xxx.jpg" />
            </div>
            <div class="field">
              <label for="tags">标签</label>
              <input id="tags" v-model="form.tags" placeholder="用逗号分隔，如：前端, 随笔" />
            </div>
          </div>

          <p class="hint foot-hint">
            提示：<code>Ctrl / Cmd + S</code> 快速保存草稿。
          </p>
        </aside>
      </div>
    </div>
  </div>
</template>

<style scoped>
.editor {
  min-height: 100vh;
  padding: 28px 0 80px;
}

.editor-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  flex-wrap: wrap;
  margin-bottom: 22px;
  padding-bottom: 18px;
  border-bottom: 1px solid var(--line);
}

.head-left {
  display: flex;
  align-items: center;
  gap: 14px;
}

.head-left h1 {
  font-family: var(--serif);
  font-size: 22px;
  margin: 0;
}

.head-right {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
}

.notice {
  color: var(--accent);
  font-size: 13px;
}

.grid {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 320px;
  gap: 26px;
  align-items: start;
}

.main-col,
.side-col {
  min-width: 0;
}

.side-col {
  display: flex;
  flex-direction: column;
  gap: 16px;
  position: sticky;
  top: 20px;
}

.field {
  margin-bottom: 16px;
}

.title-input {
  font-family: var(--serif);
  font-size: 19px;
  padding: 12px 14px;
}

.content-input {
  font-family: var(--mono);
  font-size: 14px;
  line-height: 1.85;
}

.panel {
  background: #fff;
  border: 1px solid var(--line);
  border-radius: var(--radius);
  padding: 18px;
}

.panel h2 {
  font-size: 13px;
  font-weight: 500;
  color: var(--ink-faint);
  letter-spacing: 0.5px;
  margin: 0 0 14px;
  text-transform: uppercase;
}

.panel .field:last-child {
  margin-bottom: 0;
}

.hint {
  font-size: 12px;
  color: var(--ink-faint);
  margin: 6px 0 0;
  word-break: break-all;
}

.foot-hint code {
  font-family: var(--mono);
  background: var(--paper-soft);
  border: 1px solid var(--line);
  border-radius: 4px;
  padding: 1px 5px;
  font-size: 11.5px;
}

.preview-box {
  background: #fff;
  border: 1px solid var(--line);
  border-radius: var(--radius);
  padding: 28px 30px;
}

.preview-title {
  font-family: var(--serif);
  font-size: 26px;
  line-height: 1.4;
  margin: 0 0 22px;
  padding-bottom: 16px;
  border-bottom: 1px solid var(--line);
}

.state {
  padding: 60px 0;
  text-align: center;
  color: var(--ink-soft);
}

@media (max-width: 980px) {
  .grid {
    grid-template-columns: minmax(0, 1fr);
  }
  .side-col {
    position: static;
  }
}
</style>
