<template>
  <div class="theme-options" role="radiogroup" :aria-label="t('themeStyle')">
    <label
      v-for="option in themeOptions"
      :key="option.mode"
      class="theme-card"
      :class="{ 'is-selected': uiStore.themeMode === option.mode }"
    >
      <span class="theme-preview" :class="`preview-${option.mode}`" aria-hidden="true">
        <span class="preview-sidebar"><i/><i/><i/></span>
        <span class="preview-main"><i/><i/><i/></span>
      </span>
      <span class="theme-caption">
        <span>{{ t(option.label) }}</span>
        <input
          type="radio"
          :name="groupName"
          :value="option.mode"
          :checked="uiStore.themeMode === option.mode"
          @change="uiStore.applyTheme(option.mode)"
        >
      </span>
    </label>
  </div>
</template>

<script setup>
import { useId } from 'vue'
import { useI18n } from 'vue-i18n'
import { useUiStore } from '@/store/ui.js'

const { t } = useI18n()
const uiStore = useUiStore()
const groupName = useId()
const themeOptions = [
  { label: 'lightTheme', mode: 'light' },
  { label: 'darkTheme', mode: 'dark' },
  { label: 'systemTheme', mode: 'system' },
]
</script>

<style scoped lang="scss">
.theme-options {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 150px));
  gap: 14px;
  width: 100%;
  max-width: 480px;
}

.theme-card {
  min-width: 0;
  padding: 8px;
  border: 1px solid var(--el-border-color);
  border-radius: 10px;
  cursor: pointer;
  transition: border-color 0.2s ease, box-shadow 0.2s ease;

  &:hover,
  &.is-selected {
    border-color: var(--el-color-primary);
  }

  &.is-selected {
    box-shadow: 0 0 0 1px var(--el-color-primary);
  }

  &:has(input:focus-visible) {
    outline: 2px solid var(--el-color-primary);
    outline-offset: 3px;
  }
}

.theme-preview {
  display: flex;
  aspect-ratio: 1.6;
  overflow: hidden;
  border: 1px solid #dfe1e5;
  border-radius: 6px;
  background: #ffffff;

  i {
    display: block;
    height: 6px;
    border-radius: 2px;
    background: #e2e4e8;
  }

  .preview-sidebar {
    display: grid;
    align-content: start;
    gap: 8px;
    width: 28%;
    padding: 10px 6px;
    background: #f0f1f3;

    i:first-child {
      background: #93c5fd;
    }
  }

  .preview-main {
    display: grid;
    flex: 1;
    align-content: start;
    gap: 10px;
    padding: 10px;

    i:first-child {
      width: 55%;
      background: #cbd5e1;
    }
  }

  &.preview-dark {
    border-color: #2f3542;
    background: #14171f;

    i {
      background: #2b303c;
    }

    .preview-sidebar {
      background: #0d1017;

      i:first-child {
        background: #2563eb;
      }
    }

    .preview-main i:first-child {
      background: #475569;
    }
  }

  &.preview-system {
    background: linear-gradient(135deg, #ffffff 50%, #14171f 50%);
    border-color: #94a3b8;

    .preview-sidebar {
      background: linear-gradient(180deg, #f1f5f9 50%, #0d1017 50%);
    }

    .preview-main i:first-child {
      background: #60a5fa;
    }
  }
}

.theme-caption {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-top: 8px;
  font-size: 13px;
  color: var(--el-text-color-primary);
}

@media (max-width: 560px) {
  .theme-options {
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 8px;
  }
}
</style>
