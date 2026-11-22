<script lang="ts" setup>
import type { Component } from 'vue'

import { TooltipContent, TooltipPortal, TooltipRoot, TooltipTrigger } from 'reka-ui'

withDefaults(
  defineProps<{
    icon: Component
    label: string
    title?: string
    disabled?: boolean
    /** 36px for the header, 32px elsewhere. */
    size?: 'sm' | 'md'
  }>(),
  { size: 'sm' },
)

const emit = defineEmits<{ click: [] }>()

defineOptions({ inheritAttrs: false })
</script>

<template>
  <TooltipRoot>
    <TooltipTrigger as-child>
      <button
        v-bind="$attrs"
        type="button"
        class="icon-button icon-pill"
        :class="size === 'md' ? 'size-9' : 'size-8'"
        :aria-label="label"
        :disabled="disabled"
        @click="emit('click')"
      >
        <component
          :is="icon"
          :size="size === 'md' ? 18 : 17"
          :stroke-width="2"
          aria-hidden="true"
        />
      </button>
    </TooltipTrigger>
    <TooltipPortal>
      <TooltipContent class="tooltip" :side-offset="6">{{ title ?? label }}</TooltipContent>
    </TooltipPortal>
  </TooltipRoot>
</template>
