<script lang="ts" setup>
import { onBeforeUnmount, onMounted, ref } from 'vue'

import type { SnippetToken, SnippetTokenKind } from '@/lib/snippets'

defineProps<{ tokens: SnippetToken[] }>()

const kindClass: Record<SnippetTokenKind, string> = {
  tag: 'text-syn-tag',
  attr: 'text-syn-attr',
  string: 'text-syn-string',
  punct: 'text-syn-punct',
  text: 'text-syn-text',
}

const well = ref<HTMLElement>()
const showFade = ref(false)
let observer: ResizeObserver | undefined

// Right-edge fade while more snippet is hidden past the fold — the cue that
// the well scrolls. Removed at the scroll end so it never masks content.
function updateFade(): void {
  const el = well.value
  showFade.value =
    !!el &&
    el.scrollWidth > el.clientWidth + 1 &&
    el.scrollLeft + el.clientWidth < el.scrollWidth - 1
}

onMounted(() => {
  observer = new ResizeObserver(updateFade)
  if (well.value) observer.observe(well.value)
  updateFade()
})
onBeforeUnmount(() => observer?.disconnect())
</script>

<template>
  <div class="code-wrap relative">
    <pre
      ref="well"
      class="code-well m-0 px-4.5 py-4 min-h-24 overflow-x-auto rounded-well bg-code-bg font-mono text-code"
      @scroll="updateFade"
    ><code class="whitespace-pre"><span
          v-for="(token, i) in tokens"
          :key="i"
          :class="kindClass[token.kind]"
          >{{ token.text }}</span
        ></code></pre>
    <div v-if="showFade" class="code-fade" aria-hidden="true" />
  </div>
</template>

<style scoped>
.code-fade {
  position: absolute;
  top: 0;
  right: 0;
  bottom: 0;
  width: 32px;
  border-radius: 0 var(--radius-well) var(--radius-well) 0;
  background: linear-gradient(to right, transparent, var(--code-bg));
  pointer-events: none;
}
</style>
