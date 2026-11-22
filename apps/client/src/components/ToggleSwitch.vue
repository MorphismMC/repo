<script lang="ts" setup>
import { SwitchRoot, SwitchThumb } from 'reka-ui'

const props = defineProps<{ modelValue: boolean; label?: string }>()
const emit = defineEmits<{ 'update:modelValue': [value: boolean] }>()

function onUpdate(value: boolean | 'indeterminate'): void {
  emit('update:modelValue', value === true)
}
</script>

<template>
  <SwitchRoot
    class="switch group -my-2.5 inline-flex items-center py-2.5"
    :model-value="props.modelValue"
    :aria-label="label"
    @update:model-value="onUpdate"
  >
    <span
      class="track relative block h-5.5 w-10 rounded-pill bg-track-off transition-colors duration-150 ease-out group-data-[state=checked]:bg-accent"
      aria-hidden="true"
      ><SwitchThumb
        class="knob absolute top-0.75 left-0.75 size-4 rounded-pill bg-surface shadow-knob transition-transform duration-150 ease-out group-data-[state=checked]:translate-x-4.5"
    /></span>
  </SwitchRoot>
</template>
