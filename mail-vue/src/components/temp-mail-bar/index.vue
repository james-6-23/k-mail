<template>
  <div class="temp-mail-bar" v-if="currentEmail">
    <div class="bar-main">
      <div class="address-pill" @click="copyCurrentEmail" :title="$t('copyAddress')">
        <span class="live-dot" :class="{ active: autoRefreshOn }" :title="$t('liveReceiving')"></span>
        <span class="address-text">{{ currentEmail }}</span>
        <span class="copy-chip" :class="{ copied: justCopied }">
          <Icon :icon="justCopied ? 'lucide:check' : 'lucide:copy'" width="14" height="14" />
          <span class="copy-label">{{ justCopied ? $t('copied') : $t('copyAddress') }}</span>
        </span>
      </div>

      <div class="bar-actions">
        <el-dropdown v-if="currentAccount?.expireTime" trigger="click" @command="handleExtend">
          <span class="ttl-badge" :class="{ expired: expired }">
            <Icon icon="lucide:clock" width="13" height="13" />
            <span>{{ remainingText }}</span>
            <Icon icon="lucide:chevron-down" width="12" height="12" />
          </span>
          <template #dropdown>
            <el-dropdown-menu>
              <el-dropdown-item v-for="preset in TTL_PRESETS" :key="preset.minutes" :command="preset.minutes">
                {{ $t('extendTtl') }}: {{ $t(preset.labelKey) }}
              </el-dropdown-item>
            </el-dropdown-menu>
          </template>
        </el-dropdown>

        <el-button
          v-if="canAddAccount"
          class="random-btn"
          type="primary"
          size="small"
          :loading="generating"
          @click="handleQuickRandom()"
        >
          <Icon icon="lucide:sparkles" width="14" height="14" style="margin-right: 4px" />
          <span>{{ $t('randomTempMail') }}</span>
        </el-button>

        <el-dropdown v-if="canAddAccount && domainList.length > 0" trigger="click" @command="handleRandomWithTtl">
          <el-button class="more-ttl-btn" size="small" :disabled="generating">
            <Icon icon="lucide:sliders-horizontal" width="14" height="14" />
          </el-button>
          <template #dropdown>
            <el-dropdown-menu>
              <el-dropdown-item disabled class="dropdown-header">{{ $t('ttlLabel') }}</el-dropdown-item>
              <el-dropdown-item v-for="preset in TTL_PRESETS" :key="preset.minutes" :command="preset.minutes">
                {{ $t('randomTempMail') }} ({{ $t(preset.labelKey) }})
              </el-dropdown-item>
            </el-dropdown-menu>
          </template>
        </el-dropdown>
      </div>
    </div>
  </div>
</template>

<script setup>
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { Icon } from '@iconify/vue'
import { useI18n } from 'vue-i18n'
import { useAccountStore } from '@/store/account.js'
import { useSettingStore } from '@/store/setting.js'
import { useUserStore } from '@/store/user.js'
import { hasPerm } from '@/perm/perm.js'
import { accountExtend, accountRandom } from '@/request/account.js'
import { copyTextSafe, formatRemainingTime, isTempExpired, TTL_PRESETS } from '@/utils/temp-mail.js'
import { isAutoRefreshEnabled } from '@/websocket/client.js'

const { t } = useI18n()
const accountStore = useAccountStore()
const settingStore = useSettingStore()
const userStore = useUserStore()

const justCopied = ref(false)
const generating = ref(false)
const nowTick = ref(Date.now())
let tickTimer = null
let copyTimer = null

const currentAccount = computed(() => accountStore.currentAccount || userStore.user?.account || {})
const currentEmail = computed(() => currentAccount.value?.email || '')
const domainList = computed(() => settingStore.domainList || [])
const autoRefreshOn = computed(() => isAutoRefreshEnabled(settingStore.settings.autoRefresh))
const canAddAccount = computed(() =>
  hasPerm('account:add') &&
  settingStore.settings.addEmail === 0 &&
  settingStore.settings.manyEmail === 0
)

const expired = computed(() => {
  void nowTick.value
  return isTempExpired(currentAccount.value?.expireTime)
})

const remainingText = computed(() => {
  void nowTick.value
  if (!currentAccount.value?.expireTime) return ''
  const rem = formatRemainingTime(currentAccount.value.expireTime, t)
  return expired.value ? rem : `${t('remainingPrefix')} ${rem}`
})

onMounted(() => {
  tickTimer = window.setInterval(() => {
    nowTick.value = Date.now()
  }, 30000)
})

