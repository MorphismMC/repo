<script lang="ts" setup>
import { computed, useId } from 'vue'
import { useI18n } from 'vue-i18n'

/**
 * Labelled form row. `as="label"` wraps a single control, `fieldset` a group
 * (label becomes the legend), `div` a compound widget. The slot receives
 * `describedby` — the error's id while an error shows — for aria wiring.
 */
const props = withDefaults(
  defineProps<{
    label: string
    as?: 'label' | 'fieldset' | 'div'
    required?: boolean
    optional?: boolean
    error?: string
    /** One-line explanation under the label. */
    hint?: string
  }>(),
  { as: 'label', error: '' },
)
const { t } = useI18n()
const errorId = useId()
const describedby = computed(() => (props.error ? errorId : undefined))
</script>

<template>
  <component :is="as" class="field mb-4.5 block min-w-0 border-0 p-0">
    <component
      :is="as === 'fieldset' ? 'legend' : 'span'"
      class="field-label mb-1.5 block p-0 text-label font-semibold"
      >{{ label }} <span v-if="required" class="text-danger" aria-hidden="true">*</span
      ><span v-if="optional" class="font-normal text-muted">{{ t('common.optional') }}</span>
    </component>
    <p v-if="hint" class="field-hint -mt-0.5 mb-2 text-helper font-normal text-muted">
      {{ hint }}
    </p>
    <slot :describedby="describedby" />
    <span v-if="error" :id="errorId" role="alert" class="field-error">{{ error }}</span>
  </component>
</template>
