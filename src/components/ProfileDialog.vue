<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import { User, Shield, KeyRound, Building2, Save } from 'lucide-vue-next'
import JDrawer from '@/components/ui/JDrawer.vue'
import JButton from '@/components/ui/JButton.vue'
import JInput from '@/components/ui/JInput.vue'
import JFormField from '@/components/ui/JFormField.vue'
import LanyardBadge from '@/components/LanyardBadge.vue'
import { useUserStore } from '@/stores/user'
import { ROLE_NAME_MAP } from '@/constants/dicts'
import { changePassword, updateProfile } from '@/api/auth'
import { toast } from '@/composables/useToast'

const props = defineProps<{
  modelValue: boolean
}>()

const emit = defineEmits<{
  'update:modelValue': [value: boolean]
}>()

const userStore = useUserStore()
const activeTab = ref<'profile' | 'password'>('profile')
const saving = ref(false)
const savingProfile = ref(false)

const profileForm = reactive({
  nickname: '',
  mobile: ''
})

const pwdForm = reactive({
  oldPassword: '',
  newPassword: '',
  confirmPassword: ''
})

watch(
  () => props.modelValue,
  (open) => {
    if (open) {
      activeTab.value = 'profile'
      profileForm.nickname = userStore.profile?.nickname || ''
      profileForm.mobile = userStore.profile?.mobile || ''
      pwdForm.oldPassword = ''
      pwdForm.newPassword = ''
      pwdForm.confirmPassword = ''
    }
  }
)

const roleLabels = computed(() =>
  userStore.roles.map((r) => ROLE_NAME_MAP[r] || r)
)

async function submitProfile() {
  if (!profileForm.nickname.trim()) {
    toast.warning('昵称不能为空')
    return
  }
  savingProfile.value = true
  try {
    await updateProfile({
      nickname: profileForm.nickname.trim(),
      mobile: profileForm.mobile.trim() || undefined
    })
    await userStore.loadProfile()
    toast.success('个人资料已更新')
  } finally {
    savingProfile.value = false
  }
}

async function submitPassword() {
  if (!pwdForm.oldPassword || !pwdForm.newPassword) {
    toast.warning('请填写原密码与新密码')
    return
  }
  if (pwdForm.newPassword.length < 6) {
    toast.warning('新密码至少 6 位')
    return
  }
  if (pwdForm.newPassword !== pwdForm.confirmPassword) {
    toast.warning('两次输入的新密码不一致')
    return
  }
  saving.value = true
  try {
    await changePassword({
      oldPassword: pwdForm.oldPassword,
      newPassword: pwdForm.newPassword
    })
    toast.success('密码修改成功')
    emit('update:modelValue', false)
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <JDrawer
    :open="modelValue"
    title="个人名片与安全"
    subtitle="维护当前账号资料或修改登录密码"
    width="max-w-md"
    @update:open="emit('update:modelValue', $event)"
  >
    <div class="space-y-6">
      <LanyardBadge
        :name="userStore.displayName"
        :roles="roleLabels"
        :role-code="userStore.roles[0] || ''"
        :tenant-name="userStore.profile?.tenantName"
      />

      <!-- 机构与权限双栏指标条 -->
      <div class="grid grid-cols-2 gap-3">
        <div class="rounded-2xl border border-line-hair bg-paper/65 px-4 py-3">
          <div class="flex items-center gap-1.5 text-[11px] text-ink-3">
            <Building2 class="h-3.5 w-3.5 text-accent" /> 所属机构
          </div>
          <div class="mt-1 truncate text-xs font-bold text-ink">
            {{ userStore.profile?.tenantName || '—' }}
          </div>
        </div>
        <div class="rounded-2xl border border-line-hair bg-paper/65 px-4 py-3">
          <div class="flex items-center gap-1.5 text-[11px] text-ink-3">
            <Shield class="h-3.5 w-3.5 text-accent" /> 菜单权限
          </div>
          <div class="num-tabular mt-1 text-xs font-bold text-ink">
            {{ userStore.menuCodes.length }} 项功能模块
          </div>
        </div>
      </div>

      <!-- 分段切换：个人资料 / 安全密码（底部统一操作栏） -->
      <div class="seg-track grid-cols-2">
        <button
          type="button"
          class="seg-item"
          :class="{ 'is-active': activeTab === 'profile' }"
          @click="activeTab = 'profile'"
        >
          <User class="h-3.5 w-3.5" /> 个人资料
        </button>
        <button
          type="button"
          class="seg-item"
          :class="{ 'is-active': activeTab === 'password' }"
          @click="activeTab = 'password'"
        >
          <KeyRound class="h-3.5 w-3.5" /> 修改密码
        </button>
      </div>

      <!-- 编辑个人资料 -->
      <section v-if="activeTab === 'profile'" class="space-y-4">
        <div class="sheet-section-head"><span>基础信息</span></div>
        <JFormField label="显示昵称" required>
          <JInput v-model="profileForm.nickname" placeholder="请输入显示昵称" />
        </JFormField>
        <JFormField label="联系手机号">
          <JInput v-model="profileForm.mobile" placeholder="请输入联系手机号" />
        </JFormField>
      </section>

      <!-- 修改密码 -->
      <section v-else class="space-y-4">
        <div class="sheet-section-head"><span>登录密码安全</span></div>
        <JFormField label="原密码" required>
          <JInput v-model="pwdForm.oldPassword" type="password" placeholder="请输入当前密码" />
        </JFormField>
        <div class="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
          <JFormField label="新密码" required hint="至少 6 位">
            <JInput v-model="pwdForm.newPassword" type="password" placeholder="请输入新密码" />
          </JFormField>
          <JFormField label="确认新密码" required>
            <JInput v-model="pwdForm.confirmPassword" type="password" placeholder="再次输入新密码" />
          </JFormField>
        </div>
      </section>
    </div>

    <template #footer>
      <JButton variant="secondary" @click="emit('update:modelValue', false)">取消</JButton>
      <JButton v-if="activeTab === 'profile'" :loading="savingProfile" @click="submitProfile">
        <Save class="h-3.5 w-3.5" /> 保存资料
      </JButton>
      <JButton v-else :loading="saving" @click="submitPassword">
        <KeyRound class="h-3.5 w-3.5" /> 保存新密码
      </JButton>
    </template>
  </JDrawer>
</template>
