<script setup lang="ts">
import JToastHost from '@/components/ui/JToastHost.vue'
</script>

<template>
  <router-view v-slot="{ Component }">
    <Transition name="journal-page" mode="out-in">
      <component :is="Component" />
    </Transition>
  </router-view>
  <JToastHost />
</template>
