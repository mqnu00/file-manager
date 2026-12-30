<template>
  <div class="context-menu" :style="{ top: y + 'px', left: x + 'px' }">
    <div v-if="row" class="context-menu-item" @click="$emit('rename')">
      <el-icon><Edit /></el-icon>
      重命名
    </div>
    <div class="context-menu-item" @click="$emit('create-folder')">
      <el-icon><FolderAdd /></el-icon>
      新建文件夹
    </div>
    <div class="context-menu-item" @click="$emit('refresh')">
      <el-icon><Refresh /></el-icon>
      刷新
    </div>
  </div>
</template>

<script setup lang="ts">
import { FolderAdd, Refresh, Edit } from '@element-plus/icons-vue'
import type { FileItem } from '@/types'

defineProps<{
  x: number
  y: number
  row: FileItem | null
}>()

defineEmits<{
  'create-folder': []
  refresh: []
  rename: []
}>()
</script>

<style scoped>
.context-menu {
  position: fixed;
  background: var(--app-panel);
  border-radius: 8px;
  border: 1px solid var(--app-border);
  box-shadow:
    var(--app-glow),
    0 4px 24px rgb(0 0 0 / 40%);
  padding: 8px 0;
  z-index: 9999;
  min-width: 150px;
  backdrop-filter: var(--app-blur);
}

.context-menu-item {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px 16px;
  cursor: pointer;
  transition: all 0.2s;
  color: var(--app-text);
}

.context-menu-item:hover {
  background: var(--app-accent-bg-hover);
  color: var(--app-accent);
  text-shadow: var(--app-text-shadow);
}

/* 移动端：改为底部动作面板，扩大触控区域并避开底部安全区 */
@media (width <= 768px) {
  .context-menu {
    top: auto !important;
    right: 0;
    bottom: 0;
    left: 0 !important;
    width: 100%;
    min-width: 0;
    padding: 8px 0 calc(8px + env(safe-area-inset-bottom));
    border-right: none;
    border-bottom: none;
    border-left: none;
    border-radius: 16px 16px 0 0;
  }

  .context-menu-item {
    padding: 14px 20px;
    font-size: 15px;
  }
}
</style>
