<script lang="ts" setup>
import { computed } from 'vue'
import { parseDateTime, type DateValue } from '@internationalized/date'
import { CalendarDays, ChevronLeft, ChevronRight } from '@lucide/vue'
import { useI18n } from 'vue-i18n'
import {
  DatePickerCalendar,
  DatePickerCell,
  DatePickerCellTrigger,
  DatePickerContent,
  DatePickerField,
  DatePickerGrid,
  DatePickerGridBody,
  DatePickerGridHead,
  DatePickerGridRow,
  DatePickerHeadCell,
  DatePickerHeader,
  DatePickerHeading,
  DatePickerInput,
  DatePickerNext,
  DatePickerPrev,
  DatePickerRoot,
  DatePickerTrigger,
} from 'reka-ui'

/**
 * Styled wrapper around Reka DatePicker. v-model is a `datetime-local`-shaped
 * local string (`YYYY-MM-DDTHH:mm`, `''` when empty) so callers can keep using
 * `new Date(v)` / `toLocalInput` unchanged.
 */
const props = defineProps<{
  modelValue: string
  id?: string
  invalid?: boolean
  describedby?: string
}>()
const emit = defineEmits<{
  'update:modelValue': [value: string]
  /** Fires on every segment keystroke — lets callers clear validation errors live. */
  edit: []
}>()

const { t, locale } = useI18n()

const date = computed<DateValue | undefined>({
  get: () => (props.modelValue ? parseDateTime(props.modelValue) : undefined),
  set: (v) => emit('update:modelValue', v ? v.toString().slice(0, 16) : ''),
})
</script>

<template>
  <DatePickerRoot
    v-model="date"
    :id="id"
    :locale="locale"
    granularity="minute"
    :hour-cycle="24"
    hide-time-zone
  >
    <DatePickerField
      v-slot="{ segments }"
      class="dp-field field-input"
      :aria-invalid="invalid || undefined"
      :aria-describedby="describedby"
      @keydown="emit('edit')"
    >
      <DatePickerInput
        v-for="(item, i) in segments"
        :key="i"
        :part="item.part"
        class="dp-seg rounded-inline"
        :class="{ 'dp-lit': item.part === 'literal' }"
        >{{ item.value }}</DatePickerInput
      >
      <DatePickerTrigger
        class="dp-trigger rounded-field"
        :aria-label="t('datePicker.openCalendar')"
      >
        <CalendarDays :size="15" :stroke-width="1.8" aria-hidden="true" />
      </DatePickerTrigger>
    </DatePickerField>

    <DatePickerContent
      class="dp-content rounded-card border border-solid border-hairline bg-surface p-3 shadow-card"
      :side-offset="6"
      align="end"
    >
      <DatePickerCalendar v-slot="{ weekDays, grid }">
        <DatePickerHeader class="dp-head flex items-center justify-between pb-2">
          <DatePickerPrev class="dp-nav rounded-field" :aria-label="t('datePicker.prevMonth')">
            <ChevronLeft :size="16" :stroke-width="2" aria-hidden="true" />
          </DatePickerPrev>
          <DatePickerHeading class="dp-heading text-note font-semibold" />
          <DatePickerNext class="dp-nav rounded-field" :aria-label="t('datePicker.nextMonth')">
            <ChevronRight :size="16" :stroke-width="2" aria-hidden="true" />
          </DatePickerNext>
        </DatePickerHeader>
        <DatePickerGrid v-for="month in grid" :key="month.value.toString()" class="dp-grid">
          <DatePickerGridHead>
            <DatePickerGridRow class="dp-row">
              <DatePickerHeadCell v-for="day in weekDays" :key="day" class="dp-wday text-helper">{{
                day
              }}</DatePickerHeadCell>
            </DatePickerGridRow>
          </DatePickerGridHead>
          <DatePickerGridBody>
            <DatePickerGridRow v-for="(week, i) in month.rows" :key="i" class="dp-row">
              <DatePickerCell v-for="day in week" :key="day.toString()" :date="day">
                <DatePickerCellTrigger
                  :day="day"
                  :month="month.value"
                  class="dp-day rounded-field"
                />
              </DatePickerCell>
            </DatePickerGridRow>
          </DatePickerGridBody>
        </DatePickerGrid>
      </DatePickerCalendar>
    </DatePickerContent>
  </DatePickerRoot>
</template>

<style scoped>
.dp-field {
  display: flex;
  align-items: center;
  gap: 1px;
  cursor: text;
}
.dp-seg {
  padding: 0 1px;
  outline: none;
  font-variant-numeric: tabular-nums;
}
.dp-seg:focus {
  background: var(--accent-soft);
  color: var(--accent);
}
.dp-lit {
  color: var(--muted);
}
.dp-trigger {
  margin-left: auto;
  display: inline-flex;
  align-items: center;
  padding: 5px;
  color: var(--muted);
  cursor: pointer;
}
.dp-trigger:hover {
  color: var(--text);
}
</style>

<!-- DatePickerContent portals to <body> — teleported nodes don't carry this
     component's scopeId, so these styles must stay unscoped. -->
<style>
.dp-content {
  z-index: 120;
}
.dp-content .dp-nav {
  display: inline-flex;
  align-items: center;
  padding: 6px;
  color: var(--muted);
  cursor: pointer;
}
.dp-content .dp-nav:hover {
  color: var(--text);
  background: var(--surface-hover);
}
.dp-content .dp-nav[data-disabled] {
  opacity: 0.4;
  cursor: default;
}
.dp-content .dp-wday {
  padding: 2px 0;
  color: var(--muted);
  text-align: center;
}
.dp-content .dp-day {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 36px;
  height: 36px;
  font-variant-numeric: tabular-nums;
  cursor: pointer;
}
.dp-content .dp-day:hover:not([data-disabled]) {
  background: var(--surface-hover);
}
.dp-content .dp-day[data-outside-view] {
  color: var(--muted);
  opacity: 0.5;
}
.dp-content .dp-day[data-today] {
  box-shadow: inset 0 0 0 1px var(--border);
}
.dp-content .dp-day[data-selected] {
  background: var(--text);
  color: var(--surface);
}
.dp-content .dp-day[data-disabled] {
  opacity: 0.35;
  cursor: default;
}
.dp-content .dp-day:focus-visible {
  outline: 2px solid var(--accent);
  outline-offset: -2px;
}
</style>