onBeforeUnmount(() => {
  if (tickTimer) window.clearInterval(tickTimer)
  if (copyTimer) window.clearTimeout(copyTimer)
})

async function copyCurrentEmail() {
  if (!currentEmail.value) return
  const ok = await copyTextSafe(currentEmail.value)
  if (ok) {
    justCopied.value = true
    if (copyTimer) window.clearTimeout(copyTimer)
    copyTimer = window.setTimeout(() => {
      justCopied.value = false
    }, 1800)
    ElMessage({
      message: t('copySuccessMsg'),
      type: 'success',
      plain: true,
    })
  }
}

async function handleQuickRandom(ttlMinutes = 1440) {
  if (generating.value) return
  generating.value = true
  try {
    const newAccount = await accountRandom({ ttlMinutes, style: 'readable' })
    accountStore.currentAccount = newAccount
    accountStore.currentAccountId = newAccount.accountId
    accountStore.changeUserAccountName = ''
    await copyTextSafe(newAccount.email)
    ElMessage({
      message: `${t('randomTempCreated')}: ${newAccount.email}`,
      type: 'success',
      plain: true,
    })
    // 触发左侧账号列表刷新
    window.dispatchEvent(new CustomEvent('kmail:account-created', { detail: newAccount }))
  } catch (e) {
    console.error(e)
  } finally {
    generating.value = false
  }
}

function handleRandomWithTtl(ttlMinutes) {
  handleQuickRandom(ttlMinutes)
}

async function handleExtend(ttlMinutes) {
  const accId = currentAccount.value?.accountId
  if (!accId) return
  try {
    const updated = await accountExtend(accId, ttlMinutes)
    if (updated) {
      accountStore.currentAccount = { ...accountStore.currentAccount, ...updated }
      ElMessage({
        message: t('extendSuccess'),
        type: 'success',
        plain: true,
      })
      window.dispatchEvent(new CustomEvent('kmail:account-updated', { detail: updated }))
    }
  } catch (e) {
    console.error(e)
  }
}
</script>

<style scoped lang="scss">
.temp-mail-bar {
  padding: 10px 14px;
  border-bottom: 1px solid var(--el-border-color-lighter);
  background: var(--kmail-surface-subtle, var(--el-fill-color-blank));
}

.bar-main {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  flex-wrap: wrap;
}

.address-pill {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
  max-width: 100%;
  padding: 6px 10px 6px 12px;
  border-radius: 10px;
  border: 1px solid var(--el-border-color);
  background: var(--el-bg-color);
  cursor: pointer;
  transition: border-color 0.2s ease, box-shadow 0.2s ease;

  &:hover {
    border-color: var(--el-color-primary);
    box-shadow: 0 0 0 2px color-mix(in srgb, var(--el-color-primary) 12%, transparent);
  }
}

.live-dot {
  width: 8px;
  height: 8px;
  border-radius: 999px;
  flex-shrink: 0;
  background: var(--el-text-color-placeholder);

  &.active {
    background: #10b981;
    box-shadow: 0 0 0 3px rgba(16, 185, 129, 0.2);
  }
}

.address-text {
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
  font-size: 13.5px;
  font-weight: 600;
  color: var(--el-text-color-primary);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.copy-chip {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 2px 8px;
  border-radius: 6px;
  font-size: 12px;
  font-weight: 500;
  color: var(--el-color-primary);
  background: color-mix(in srgb, var(--el-color-primary) 10%, transparent);
  flex-shrink: 0;
  transition: background 0.2s ease, color 0.2s ease;

  &.copied {
    color: #059669;
    background: rgba(16, 185, 129, 0.14);
  }
}

.bar-actions {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-shrink: 0;
}

.ttl-badge {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 4px 10px;
  border-radius: 8px;
  font-size: 12px;
  font-weight: 500;
  color: #d97706;
  background: rgba(245, 158, 11, 0.12);
  border: 1px solid rgba(245, 158, 11, 0.28);
  cursor: pointer;
  white-space: nowrap;

  &.expired {
    color: #dc2626;
    background: rgba(239, 68, 68, 0.12);
    border-color: rgba(239, 68, 68, 0.28);
  }
}

.random-btn {
  border-radius: 8px;
  font-weight: 500;
}

.more-ttl-btn {
  border-radius: 8px;
  padding: 5px 8px;
}

@media (max-width: 767px) {
  .temp-mail-bar {
    padding: 8px 10px;
  }

  .address-pill {
    flex: 1 1 100%;
    justify-content: space-between;
  }

  .copy-label {
    display: none;
  }

  .bar-actions {
    width: 100%;
    justify-content: flex-end;
  }
}
</style>
