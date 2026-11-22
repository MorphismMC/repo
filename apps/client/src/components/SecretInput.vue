<script lang="ts" setup>
import { ref } from 'vue'
import { Eye, EyeOff } from '@lucide/vue'
import { useI18n } from 'vue-i18n'

withDefaults(
  defineProps<{
    modelValue: string
    autocomplete?: string
    invalid?: boolean
    describedby?: string
    placeholder?: string
    required?: boolean
  }>(),
  {
    autocomplete: undefined,
    describedby: undefined,
    placeholder: undefined,
    invalid: false,
    required: false,
  },
)

const emit = defineEmits<{ 'update:modelValue': [value: string] }>()
const { t } = useI18n()

const show = ref(false)
</script>

<template>
  <div class="secret-input">
    <div class="relative">
      <input
        :value="modelValue"
        class="secret-field h-9.5 w-full rounded-well border border-solid border-hairline bg-surface pr-10 pl-3 font-mono text-label text-ink"
        :type="show ? 'text' : 'password'"
        :autocomplete="autocomplete"
        :placeholder="placeholder"
        :required="required || undefined"
        :aria-invalid="invalid || undefined"
        :aria-describedby="describedby"
        @input="emit('update:modelValue', ($event.target as HTMLInputElement).value)"
      />
      <div class="absolute inset-y-0 right-2 flex items-center gap-0.5">
        <button
          type="button"
          class="inline-flex size-7 items-center justify-center rounded-md text-muted transition duration-150 hover:text-ink"
          :aria-label="show ? t('common.hideSecret') : t('common.showSecret')"
          :aria-pressed="show"
          :title="show ? t('common.hideSecret') : t('common.showSecret')"
          @click="show = !show"
        >
          <component :is="show ? EyeOff : Eye" :size="15" aria-hidden="true" />
        </button>
      </div>
    </div>
  </div>
</template>
