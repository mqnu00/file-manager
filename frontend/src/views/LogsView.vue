<template>
  <div class="logs-container">
    <div class="logs-card">
      <div class="logs-back">
        <el-button text class="back-btn" @click="router.push('/')">
          <el-icon><ArrowLeft /></el-icon>
          返回
        </el-button>
      </div>
      <div class="logs-body">
        <div class="card-header">
          <el-icon><Document /></el-icon>
          <span>操作日志</span>
        </div>

        <div class="filter-bar">
          <div class="filter-fields">
            <el-date-picker
              v-model="filterDateRange"
              type="daterange"
              range-separator="至"
              start-placeholder="开始日期"
              end-placeholder="结束日期"
              format="YYYY-MM-DD"
              value-format="YYYY-MM-DD"
              :disabled-date="disabledDate"
              size="default"
              class="filter-date"
            />
            <el-select
              v-model="filterLevel"
              placeholder="级别"
              clearable
              size="default"
              class="filter-level"
            >
              <el-option label="INFO" value="INFO" />
              <el-option label="WARNING" value="WARNING" />
              <el-option label="ERROR" value="ERROR" />
            </el-select>
            <el-select
              v-model="filterAction"
              placeholder="操作"
              clearable
              size="default"
              class="filter-action"
            >
              <el-option label="移动" value="move" />
              <el-option label="删除" value="delete" />
              <el-option label="重命名" value="rename" />
              <el-option label="创建文件夹" value="createFolder" />
              <el-option label="登录" value="login" />
              <el-option label="认证" value="auth" />
              <el-option label="其他" value="other" />
            </el-select>
            <el-input
              v-model="filterKeyword"
              placeholder="关键词搜索"
              clearable
              size="default"
              class="filter-keyword"
              @keyup.enter="fetchLogs"
            />
          </div>
          <div class="filter-submit">
            <el-button type="primary" @click="fetchLogs">搜索</el-button>
          </div>
        </div>

        <div class="logs-table-wrap">
          <el-table
            v-loading="loading"
            :data="logs"
            stripe
            class="logs-table"
            style="width: 100%"
            max-height="calc(100vh - 280px)"
          >
            <el-table-column prop="time" label="时间" width="180" />
            <el-table-column prop="level" label="级别" width="100">
              <template #default="{ row }">
                <el-tag :type="levelTagType(row.level)" size="small">{{ row.level }}</el-tag>
              </template>
            </el-table-column>
            <el-table-column prop="action" label="操作" width="120" />
            <el-table-column prop="detail" label="详情" min-width="300" show-overflow-tooltip />
          </el-table>
        </div>

        <div class="pagination-wrapper">
          <el-pagination
            v-model:current-page="currentPage"
            v-model:page-size="pageSize"
            :total="total"
            :page-sizes="[20, 50, 100]"
            :layout="isMobile ? 'total, prev, pager, next' : 'total, sizes, prev, pager, next'"
            :pager-count="isMobile ? 5 : 7"
            @current-change="fetchLogs"
            @size-change="fetchLogs"
          />
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { Document, ArrowLeft } from '@element-plus/icons-vue'
import { getLogs, getAvailableLogDates, type LogEntry } from '@/api/file'
import { useMobile } from '@/composables/useMobile'

const router = useRouter()
const { isMobile } = useMobile()

const loading = ref(false)
const logs = ref<LogEntry[]>([])
const total = ref(0)
const currentPage = ref(1)
const pageSize = ref(50)

const filterDateRange = ref<[string, string]>([
  new Date().toISOString().split('T')[0],
  new Date().toISOString().split('T')[0],
])
const filterLevel = ref('')
const filterAction = ref('')
const filterKeyword = ref('')

const availableDates = ref<Set<string>>(new Set())

const disabledDate = (date: Date) => {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  const dateStr = `${y}-${m}-${d}`
  return !availableDates.value.has(dateStr)
}

