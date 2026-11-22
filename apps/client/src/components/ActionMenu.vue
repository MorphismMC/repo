<script lang="ts" setup>
import type { Component } from 'vue'
import { Ellipsis } from '@lucide/vue'
import {
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuPortal,
  DropdownMenuRoot,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from 'reka-ui'

export interface MenuAction {
  label: string
  icon: Component
  select: () => void
  /** Destructive — rendered in danger color after a separator. */
  danger?: boolean
}

/** Row "…" menu: an icon trigger and a list of actions; danger actions go last. */
defineProps<{ label: string; actions: MenuAction[]; disabled?: boolean }>()
</script>

<template>
  <DropdownMenuRoot>
    <DropdownMenuTrigger
      class="menu-trigger icon-pill size-8"
      :aria-label="label"
      :disabled="disabled"
    >
      <Ellipsis :size="16" :stroke-width="2" aria-hidden="true" />
    </DropdownMenuTrigger>
    <DropdownMenuPortal>
      <DropdownMenuContent align="end" :side-offset="6" class="action-menu menu-panel">
        <template v-for="(action, i) in actions" :key="action.label">
          <DropdownMenuSeparator
            v-if="action.danger && i > 0 && !actions[i - 1]?.danger"
            class="menu-sep mx-1 my-1 h-px bg-hairline"
          />
          <DropdownMenuItem
            class="menu-item"
            :class="{ 'text-danger': action.danger }"
            @select="action.select"
          >
            <component
              :is="action.icon"
              :size="14"
              :stroke-width="2"
              :class="action.danger ? 'text-danger' : 'text-muted'"
              aria-hidden="true"
            />
            {{ action.label }}
          </DropdownMenuItem>
        </template>
      </DropdownMenuContent>
    </DropdownMenuPortal>
  </DropdownMenuRoot>
</template>
