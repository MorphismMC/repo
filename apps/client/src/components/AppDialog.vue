<script lang="ts" setup>
import { nextTick } from 'vue'

import {
  DialogContent,
  DialogDescription,
  DialogOverlay,
  DialogPortal,
  DialogRoot,
  DialogTitle,
  VisuallyHidden,
} from 'reka-ui'

const props = withDefaults(
  defineProps<{
    open: boolean
    /** 'sm' = 420px (sign-in, confirms), 'lg' = 640px (token form). */
    size?: 'sm' | 'lg'
    /** Bottom-anchored sheet styling + slide-up motion. */
    sheet?: boolean
    /** Close when clicking the backdrop (default off for forms). */
    closeOnBackdrop?: boolean
    ariaLabel?: string
  }>(),
  { size: 'sm', sheet: false, closeOnBackdrop: false },
)

const emit = defineEmits<{ close: [] }>()

function onOpenAutoFocus(event: Event): void {
  event.preventDefault()
  void nextTick().then(() => {
    document
      .querySelector<HTMLElement>(
        '.app-dialog input:not([type="hidden"]), .app-dialog select, .app-dialog textarea, .app-dialog button:not([disabled])',
      )
      ?.focus()
  })
}

function onInteractOutside(event: Event): void {
  if (!props.closeOnBackdrop) event.preventDefault()
}
</script>

<template>
  <DialogRoot :open="open" @update:open="(v) => !v && emit('close')">
    <DialogPortal>
      <DialogOverlay
        class="dialog-overlay fixed inset-0 z-99"
        :class="sheet ? 'bg-scrim-sheet' : 'bg-scrim'"
      />
      <DialogContent
        class="app-dialog fixed top-1/2 left-1/2 z-100 m-0 max-h-[calc(100dvh-48px)] -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-card border-0 bg-surface p-0 text-ink shadow-card"
        :class="[`size-${size}`, { 'is-sheet': sheet }]"
        :aria-label="ariaLabel"
        @open-auto-focus="onOpenAutoFocus"
        @interact-outside="onInteractOutside"
      >
        <VisuallyHidden
          ><DialogTitle>{{ ariaLabel }}</DialogTitle
          ><DialogDescription>{{ ariaLabel }}</DialogDescription></VisuallyHidden
        >
        <slot />
      </DialogContent>
    </DialogPortal>
  </DialogRoot>
</template>

<style scoped>
.app-dialog.size-sm {
  width: min(420px, calc(100% - 32px));
}
.app-dialog.size-lg {
  width: min(640px, calc(100% - 32px));
}
.app-dialog.is-sheet {
  top: auto;
  bottom: 16px;
  translate: -50% 0;
  width: min(960px, calc(100% - 32px));
  max-height: 85vh;
  box-shadow: var(--sheet-shadow);
  animation: sheet-up 200ms ease-out;
}
@keyframes sheet-up {
  from {
    transform: translateY(24px);
    opacity: 0;
  }
  to {
    transform: translateY(0);
    opacity: 1;
  }
}
@media (prefers-reduced-motion: reduce) {
  .app-dialog.is-sheet {
    animation: none;
  }
}
</style>