const fetchAvailableDates = async () => {
  try {
    const res = await getAvailableLogDates()
    availableDates.value = new Set(res.dates)
  } catch {
    availableDates.value = new Set()
  }
}

const formatLogTime = (utcTime: string): string => {
  const zTime = utcTime.replace(' UTC', 'Z').replace(' ', 'T')
  return new Date(zTime).toLocaleString('zh-CN', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  })
}

const levelTagType = (level: string) => {
  if (level === 'ERROR') return 'danger'
  if (level === 'WARNING') return 'warning'
  return 'info'
}

const fetchLogs = async () => {
  loading.value = true
  try {
    const [startDate, endDate] = filterDateRange.value
    const res = await getLogs({
      startDate,
      endDate,
      level: filterLevel.value || undefined,
      action: filterAction.value || undefined,
      keyword: filterKeyword.value || undefined,
      page: currentPage.value,
      pageSize: pageSize.value,
    })
    logs.value = res.logs.map((entry) => ({
      ...entry,
      time: formatLogTime(entry.time),
    }))
    total.value = res.total
  } catch {
    logs.value = []
    total.value = 0
  } finally {
    loading.value = false
  }
}

onMounted(() => {
  fetchAvailableDates()
  fetchLogs()
})
</script>

<style scoped>
.logs-container {
  display: flex;
  align-items: flex-start;
  justify-content: center;
  padding: 40px;
  min-height: calc(100vh - 60px);
}

.logs-card {
  width: 100%;
  background: var(--app-panel);
  border: 1px solid var(--app-border);
  border-radius: 12px;
  box-shadow: var(--app-glow), var(--app-shadow);
  backdrop-filter: var(--app-blur);
}

.logs-back {
  padding-top: 10px;
  padding-left: 10px;
}

.logs-body {
  padding: 20px 36px;
}

.back-btn {
  color: var(--app-text-dim);
  padding: 4px 8px;
}

.card-header {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 16px;
  font-weight: 500;
  color: var(--app-text);
  margin-bottom: 20px;
}

.filter-bar {
  display: flex;
  gap: 12px;
  margin-bottom: 16px;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
}

.filter-fields {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  align-items: center;
  min-width: 0;
}

.filter-date {
  --el-date-editor-width: 240px;

  width: 240px;
}

.filter-level {
  width: 110px;
}

.filter-action {
  width: 130px;
}

.filter-keyword {
  width: 200px;
}

.logs-table-wrap {
  width: 100%;
}

.pagination-wrapper {
  display: flex;
  justify-content: flex-end;
  margin-top: 16px;
}

@media (width <= 768px) {
  .logs-container {
    align-items: stretch;
    min-height: 0;
    height: 100dvh;
    padding: 8px;
    padding-top: calc(8px + env(safe-area-inset-top));
    padding-bottom: calc(8px + env(safe-area-inset-bottom));
    overflow-y: auto;
  }

  .logs-card {
    border-radius: 10px;
  }

  .logs-back {
    padding: 8px 8px 0;
  }

  .logs-body {
    padding: 12px 12px 16px;
  }

  .card-header {
    margin-bottom: 12px;
  }

  .filter-bar {
    flex-direction: column;
    align-items: stretch;
    gap: 8px;
  }

  .filter-fields {
    flex-direction: column;
    align-items: stretch;
    gap: 8px;
  }

  .filter-date {
    --el-date-editor-width: 100%;

    width: 100% !important;
  }

  .filter-level,
  .filter-action,
  .filter-keyword {
    width: 100%;
  }

  .filter-submit .el-button {
    width: 100%;
    min-height: 40px;
  }

  .logs-table-wrap {
    overflow-x: auto;
    -webkit-overflow-scrolling: touch;
  }

  .logs-table {
    min-width: 680px;
  }

  .pagination-wrapper {
    justify-content: center;
  }
}
</style>
