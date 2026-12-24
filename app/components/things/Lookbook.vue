<script setup lang="ts">
import type { ThingItem } from '#shared/utils/things'

const { items } = defineProps<{
  items: ThingItem[]
}>()

const emit = defineEmits<{
  open: [item: ThingItem]
}>()

let pointer = ''
function onCard(e: PointerEvent, i: number) {
  // a page scrolled under a still pointer enters cards too
  const still = pointer === (pointer = `${e.clientX},${e.clientY}`)
  if (still || e.pointerType !== 'mouse') return
  cardSound(i, { pan: (e.clientX / window.innerWidth - 0.5) * 0.7 })
}
</script>

<template>
  <div class="lookbook">
    <button
      v-for="(item, i) in items"
      :key="item.slug"
      type="button"
      class="card"
      :data-thing="item.slug"
      @pointerenter="onCard($event, i)"
      @click="emit('open', item)"
    >
      <span class="frame" data-thing-media>
        <ThingsCutout :item />
      </span>
      <span class="contact" aria-hidden="true" />
      <span class="meta">
        <span class="brand">{{ item.brand }}</span>
        <span class="name">{{ item.name }}</span>
      </span>
    </button>
  </div>
</template>

<style scoped>
.lookbook {
  position: relative;
  z-index: 0;
  isolation: isolate;
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  align-items: start;
  gap: 32px 14px;
  width: 100%;
  max-width: 1280px;
  margin-inline: auto;
  padding: 20px 16px 8px;
}
.card {
  position: relative;
  z-index: 0;
  display: flex;
  flex-direction: column;
  align-items: stretch;
  padding: 0;
  border: 0;
  background: transparent;
  cursor: zoom-in;
  box-shadow: none;
  text-align: left;
  color: inherit;
  -webkit-tap-highlight-color: transparent;
  transition: transform 0.32s cubic-bezier(0.22, 1, 0.36, 1);
}
@media (hover: hover) {
  .card:hover {
    transform: translateY(-6px);
  }
}
@media (hover: none) {
  .card:active {
    transform: scale(0.98);
  }
}
.frame {
  display: grid;
  width: 100%;
  aspect-ratio: 4 / 5;
  padding: 8%;
  box-sizing: border-box;
  overflow: hidden;
}
.contact {
  display: block;
  width: 56%;
  height: 12px;
  margin: -4px auto 0;
  background: radial-gradient(ellipse at center, rgb(32 24 16 / 0.16) 0%, rgb(32 24 16 / 0) 72%);
  filter: blur(8px);
}
.meta {
  display: flex;
  flex-direction: column;
  gap: 4px;
  margin-top: 14px;
}
.brand {
  font-family: var(--font-mono);
  font-size: 10px;
  letter-spacing: 0.1em;
  text-transform: uppercase;
  color: var(--ui-text-dimmed);
}
.name {
  font-size: 14px;
  line-height: 1.3;
  min-height: 1.3em;
  color: #111111;
}

@media (min-width: 768px) {
  .lookbook {
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 48px 28px;
    padding: 36px 28px 12px;
  }
}
@media (min-width: 1100px) {
  .lookbook {
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: 64px 36px;
  }
}
</style>
